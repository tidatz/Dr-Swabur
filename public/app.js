import {
  $,
  api,
  act,
  root,
  onActions,
  brand,
  cash,
  day,
  slotText,
  icon,
  icons,
  photo,
  player,
  esc,
  toast,
  download,
  form,
  file,
} from "./ui.js";
const [route, id] = location.pathname.slice(1).split("/");
const data = await api("home"),
  { cfg, items, slots, mode } = data;
const topic = (i) =>
  cfg.menu.flatMap((m) => m.topics).find((t) => t.id === i.topic)?.name || "";
const saved = () => JSON.parse(localStorage.saved || "[]");
function show(page) {
  root.innerHTML = `<div class="reader"><header class="between">${brand(cfg)}<a class="primary bookbtn" href="/book">${esc(cfg.button)}</a></header>${page}</div>`;
  icons();
}
function home() {
  let menu = cfg.menu.find((m) => m.id === id),
    filter = "",
    query = "",
    mine = false;
  show(
    `<div class="search row">${icon("search")}<input type="search" placeholder="Tafuta makala" aria-label="Tafuta makala"></div><div id="tabs"></div><div id="feed"></div>`,
  );
  function list() {
    $("#tabs").innerHTML =
      `<nav class="tabs">${[{ id: "", name: "Zote" }, ...cfg.menu].map((m) => act(esc(m.name), "category:" + m.id, (menu?.id || "") === m.id && !mine ? "active" : "")).join("")}${act(icon("bookmark"), "mine", mine ? "active" : "")}</nav>${menu ? `<nav class="chips">${[{ id: "", name: "Zote" }, ...menu.topics].map((t) => act(esc(t.name), "topic:" + t.id, filter === t.id ? "selected" : "")).join("")}</nav>` : ""}`;
    const results = items.filter(
      (i) =>
        (mine ? i.owned || saved().includes(i.id) : topic(i)) &&
        (!menu || menu.topics.some((t) => t.id === i.topic)) &&
        (!filter || i.topic === filter) &&
        [i.title, i.intro, topic(i)].join(" ").toLowerCase().includes(query),
    );
    $("#feed").innerHTML =
      (mine ? "<h2>Nilizohifadhi na kununua</h2>" : "") +
      results
        .map(
          (i) =>
            `<a class="entry" href="/read/${i.id}">${menu || mine ? `<small><strong>${esc(topic(i)).toUpperCase()}</strong> · ${i.kind === "course" ? "Kozi · " : ""}${i.owned ? "Imelipiwa" : i.price ? cash(i.price) : "Bure"}</small>` : ""}<h3>${esc(i.title)}</h3><div>${esc(i.intro)}</div></a>`,
        )
        .join("") +
      (!results.length ? "<p>Hakuna makala hapa kwa sasa.</p>" : "");
    icons();
    $("#tabs .active")?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }
  $("input").oninput = (e) => {
    query = e.target.value.toLowerCase().trim();
    list();
  };
  onActions(root, (a, b) => {
    if (a === "topic") filter = b;
    else {
      mine = a === "mine";
      menu = cfg.menu.find((m) => m.id === b);
      filter = "";
      history.replaceState({}, "", menu ? "/category/" + menu.id : "/");
    }
    list();
  });
  list();
}
const pay = (item, kind, amount, title, extra = {}) => {
  sessionStorage.basket = JSON.stringify({
    item,
    kind,
    amount,
    title,
    ...extra,
  });
  location.assign("/pay");
};
async function read() {
  const i = await api("read/" + id),
    course = i.kind === "course",
    key = "lesson-" + i.id;
  const progress = () => JSON.parse(localStorage.getItem(key) || "[]");
  const lessons = i.lessons;
  function lesson(n) {
    const l = lessons[n];
    show(
      `<a href="/read/${id}">‹ Kozi zangu</a><p><strong>Somo la ${n + 1} kati ya ${lessons.length}</strong></p><h1>${esc(l.title)}</h1>${player(l.video) || photo(i.cover)}<nav class="tabs">${["Maelezo", "Masomo", "Faili"].map((v, j) => act(v, "tab:" + j, j ? "" : "active")).join("")}</nav><section id="part"></section>${act(n === lessons.length - 1 ? "Kamilisha somo" : "Somo linalofuata", "next", "primary wide")}`,
    );
    const notes = "notes-" + l.id;
    function tab(j) {
      document
        .querySelectorAll(".tabs button")
        .forEach((a, k) => a.classList.toggle("active", k === j));
      const link = l.file
        ? `<a class="hint row" href="${file(l.file)}">${icon("file-down")} Pakua PDF</a>`
        : "";
      $("#part").innerHTML =
        j === 1
          ? outline()
          : j === 2
            ? link || "Hakuna faili."
            : `<h2>Zoezi lako</h2><p class="lines">${esc(l.exercise)}</p><textarea id="answer" placeholder="Andika hapa. Jibu linabaki kwenye kifaa hiki.">${esc(localStorage[notes])}</textarea>${link}`;
      if ($("#answer"))
        $("#answer").oninput = (e) =>
          localStorage.setItem(notes, e.target.value);
      icons();
    }
    tab(0);
    onActions(root, (a, b) => {
      if (a === "tab") tab(+b);
      if (a === "lesson") lesson(+b);
      if (a === "next") {
        localStorage.setItem(
          key,
          JSON.stringify([...new Set([...progress(), l.id])]),
        );
        if (lessons[n + 1]) lesson(n + 1);
        else location.reload();
      }
    });
    scrollTo(0, 0);
  }
  function outline() {
    return lessons
      .map((l, n) =>
        act(
          `<span class="avatar">${n + 1}</span>${esc(l.title)}${progress().includes(l.id) ? " ✓" : ""}`,
          "lesson:" + n,
          "choice row",
        ),
      )
      .join("");
  }
  const completed = lessons.filter((l) => progress().includes(l.id)).length;
  const locked = `<div class="hint"><h3>${icon("lock-keyhole")} ${course ? "Masomo " + lessons.length : "Soma makala kamili"}</h3>${act((course ? "Nunua kozi · " : "Fungua kwa ") + cash(i.price), "pay", "primary wide")}<center>Malipo ya mara moja</center></div>`;
  show(`<small class="eyebrow">${esc(topic(i))} &nbsp; / &nbsp; ${course ? "Kozi" : !i.price ? "Bure" : i.open ? "Umefungua makala" : cash(i.price)}</small><h1>${esc(i.title)}</h1>
 <p>${esc(cfg.name)}</p>${photo(i.cover)}<p class="lines">${esc(i.intro)}</p>${player(i.video)}
 ${course && i.open ? `<progress value="${completed}" max="${lessons.length}"></progress><p>Umekamilisha masomo ${completed} kati ya ${lessons.length}</p>${outline()}${act("Endelea kujifunza", "start", "primary wide")}` : `<article>${i.body}</article>${!i.open ? locked : ""}`}
 ${act(icon("bookmark") + (saved().includes(id) ? " Imehifadhiwa" : " Hifadhi makala"), "save", "link")}`);
  onActions(root, (a, b) => {
    if (a === "pay") pay(id, i.kind, i.price, i.title);
    if (a === "start")
      lesson(
        Math.max(
          0,
          lessons.findIndex((l) => !progress().includes(l.id)),
        ),
      );
    if (a === "lesson") lesson(+b);
    if (a === "save") {
      localStorage.saved = JSON.stringify(
        saved().includes(id)
          ? saved().filter((x) => x !== id)
          : [...saved(), id],
      );
      location.reload();
    }
  });
}
function book() {
  let duration = slots[0]?.duration || 30,
    date = "",
    slot;
  function schedule() {
    const available = slots.filter((s) => s.duration === duration),
      dates = [...new Set(available.map((s) => s.start.slice(0, 10)))];
    date = dates.includes(date) ? date : dates[0];
    const times = available.filter((s) => s.start.startsWith(date));
    slot = times.includes(slot) ? slot : times[0];
    show(`<small class="eyebrow">1 &nbsp; Ushauri binafsi &nbsp; / &nbsp; 2 &nbsp; Taarifa zako &nbsp; / &nbsp; 3 &nbsp; Uthibitisho</small><h1>Ushauri binafsi</h1><p>Jadili changamoto yako moja kwa moja na ${esc(cfg.name)}.</p><h3>Chagua muda wa ushauri</h3>${[30, 60].map((d) => act(`<b>Dakika ${d}</b><b>${cash(cfg.prices[d])}</b>`, "duration:" + d, "choice between " + (duration === d ? "selected" : ""))).join("")}
 <h3>Chagua tarehe</h3><nav class="chips">${dates.map((d) => act(day(d), "day:" + d, date === d ? "primary" : "")).join("")}</nav>
 ${slot ? `<h3>Saa za Afrika Mashariki</h3><nav class="chips">${times.map((s) => act(s.start.slice(11), "time:" + s.id, slot.id === s.id ? "primary" : "")).join("")}</nav>${act("Endelea", "details", "primary wide")}` : "<p>Hakuna muda wazi kwa sasa. Jaribu muda mwingine.</p>"}`);
  }
  function details() {
    show(
      `<h1>Taarifa zako</h1><div class="hint">${slotText(slot)}<br>Google Meet</div><form><label>Jina lako<input required name="name" maxlength="80"></label><label>Barua pepe<input required type="email" name="email"></label><label>Namba ya simu<input required name="phone" type="tel" placeholder="+255 7XX XXX XXX"></label><label>Ungependa kujadili nini?<textarea required maxlength="1000" name="question"></textarea></label><h3>Jumla · ${cash(cfg.prices[duration])}</h3><button class="primary wide">Endelea kulipa</button></form>${act("Badili muda", "back", "link")}`,
    );
    $("form").onsubmit = (e) => {
      e.preventDefault();
      pay(
        slot.id,
        "session",
        cfg.prices[duration],
        "Ushauri wa dakika " + duration,
        form(e.target),
      );
    };
  }
  onActions(root, (a, b) => {
    if (a === "duration") duration = +b;
    if (a === "day") date = b;
    if (a === "time") slot = slots.find((s) => s.id === b);
    if (a === "details") details();
    else schedule();
  });
  schedule();
}
function checkout() {
  const b = JSON.parse(sessionStorage.basket || "null");
  if (!b) return location.replace("/");
  show(
    `<strong>MALIPO</strong><h1>Malipo</h1><div class="hint between"><b>${esc(b.title)}</b><strong>${cash(b.amount)}</strong></div><form><h3>Chagua mtandao</h3>${["M-Pesa", "Airtel Money", "Mixx by Yas", "HaloPesa"].map((n, j) => `<label class="choice row"><input type="radio" name="network" value="${n}" ${j ? "" : "checked"}>${n}</label>`).join("")}<label>Namba ya simu<input name="phone" type="tel" required value="${esc(b.phone)}" placeholder="+255 7XX XXX XXX"></label>${mode === "demo" ? "<p>Majaribio pekee · Hakuna fedha zitakazokatwa.</p>" : ""}<button class="primary wide">Lipa ${cash(b.amount)}</button></form><center>Malipo ya mara moja</center>`,
  );
  $("form").onsubmit = async (e) => {
    e.preventDefault();
    const btn = $("form button");
    btn.disabled = true;
    try {
      const o = await api("order", { ...b, ...form(e.target) });
      sessionStorage.removeItem("basket");
      location.replace("/order/" + o.id);
    } finally {
      btn.disabled = false;
    }
  };
}
async function receipt() {
  const o = await api("order/" + id),
    s = o.slot;
  if (o.status === "pending") {
    show(
      `<center class="result">${icon("smartphone")}<h1>Thibitisha kwenye simu</h1><p>${cash(o.amount)} · +255 *** *** ${o.phone}</p><div class="hint">Weka PIN kwenye simu yako pekee.</div>${mode === "demo" ? act("Thibitisha majaribio", "demo", "primary wide") : "Tunasubiri uthibitisho…"}<p>Hifadhi kiungo hiki ili kurudi kwenye malipo.</p></center>`,
    );
    onActions(root, async () => {
      await api("demo/" + id, {});
      location.reload();
    });
    if (mode !== "demo") setTimeout(receipt, 5500);
    return;
  }
  if (o.status !== "paid")
    return show('<h1>Malipo hayakukamilika</h1><a href="/">Rudi mwanzo</a>');
  show(
    `<center class="result">${icon("circle-check")}<h1>${s ? "Miadi imethibitishwa" : "Malipo yamekamilika"}</h1></center><h3>${esc(o.title)}</h3><p>${esc(o.network)} · ${cash(o.amount)}</p>${s ? `<div class="hint">${slotText(s)}<br><a href="${s.meet}">Google Meet</a></div>${act("Ongeza kwenye kalenda", "calendar", "primary wide")}` : `<a class="primary wide" href="/read/${o.item}">${o.kind === "course" ? "Anza kozi" : "Soma makala"}</a>`}${act("Pakua risiti", "receipt", "link")}`,
  );
  onActions(root, (a) => {
    if (a === "receipt")
      return download(
        "risiti.txt",
        [
          cfg.name,
          mode === "demo" ? "MAJARIBIO" : "Risiti",
          id,
          o.title,
          new Date(o.paid).toISOString(),
          o.network,
          cash(o.amount),
        ].join("\n"),
      );
    const stamp = (d = 0) =>
      new Date(Date.parse(s.start + ":00+03:00") + d * 60000)
        .toISOString()
        .replace(/[-:]/g, "")
        .replace(".000", "");
    download(
      "miadi.ics",
      [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Dr Swabur//SW",
        "BEGIN:VEVENT",
        "UID:" + id,
        "DTSTAMP:" + stamp(),
        "DTSTART:" + stamp(),
        "DTEND:" + stamp(s.duration),
        "SUMMARY:Ushauri",
        "LOCATION:" + s.meet,
        "END:VEVENT",
        "END:VCALENDAR",
        "",
      ].join("\r\n"),
      "text/calendar",
    );
  });
}
if (route === "admin") import("./admin.js").then((m) => m.start(data));
else (({ read, book, pay: checkout, order: receipt })[route] || home)();
