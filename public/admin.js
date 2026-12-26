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
  time,
  icon,
  icons,
  photo,
  player,
  esc,
  toast,
  download,
  form,
  file,
  popup,
  dialog,
  opt,
} from "./ui.js";
let db,
  cfg,
  page,
  tab,
  edit,
  mode,
  month,
  selected,
  dayFilter,
  picked,
  folder = "",
  find = "",
  priceTab = "article",
  priceId = "",
  channel = "";
const pages = [
  ["home", "Muhtasari", "house"],
  ["articles", "Makala", "file-text"],
  ["media", "Picha na video", "image"],
  ["courses", "Kozi", "graduation-cap"],
  ["pricing", "Bei", "tag"],
  ["income", "Mapato", "chart-column"],
  ["meet", "Miadi", "calendar"],
  ["settings", "Mipangilio", "settings"],
];
const dateKey = (n) => new Date(n + 10800000).toISOString().slice(0, 10);
month = dateKey(Date.now()).slice(0, 7);
const send = (p, b) => api("admin/" + p, b);
const btn = (label, a, style = "outline") => act(label, a, style);
const head = (title, buttons = "") =>
  `<header class="between"><h1>${title}</h1><div class="row wrap">${buttons}</div></header>`;
const card = (label, value) =>
  `<section><b>${label}</b><h2>${value}</h2></section>`;
