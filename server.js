import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import multer from "multer";
import sanitize from "sanitize-html";
import {
  randomUUID as uuid,
  randomBytes,
  createHash,
  timingSafeEqual,
} from "node:crypto";
import { resolve } from "node:path";
import fs from "node:fs";
import {
  one,
  many,
  run,
  transaction,
  settings,
  getItem,
  save,
  dir,
} from "./db.js";
import {
  production,
  mode,
  initiate,
  reconcile,
  settle,
  notify,
  processQueue,
} from "./services.js";
const env = process.env,
  app = express(),
  port = Number(env.PORT || 3000);
const origin = env.PUBLIC_URL || "http://localhost:" + port;
if (
  !env.ADMIN_PASSWORD ||
  env.ADMIN_PASSWORD.length < 14 ||
  (production && !origin.startsWith("https://"))
)
  throw Error(
    "Set ADMIN_PASSWORD (14+ characters) and PUBLIC_URL (HTTPS in production)",
  );
if (
  mode === "zenopay" &&
  (!env.ZENO_API_KEY ||
    !env.SALES_EMAIL ||
    !env.PUBLIC_URL?.startsWith("https://"))
)
  throw Error("Missing payment settings");
function check(value, message = "Angalia taarifa ulizoweka.", status = 400) {
  if (!value) throw Object.assign(new Error(message), { status, known: true });
}
function str(s, max = 100, required = true) {
  check(typeof s === "string" && s.length <= max && (!required || s.trim()));
  return s.trim();
}
function price(n, min = 0) {
  check(
    Number.isSafeInteger(n) && n >= min && n <= 100000000,
    "Weka bei sahihi.",
  );
  return n;
}
const hash = (v) => createHash("sha256").update(v).digest("hex");
const equal = (v, w) =>
  timingSafeEqual(Buffer.from(hash(v)), Buffer.from(hash(w)));
const limit = (max, minutes = 1) =>
  rateLimit({
    windowMs: minutes * 60000,
    limit: max,
    message: { error: "Jaribu tena baada ya muda." },
  });
if (env.TRUST_PROXY === "1") app.set("trust proxy", 1);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        "script-src": ["'self'"],
        "img-src": ["'self'", "data:"],
        "media-src": ["'self'"],
        "upgrade-insecure-requests": production ? [] : null,
      },
    },
    strictTransportSecurity: production ? undefined : false,
  }),
);
app.get("/icons.js", (q, r) =>
  r.sendFile(resolve("node_modules/lucide/dist/umd/lucide.min.js")),
);
app.get("/inter.woff2", (q, r) =>
  r.sendFile(
    resolve(
      "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
    ),
  ),
);
app.use(express.static("public"));
app.use("/api", express.json({ limit: "2mb" }), (q, r, next) => {
  r.set("Cache-Control", "private, no-store");
  if (q.method !== "GET" && q.path !== "/webhook")
    check(
      q.headers.origin === origin && q.get("x-app") === "swabur",
      "Ombi limekataliwa",
      403,
    );
  const cookie = (name) =>
    q.headers.cookie
      ?.split("; ")
      .find((x) => x.startsWith(name + "="))
      ?.split("=")[1] || "";
  q.cookie = (name, value, maxAge) =>
    r.cookie(name, value, {
      httpOnly: true,
      secure: production,
      sameSite: "lax",
      maxAge,
      path: "/",
    });
  let visitor = cookie("visitor");
  if (!/^[a-f0-9]{64}$/.test(visitor)) {
    visitor = randomBytes(32).toString("hex");
    q.cookie("visitor", visitor, 31536000000);
  }
  q.visitor = hash(visitor);
  q.sid = hash(cookie("admin") + env.ADMIN_PASSWORD);
  q.admin = !!one(
    "SELECT 1 FROM sessions WHERE id=? AND expires>?",
    q.sid,
    Date.now(),
  );
  next();
});
app.post("/api/login", limit(8, 15), (q, r) => {
  check(
    equal(str(q.body.password, 500), env.ADMIN_PASSWORD),
    "Nenosiri si sahihi",
    401,
  );
  const token = randomBytes(32).toString("hex");
  run("DELETE FROM sessions WHERE expires<?", Date.now());
  run(
    "INSERT INTO sessions VALUES(?,?)",
    hash(token + env.ADMIN_PASSWORD),
    Date.now() + 28800000,
  );
  q.cookie("admin", token, 28800000);
  r.json({});
});
app.post("/api/logout", (q, r) => {
  run("DELETE FROM sessions WHERE id=?", q.sid);
  q.cookie("admin", "", 0);
  r.json({});
});
function items() {
  return many("SELECT data FROM items ORDER BY updated DESC,rowid DESC").map(
    (x) => JSON.parse(x.data),
  );
}
function owns(q, id) {
  return !!one(
    "SELECT id FROM orders WHERE visitor=? AND item=? AND status='paid' AND mode=?",
    q.visitor,
    id,
    mode,
  );
}
function allowed(q, item) {
  return q.admin || owns(q, item.id) || (item.published && !item.price);
}
const slots = () =>
  many(
    `SELECT s.*,o.status,o.id booking FROM slots s LEFT JOIN orders o ON s.id=o.item AND o.status IN ('paid','pending') ORDER BY start`,
  );
