// ─── 블로그 달력 — 일기를 쓴 날 칸의 오른쪽 위에 책 아이콘 ───
//   「특정날에 다이어리를 쓰면 다이어리 마크가 해당 박스의 오른쪽 위에」
//   그날 일기에 붙인 스티커도 칸 아래에 셋까지 보여 줍니다.
//   어느 게시판을 보고 있든(일정만 보고 있어도) 표시합니다. 누르면 그날 일기가 열립니다.
import { sb, currentUser } from "../../auth/auth.js";
import { svgOf, stickersIn } from "./sticker-art.js?v=202612311700";

/** 펼친 책 — 홈 달력(home-cal.js)의 것과 같은 그림 */
export const BOOK_SVG =
  '<svg viewBox="0 0 24 20" width="20" height="17" aria-hidden="true" fill="currentColor">' +
    '<path d="M1 5.2h1.7v11.1c3.4-.9 6.3-.5 9.3 1.2 3-1.7 5.9-2.1 9.3-1.2V5.2H23v13.3H1z"/>' +
    '<path d="M4 2.3c3-.9 5.4-.5 7.4 1v12.5c-2.2-1.3-4.6-1.7-7.4-1.2z"/>' +
    '<path d="M20 2.3c-3-.9-5.4-.5-7.4 1v12.5c2.2-1.3 4.6-1.7 7.4-1.2z"/></svg>';

export async function initDiaryMarks() {
  if (!(await currentUser().catch(() => null))) return;
  const host = document.getElementById("notesapp");
  if (!host) return;
  let seq = 0;

  async function paint(box) {
    const cells = [...box.querySelectorAll(".ccell[data-day]")];
    if (!cells.length) return;
    const my = ++seq;
    const r = await sb.from("notes").select("id,title,body,event_date").eq("category", "diary")
      .gte("event_date", cells[0].dataset.day).lte("event_date", cells[cells.length - 1].dataset.day + "T23:59:59")
      .order("created_at", { ascending: true });
    if (r.error || my !== seq) return;                 // 그새 다른 달로 넘겼으면 버립니다
    const by = {};
    (r.data || []).forEach((n) => { const k = String(n.event_date || "").slice(0, 10); (by[k] = by[k] || []).push(n); });
    cells.forEach((c) => {
      c.querySelectorAll(".cdiary, .cstk").forEach((x) => x.remove());
      const list = by[c.dataset.day];
      if (!list) return;
      const a = document.createElement("a");
      a.className = "cdiary";
      a.href = "blog.html?cat=diary&id=" + encodeURIComponent(list[0].id);
      a.title = (list.length > 1 ? "일기 " + list.length + "편 — " : "일기 — ") + list.map((n) => n.title || "").join(" · ");
      a.setAttribute("aria-label", "그날 일기 열기");
      a.innerHTML = BOOK_SVG;
      a.addEventListener("click", (e) => {             // 그 글이 이 칸에 있으면 화면을 옮기지 않고 엽니다
        const b = [...c.querySelectorAll("button[data-open]")].find((x) => x.dataset.open === String(list[0].id));
        if (b) { e.preventDefault(); b.click(); }
      });
      c.appendChild(a);
      const st = [...new Set(list.flatMap((n) => stickersIn((n.title || "") + "\n" + (n.body || "")).map((x) => x.k)))].slice(0, 3);
      if (st.length) {
        const g = document.createElement("span");
        g.className = "cstk"; g.innerHTML = st.map((k) => svgOf(k, 24)).join("");
        c.appendChild(g);
      }
    });
  }
  let seen = null;
  const hook = () => {
    const box = document.getElementById("nCalBox");
    if (!box || box === seen) return;
    seen = box;
    let timer = null;
    /* 달력을 새로 그릴 때마다(달 넘기기·글 저장) — 내가 붙인 아이콘은 칸 안이라 다시 부르지 않습니다 */
    new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(() => paint(box).catch(() => {}), 60); })
      .observe(box, { childList: true });
    paint(box).catch(() => {});
  };
  hook();
  new MutationObserver(hook).observe(host, { childList: true, subtree: true });
}
