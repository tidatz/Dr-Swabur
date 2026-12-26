import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
const dir = fs.mkdtempSync(resolve(".test-")),
  url = "http://127.0.0.1:3997",
  password = randomUUID();
let server;
const admin = {},
  reader = {},
  other = {};
async function request(path, body, client = admin, code = 200) {
  const multi = body instanceof FormData;
  const r = await fetch(url + "/api/" + path, {
    headers: {
      origin: url,
      cookie: Object.entries(client)
        .map(([k, v]) => k + "=" + v)
        .join("; "),
      "x-app": "swabur",
      ...(multi ? {} : { "content-type": "application/json" }),
    },
    method: body ? "POST" : "GET",
    body: multi ? body : JSON.stringify(body),
  });
  for (const c of r.headers.getSetCookie()) {
    const [k, v] = c.split(";")[0].split("=");
    client[k] = v;
  }
  const d = r.headers.get("content-type").includes("json")
    ? await r.json()
    : await r.text();
  assert.equal(r.status, code, path + JSON.stringify(d).slice(0, 120));
  return d;
}
before(async () => {
  server = spawn(process.execPath, ["server.js"], {
    env: {
      ...process.env,
      NODE_ENV: "test",
      ADMIN_PASSWORD: password,
      DATA_DIR: dir,
      PORT: "3997",
      HOST: "127.0.0.1",
      PUBLIC_URL: url,
      PAYMENT_MODE: "demo",
      ADMIN_PHONE: "255700000000",
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await once(server.stdout, "data");
  await request("login", { password });
});
after(async () => {
  server.kill();
  await once(server, "exit");
  fs.rmSync(dir, { recursive: true, force: true });
});
const base = {
  phone: "0712345678",
  network: "M-Pesa",
  item: "bei",
  amount: 500,
};
test("Admin, menu editing, sanitization and public listing", async () => {
  await request("admin/data", undefined, reader, 401);
  const { cfg } = await request("admin/data");
  cfg.menu[0].name = "Biashara mpya";
  cfg.menu[0].topics.push({ id: "test", name: "Test" });
  await request("admin/settings", cfg);
  assert.equal(
    (await request("home", undefined, other)).cfg.menu[0].name,
    "Biashara mpya",
  );
  const { id } = await request("admin/item", {
    topic: "test",
    title: "Mfano",
    kind: "article",
    body: "<script>alert(1)</script><b>OK</b>",
    price: 0,
    published: true,
  });
  assert.equal(
    (await request("read/" + id, undefined, reader)).body,
    "<b>OK</b>",
  );
  cfg.menu[0].topics.pop();
  await request("admin/settings", cfg, admin, 400);
  await request("admin/delete", { id });
});
test("Paid article isolation, amount validation, idempotency and fake webhook rejection", async () => {
  const read = () => request("read/bei", undefined, reader);
  assert.equal((await read()).body, "");
  await request("order", { ...base, amount: 1 }, reader, 400);
  const { id } = await request("order", base, reader);
  await request(
    "webhook",
    { order_id: id, payment_status: "COMPLETED" },
    other,
    403,
  );
  await request("demo/" + id, {}, other, 404);
  assert.equal((await read()).body, "");
  for (let j = 0; j < 2; j++) await request("demo/" + id, {}, reader);
  assert.match((await read()).body, /bajeti/);
  assert.equal((await request("read/bei", undefined, other)).body, "");
  await request("order/" + id, undefined, other, 404);
});
test("Media permissions for course attachments", async () => {
  const f = new FormData();
  f.append("file", new Blob(["%PDF-test"]), "test.pdf");
  const m = await request("admin/upload", f);
  const c = await request("read/tovuti");
  c.lessons[0].file = m.id;
  await request("admin/item", c);
  await request("media/" + m.id, undefined, reader, 404);
  const { id } = await request(
    "order",
    { ...base, item: c.id, amount: c.price },
    reader,
  );
  await request("demo/" + id, {}, reader);
  assert.equal(await request("media/" + m.id, undefined, reader), "%PDF-test");
  await request("media/" + m.id, undefined, other, 404);
});
test("Only one buyer can reserve a time, notifications enqueued once, moved appointment visible to buyer", async () => {
  const slot = {
    start: "2035-02-01T10:00",
    duration: 30,
    meet: "https://meet.google.com/abc-defg-hij",
  };
  await request("admin/slot", slot);
  await request(
    "admin/slot",
    { ...slot, start: "2035-02-01T10:15" },
    admin,
    400,
  );
  const home = await request("home", undefined, reader);
  assert.equal(home.slots[0].meet, undefined);
  const item = home.slots[0].id,
    b = {
      ...base,
      item,
      amount: 50000,
      kind: "session",
      name: "Mteja",
      question: "Ushauri",
      email: "user@example.com",
    };
  const { id } = await request("order", b, reader);
  await request("order", b, other, 409);
  assert.equal((await request("order/" + id, undefined, reader)).slot, null);
  await request("demo/" + id, {}, reader);
  await request("demo/" + id, {}, reader);
  const d = await request("admin/data");
  assert.equal(d.notices.length, 3);
  assert.ok(d.notices.every((n) => n.state === "demo"));
  await request("admin/slot", { ...slot, start: "2035-02-01T12:00" });
  const target = (await request("home", undefined, reader)).slots[0].id;
  await request("admin/booking", { action: "move", id: item, target });
  assert.equal(
    (await request("order/" + id, undefined, reader)).slot.id,
    target,
  );
});