const future = (s) => Date.parse(s.start + ":00+03:00") > Date.now() + 900000;
app.get("/api/home", (q, r) => {
  const { menu, ...cfg } = settings();
  r.json({
    cfg: {
      ...cfg,
      menu: menu
        .filter((m) => !m.hidden)
        .map((m) => ({ ...m, topics: m.topics.filter((t) => !t.hidden) })),
    },
    admin: q.admin,
    mode,
    items: items()
      .filter((i) => i.published || owns(q, i.id))
      .map(({ id, title, intro, price, topic, kind }) => ({
        id,
        title,
        intro,
        price,
        topic,
        kind,
        owned: owns(q, id),
      })),
    slots: slots()
      .filter((s) => !s.status && future(s))
      .map(({ id, start, duration }) => ({ id, start, duration })),
  });
});
app.get("/api/read/:id", (q, r) => {
  const i = getItem(q.params.id);
  check(i && (i.published || q.admin || owns(q, i.id)), "Haipatikani", 404);
  const open = allowed(q, i);
  r.json({
    ...i,
    open,
    video: open || i.kind === "course" ? i.video : "",
    body: open || i.kind === "course" ? i.body : "",
    lessons: open ? i.lessons : i.lessons.map(({ title }) => ({ title })),
  });
});
app.get("/api/media/:id", (q, r) => {
  const id = q.params.id,
    m = one("SELECT * FROM media WHERE id=?", id);
  check(
    m &&
      (q.admin ||
        settings().avatar === id ||
        items().some(
          (i) =>
            ((i.cover === id || (i.kind === "course" && i.video === id)) &&
              (i.published || owns(q, i.id))) ||
            ((i.video === id ||
              i.lessons.some((l) => l.video === id || l.file === id)) &&
              allowed(q, i)),
        )),
    "Haipatikani",
    404,
  );
  if (m.type === "application/pdf") r.attachment("somo.pdf");
  r.type(m.type).sendFile(id, { root: dir + "/files" });
});
app.use("/api/admin", (q, r, next) => {
  check(q.admin, "Ingia tena", 401);
  next();
});
app.get("/api/admin/data", (q, r) =>
  r.json({
    cfg: settings(),
    items: items(),
    slots: slots(),
    orders: many(
      "SELECT * FROM orders WHERE mode=? ORDER BY created DESC",
      mode,
    ).map((o) => ({ ...o, detail: JSON.parse(o.detail), visitor: undefined })),
    media: many("SELECT * FROM media ORDER BY created DESC"),
    notices: many(
      "SELECT id,state,channel,booking FROM notices ORDER BY rowid DESC LIMIT 250",
    ),
    sms: !!(env.SMS_KEY && env.SMS_SENDER && env.ADMIN_PHONE),
    email: !!env.SMTP_URL,
  }),
);
function asset(id, type) {
  if (!id) return "";
  if (type === "image" && ["article", "course", "book"].includes(id)) return id;
  check(
    one("SELECT type FROM media WHERE id=?", id)?.type.startsWith(type),
    "Faili si sahihi",
  );
  return id;
}
const key = (id) => {
  check(/^[a-zA-Z0-9_-]{1,60}$/.test(str(id)));
  return id;
};
app.post("/api/admin/settings", (q, r) => {
  const { name, role, button, avatar, prices, menu } = q.body;
  const ids = new Set();
  function entry(m) {
    const id = key(m.id);
    check(!ids.has(id));
    ids.add(id);
    return { id, name: str(m.name, 45), hidden: !!m.hidden };
  }
  const cfg = {
    name: str(name, 60),
    role: str(role, 60),
    button: str(button, 30),
    avatar: asset(avatar, "image"),
    prices: { 30: price(prices[30], 1), 60: price(prices[60], 1) },
    menu: menu.map((m) => ({ ...entry(m), topics: m.topics.map(entry) })),
  };
  check(
    cfg.menu.some((m) => !m.hidden && m.topics.some((t) => !t.hidden)),
    "Acha angalau kundi na mada moja.",
  );
  check(
    items().every((i) =>
      cfg.menu.some((m) => m.topics.some((t) => t.id === i.topic)),
    ),
    "Hamisha makala au kozi za mada hii kwanza.",
  );
  run("UPDATE settings SET value=?", JSON.stringify(cfg));
  r.json({});
});
app.post("/api/admin/item", (q, r) => {
  const b = q.body,
    id = b.id ? key(b.id) : uuid(),
    prev = getItem(id);
  check(!b.id || (prev && prev.kind === b.kind));
  check(
    ["course", "article"].includes(b.kind) &&
      settings().menu.some((m) => m.topics.some((t) => t.id === b.topic)),
    "Chagua mada",
  );
  const lessons =
    b.kind === "course"
      ? b.lessons.map((l) => ({
          id: key(l.id),
          title: str(l.title, 160),
          exercise: str(l.exercise || "", 10000, false),
          file: asset(l.file, "application/pdf"),
          video: asset(l.video, "video"),
        }))
      : [];
  check(
    !b.published || b.kind === "article" || lessons.length,
    "Ongeza somo kwanza",
  );
  const body = sanitize(str(b.body || "", 500000, false), {
    allowedTags: [
      "p",
      "br",
      "div",
      "ul",
      "li",
      "ol",
      "b",
      "strong",
      "em",
      "i",
      "h2",
      "h3",
      "blockquote",
      "a",
    ],
    allowedAttributes: { a: ["href"] },
    allowedSchemes: ["https", "http"],
    allowProtocolRelative: false,
  });
  check(
    !b.published ||
      b.kind === "course" ||
      body.replace(/<[^>]+>/g, "").trim() ||
      b.video,
    "Andika makala kwanza",
  );
  if (b.published && b.kind === "course" && b.video) {
    check(
      !lessons.some((l) => l.video === b.video) &&
        !items().some(
          (i) =>
            i.id !== id &&
            i.price &&
            ((i.kind === "article" && i.video === b.video) ||
              i.lessons.some((l) => l.video === b.video)),
        ),
      "Tumia video tofauti kwa utangulizi wa bure.",
    );
  }
  if (b.published && b.price) {
    const protectedVideos =
      b.kind === "article" ? [b.video] : lessons.map((l) => l.video);
    check(
      !items().some(
        (i) =>
          i.id !== id &&
          i.published &&
          ((i.video &&
            (i.kind === "course" || !i.price) &&
            protectedVideos.includes(i.video)) ||
            (!i.price &&
              i.lessons.some(
                (l) => l.video && protectedVideos.includes(l.video),
              ))),
      ),
      "Video hii ipo kwenye maudhui ya bure.",
    );
  }
  save({
    id,
    title: str(b.title, 220),
    intro: str(b.intro || "", 3000, false),
    topic: b.topic,
    price: price(b.price),
    cover: asset(b.cover, "image"),
    video: asset(b.video, "video"),
    body,
    lessons,
    kind: b.kind,
    published: !!b.published,
  });
  r.json({ id });
});
app.post("/api/admin/delete", (q, r) => {
  check(
    !one("SELECT 1 FROM orders WHERE item=? AND status!='failed'", q.body.id),
    "Ina manunuzi. Iweke kwenye rasimu badala yake.",
  );
  run("DELETE FROM items WHERE id=?", q.body.id);
  r.json({});
});
const upload = multer({
  dest: dir + "/files",
  limits: { fileSize: 500 * 1024 * 1024, files: 1 },
});
app.post("/api/admin/upload", upload.single("file"), (q, r) => {
  const f = q.file;
  check(f);
  try {
    const buf = Buffer.alloc(16),
      fd = fs.openSync(f.path, "r");
    fs.readSync(fd, buf);
    fs.closeSync(fd);
    const h = buf.toString("hex"),
      type = h.startsWith("ffd8ff")
        ? "image/jpeg"
        : h.startsWith("89504e470d0a1a0a")
          ? "image/png"
          : buf.toString("ascii", 4, 8) === "ftyp"
            ? "video/mp4"
            : h.startsWith("255044462d")
              ? "application/pdf"
              : "";
    check(type, "Chagua JPG, PNG, PDF au MP4.");
    run(
      "INSERT INTO media VALUES(?,?,?,?)",
      f.filename,
      f.originalname,
      type,
      Date.now(),
    );
    r.json({ id: f.filename, type, name: f.originalname });
  } catch (e) {
    fs.unlinkSync(f.path);
    throw e;
  }
});

