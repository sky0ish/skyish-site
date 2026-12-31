// ─── 일기 쓰는 창 — 고른 글을 「문장들」·「Writing」 으로 보내기 ───
//   「다이어리 쓸때 해당 내용을 [문장들]이랑 Writing에 연동시킬 문장을 카피, 페이스트로 넣을수있도록」
//   · 일기 본문에서 글을 골라(드래그) 단추를 누르면 그 글이 담깁니다. 복사해 붙여넣어도 됩니다.
//   · 보내면 그 게시판에 글 하나가 새로 생깁니다. 일기는 그대로 둡니다.
//   두 게시판은 notes 표에 category=etc · tag=문장들/Writing 으로 담깁니다 (notes.js 의 BOARD_TAG 와 같음).
import { sb, currentUser } from "../../auth/auth.js";
const $ = (id) => document.getElementById(id);
const BOARDS = [["문장들", "quotes"], ["Writing", "writing"]];

export function makeNote(text, src, tag, from) {
  const body = String(text || "").trim(), s = String(src || "").trim();
  const first = body.split(/\r?\n/)[0].trim();
  const head = first.length > 40 ? first.slice(0, 40) + "…" : first;
  return { category: "etc", tag, title: ((s && tag === "문장들" ? "[" + s.slice(0, 40) + "] " : "") + head).slice(0, 120),
           body: body + (s ? "\n\n— " + s : ""), event: from ? from.slice(0, 200) : null };
}

function mount(user) {
  const b = $("nmB"), cat = $("nmCat"), modal = $("nModal"), t = $("nmT");
  if (!b || !cat || !modal) return false;
  if ($("nmQt")) return true;
  const box = document.createElement("div");
  box.className = "nqt"; box.id = "nmQt"; box.hidden = true;
  box.innerHTML =
    '<button type="button" class="nstk__btn" aria-expanded="false">문장 보내기</button>' +
    '<div class="nqt__pan" hidden>' +
      '<textarea id="nqT" rows="4" aria-label="보낼 문장" placeholder="위 내용에서 문장을 드래그로 고른 뒤 「고른 글 가져오기」 를 누르거나, 복사해서 여기에 붙여넣으세요"></textarea>' +
      '<input type="text" id="nqS" maxlength="120" aria-label="출처" placeholder="출처 (책 이름 · 지은이 · 쪽) — 없어도 됩니다">' +
      '<div class="nqt__row"><button type="button" class="nbtn nmini" id="nqG">고른 글 가져오기</button><span style="flex:1"></span>' +
        BOARDS.map(([n]) => '<button type="button" class="nbtn nbtn--go nmini" data-to="' + n + '">' + n + "에 저장</button>").join("") + "</div>" +
      '<p class="nmsg" id="nqM" role="status"></p></div>';
  ($("nmStk") || b).insertAdjacentElement("afterend", box);
  const btn = box.querySelector(".nstk__btn"), pan = box.querySelector(".nqt__pan"), qt = $("nqT"), qs = $("nqS"), msg = $("nqM");

  /* 단추를 누르면 선택이 풀리는 브라우저가 있어 고른 글을 기억해 둡니다 */
  let sel = "", sent = new Set();
  const grab = () => { sel = b.value.slice(b.selectionStart, b.selectionEnd).trim(); };
  ["select", "mouseup", "keyup"].forEach((e) => b.addEventListener(e, grab));
  const show = (v) => { pan.hidden = !v; btn.setAttribute("aria-expanded", String(v)); };
  btn.addEventListener("mousedown", grab);
  btn.addEventListener("click", () => { show(pan.hidden); if (!pan.hidden && sel && !qt.value.trim()) qt.value = sel; });
  $("nqG").addEventListener("mousedown", grab);
  $("nqG").addEventListener("click", () => {
    if (!sel) { msg.textContent = "위 「내용」 에서 보낼 문장을 먼저 드래그로 골라 주세요."; return; }
    qt.value = (qt.value.trim() ? qt.value.trim() + "\n" : "") + sel; msg.textContent = "";
  });
  box.querySelectorAll("[data-to]").forEach((k) => k.addEventListener("click", async () => {
    const tag = k.dataset.to, text = qt.value.trim();
    if (!text) { msg.textContent = "보낼 문장이 비어 있습니다."; return; }
    const key = tag + "|" + text;
    if (sent.has(key)) { msg.textContent = "이미 " + tag + "에 저장한 문장입니다."; return; }
    k.disabled = true; msg.textContent = "저장하는 중…";
    try {
      const n = { ...makeNote(text, qs.value, tag, t.value.trim() ? "일기: " + t.value.trim() : ""), created_by: user.id };
      let r = await sb.from("notes").insert(n);
      if (r.error && /event/.test(r.error.message || "")) { delete n.event; r = await sb.from("notes").insert(n); }
      if (r.error) throw r.error;
      sent.add(key);
      msg.textContent = tag + "에 저장했습니다.";
    } catch (e) { msg.textContent = "저장하지 못했습니다 — " + ((e && e.message) || ""); }
    finally { k.disabled = false; }
  }));

  const sync = () => { box.hidden = cat.value !== "diary"; };
  cat.addEventListener("change", sync);
  let was = false;
  const look = () => {
    const v = modal.classList.contains("on");
    if (v && !was) { sel = ""; sent = new Set(); qt.value = ""; qs.value = ""; msg.textContent = ""; show(false); setTimeout(sync, 0); }
    was = v;
  };
  new MutationObserver(look).observe(modal, { attributes: true, attributeFilter: ["class"] });
  look();
  return true;
}
export async function initQuotes() {
  const user = await currentUser().catch(() => null);
  if (!user || mount(user)) return;
  const mo = new MutationObserver(() => { if (mount(user)) mo.disconnect(); });
  mo.observe($("notesapp") || document.body, { childList: true, subtree: true });
}
