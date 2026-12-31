// ─── 일기 쓰는 창 — 날짜 고르기 ───
//   「다이어리 지난것도 쓸수있도록 날짜 변경가능하게 해줘」
//   · 갈래 바로 아래에서 달력으로 날짜를 고릅니다. 제목 앞의 날짜와 아래 「날짜」 칸이 함께 바뀝니다.
//   · 제목에서 날짜를 손으로 고치셔도 따라갑니다. 날짜 뒤에 적으신 제목은 그대로 둡니다.
const $ = (id) => document.getElementById(id);
const WEEK = "일월화수목금토";
const pad = (n) => String(n).padStart(2, "0");
const HEAD = /^\s*(\d{4})\.(\d{2})\.(\d{2})(?!\d)(\s*\([일월화수목금토]\))?/;

const isoOf = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
/** 있는 날짜면 「2026-12-30」, 아니면 "" */
export function realDay(s) {
  const m = String(s || "").trim().match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/);
  if (!m) return "";
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return d.getFullYear() === +m[1] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[3] ? isoOf(d) : "";
}
export function shiftDay(day, n) {
  const [y, m, d] = day.split("-").map(Number);
  return isoOf(new Date(y, m - 1, d + n));
}
/** 제목 앞의 날짜만 갈아 끼웁니다 */
export function retitle(title, day) {
  const [y, m, d] = day.split("-").map(Number);
  const head = day.replace(/-/g, ".") + " (" + WEEK[new Date(y, m - 1, d).getDay()] + ")";
  if (!String(title || "").trim()) return head;
  return HEAD.test(title) ? title.replace(HEAD, head) : title;
}

function mount() {
  const cat = $("nmCat"), t = $("nmT"), low = $("nmD"), name = $("nmTitle");
  if (!cat || !t || !low || !name) return false;
  if ($("nmDay")) return true;
  const box = document.createElement("div");
  box.id = "nmDayBox"; box.hidden = true;
  box.innerHTML = '<label for="nmDay">날짜</label><div class="nday">' +
    '<button type="button" class="nbtn nmini" data-go="-1" aria-label="하루 전">‹</button>' +
    '<input type="date" id="nmDay" min="1900-01-01" max="2999-12-31">' +
    '<button type="button" class="nbtn nmini" data-go="1" aria-label="하루 뒤">›</button>' +
    '<button type="button" class="nbtn nmini" data-go="0">오늘</button></div>';
  (t.previousElementSibling || t).insertAdjacentElement("beforebegin", box);
  const day = $("nmDay");

  const pull = () => {
    box.hidden = cat.value !== "diary";
    if (document.activeElement !== day) day.value = realDay(low.value);
  };
  const put = (v) => {
    if (!v) return;
    day.value = v;
    low.value = v.replace(/-/g, ".");
    t.value = retitle(t.value, v);
    low.dispatchEvent(new Event("input", { bubbles: true }));   // 「고치는 중」 으로
  };
  day.addEventListener("change", () => put(realDay(day.value)));
  day.addEventListener("blur", pull);                            // 비워 두고 나가면 원래 날짜로
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-go]");
    if (!b) return;
    const n = +b.dataset.go, today = isoOf(new Date());
    put(n ? shiftDay(realDay(low.value) || today, n) : today);
  });
  t.addEventListener("input", () => {
    if (cat.value !== "diary") return;
    const m = t.value.match(HEAD), v = m && realDay(m[1] + "-" + m[2] + "-" + m[3]);
    if (v && v !== realDay(low.value)) low.value = v.replace(/-/g, ".");
    pull();
  });
  low.addEventListener("input", (e) => { if (e.isTrusted) pull(); });
  cat.addEventListener("change", () => setTimeout(pull, 0));
  $("nModal").addEventListener("focusin", (e) => { if (e.target !== day) pull(); });
  /* 창을 열 때마다 머리글(글 고치기·새 글)을 새로 적으므로 그때 맞춥니다 */
  new MutationObserver(() => setTimeout(pull, 0)).observe(name, { childList: true, characterData: true, subtree: true });
  pull();
  return true;
}

export function initNoteDate() {
  if (mount()) return;
  const host = $("notesapp");
  if (!host) return;
  const ob = new MutationObserver(() => { if (mount()) ob.disconnect(); });
  ob.observe(host, { childList: true, subtree: true });
}