app.post("/api/admin/slot", (q, r) => {
  const { start, duration, meet } = q.body;
  check(
    /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(start) &&
      future({ start }) &&
      [30, 60].includes(duration),
    "Weka muda wa baadaye",
  );
  check(
    /^https:\/\/meet\.google\.com\/[a-z0-9-]+$/i.test(meet),
    "Weka kiungo cha Google Meet",
  );
  const ms = (s) => Date.parse(s + ":00+03:00");
  check(
    !slots().some(
      (s) =>
        ms(s.start) < ms(start) + duration * 60000 &&
        ms(start) < ms(s.start) + s.duration * 60000,
    ),
    "Muda unaingiliana na miadi mingine",
  );
  run("INSERT INTO slots VALUES(?,?,?,?)", uuid(), start, duration, meet);
  r.json({});
});
app.post("/api/admin/booking", (q, r) => {
  const { action, id, target } = q.body;
  const s = slots().find((s) => s.id === id);
  check(s);
  if (action === "delete") {
    check(!s.status);
    run("DELETE FROM slots WHERE id=?", id);
  } else
    transaction(() => {
      const o = one(
        "SELECT * FROM orders WHERE id=? AND status='paid' AND mode=?",
        s.booking || "",
        mode,
      );
      check(o);
      if (action === "move") {
        const t = slots().find(
          (t) =>
            t.id === target &&
            !t.status &&
            t.duration === s.duration &&
            future(t),
        );
        check(t, "Muda haupatikani");
        run("UPDATE orders SET item=? WHERE id=?", target, o.id);
        o.item = target;
      }
      notify(
        o,
        action === "move" ? "Miadi imebadilishwa" : "Kumbusho la miadi",
      );
    });
  r.json({});
});
app.post("/api/admin/retry", (q, r) => {
  run(
    "UPDATE notices SET state='waiting',next=?,attempts=0 WHERE id=? AND state='failed'",
    Date.now(),
    q.body.id,
  );
  r.json({});
});
const orderById = (id) =>
  one("SELECT * FROM orders WHERE id=? AND mode=?", id, mode);
