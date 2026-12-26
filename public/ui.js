export const $ = (s) => document.querySelector(s),
  root = $("#app"),
  dialog = $("#dialog");
export const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export const cash = (n) => "TSh " + Number(n).toLocaleString("en-US"),
  icon = (n) => `<i data-lucide="${n}"></i>`;
export const icons = () => window.lucide?.createIcons();
export const day = (s) =>
  new Date(s.slice(0, 10) + "T12:00:00Z").toLocaleDateString("sw-TZ", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "Africa/Dar_es_Salaam",
  });
export const time = (s) =>
  s.start.slice(11) +
  " – " +
  new Date(Date.parse(s.start + "Z") + s.duration * 60000)
    .toISOString()
    .slice(11, 16);
export const slotText = (s) => day(s.start) + " · " + time(s) + " EAT";
export const file = (id) => "/api/media/" + id;
export const photo = (id) =>
  !id
    ? ""
    : ["article", "course", "book"].includes(id)
      ? `<div class="photo ${id}" role="img" aria-label="Picha ya somo"></div>`
      : `<img class="photo" src="${file(id)}" alt="">`;
export const player = (id) =>
  id
    ? `<video controls playsinline preload="metadata" src="${file(id)}"></video>`
    : "";
export const brand = (c) =>
  `<a class="brand row" href="/"><span class="avatar">${
    c.avatar
      ? photo(c.avatar)
      : esc(
          c.name
            .split(" ")
            .map((t) => t[0])
            .join("")
            .slice(0, 2),
        )
  }</span><span><b>${esc(c.name)}</b><small>${esc(c.role)}</small></span></a>`;
export function toast(msg) {
  $("#toast").textContent = msg;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => ($("#toast").textContent = ""), 4000);
}
export function popup(html) {
  dialog.innerHTML = `<button class="close" aria-label="Funga" id="close">×</button>${html}<p id="modalError" role="alert"></p>`;
  dialog.showModal();
  $("#close").onclick = () => dialog.close();
  icons();
}
export async function api(path, data) {
  const r = await fetch(
    "/api/" + path,
    data
      ? {
          method: "POST",
          headers: { "x-app": "swabur", "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {},
  );
  const j = await r.json();
  if (!r.ok) throw Error(j.error || "Hitilafu");
  return j;
}
window.onunhandledrejection = (e) => {
  const msg = e.reason?.message || "Jaribu tena";
  if (dialog.open) $("#modalError").textContent = msg;
  else toast(msg);
};
export function download(name, content, type = "text/plain") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export const opt = (value, label, active) =>
  `<option value="${esc(value)}" ${active === value ? "selected" : ""}>${esc(label)}</option>`;
export const form = (f) => Object.fromEntries(new FormData(f));
export const act = (label, key, cls = "") =>
  `<button type="button" class="${cls}" data-action="${esc(key)}">${label}</button>`;
export const onActions = (target, fn) =>
  (target.onclick = (e) => {
    let a = e.target.closest("[data-action]");
    if (a) fn(...a.dataset.action.split(":"), a);
  });
