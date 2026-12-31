// ─── 글쓰기 창 — 다이어리 스티커 고르기 ─────────────────────────
//   「이런 다이어리 스티커를 내 다이어리 작성할때도 선택할수있게」 「유사한거 빼고 대표적인거 하나씩만」
//   그림은 sticker-art.js (직접 그린 것). 글에는 그림문자로 저장하고, 볼 때 그림으로 바꿉니다.
//   누르면 마지막으로 글을 쓰던 자리(제목이나 내용의 커서)에 들어갑니다. Diary 갈래일 때만 보입니다.
import { ART, svgOf, stickersIn } from "./sticker-art.js?v=202612311700";
const $ = (id) => document.getElementById(id);

function mount() {
  const t = $("nmT"), b = $("nmB"), cat = $("nmCat"), modal = $("nModal");
  if (!t || !b || !cat || !modal) return false;
  if ($("nmStk")) return true;
  const box = document.createElement("div");
  box.className = "nstk"; box.id = "nmStk"; box.hidden = true;
  box.innerHTML = '<div class="nstk__bar"><button type="button" class="nstk__btn" aria-expanded="false">스티커 붙이기</button><span class="nstk__on"></span></div>' +
    '<div class="nstk__pan" hidden>' + Object.keys(ART).map((k) =>
      '<button type="button" data-s="' + k + '" title="' + ART[k][0] + '">' + svgOf(k, 38) + "</button>").join("") + "</div>";
  b.insertAdjacentElement("afterend", box);
  const btn = box.querySelector(".nstk__btn"), pan = box.querySelector(".nstk__pan"), on = box.querySelector(".nstk__on");

  let last = b;
  [t, b].forEach((el) => {
    el.addEventListener("focus", () => { last = el; });
    el.addEventListener("input", () => now());
  });
  /* 지금 글에 붙은 스티커를 단추 옆에 — 입력칸 안에서는 그림문자로 보이므로 */
  const now = () => { on.innerHTML = stickersIn(t.value + "\n" + b.value).slice(0, 14).map((x) => svgOf(x.k, 26)).join(""); };
  const show = (v) => { pan.hidden = !v; btn.setAttribute("aria-expanded", String(v)); };
  btn.addEventListener("click", () => show(pan.hidden));
  pan.addEventListener("mousedown", (e) => e.preventDefault());       // 커서를 잃지 않게
  pan.addEventListener("click", (e) => {
    const s = e.target.closest("button[data-s]");
    if (!s) return;
    const v = s.dataset.s, a = last.selectionStart, z = last.selectionEnd;
    if (last.maxLength > 0 && last.value.length - (z - a) + v.length > last.maxLength) return;
    last.setRangeText(v, a, z, "end");
    last.dispatchEvent(new Event("input", { bubbles: true }));
    last.focus();
  });
  const sync = () => { box.hidden = cat.value !== "diary"; if (box.hidden) show(false); now(); };
  cat.addEventListener("change", sync);
  let was = false;
  const look = () => { const v = modal.classList.contains("on"); if (v && !was) { last = b; show(false); setTimeout(sync, 0); } was = v; };
  new MutationObserver(look).observe(modal, { attributes: true, attributeFilter: ["class"] });
  look();
  return true;
}

/** 글을 읽는 창에서 그림문자를 스티커 그림으로 */
export function drawIn(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), todo = [];
  while (w.nextNode()) {
    const n = w.currentNode;
    if (n.parentElement && !n.parentElement.closest("button, textarea, select, script, style, svg") && stickersIn(n.data).length) todo.push(n);
  }
  todo.forEach((n) => {
    const f = document.createDocumentFragment(); let at = 0;
    stickersIn(n.data).forEach((x) => {
      if (x.i > at) f.append(n.data.slice(at, x.i));
      const s = document.createElement("span"); s.className = "stkin"; s.innerHTML = svgOf(x.k, 34); f.append(s);
      at = x.i + x.len;
    });
    if (at < n.data.length) f.append(n.data.slice(at));
    n.replaceWith(f);
  });
}

export function initStickers() {
  const host = $("notesapp") || document.body;
  let seen = null;
  const hook = () => {
    mount();
    const d = $("nDetail");
    if (d && d !== seen) {
      seen = d;
      new MutationObserver(() => drawIn(d)).observe(d, { childList: true, subtree: true });
      drawIn(d);
    }
    return !!(seen && $("nmStk"));
  };
  if (hook()) return;
  const mo = new MutationObserver(() => { if (hook()) mo.disconnect(); });
  mo.observe(host, { childList: true, subtree: true });
}