const table = (labels, rows) =>
  `<div class="scroll"><table><thead><tr>${labels.map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((v) => `<td>${v}</td>`).join("")}</tr>`).join("")}</tbody></table>${!rows.length ? "<p>Hakuna taarifa bado.</p>" : ""}</div>`;
const names = { article: "Makala", course: "Kozi", session: "Miadi" };
const paid = () =>
  db.orders
    .filter((o) => o.status === "paid" && dateKey(o.paid).startsWith(month))
    .sort((a, b) => b.paid - a.paid);
const total = (arr) => arr.reduce((sum, o) => sum + o.amount, 0);
const order = (s) => db.orders.find((o) => o.id === s.booking);
const booked = () => db.slots.filter((s) => order(s)?.status === "paid");
const item = (id) => db.items.find((i) => i.id === id);
const topics = (active) =>
  cfg.menu
    .map(
      (m) =>
        `<optgroup label="${esc(m.name)}">${m.topics.map((t) => opt(t.id, t.name, active)).join("")}</optgroup>`,
    )
    .join("");
const refresh = async () => {
  db = await send("data");
  cfg = db.cfg;
};
export async function start(data) {
  mode = data.mode;
  if (!data.admin) {
    root.innerHTML = `<form class="login">${brand(data.cfg)}<h2>Ingia kwenye dashibodi</h2><label>Nenosiri<input type="password" autocomplete="current-password" name="password" required></label><button class="primary wide">Ingia</button></form>`;
    $("form").onsubmit = async (e) => {
      e.preventDefault();
      await api("login", form(e.target));
      location.reload();
    };
    return;
  }
  await refresh();
  onActions(root, handle);
  root.onchange = change;
  window.onhashchange = async () => {
    await refresh();
    draw();
  };
  draw();
}
function nav(key) {
  if (location.hash === "#" + key) draw();
  else location.hash = key;
}
function draw() {
  const [p, id] = location.hash.slice(1).split("/");
  page = pages.some((x) => x[0] === p) ? p : "home";
  edit = null;
  root.innerHTML = `<div class="dash"><aside>${brand(cfg)}<nav>${pages.map(([k, v, i]) => `<a class="row ${page === k ? "selected" : ""}" href="#${k}">${icon(i)}${v}</a>`).join("")}<a class="row" href="/" target="_blank">${icon("external-link")}Tazama tovuti</a>${act(icon("log-out") + " Ondoka", "logout", "row")}</nav></aside><div class="work" id="work"></div></div>`;
  if (["articles", "courses"].includes(page) && id) editor(id);
  else render();
  scrollTo(0, 0);
}
function render() {
  $("#work").innerHTML = {
    home: summary,
    articles: library,
    courses: library,
    media,
    meet,
    settings,
    income: summary,
    pricing,
  }[page]();
  icons();
}
const monthPicker = () =>
  `<input aria-label="Mwezi" type="month" id="month" value="${month}">`;
function summary() {
  const all = paid(),
    sum = total(all),
    groups = Object.entries(names).map(([k, name]) => {
      const list = all.filter((o) => o.kind === k);
      return [name, list.length, total(list)];
    });
  if (page === "income") {
    const rows = all.filter((o) => !channel || o.kind === channel);
    const a = sum ? (groups[0][2] / sum) * 100 : 0,
      b = sum ? a + (groups[1][2] / sum) * 100 : 0;
    return (
      head("Mapato", monthPicker() + btn("Pakua CSV", "csv", "primary")) +
      `<section><b>Mapato ghafi</b><h1>${cash(sum)}</h1><div class="grid two"><div class="donut" style="background:conic-gradient(#1654ff ${a}%,#45b4ff ${a}% ${b}%,#9aaeff ${b}%)"><b>${cash(sum)}</b></div>${table(
        ["Chanzo", "Idadi", "Mapato"],
        groups.map(([n, c, t], j) => [
          `<i class="legend l${j}"></i>${n}`,
          c,
          cash(t),
        ]),
      )}</div></section><section><div class="between"><h2>Miamala ya karibuni</h2><select id="channel">${
        opt("", "Zote", channel) +
        Object.keys(names)
          .map((k) => opt(k, names[k], channel))
          .join("")
      }</select></div>${table(
        ["Tarehe", "Huduma", "Njia", "Kiasi", "Hali"],
        rows.map((o) => [
          dateKey(o.paid),
          esc(o.title),
          o.network,
          cash(o.amount),
          '<span class="success">Imelipwa</span>',
        ]),
      )}</section>`
    );
  }

  const next = booked()
    .filter((s) => Date.parse(s.start + ":00+03:00") >= Date.now())
    .slice(0, 6);
  return (
    head(
      "Karibu, " + esc(cfg.name),
      monthPicker() + btn("+ Unda maudhui", "new", "primary"),
    ) +
    `<div class="grid three">${card("Mapato ghafi", cash(sum))}${card("Makala zilizouzwa", groups[0][1])}${card("Kozi zilizouzwa", groups[1][1])}</div><div class="grid split"><section><h2>Mapato kwa chanzo</h2>${groups
      .sort((a, b) => b[2] - a[2])
      .map(
        ([n, c, t], j) =>
          `<div class="bar"><b>${n}</b> ${cash(t)}<span class="l${j}" style="width:${(100 * t) / (groups[0][2] || 1)}%"></span></div>`,
      )
      .join("")}</section><section><h2>Njia za haraka</h2>${[
      ["articles/new", "Andika makala", "file-pen"],
      ["media", "Pakia video", "video"],
      ["courses/new", "Tengeneza kozi", "graduation-cap"],
    ]
      .map(
        ([a, b, i]) =>
          `<a class="choice row" href="#${a}">${icon(i)}${b}${icon("chevron-right")}</a>`,
      )
      .join(
        "",
      )}</section></div><section><div class="between"><h2>Miadi ijayo</h2><a href="#meet">Ona yote</a></div>${table(
      ["Jina", "Mada", "Muda"],
      next.map((s) => [
        esc(order(s).detail.name),
        esc(order(s).detail.question.slice(0, 55)),
        slotText(s),
      ]),
    )}</section>`
  );
}
function library() {
  const course = page === "courses";
  return (
    head(
      course ? "Kozi" : "Makala",
      btn(course ? "+ Tengeneza kozi" : "+ Andika makala", "new", "primary"),
    ) +
    `<section>${table(
      ["Jina", "Bei", "Hali", ""],
      db.items
        .filter((i) => i.kind === (course ? "course" : "article"))
        .map((i) => [
          `<a href="#${page}/${i.id}">${esc(i.title)}</a>`,
          i.price ? cash(i.price) : "Bure",
          i.published ? "Imechapishwa" : "Rasimu",
          `<div class="row"><a title="Hakiki" target="_blank" href="/read/${i.id}">${icon("eye")}</a><a href="#${page}/${i.id}">${icon("pencil")}</a>${act(icon("trash-2"), "delete:" + i.id)}</div>`,
        ]),
    )}</section>`
  );
}
const lesson = () => ({
  id: crypto.randomUUID(),
  title: "Somo jipya",
  exercise: "",
  video: "",
  file: "",
});
function editor(id) {
  const course = page === "courses";
  edit =
    id === "new"
      ? {
          kind: course ? "course" : "article",
          title: "",
          price: 0,
          body: "",
          intro: "",
          lessons: course ? [lesson()] : [],
          cover: !course && picked?.type.startsWith("image") ? picked.id : "",
          video: !course && picked?.type.startsWith("video") ? picked.id : "",
        }
      : structuredClone(item(id));
  if (!edit) return nav(page);
  tab = 0;
  editView();
}
function editView() {
  const c = edit.kind === "course",
    l = edit.lessons[tab];
  const title = `<input id="title" placeholder="Kichwa cha ${c ? "kozi" : "makala"}" value="${esc(edit.title)}">`;
  const topic = `<label>Kundi na mada<select id="topic">${topics(edit.topic)}</select></label>`;
  const cost = `<label>Bei (TSh)<input type="number" id="cost" min="0" value="${edit.price}"></label>`;
  const intro = `<textarea id="intro" placeholder="Utangulizi wa bure">${esc(edit.intro)}</textarea>`;
  const tools = `<div class="row tools wrap">${[
    ["bold", "bold"],
    ["italic", "italic"],
    ["heading-2", "formatBlock"],
    ["list", "insertUnorderedList"],
    ["list-ordered", "insertOrderedList"],
    ["link", "createLink"],
    ["image", "img"],
    ["square-play", "vid"],
  ]
    .map(([i, k]) => act(icon(i), "tool:" + k))
    .join("")}</div>`;
  const rich = `<div id="body" contenteditable="true" role="textbox" aria-label="Maudhui">${edit.body}</div>`;
  const cover = photo(edit.cover) + (c ? player(edit.video) : "");
  const mediaActions =
    btn(icon("image") + " Ongeza picha", "pick:cover") +
    btn(icon("video") + " Ongeza video", "pick:video") +
    (edit.cover || edit.video
      ? act("Ondoa picha na video", "clear", "link")
      : "");
  $("#work").innerHTML =
    head(
      c ? "Tengeneza kozi" : "Andika makala",
      btn(edit.published ? "Rudisha rasimu" : "Hifadhi rasimu", "draft") +
        btn(icon("eye") + " Hakiki", "preview") +
        btn("Chapisha" + (c ? " kozi" : ""), "publish", "primary"),
    ) +
    (c
      ? `<section class="grid three"><label>Jina la kozi${title}</label>${topic}${cost}</section><div class="grid reverse"><section><h2>Mpangilio wa masomo</h2>${edit.lessons.map((v, j) => `<div class="row lesson ${tab === j ? "selected" : ""}">${act(j + 1 + ". " + esc(v.title), "lesson:" + j)}${act("↑", "up:" + j)}${act("↓", "down:" + j)}</div>`).join("")}${btn("+ Ongeza somo", "add", "outline wide")}</section><section><input class="large" id="lessonTitle" value="${esc(l.title)}">${player(l.video) || photo(edit.cover)}${btn(icon("upload") + " " + (l.video ? "Badili video" : "Pakia video"), "pick:lesson")}<label>Zoezi<textarea id="exercise">${esc(l.exercise)}</textarea></label>${btn(icon("paperclip") + " " + esc(db.media.find((m) => m.id === l.file)?.name || "Ambatisha PDF"), "pick:pdf")}<div class="between">${act("Ondoa somo", "removeLesson", "link")}${btn("Hifadhi somo", "save", "primary")}</div></section></div><section><h2>Utangulizi wa kozi · Bure</h2>${intro}${cover}<div class="row wrap">${mediaActions}</div>${tools}${rich}</section>`
      : `<div class="grid split"><section>${tools}<div class="title">${title}</div>${cover}${intro}<div class="lock" id="lock">${edit.price ? "🔒 Malipo yanaanzia hapa" : "Makala ya bure"}</div>${player(edit.video)}${rich}</section><section class="stack"><h2>Mipangilio ya makala</h2>${topic}<label class="row"><input name="type" type="radio" value="0" ${edit.price ? "" : "checked"}>Bure</label><label class="row"><input type="radio" name="type" value="500" ${edit.price ? "checked" : ""}>Ya kulipia</label>${cost}${mediaActions}</section></div>`);
  icons();
  $("#body").onpaste = (e) => {
    e.preventDefault();
    document.execCommand(
      "insertText",
      false,
      e.clipboardData.getData("text/plain"),
    );
  };
  $("#body").ondrop = (e) => e.preventDefault();
  document
    .querySelectorAll(".tools button")
    .forEach((b) => (b.onmousedown = (e) => e.preventDefault()));
}
function collect() {
  Object.assign(edit, {
    title: $("#title").value,
    intro: $("#intro").value,
    body: $("#body").innerHTML,
    topic: $("#topic").value,
    price: +$("#cost").value,
  });
  if (edit.kind === "course")
    Object.assign(edit.lessons[tab], {
      title: $("#lessonTitle").value,
      exercise: $("#exercise").value,
    });
}
async function persist(action) {
  collect();
  if (action === "preview") {
    popup(
      `<h1>${esc(edit.title)}</h1>${photo(edit.cover)}${player(edit.video)}<p>${esc(edit.intro)}</p>${edit.price ? `<div class="primary wide">Fungua kwa ${cash(edit.price)}</div>` : ""}<div id="preview"></div>`,
    );
    $("#preview").append($("#body").cloneNode(true));
    $("#preview div").contentEditable = false;
    return;
  }
  const { id } = await send("item", {
    ...edit,
    published: action === "publish" || (action === "save" && !!edit.published),
  });
  await refresh();
  toast("Imehifadhiwa");
  nav(action === "publish" ? page : page + "/" + id);
}
function picker(field) {
  const type = {
    cover: "image",
    video: "video",
    lesson: "video",
    pdf: "application",
    avatar: "image",
  }[field];
  const list = db.media.filter((m) => m.type.startsWith(type));
  popup(
    `<h2>Chagua faili</h2>${uploader()}<div class="grid two">${list.map((m) => act(thumb(m), "choose:" + m.id)).join("")}</div>`,
  );
  function choose(id) {
    dialog.close();
    if (field === "avatar") {
      cfg.avatar = id;
      render();
      return;
    }
    if (field === "lesson") edit.lessons[tab].video = id;
    else if (field === "pdf") edit.lessons[tab].file = id;
    else edit[field] = id;
    editView();
  }
  $("#upload").onchange = async (e) => {
    const m = await upload(e.target.files[0]);
    if (!m.type.startsWith(type)) throw Error("Aina ya faili si sahihi");
    choose(m.id);
  };
  onActions(dialog, (_, id) => choose(id));
}
function uploader() {
  return `<label class="drop">${icon("cloud-upload")}Buruta faili hapa<input id="upload" type="file" accept="image/jpeg,image/png,video/mp4,application/pdf"><small>JPG, PNG, MP4, PDF · 500 MB</small></label><progress id="progress" hidden max="100"></progress>`;
}
function upload(f) {
  return new Promise((ok, fail) => {
    const x = new XMLHttpRequest(),
      body = new FormData();
    body.append("file", f);
    const progress = $("#progress");
    progress.hidden = false;
    x.open("POST", "/api/admin/upload");
    x.setRequestHeader("x-app", "swabur");
    x.responseType = "json";
    x.upload.onprogress = (e) => (progress.value = (100 * e.loaded) / e.total);
    x.onload = () => {
      if (x.status !== 200)
        return fail(Error(x.response?.error || "Imeshindikana"));
      db.media.unshift(x.response);
      ok(x.response);
    };
    x.onerror = () => fail(Error("Jaribu tena"));
    x.send(body);
  });
}
function thumb(m) {
  return (
    (m.type.startsWith("image")
      ? photo(m.id)
      : m.type.startsWith("video")
        ? `<video muted preload="metadata" src="${file(m.id)}"></video>`
        : icon("file-text")) + `<small>${esc(m.name)}</small>`
  );
}
function media() {
  return (
    head("Picha na video", btn("+ Unda makala mpya", "new", "primary")) +
    `<section>${uploader()}</section><section><div class="between"><nav class="tabs">${[
      ["", "Zote"],
      ["image", "Picha"],
      ["video", "Video"],
      ["application", "PDF"],
    ]
      .map(([k, v]) => act(v, "folder:" + k, k === folder ? "active" : ""))
      .join(
        "",
      )}</nav><input id="find" placeholder="Tafuta faili" value="${esc(find)}"></div><div class="grid three files">${db.media
      .filter(
        (m) =>
          m.type.startsWith(folder) &&
          m.name.toLowerCase().includes(find.toLowerCase()),
      )
      .map((m) =>
        act(
          thumb(m),
          "pickfile:" + m.id,
          picked?.id === m.id ? "selected" : "",
        ),
      )
      .join(
        "",
      )}</div>${picked ? btn("Weka kwenye makala", "new", "primary") : ""}</section>`
  );
}

function pricing() {
  const list = db.items.filter((i) => i.kind === priceTab),
    i = list.find((i) => i.id === priceId) || list[0];
  priceId = i?.id;
  return (
    head("Panga bei", btn("Hifadhi mabadiliko", "savePrice", "primary")) +
    `<nav class="tabs">${Object.entries(names)
      .map(([k, n]) =>
        act(
          k === "session" ? "Ushauri" : n,
          "priceTab:" + k,
          k === priceTab ? "active" : "",
        ),
      )
      .join("")}</nav>` +
    (priceTab === "session"
      ? `<section>${[30, 60].map((d) => `<label>Ushauri wa dakika ${d} (TSh)<input id="d${d}" type="number" value="${cfg.prices[d]}"></label>`).join("")}</section>`
      : i
        ? `<div class="grid two"><section><h2>Bei ya ${names[priceTab].toLowerCase()}</h2><select id="priceId">${list.map((x) => opt(x.id, x.title, i.id)).join("")}</select><label>Bei (TSh) · Weka 0 kwa bure<input type="number" min="0" id="cost" value="${i.price}"></label><p>Utangulizi unaonekana bure.</p></section><section><strong>Anavyoona msomaji</strong><h2>${esc(i.title)}</h2><p>${esc(i.intro)}</p><div class="primary wide" id="example">${i.price ? "Fungua kwa " + cash(i.price) : "Bure"}</div></section></div>`
        : "<p>Ongeza maudhui kwanza.</p>") +
    `<section><h2>Bei nyingine</h2>${table(["Jina", "Aina", "Bei", ""], [...db.items.map((x) => [esc(x.title), names[x.kind], cash(x.price), act(icon("pencil"), "modify:" + x.id)]), ...[30, 60].map((d) => ["Ushauri wa dakika " + d, "Miadi", cash(cfg.prices[d]), act(icon("pencil"), "priceTab:session")])])}</section>`
  );
}
function meet() {
  const rows = booked();
  dayFilter ??=
    rows
      .find((s) => s.start.slice(0, 10) >= dateKey(Date.now()))
      ?.start.slice(0, 10) || dateKey(Date.now());
  const today = rows.filter((s) => s.start.startsWith(dayFilter));
  const s = today.find((s) => s.id === selected) || today[0],
    o = s && order(s);
  selected = s?.id;
  return (
    head(
      "Miadi ya ushauri",
      btn(icon("calendar") + " Panga muda wa kazi", "schedule", "primary"),
    ) +
    `<div class="row wrap"><input type="date" id="date" value="${dayFilter}">Saa za Afrika Mashariki</div><div class="grid reverse"><div><h2>Miadi ya siku</h2>${today.map((t) => act(`<b>${time(t)}<br>${esc(order(t).detail.name)}</b><small>${esc(order(t).detail.question.slice(0, 55))}</small>`, "select:" + t.id, "choice " + (s === t ? "selected" : ""))).join("") || "Hakuna miadi."}</div>${
      o
        ? `<section><h2>${esc(o.detail.name)}</h2>${esc(o.detail.email)} · +${o.phone}<p><span class="success">Imelipwa</span> ${cash(o.amount)}</p>${slotText(s)}<hr><h3>Anahitaji ushauri gani?</h3><p>${esc(o.detail.question)}</p><a class="primary wide" target="_blank" rel="noopener" href="${s.meet}">${icon("video")} Jiunge na kikao</a><div class="row wrap">${btn("Badili muda", "move")}${btn("Tuma ukumbusho", "remind")}</div><p>${db.notices
            .filter((n) => n.booking === o.id)
            .map(
              (n) =>
                esc(n.channel + " · " + n.state) +
                (n.state === "failed" ? btn("Rudia", "retry:" + n.id) : ""),
            )
            .join(" / ")}</p></section>`
        : ""
    }</div><section><h2>Miadi yote</h2>${table(
      ["Muda", "Jina", ""],
      rows.map((t) => [
        slotText(t),
        esc(order(t).detail.name),
        btn("Fungua", "select:" + t.id),
      ]),
    )}</section>`
  );
}
function schedule(move = false) {
  const rows = db.slots.filter(
    (s) =>
      !s.status &&
      Date.parse(s.start + ":00+03:00") > Date.now() &&
      (!move ||
        s.duration === db.slots.find((x) => x.id === selected).duration),
  );
  popup(
    move
      ? `<h2>Badili muda</h2>${rows.map((t) => btn(slotText(t), "switch:" + t.id)).join("") || "Ongeza muda wazi wenye urefu sawa kwanza."}`
      : `<h2>Panga muda wa kazi</h2><form><label>Tarehe na saa (EAT)<input required type="datetime-local" name="start"></label><label>Dakika<select name="duration"><option>30</option><option>60</option></select></label><label>Kiungo cha Google Meet<input required type="url" name="meet" placeholder="https://meet.google.com/..."></label><button class="primary wide">Ongeza muda</button></form>${rows.map((s) => `<div class="between">${slotText(s)}${act(icon("trash-2"), "drop:" + s.id)}</div>`).join("")}`,
  );
  if (!move)
    $("dialog form").onsubmit = async (e) => {
      e.preventDefault();
      const b = form(e.target);
      await send("slot", { ...b, duration: +b.duration });
      await refresh();
      schedule();
    };
  onActions(dialog, async (a, id) => {
    await send(
      "booking",
      a === "drop"
        ? { action: "delete", id }
        : { action: "move", id: selected, target: id },
    );
    await refresh();
    if (move) {
      dialog.close();
      dayFilter = db.slots.find((s) => s.id === id).start.slice(0, 10);
      selected = id;
      render();
    } else schedule();
  });
}
function settings() {
  function controls(m, j, k = "") {
    const tail = ":" + j + ":" + k;
    return `<div class="row menuEdit"><input data-menu="${j}:${k}" value="${esc(m.name)}" maxlength="45">${act(icon(m.hidden ? "eye-off" : "eye"), "hide" + tail)}${act("↑", "up" + tail)}${act("↓", "down" + tail)}${act(icon("trash-2"), "del" + tail)}</div>`;
  }
  return (
    head("Mipangilio", btn("Hifadhi mabadiliko", "config", "primary")) +
    `<section><div class="between">${brand(cfg)}${btn("Badili picha", "avatar")}</div><div class="grid three">${[
      ["name", "Jina"],
      ["role", "Cheo"],
      ["button", "Kitufe cha miadi"],
    ]
      .map(
        ([k, v]) =>
          `<label>${v}<input data-cfg="${k}" value="${esc(cfg[k])}"></label>`,
      )
      .join(
        "",
      )}</div></section><section><div class="between"><h2>Menyu na makundi</h2>${btn("+ Ongeza menyu", "menu")}</div><p>Badili jina au mpangilio. Alama ya jicho huficha kundi kwenye menyu. Kiungo cha moja kwa moja kitaendelea kufanya kazi.</p>${cfg.menu.map((m, j) => `<div class="group">${controls(m, j)}<div>${m.topics.map((t, k) => controls(t, j, k)).join("")}${act("+ Ongeza mada", "topic:" + j, "link")}</div></div>`).join("")}${btn("Hifadhi mabadiliko", "config", "primary")}</section><section><h2>Huduma</h2>Malipo · ${mode} &nbsp; SMS · ${db.sms ? "Imesanidiwa" : "Haijasanidiwa"} &nbsp; Barua pepe · ${db.email ? "Imesanidiwa" : "Haijasanidiwa"}</section>`
  );
}
function change(e) {
  const t = e.target,
    v = t.value;
  if (t.dataset.cfg) {
    cfg[t.dataset.cfg] = v;
    return;
  }
  if (t.dataset.menu) {
    const [j, k] = t.dataset.menu.split(":"),
      m = cfg.menu[j];
    (k === "" ? m : m.topics[k]).name = v;
    return;
  }
  if (t.id === "upload")
    return upload(t.files[0]).then((m) => {
      picked = m;
      render();
    });
  if (t.id === "cost" || t.name === "type") {
    if (t.name === "type") $("#cost").value = v;
    if ($("#lock")) {
      $("#lock").textContent = +v
        ? "🔒 Malipo yanaanzia hapa"
        : "Makala ya bure";
      $('input[name=type][value="' + (+v ? "500" : "0") + '"]').checked = true;
    }
    if ($("#example"))
      $("#example").textContent = +v ? "Fungua kwa " + cash(v) : "Bure";
    return;
  }
  if (t.id === "month" && v) month = v;
  else if (t.id === "date") dayFilter = v;
  else if (t.id === "channel") channel = v;
  else if (t.id === "priceId") priceId = v;
  else if (t.id === "find") find = v;
  else return;
  render();
}
function swap(list, j, a) {
  const k = j + (a === "up" ? -1 : 1);
  if (!list[k]) return j;
  [list[j], list[k]] = [list[k], list[j]];
  return k;
}
async function handle(a, b, c) {
  if (a === "logout") {
    await api("logout", {});
    return location.replace("/admin");
  }
  if (a === "new")
    return nav((page === "courses" ? "courses" : "articles") + "/new");
  if (a === "delete") {
    if (!confirm("Futa maudhui haya?")) return;
    await send("delete", { id: b });
    await refresh();
  }
  if (edit) {
    if (["save", "preview", "publish", "draft"].includes(a)) return persist(a);
    if (a === "tool" && !["img", "vid"].includes(b)) {
      $("#body").focus();
      const value =
        b === "createLink"
          ? prompt("Kiungo https://")
          : b === "formatBlock"
            ? "h2"
            : null;
      if (b === "createLink" && !/^https:\/\//.test(value)) return;
      document.execCommand(b, false, value);
      return;
    }
    collect();
    if (a === "tool" || a === "pick")
      return picker(a === "pick" ? b : b === "img" ? "cover" : "video");
    if (a === "clear") edit.cover = edit.video = "";
    const list = edit.lessons;
    if (a === "lesson") tab = +b;
    if (a === "up" || a === "down") tab = swap(list, +b, a);
    if (a === "add") {
      list.push(lesson());
      tab = list.length - 1;
    }
    if (a === "removeLesson" && list.length > 1 && confirm("Ondoa somo?")) {
      list.splice(tab, 1);
      tab = 0;
    }
    return editView();
  }
  if (a === "folder") folder = b;
  if (a === "pickfile") picked = db.media.find((m) => m.id === b);
  if (a === "priceTab") priceTab = b;
  if (a === "modify") {
    priceId = b;
    priceTab = item(b).kind;
    scrollTo(0, 0);
  }
  if (a === "savePrice") {
    if (priceTab === "session") {
      cfg.prices = { 30: +$("#d30").value, 60: +$("#d60").value };
      await send("settings", cfg);
    } else if (priceId)
      await send("item", { ...item(priceId), price: +$("#cost").value });
    else return;
    await refresh();
    toast("Bei imehifadhiwa");
  }
  if (a === "select") {
    selected = b;
    dayFilter = db.slots.find((s) => s.id === b).start.slice(0, 10);
    scrollTo(0, 0);
  }
  if (a === "schedule" || a === "move") return schedule(a === "move");
  if (a === "remind") {
    await send("booking", { id: selected, action: a });
    await refresh();
    toast("Kumbusho limepangwa");
  }
  if (a === "retry") {
    await send("retry", { id: b });
    await refresh();
  }
  if (a === "avatar") return picker("avatar");
  if (a === "config") {
    await send("settings", cfg);
    await refresh();
    toast("Mabadiliko yamehifadhiwa");
  }
  const fresh = (name) => ({ name, id: crypto.randomUUID() });
  if (a === "menu")
    cfg.menu.push({ ...fresh("Kundi jipya"), topics: [fresh("Mada mpya")] });
  if (a === "topic") cfg.menu[b].topics.push(fresh("Mada mpya"));
  if (["hide", "up", "down", "del"].includes(a)) {
    const list = c === "" ? cfg.menu : cfg.menu[b].topics,
      j = +(c === "" ? b : c);
    if (a === "hide") list[j].hidden = !list[j].hidden;
    else if (a === "del") {
      if (confirm("Ondoa kwenye menyu?")) list.splice(j, 1);
    } else swap(list, j, a);
  }
  if (a === "csv")
    return download(
      "mapato-" + month + ".csv",
      "Tarehe,Huduma,Njia,TSh,Rejea\r\n" +
        paid()
          .filter((o) => !channel || channel === o.kind)
          .map((o) =>
            [dateKey(o.paid), names[o.kind], o.network, o.amount, o.id].join(
              ",",
            ),
          )
          .join("\r\n"),
      "text/csv",
    );
  render();
}
document.addEventListener("dragover", (event) => {
  if (event.target.closest(".drop")) event.preventDefault();
});
document.addEventListener("drop", (event) => {
  const input = event.target.closest(".drop")?.querySelector("input");
  if (!input) return;
  event.preventDefault();
  if (!event.dataTransfer.files.length) return;
  input.files = event.dataTransfer.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
});
