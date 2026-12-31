// ─── 글쓰기 창 — 제목·본문에서 만난 사람을 찾아 「만난 사람」 칸에 넣습니다 ───
//
//   「본문상에 만난 사람 이름이 있으면 자동으로 만난 사람리스트에 넣어줘」
//   · 만난 것이 분명하면(점심(가, 나) · ○○과 저녁 · ○○을 만나) 저절로 넣습니다.
//   · 이름만 나온 분은 칸 아래에 「＋이름」 단추로 보여 드립니다. 누르면 들어갑니다.
//   · 저절로 들어간 이름을 지우시면 그 글에서는 다시 넣지 않습니다.
//   찾는 규칙은 people-find.js. 이름은 이 브라우저 안에서만 맞춰 봅니다.
import { sb, currentUser } from "../../auth/auth.js";
import { cards as addrCards } from "./addressbook.js?v=202609170900";
import { findPeople, namesIn } from "./people-find.js?v=202612311640";

const SELF = ["남지현"];
const $ = (id) => document.getElementById(id);

let known = null, loading = null;
async function loadKnown() {
  const set = new Set();
  const put = (n) => { n = String(n || "").replace(/\s+/g, ""); if (/^[가-힣]{2,4}$/.test(n)) set.add(n); };
  try { (await addrCards()).forEach((c) => { if (c && (!c.src || c.src === "card")) put(c.name); }); } catch (e) {}
  try {
    const r = await sb.from("notes").select("people").not("people", "is", null);
    (r.data || []).forEach((x) => namesIn(x.people).forEach(put));
  } catch (e) {}
  return set;
}

function mount() {
  const modal = $("nModal"), w = $("nmW"), t = $("nmT"), b = $("nmB");
  if (!modal || !w || !t || !b || w.dataset.auto) return !!(w && w.dataset.auto);
  w.dataset.auto = "1";
  const box = document.createElement("div");
  box.className = "npl-row"; box.id = "nmSaid"; box.hidden = true;
  w.insertAdjacentElement("afterend", box);

  let auto = new Set(), off = new Set(), timer = null;
  const put = (names) => {
    const have = new Set(namesIn(w.value));
    const add = names.filter((n) => !have.has(n));
    if (!add.length) return;
    w.value = (w.value.trim() ? w.value.trim().replace(/,\s*$/, "") + ", " : "") + add.join(", ");
    w.dispatchEvent(new Event("input", { bubbles: true }));      // 명함 알약도 따라오게
  };
  function run(fill) {
    const got = findPeople(t.value, b.value, known || new Set(), SELF);
    const met = got.met.filter((n) => !off.has(n));
    if (fill) { met.forEach((n) => auto.add(n)); put(met); }
    const have = new Set(namesIn(w.value));
    const rest = (fill ? [] : met).concat(got.said, got.met.filter((n) => off.has(n))).filter((n) => !have.has(n));
    box.hidden = !rest.length;
    box.textContent = "";
    if (!rest.length) return;
    const lab = document.createElement("span");
    lab.className = "npl-lab"; lab.textContent = "글에 나온 이름";
    box.appendChild(lab);
    [...new Set(rest)].slice(0, 12).forEach((n) => {
      const p = document.createElement("button");
      p.type = "button"; p.className = "npl"; p.textContent = "＋ " + n; p.title = "만난 사람에 넣기";
      p.addEventListener("click", (e) => { e.preventDefault(); off.delete(n); put([n]); run(false); });
      box.appendChild(p);
    });
  }
  const ready = () => known ? Promise.resolve() : (loading = loading || loadKnown().then((s) => { known = s; }));
  const later = () => { clearTimeout(timer); timer = setTimeout(() => ready().then(() => run(true)), 500); };
  t.addEventListener("input", later);
  b.addEventListener("input", later);
  w.addEventListener("input", (e) => {
    if (!e.isTrusted) return;
    const have = new Set(namesIn(w.value));
    auto.forEach((n) => { if (!have.has(n)) { off.add(n); auto.delete(n); } });
  });
  w.addEventListener("change", () => run(false));
  /* 적자마자 저장을 눌러도 빠지지 않게 — 저장보다 먼저 한 번 */
  document.addEventListener("click", (e) => {
    if (timer && e.target.closest && e.target.closest("#nmSave, #nmSaveTop")) { clearTimeout(timer); timer = null; run(true); }
  }, true);
  /* 창이 새로 열리면 처음부터. 예전 글은 고치기 전에는 저절로 바꾸지 않고 단추로만 보여 드립니다 */
  let was = modal.classList.contains("on");
  new MutationObserver(() => {
    const on = modal.classList.contains("on");
    if (on && !was) { auto = new Set(); off = new Set(); clearTimeout(timer); timer = null; box.hidden = true; ready().then(() => run(false)); }
    was = on;
  }).observe(modal, { attributes: true, attributeFilter: ["class"] });
  return true;
}

export async function initAutoPeople() {
  if (!(await currentUser().catch(() => null))) return;
  if (mount()) return;
  const mo = new MutationObserver(() => { if (mount()) mo.disconnect(); });
  mo.observe($("notesapp") || document.body, { childList: true, subtree: true });
}