app.post("/api/order", limit(12, 5), async (q, r) => {
  check(mode !== "disabled", "Huduma ya malipo haijaunganishwa.", 503);
  const b = q.body,
    item = key(b.item),
    phone = str(b.phone, 25)
      .replace(/[\s+-]/g, "")
      .replace(/^0/, "255")
      .replace(/^([67]\d{8})$/, "255$1");
  check(/^255[67]\d{8}$/.test(phone), "Weka namba sahihi ya simu");
  check(
    ["M-Pesa", "Airtel Money", "Mixx by Yas", "HaloPesa"].includes(b.network),
  );
  const id = uuid(),
    detail = {};
  let amount, kind, title;
  if (b.kind === "session") {
    const s = slots().find((s) => s.id === item && !s.status && future(s));
    check(s, "Muda huu haupatikani tena", 409);
    kind = "session";
    amount = settings().prices[s.duration];
    title = "Ushauri wa dakika " + s.duration;
    detail.name = str(b.name, 80);
    detail.email = str(b.email, 180);
    detail.question = str(b.question, 1000);
    check(
      /^[^@\s,;<>]+@[^@\s,;<>]+\.[a-z]+$/i.test(detail.email),
      "Weka barua pepe sahihi",
    );
  } else {
    const i = getItem(item);
    check(
      i?.published && i.price && !owns(q, item),
      "Angalia makala au kozi yako",
    );
    ({ amount, kind, title } = {
      amount: i.price,
      kind: i.kind,
      title: i.title,
    });
  }
  check(amount === b.amount, "Bei imebadilika. Fungua tena ukurasa.");
  const old = one(
    "SELECT id FROM orders WHERE visitor=? AND item=? AND status='pending' AND mode=?",
    q.visitor,
    item,
    mode,
  );
  if (old) return r.json(old);
  run(
    "INSERT INTO orders VALUES(?,?,?,?,?,?,?,?,?,'pending',?,NULL,?)",
    id,
    q.visitor,
    kind,
    item,
    title,
    amount,
    phone,
    b.network,
    JSON.stringify(detail),
    Date.now(),
    mode,
  );
  if (mode === "zenopay")
    await initiate(orderById(id)).catch(() =>
      console.warn("Check payment request", id),
    );
  r.json({ id });
});
app.post("/api/webhook", limit(120), async (q, r) => {
  check(
    mode === "zenopay" && equal(q.get("x-api-key") || "", env.ZENO_API_KEY),
    "Denied",
    403,
  );
  await reconcile(orderById(key(q.body.order_id)));
  r.json({ ok: true });
});
function mine(q) {
  const o = orderById(q.params.id);
  check(o && o.visitor === q.visitor, "Haipatikani", 404);
  return o;
}
app.post("/api/demo/:id", (q, r) => {
  check(mode === "demo", "Haipatikani", 404);
  settle(mine(q).id);
  r.json({});
});
app.get("/api/order/:id", limit(60), async (q, r) => {
  const o = mine(q);
  if (o.status === "pending") await reconcile(o).catch(() => {});
  const { status, id, kind, item, title, amount, paid, network, phone } =
    mine(q);
  const slot =
    kind === "session" && status === "paid"
      ? one("SELECT * FROM slots WHERE id=?", item)
      : null;
  r.json({
    status,
    id,
    kind,
    item,
    title,
    amount,
    paid,
    network,
    phone: phone.slice(-3),
    slot,
  });
});
app.use("/api", (q, r) => r.status(404).json({ error: "Haipatikani" }));
app.get("/{*path}", (q, r) => r.sendFile(resolve("public/index.html")));
app.use((e, q, r, next) => {
  if (r.headersSent) return next(e);
  if (!e.known) console.error(e.code || e.name);
  r.status(e.status || 400).json({
    error: e.known
      ? e.message
      : "Ombi halijakamilika. Hakiki taarifa na ujaribu tena.",
  });
});
setInterval(() => processQueue().catch(console.error), 5000).unref();
setInterval(() => {
  if (mode === "demo")
    run(
      "UPDATE orders SET status='failed' WHERE mode='demo' AND status='pending' AND created<?",
      Date.now() - 900000,
    );
  if (mode === "zenopay")
    for (const o of many(
      "SELECT * FROM orders WHERE status='pending' AND mode='zenopay' ORDER BY random() LIMIT 15",
    ))
      reconcile(o).catch(() => {});
}, 30000).unref();
app.listen(port, env.HOST || "127.0.0.1", () =>
  console.log("Dr Swabur", origin, mode),
);
