// ─── BLOG — My Road… (나만 보는 기록) ────────────────────
// Schedule · Diary · 사람들 · 회의록 · 일상 · ETC.
// 「사람들」 만은 게시판이 아니라, Schedule·Diary 에서 만난 사람을 모아 보는 화면입니다.
// 「Uploads」 도 게시판이 아니라, 글마다 흩어진 붙임 파일을 한자리에 모아
// 곧바로 내려받게 해 주는 화면입니다.
// 글에 적힌 날짜를 알아채어 달력에 얹고, 엑셀로 내려받을 수 있습니다.
// 관리자만 보고 쓸 수 있습니다 (자료 쪽 규칙 notes_setup.sql 이 실제로 막습니다).
import { sb, currentUser, myProfile } from "../../auth/auth.js";
import * as NF from "./notes-files.js?v=202609051200";
import * as GC from "./gcal.js?v=202610040700";
import { dropMirrors } from "./cal-merge.js?v=202609010300";
import * as UT from "./utokyo.js?v=202609010300";
import { readBrief } from "./notes-brief.js?v=202609010300";
import * as ST from "./notes-stats.js?v=202609112000";
import * as NW from "./notes-network.js?v=202609010300";
import { alumniNames, cards as addrCards, photo as addrPhoto, savePhoto as addrSavePhoto, saveToFaceFolder as addrToFolder, dropPhoto as addrDropPhoto } from "./addressbook.js?v=202609170900";
import * as FT from "./notes-facetag.js?v=202609111500";
import * as FK from "./fs-keep.js?v=202609250900";
import * as MN from "./notes-minutes.js?v=202609181000";
import * as PP from "./notes-photo-pick.js?v=202609101300";
import * as CD from "./notes-cards.js?v=202609051200";
import * as UP from "./notes-uploads.js?v=202609230900";
import * as WS from "./notes-workshop.js?v=202609181000";
import * as HX from "./hwpx.js?v=202609101300";
import * as WK from "./notes-weekly.js?v=202609112100";
import * as SM from "./notes-seminar.js?v=202609171300";

/** 사진이 이만큼 넘게 있으면 앨범에도 통째로 담습니다 */
const ALBUM_MIN = 3;
/** 회의 사진이 들어갈 앨범 갈래 (사진첩의 「ETC」) */
const ALBUM_CAT = "etc";

export const CATS = [
  ["schedule", "Schedule", "#4f9d92"],
  ["diary",    "Diary",    "#c98a3f"],
  ["quotes",   "문장들",   "#2f7fb8"],
  ["writing",  "Writing",  "#223a7a"],
  ["people",   "사람들",   "#8a6bb0"],
  ["uploads",  "Uploads",  "#3f7fa8"],
  ["minutes",  "회의록",   "#b3543b"],
  ["daily",    "일상",     "#5c9e4a"],
  ["etc",      "ETC",      "#7d7768"],
];

/** 「문장들」(책 읽다 적어 둔 문장)·「Writing」(내가 쓰는 글) —
    표(notes)의 갈래 규칙을 새로 바꾸지 않아도 되게 category=etc · tag 로 담아 두고,
    읽을 때 제 갈래로 세웁니다 (notes-quotes.js 도 같은 꼴로 넣습니다) */
export const BOARD_TAG = { quotes: "문장들", writing: "Writing" };
const boardOf = (r) => {
  const k = r.category === "etc" && Object.keys(BOARD_TAG).find((x) => BOARD_TAG[x] === r.tag);
  return k ? { ...r, category: k } : r;
};

/** 일반회원에게 열어 주는 갈래 — 「일상」만 봅니다 */
export const MEMBER_CATS = ["daily"];
export const CAT_NAME  = Object.fromEntries(CATS.map(([k, v]) => [k, v]));

/** 글을 쓸 수 있는 갈래 —
    「사람들」 과 「Uploads」 는 글이 쌓이는 곳이 아니라 찾아보기 화면이라 뺍니다.
    (Uploads 는 다른 글에 붙은 자료를 모아 보여 줄 뿐, 제 글을 갖지 않습니다.) */
export const PEOPLE_CAT = "people";
export const UPLOADS_CAT = "uploads";
const BROWSE_CATS = [PEOPLE_CAT, UPLOADS_CAT];
export const WRITE_CATS = CATS.filter(([k]) => BROWSE_CATS.indexOf(k) < 0);

/** 주인 이메일 — 회원 정보 줄이 없어도 관리자로 봅니다 */
export const OWNERS = ["whlove@gmail.com", "skyish76@gmail.com"];

/** 끌어올 구글 캘린더 — 이 계정으로 크롬에 로그인돼 있어야 보입니다 */
export const GCAL = "whlove@gmail.com";

/** 갈래마다 쓰는 말머리 — 여기 없는 갈래는 말머리 칸이 나오지 않습니다 */
export const TAGS = {
  schedule: ["발표", "토론", "자문회의", "자문참석", "업무회의", "위원회", "세미나참석", "GRI행사", "ETC"],
  minutes:  ["GRI", "도시일반", "건축일반", "주거", "균형발전", "산업", "일상", "ETC"],
};
// Diary 는 말머리를 쓰지 않습니다 — 일정이 아니라 그날 그날의 글이라서

/** 그 갈래에서 쓸 수 있는 말머리 */
export const tagsFor = (cat) => TAGS[cat] || [];
export const CAT_COLOR = Object.fromEntries(CATS.map(([k, , c]) => [k, c]));

const esc = (s) => String(s == null ? "" : s)
  .replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const ymd = (s) => (s || "").toString().slice(0, 10).replace(/-/g, ".");

/** 일기 제목에 넣을 오늘 — 2026.08.31 (일) */
const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
export function todayTitle(d) {
  const t = d || new Date();
  return `${t.getFullYear()}.${pad(t.getMonth() + 1)}.${pad(t.getDate())}` +
         ` (${WEEK[t.getDay()]})`;
}

/* ── 글에서 날짜 찾아내기 ────────────────────────────────────
   2026.09.14 · 2026-9-14 · 2026/9/14 · 26.9.14 · 9월 14일 · 9/14
   여러 개가 있으면 맨 앞의 것을 씁니다. 연도가 없으면 올해로 봅니다. */
export function findDate(text, today) {
  const s = String(text || "");
  const now = today || new Date();
  const mk = (y, m, d) => {
    y = +y; m = +m; d = +d;
    if (y < 100) y += 2000;
    if (!y || y < 1900 || y > 2200) return null;
    if (!m || m < 1 || m > 12) return null;
    if (!d || d < 1 || d > 31) return null;
    return `${y}-${pad(m)}-${pad(d)}`;
  };
  let m;
  // 연도.월.일
  m = s.match(/(\d{4}|\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})\s*일?/);
  if (m) { const r = mk(m[1], m[2], m[3]); if (r) return r; }
  // 월 일 (연도 없음) — 올해로 봅니다
  m = s.match(/(\d{1,2})\s*[월/]\s*(\d{1,2})\s*일?/);
  if (m) { const r = mk(now.getFullYear(), m[1], m[2]); if (r) return r; }
  // 20260914
  m = s.match(/\b(\d{4})(\d{2})(\d{2})\b/);
  if (m) { const r = mk(m[1], m[2], m[3]); if (r) return r; }
  return null;
}

/* ── 글에서 장소·사람 찾아내기 ──
   「장소: 세운상가」 「@세운상가」 「사람: 김철수, 이영희」 처럼 적으면 알아챕니다 */
export function findField(text, keys) {
  const s = String(text || "");
  for (const k of keys) {
    const m = s.match(new RegExp(k + "\\s*[:：]\\s*([^\\n]+)"));
    if (m) return m[1].trim().slice(0, 200);
  }
  return "";
}

/* ── 일기 제목에서 사람·장소 읽어내기 ──
   「2026.08.30 (일) 남편과 강남역」 처럼 적으시면
   사람 = 남편, 장소 = 강남역 으로 나눕니다.
   「치과」「학과」처럼 낱말 끝이 우연히 「과」인 것은 사람으로 보지 않습니다. */
const NOT_WHO =
  /^(치|내|외|안|산|한|약|학|공|이비인후|정형외|성형외|피부|신경외|소아|가정의학)$/;

export function fromDiaryTitle(title) {
  // 앞머리의 날짜·요일을 떼어 냅니다
  let t = String(title || "")
    .replace(/^\s*\d{2,4}\s*[.\-\/]\s*\d{1,2}\s*[.\-\/]\s*\d{1,2}\s*/, "")
    .replace(/^\s*\([일월화수목금토]\)\s*/, "")
    .trim();
  if (!t) return { people: "", place: "" };

  // 「A와/과/랑/이랑 B」 — 앞이 사람, 뒤가 장소
  const m = t.match(/^(.{2,30}?)(?:이랑|과|와|랑)\s+(.{1,40})$/);
  if (m) {
    const who = m[1].trim();
    if (!NOT_WHO.test(who)) {
      const where = m[2].trim().replace(/(에서|에|으로|로)$/, "").trim();
      return { people: who, place: where };
    }
  }

  // 「B에서 …」 — 장소만
  const m2 = t.match(/^(.{1,30}?)에서(?:\s|$)/);
  if (m2) return { people: "", place: m2[1].trim() };

  return { people: "", place: "" };
}

/* ── 맛집 적은 것 읽기 ──
   「옥동식 (한식, 서울 마포구 양화로7길 44)」 꼴로 적으시면
   이름 · 갈래 · 주소로 나눕니다. 여럿이면 세미콜론(;) 으로 잇습니다. */
export function foodCat(s) {
  const t = String(s || "");
  if (/한식|한정식|국밥|고기|백반|칼국수|냉면|족발|삼겹/.test(t)) return "kfood";
  if (/일식|스시|초밥|라멘|우동|돈카츠|돈까스|이자카야|사시미/.test(t)) return "jfood";
  if (/중식|중국|짜장|짬뽕|마라|훠궈|딤섬/.test(t)) return "cfood";
  if (/디저트|베이커리|빵|케이크|마카롱/.test(t)) return "dessert";
  if (/찻집|전통차|다원|다도/.test(t)) return "tea";
  if (/이색|테마/.test(t)) return "ucafe";
  if (/카페|까페|커피|브런치/.test(t)) return "cafe";
  return "efood";                    // 양식·아시아·분식·그 밖은 기타로
}

export function parseFood(text) {
  const out = [];
  String(text || "").split(/\s*[;\n]\s*/).map((x) => x.trim()).filter(Boolean)
    .forEach((one) => {
      let name = one, cat = "", addr = "";
      const m = one.match(/^(.+?)\s*[(（]\s*(.+?)\s*[)）]\s*$/);
      if (m) {
        name = m[1].trim();
        const p = m[2].split(/\s*,\s*/).map((x) => x.trim()).filter(Boolean);
        if (p.length >= 2) { cat = p[0]; addr = p.slice(1).join(", "); }
        else { addr = p[0] || ""; }
      } else {
        const p = one.split(/\s*,\s*/).map((x) => x.trim()).filter(Boolean);
        if (p.length >= 3) { name = p[0]; cat = p[1]; addr = p.slice(2).join(", "); }
        else if (p.length === 2) { name = p[0]; addr = p[1]; }
      }
      if (name) out.push({ name, cat: foodCat(cat), catText: cat, addr });
    });
  return out;
}

/** 주소 하나를 OpenStreetMap 에 물어봅니다 */
async function ask(q) {
  const u = "https://nominatim.openstreetmap.org/search?format=json&limit=1" +
            "&countrycodes=kr&q=" + encodeURIComponent(q);
  try {
    const r = await fetch(u, { headers: { "Accept-Language": "ko" } });
    const j = await r.json();
    if (j && j[0]) return { lat: +j[0].lat, lng: +j[0].lon };
  } catch (e) {}
  return null;
}

/** 주소를 좌표로.
    한 번에 안 되면 뒤쪽 잔가지(건물이름·층·호)를 덜어 내며 다시 물어봅니다. */
export async function geoOf(addr) {
  const a = String(addr || "").trim();
  if (!a) return null;

  const tries = [a];
  // ① 도로명 + 건물번호 까지만 — 「… 강남대로 359 대우도씨에빛2 1층 112, 113호」 → 「… 강남대로 359」
  const road = a.match(/^(.*?(?:로|길)\s*\d+(?:-\d+)?)(?:\s|,|$)/);
  if (road && road[1] !== a) tries.push(road[1].trim());
  // ② 지번 주소 — 「… 동 123-4」 까지만
  const jibun = a.match(/^(.*?[동읍면리]\s*\d+(?:-\d+)?)(?:\s|,|$)/);
  if (jibun && tries.indexOf(jibun[1].trim()) < 0) tries.push(jibun[1].trim());
  // ③ 시·도 이름을 떼어 냅니다 — 가끔 이게 걸림돌이 됩니다
  const last = tries[tries.length - 1];
  const noCity = last.replace(/^(서울특별시|서울|부산광역시|부산|대구광역시|대구|인천광역시|인천|광주광역시|광주|대전광역시|대전|울산광역시|울산|세종특별자치시|세종|경기도|강원(?:특별자치)?도|충청북도|충북|충청남도|충남|전라북도|전북|전(?:라남|남)도|전남|경상북도|경북|경상남도|경남|제주(?:특별자치)?도|제주)\s*/, "");
  if (noCity !== last) tries.push(noCity);

  for (let i = 0; i < tries.length; i++) {
    if (i) await new Promise((r) => setTimeout(r, 1100));   // 잇달아 물으면 막힙니다
    const hit = await ask(tries[i]);
    if (hit) return hit;
  }
  return null;
}


/* ── 파일에서 뽑은 덩이를 본문에 얹기 ──
   덩이는 「━ 파일이름」 줄로 시작합니다. 같은 파일을 다시 읽으면
   그 덩이만 갈아 끼웁니다. 손으로 적으신 다른 글은 건드리지 않습니다. */
export function mergeBlock(body, name, text) {
  const NL = String.fromCharCode(10);
  const lines = String(body || "").split(NL);
  const head = "━ " + name;

  let a = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].indexOf(head) === 0) { a = i; break; }
  }
  if (a < 0) {                                    // 처음 읽는 파일이면 뒤에 붙입니다
    const b0 = String(body || "").replace(/\s+$/, "");
    return b0 ? b0 + NL + NL + text : text;
  }

  let b = lines.length;                           // 다음 덩이가 시작되는 자리까지가 이 덩이
  for (let i = a + 1; i < lines.length; i++) {
    if (lines[i].indexOf("━ ") === 0) { b = i; break; }
  }
  const before = lines.slice(0, a);
  const after  = lines.slice(b);
  const tail   = after.length ? [""].concat(after) : [];
  return before.concat(text.split(NL), tail).join(NL).replace(/\s+$/, "");
}

/** 만난 사람 합치기 — notes-files.js 에 있습니다 (폴더 가져오기와 함께 씁니다) */
export const mergePeople = NF.mergePeople;

function friendly(m) {
  m = String(m || "");
  if (/schema cache|does not exist|relation/i.test(m))
    return "기록이 아직 켜지지 않았습니다 — auth/notes_setup.sql 을 한 번 실행해주세요.";
  if (/row-level security|policy|permission/i.test(m))
    return "권한이 없습니다. 관리자만 쓸 수 있습니다.";
  return m;
}

/* ── 글에서 시각 찾아내기 ──
   「시각: 14:00」 「시간: 14:00~16:00」 처럼 적혀 있으면 그것을,
   없으면 본문 어딘가의 14:00 꼴을 씁니다. */
export function findTime(text) {
  const s = String(text || "");
  const f = findField(s, ["시각", "시간", "time"]);
  if (f) {
    const m = f.match(/\d{1,2}\s*[:시]\s*\d{0,2}\s*(?:[-~–]\s*\d{1,2}\s*[:시]\s*\d{0,2})?/);
    if (m) return m[0].replace(/\s+/g, "");
    return f.slice(0, 30);
  }
  const m = s.match(/\b([01]?\d|2[0-3]):[0-5]\d(?:\s*[-~–]\s*([01]?\d|2[0-3]):[0-5]\d)?/);
  return m ? m[0].replace(/\s+/g, "") : "";
}

/* ── 엑셀에 넣을 「내용」 간추리기 ──
   본문에는 파일 이름·행사·사람 줄이 함께 들어 있습니다.
   그것들은 이미 제 칸이 따로 있으니 빼고,
   ① 내 이름이 든 대목이 있으면 그것만
   ② 없으면 핵심 줄만 짧게
   남깁니다. */
export function bodyDigest(body, cap) {
  const NL = String.fromCharCode(10);
  const raw = String(body || "");
  const flat = (t) => t.replace(/[.…]{3,}/g, " ").replace(/\s+/g, " ").trim();

  // 파일에서 뽑은 덩이가 하나도 없으면 손으로 적으신 글입니다 — 그대로 줄여 드립니다
  if (raw.indexOf("━") < 0 && raw.indexOf("◆") < 0) {
    const t = flat(raw);
    return t.length > 600 ? t.slice(0, 599) + "…" : t;
  }

  const mine = [], head = [];
  let mode = "";
  raw.split(NL).forEach((l) => {
    const t = l.trim();
    if (!t) return;
    if (t.charAt(0) === "━") { mode = ""; return; }            // 파일 이름 줄
    if (t.charAt(0) === "◆") { mode = /관련된/.test(t) ? "mine" : "head"; return; }
    // 다른 칸에 이미 있는 것은 빼 둡니다
    if (/^(행사|사람|시각|시간|장소|캘린더|역할|자료)\s*[:：]/.test(t)) return;
    (mode === "mine" ? mine : head).push(t.replace(/^·\s*/, ""));
  });

  const pick = mine.length ? mine : head;
  const out = pick.map(flat).filter(Boolean).join(" / ");
  const lim = cap || (mine.length ? 700 : 300);   // 내 이름이 없으면 더 짧게
  return out.length > lim ? out.slice(0, lim - 1) + "…" : out;
}

/* ── 엑셀로 내려받기 ──
   CSV 앞에 BOM 을 붙이면 엑셀에서 한글이 깨지지 않습니다. */
function toCSV(rows) {
  const q = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
  const head = ["날짜", "시간", "장소", "유형", "연락처", "만난 사람", "행사명", "제목", "내용"];
  const lines = [head.map(q).join(",")];
  rows.forEach((r) => lines.push([
    ymd(r.event_date),
    r.event_time || findTime(r.body),   // 칸이 비었으면 본문에서 찾아 씁니다
    r.place,
    r.tag || "",                        // 유형 = 말머리 (발표·토론·자문회의…)
    r.contact,
    r.people,
    r.event,
    r.title,
    bodyDigest(r.body),                 // 나와 관련된 대목만 · 없으면 핵심만 짧게
  ].map(q).join(",")));
  return "﻿" + lines.join("\r\n");
}
function download(name, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ══════════════════════════════════════════════════════════ */
export async function initNotes(mountId = "notesapp") {
  const mount = document.getElementById(mountId);
  if (!mount) return;

  const user = await currentUser();
  const me = user ? await myProfile().catch(() => null) : null;
  const mail = ((user && user.email) || "").toLowerCase();
  const isAdmin  = !!(me && me.is_admin) || OWNERS.indexOf(mail) >= 0;
  /* 화면에서 관리자로 보는 것과, 자료 쪽(RLS)이 관리자로 보는 것은 다릅니다.
     auth/roles_setup.sql 을 안 돌리면 주인 메일이어도 자료 쪽은 막습니다. */
  let dbAdmin = null;
  try {
    const chk = await sb.rpc("is_admin");
    if (!chk.error) dbAdmin = !!chk.data;
  } catch (e) { /* 함수가 없으면 모르는 채로 둡니다 */ }
  const isMember = isAdmin || !!(me && me.analysis_access);

  if (!user) {
    mount.innerHTML =
      '<div class="nlocked"><h2>비공개 기록장입니다</h2>' +
      "<p>로그인하신 뒤 보실 수 있습니다.</p>" +
      '<p class="nlocked__sub"><a href="auth/login.html?next=%2Fblog.html">로그인 →</a></p></div>';
    return;
  }
  if (!isMember) {
    mount.innerHTML =
      '<div class="nlocked"><h2>승인을 기다리고 있습니다</h2>' +
      "<p>운영자가 승인하면 「일상」을 보실 수 있습니다.</p>" +
      '<p class="nlocked__sub"><a href="auth/mypage.html">내 정보 →</a></p></div>';
    return;
  }

  // 일반회원은 「일상」만 봅니다 (읽기만)
  const VIEW = isAdmin ? CATS : CATS.filter(([k]) => MEMBER_CATS.indexOf(k) >= 0);

  mount.innerHTML =
    /* Diary 를 폈을 때만 보이는 머리그림 — 맨 위에 두고 그 위에 이름을 얹습니다.
       그러면 위쪽 머리 칸을 접을 수 있어 화면이 넓어집니다. */
    '<figure class="ndiary" id="nDiaryBg" hidden>' +
      '<img src="assets/img/diary-bg.jpg" alt="" loading="lazy" decoding="async">' +
      '<figcaption class="ndiary__me">My WAY…</figcaption>' +
      '<figcaption class="ndiary__word">' +
        '<span class="ndiary__the">The</span>' +
        '<span class="ndiary__big">Diary</span>' +
        "<small>오늘의 한 쪽</small></figcaption>" +
    "</figure>" +
    '<nav class="ntabs" id="nTabs" aria-label="기록 갈래"></nav>' +
    /* 달력을 갈래 단추 바로 밑에 둡니다 — 먼저 달을 훑고,
       그다음 찾거나 새로 쓰는 차례라서. */
    '<div class="ngcal" id="nGcalBox" hidden></div>' +
    '<div class="ncal" id="nCalBox" hidden></div>' +
    '<div class="nbar">' +
      /* 사람들 화면의 두 갈래 — 찾는 칸 줄에 큼직하게 둡니다 */
      '<div class="pswitch" id="nPeopleSw" hidden></div>' +
      '<label class="nsearch"><span class="sr-only">찾기</span>' +
        '<input type="search" id="nQ" placeholder="제목 · 내용 · 장소 · 사람으로 찾기" autocomplete="off"></label>' +
      '<button type="button" class="nbtn" id="nGo">🔍 검색</button>' +
      '<button type="button" class="nbtn" id="nCal">📅 달력</button>' +
      '<button type="button" class="nbtn" id="nXls">⤓ 엑셀로 받기</button>' +
      '<button type="button" class="nbtn" id="nFill" ' +
        'title="붙임 파일이 있는 글을 모두 다시 읽어 행사명·만난 사람·요약을 채웁니다">' +
        "⟳ 요약 채우기</button>" +
      '<label class="nbtn nfolder" id="nFolderBtn" ' +
        'title="0_schedule 폴더를 고르면 행사마다 글을 만들어 드립니다">📁 폴더에서 가져오기' +
        '<input type="file" id="nFolder" webkitdirectory directory multiple hidden></label>' +
      '<button type="button" class="nbtn" id="nRec" title="1.회의록 폴더를 고르세요 — 회의마다 그날 일정에 회의록 PDF 가 붙습니다">🎙 회의록 붙이기</button>' +
      '<button type="button" class="nbtn" id="nWs" title="1.세미나_토론 폴더(또는 행사 폴더 하나)를 고르세요 — 폴더 이름이 글 제목이 되고, 회의록·자료·사진이 모두 붙습니다">📂 워크샵 올리기</button>' +
      '<label class="nbtn nfolder" id="nWeekBtn" title="주간점검회의 자료(PDF)를 고르면 내 이름이 든 항목을 찾아 그날 일정의 시각·장소·행사명을 맞춥니다 — 새 글은 만들지 않습니다">📄 주간점검 맞추기' +
        '<input type="file" id="nWeek" accept=".pdf,.txt" multiple hidden></label>' +
      '<button type="button" class="nbtn nbtn--go" id="nNew">✎ 새 글</button>' +
    "</div>" +
    '<p class="ncount" id="nCount"></p>' +
    '<div class="nlist" id="nList"></div>' +
    '<p class="nempty" id="nEmpty" hidden></p>' +
    '<div class="ndet" id="nDetail"></div>' +
    '<div class="ndet" id="nDay" role="dialog" aria-modal="true" aria-label="그날 일정">' +
      '<div class="ndet__box"></div></div>' +
    /* 명함 한 장을 자세히 — 달력의 명함을 누르면 열립니다 */
    '<div class="ndet" id="nCard" role="dialog" aria-modal="true" aria-label="명함">' +
      '<div class="ndet__box"></div></div>' +
    /* 사진 속 얼굴에 이름 달기 */
    '<div class="ndet" id="nFace" role="dialog" aria-modal="true" aria-label="얼굴 이름 달기">' +
      '<div class="ndet__box"></div></div>' +
    '<div class="nimp" id="nImp"></div>' +
    '<div class="nmodal" id="nModal" role="dialog" aria-modal="true" aria-label="글 쓰기">' +
      '<div class="nmodal__box">' +
        /* 창 오른쪽 위 단추 — 긴 글을 쓰다가 아래까지 내려가지 않아도 되게.
           아래 단추와 같은 일을 합니다(누르면 아래 단추를 대신 누릅니다). */
        '<div class="nmodal__head">' +
          '<h3 id="nmTitle">새 글</h3>' +
          '<div class="nmodal__acts">' +
            '<button type="button" class="nbtn nbtn--go nmini" id="nmSaveTop">저장</button>' +
            /* 달력에서 날짜를 누르면 그날 일정이 열립니다 —
               그날에 **다른 일정**을 더 적으시려고 찾는 단추입니다.
               「칼렌다에서 날짜를 클릭하면 … 기존 스케쥴을 클릭하고 들어가게 되어있어.
                 이 스케쥴과 완전히 다른 스케쥴을 추가할 수 있도록 새글쓰기 버튼을」 */
            '<button type="button" class="nbtn nmini" id="nmNewDay" ' +
              'title="이 날짜로 새 글을 씁니다 — 지금 글은 그대로 둡니다">✎ 이 날 새 글</button>' +
            '<button type="button" class="nbtn nmini" id="nmXTop">취소</button>' +
            /* 일정이 바뀌어 없어졌을 때 여기서 바로 지웁니다 —
               아래까지 내려가지 않아도 되게 취소 옆에 둡니다. */
            '<button type="button" class="nbtn nbtn--del nmini" id="nmDelTop" disabled>삭제</button>' +
          "</div>" +
        "</div>" +
        '<label for="nmCat">갈래</label><select id="nmCat"></select>' +
        '<div id="nmTagBox" hidden><label for="nmTag">말머리</label>' +
          '<select id="nmTag"></select></div>' +
        '<label for="nmT">제목</label>' +
        '<input type="text" id="nmT" maxlength="120" placeholder="예: 2026.09.14 세운상가 답사">' +
        '<label for="nmB">내용</label>' +
        '<textarea id="nmB" rows="7" placeholder="날짜를 적으면 달력에 저절로 올라갑니다.&#10;장소: 세운상가&#10;사람: 김철수, 이영희"></textarea>' +
        '<label for="nmE">행사명</label>' +
        '<input type="text" id="nmE" maxlength="200" ' +
          'placeholder="예: 2026년 한국지방자치학회 하계학술대회 (붙임 파일에서 저절로 찾습니다)">' +
        '<div class="nfrow">' +
          '<div><label for="nmD">날짜</label>' +
            '<input type="text" id="nmD" maxlength="12" placeholder="2026.09.14"></div>' +
          '<div><label for="nmTm">시간</label>' +
            '<input type="text" id="nmTm" maxlength="20" placeholder="14:00"></div>' +
          '<div><label for="nmP">장소</label>' +
            '<input type="text" id="nmP" maxlength="120"></div>' +
        "</div>" +
        '<div class="nfrow nfrow--2">' +
          '<div><label for="nmC">연락처</label>' +
            '<input type="text" id="nmC" maxlength="120" ' +
              'placeholder="폴더 이름의 ( ) 안에 적은 분"></div>' +
          '<div><label for="nmW">만난 사람</label>' +
            '<input type="text" id="nmW" maxlength="200">' +
            '<div class="npl-row" id="nmWho" hidden></div></div>' +
        "</div>" +
        '<label id="nmGcalBox" class="ngc" hidden>' +
          '<input type="checkbox" id="nmGcal" checked> 구글 캘린더에도 넣기' +
          '<span class="nlab">— 새 일정일 때만 · 내 캘린더(primary)로</span></label>' +
        '<div id="nmFoodBox" hidden>' +
          '<label for="nmFood">맛집 <span class="nlab">— 적으면 지도에 저절로 올라갑니다</span></label>' +
          '<input type="text" id="nmFood" maxlength="300" ' +
            'placeholder="옥동식 (한식, 서울 마포구 양화로7길 44)   ·  여럿이면 ; 로 잇습니다">' +
        "</div>" +
        '<label>붙임 파일</label>' +
        '<label class="ndrop" id="nmDrop">' +
          '<b>파일 고르기 · 끌어다 놓기 · 붙여넣기(Ctrl+V)</b>' +
          '<span id="nmDropMsg">그림 · 엑셀 · PDF · 문서를 올리실 수 있습니다. ' +
          '엑셀과 PDF 는 내 이름이 든 줄을 뽑아 아래에 적어 드립니다.</span>' +
          '<input type="file" id="nmFiles" multiple hidden>' +
        "</label>" +
        '<div class="nfiles" id="nmFileList"></div>' +
        /* 붙임 그림을 펴 놓는 자리 — 얼굴에 이름을 답니다 */
        '<div class="nmpics" id="nmPics"></div>' +
        '<div class="nredo">' +
          '<button type="button" class="nbtn nbtn--sm" id="nmRe">⟳ 붙임 파일 다시 읽기</button>' +
          '<span>예전에 올린 글도 이 단추로 행사명 · 만난 사람 · 요약을 채울 수 있습니다.</span>' +
        "</div>" +
        '<p class="nhint">제목과 내용에 날짜·장소·사람이 있으면 위 칸을 저절로 채워 드립니다. ' +
          '손으로 고치신 것은 다시 읽어도 지워지지 않습니다.</p>' +
        '<p class="nmsg" id="nmMsg"></p>' +
        '<div class="nmodal__foot">' +
          '<button type="button" class="nbtn nbtn--del" id="nmDel" hidden>지우기</button>' +
          '<span style="flex:1"></span>' +
          '<button type="button" class="nbtn" id="nmCancel" hidden>취소</button>' +
          '<button type="button" class="nbtn nbtn--go" id="nmSave">저장</button>' +
        "</div>" +
      "</div>" +
    "</div>";

  /* 일반회원에게는 쓰기 단추를 치웁니다.
     cur 는 아래에서 let 으로 만들어집니다. 선언보다 먼저 건드리면
     화면 전체가 멈추므로, 첫값 자리에서 정합니다. */
  if (!isAdmin) {
    ["nNew", "nXls", "nFill", "nFolderBtn"].forEach((id) => {
      const b = document.getElementById(id);
      if (b) b.remove();
    });
  }

  const tabs = document.getElementById("nTabs");
  const list = document.getElementById("nList");
  const q = document.getElementById("nQ");
  const countEl = document.getElementById("nCount");
  const emptyEl = document.getElementById("nEmpty");
  const calBox = document.getElementById("nCalBox");
  const modal = document.getElementById("nModal");
  const msg = document.getElementById("nmMsg");

  // 주소에 ?cat= 이 붙어 오면 그 갈래를 펴 놓습니다 (상단 차림표에서 옵니다)
  const wantCat = new URLSearchParams(location.search).get("cat");
  /* 폰 앱 달력에서 들어왔는가 (back=app).
     저장뿐 아니라 「취소」·✕·Esc·「지우기」 를 마쳐도 앱 달력으로 되돌아갑니다 —
     전에는 저장 한 곳에서만 보아, 취소하면 게시판에 갇혔습니다. */
  const fromApp = new URLSearchParams(location.search).get("back") === "app";
  const backToApp = () => {
    /* 앱이 지난번 화면을 담아 두므로 시각을 붙여 새로 부릅니다.
       replace 로 갑니다 — 앱에서 뒤로가기를 눌렀을 때 방금 나온 게시판으로
       도로 떨어지지 않게. 담아 둔 달력도 지워 방금 고친 글이 바로 보이게 합니다. */
    try { sessionStorage.removeItem("skyish-homecal"); } catch (e) {}
    location.replace("app.html?r=" + Date.now());
  };
  let rows = [], cur = isAdmin ? "all" : MEMBER_CATS[0], editing = null;
  /* 구글에서 옮겨 온 새 글이면 어느 일정에서 왔는지 — 「삭제」 가 이것을 봅니다 */
  let fromG = null;
  const NLm = String.fromCharCode(10);
  let gEvents = [];   // 구글에서 받아 온 일정
  /* 달력에 그릴 구글 일정 — 내가 여기서 쓴 글이 구글로 넘어간 것은 걷어 냅니다.
     안 걷으면 글 하나가 달력에 두 번 그려집니다.

     견줄 글 목록을 받습니다. 달력 칸에는 「지금 화면에 그리는 글」(shown())로
     견줘야 합니다 — 모든 글로 견주면, 갈래를 Diary 로 좁혔을 때
     화면에 없는 Schedule 글이 제 구글 사본을 걷어 내 그 칸이 텅 빕니다. */
  const gShown = (list) => dropMirrors(list || rows, gEvents);
  /* 주소에 ?cat= 이 있으면 그 갈래로 엽니다.
     다만 일반 회원에게 열려 있지 않은 갈래는 무시합니다 —
     그러지 않으면 ?cat=uploads 로 곧바로 들어올 수 있습니다.
     (자료 자체는 RLS 가 막지만, 화면부터 안 열리는 편이 맞습니다.) */
  if (wantCat && VIEW.some(([k]) => k === wantCat)) cur = wantCat;
  let calAt = new Date(); calAt.setDate(1);

  const mCat = document.getElementById("nmCat");
  /* 갈래 고르개를 채웁니다. 「사람들」 처럼 손으로는 새로 못 쓰는 갈래라도,
     그 갈래의 옛 글을 열었을 때는 한 칸을 내어 줍니다 — 안 그러면 고르개가
     빈 값이 되고, 그 글을 저장하는 순간 갈래가 ETC 로 갈려 버립니다. */
  function fillCats(extra) {
    const list = WRITE_CATS.slice();
    if (extra && !list.some(([k]) => k === extra)) {
      const c = CATS.find(([k]) => k === extra);
      if (c) list.unshift(c);
    }
    mCat.innerHTML = list.map(([k, v]) =>
      `<option value="${k}">${esc(v)}</option>`).join("");
  }
  fillCats();
  const mTag = document.getElementById("nmTag");
  const mTagBox = document.getElementById("nmTagBox");
  /* 말머리는 갈래마다 다릅니다. 갈래를 바꾸면 목록을 다시 그리되,
     고르셨던 값이 새 목록에도 있으면 그대로 둡니다. */
  const fillTags = (cat) => {
    const keep = mTag.value;
    const list = tagsFor(cat);
    mTag.innerHTML = '<option value="">(없음)</option>' +
      list.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join("");
    mTag.value = list.indexOf(keep) >= 0 ? keep : "";
  };
  // 말머리는 회의록에서만 씁니다
  /* 일기는 그날의 글이라 제목이 늘 날짜로 시작합니다.
     매번 손으로 적지 않도록 오늘로 채워 둡니다 (비어 있을 때만). */
  /* 일기 제목에 날짜를 찍습니다.
     날짜 칸에 이미 값이 있으면 그날로 — 달력에서 8월 20일을 눌러 들어왔는데
     제목만 오늘로 찍히던 일을 막습니다. */
  function stampToday() {
    const t = document.getElementById("nmT");
    const d = document.getElementById("nmD");
    const on = d.value.trim();                      // 「2026.08.20」 꼴
    const day = on
      ? new Date(on.replace(/[.]/g, "-") + "T00:00:00")
      : new Date();
    const want = todayTitle(isNaN(day) ? new Date() : day);
    /* 비어 있으면 넣고, 「2026.08.31 (월)」 처럼 저절로 찍혔던 것뿐이면 갈아 끼웁니다.
       손으로 적으신 제목은 건드리지 않습니다. */
    if (!t.value.trim() || /^\d{4}\.\d{2}\.\d{2} \([일월화수목금토]\)$/.test(t.value.trim()))
      t.value = want;
    if (!on) d.value = ymd(iso(new Date()));
  }

  const syncTag = () => {
    fillTags(mCat.value);
    mTagBox.hidden = !tagsFor(mCat.value).length;
    // 맛집 칸 — 일기와 일정 둘 다에서 씁니다 (자문회의 뒤 들른 곳도 담을 수 있게)
    document.getElementById("nmFoodBox").hidden =
      (mCat.value !== "diary" && mCat.value !== "schedule");
    // 구글로 보내기는 「일정 새 글」 에서만 말이 됩니다
    document.getElementById("nmGcalBox").hidden =
      !(mCat.value === "schedule" && !editing && GC.ready());
    if (!editing && mCat.value === "diary") stampToday();
  };
  mCat.addEventListener("change", syncTag);

  async function load() {
    const r = await sb.from("notes").select("*")
                      .order("event_date", { ascending: false, nullsFirst: false })
                      .order("created_at", { ascending: false });
    if (r.error) {
      mount.innerHTML = '<p class="nempty">' + esc(friendly(r.error.message)) + "</p>";
      throw r.error;
    }
    rows = (r.data || []).map(boardOf);
    draw();
  }

  const catOf = (r) => r.category;   // Diary 는 이제 제 갈래로 섭니다

  /** 찾을 거리를 한 줄로 — 만난 사람도 그대로 들어갑니다.
      「김철수, 이소라」 처럼 여럿이어도 그중 한 사람만 치면 걸립니다. */
  const hayOf = (r) => [
    r.title, r.body, r.tag, r.place, r.people, r.event, r.contact,
    CAT_NAME[catOf(r)],
  ].filter(Boolean).join(" ").toLowerCase();

  const match = (r) => {
    const s = q.value.trim().toLowerCase();
    if (!s) return true;
    const hay = hayOf(r);
    // 낱말을 여럿 치면 모두 들어 있어야 합니다 — 「이소라 강남」
    return s.split(/\s+/).every((w) => hay.includes(w));
  };

  /** 찾는 중인가 — 찾을 때는 지금 보고 있는 갈래를 가리지 않고
      모든 게시판을 뒤집니다. Diary 를 보고 있어도 Schedule 의 글이 나옵니다. */
  const searching = () => q.value.trim().length > 0;
  const shown = () => rows
    .filter((r) => searching() || cur === "all" || catOf(r) === cur)
    .filter(match);

  /* ── 사람들 ──────────────────────────────────────────────
     게시판이 아닙니다. 모든 게시판의 「만난 사람」 칸을
     한자리에 모아 이름으로 찾아보는 화면입니다.
     이름을 누르면 그 사람과의 만남이 펼쳐지고, 다시 누르면 그 글로 갑니다. */
  let openWho = "";                    // 지금 펼쳐 둔 사람

  /* 글을 누르면 곧바로 본문(글 고치기)으로 갑니다 —
     간추린 「자세히 보기」 한 단계를 건너뜁니다.
     손댈 수 없는 분께는 예전처럼 읽기 창을 보여 드립니다. */
  const openRow = (r) => { if (r) (isAdmin ? open : detail)(r); };
  /* 사람들 화면의 두 갈래 — 사람들(글) · 네트워크망(셈·그림) */
  let peopleTab = "list";
  let almaSet = null;                  // 동경대 동문 이름 — 처음 그릴 때 한 번만 읽습니다

  /** 「홍길동 (경기연구원)」 에서 이름만 떼어 냅니다 — 같은 사람으로 묶으려고 */
  const bareName = (s) => String(s).replace(/\s*[(（].*$/, "").trim();

  function peopleIndex() {
    const map = new Map();
    statRows().forEach((r) => {
      if (r.category === PEOPLE_CAT) return;     // 그 사람 글 자체는 「만남」이 아닙니다
      String(r.people || "").split(/\s*,\s*/).map((x) => x.trim()).filter(Boolean)
        .forEach((one) => {
          const k = bareName(one);
          if (!k) return;
          const got = map.get(k) || { key: k, label: one, meets: [] };
          // 소속까지 적힌 쪽을 이름표로 씁니다
          if (one.length > got.label.length) got.label = one;
          if (got.meets.indexOf(r) < 0) got.meets.push(r);
          map.set(k, got);
        });
    });
    /* 본문의 「(사람) …」 메모를 그 사람 자리에 붙입니다.
       여기저기 흩어 적어도 한 사람의 기록으로 모입니다.
       메모만 있고 만난 적이 없는 분도 자리를 만듭니다. */
    ST.notesByPerson(rows).forEach((notes, name) => {
      const got = map.get(name) || { key: name, label: name, meets: [] };
      got.notes = notes;
      /* 이름표를 「이석준 이천시청 군협력담당관」 꼴로 —
         메모에서 소속·직함을 찾아 이름 뒤에 붙입니다. */
      const t = ST.whoTitle(name, notes);
      if (t) got.label = name + " " + t;
      map.set(name, got);
    });

    /* 사람들 게시판에 쌓아 둔 그 사람의 글을 붙입니다 —
       카드에서 누르지 않아도 본문이 그대로 보이도록. */
    rows.filter((r) => r.category === PEOPLE_CAT).forEach((r) => {
      const k = String(r.title || "").trim().split(/\s+/)[0];
      if (!k) return;
      const got = map.get(k) || { key: k, label: r.title, meets: [] };
      got.post = r;
      if (String(r.title).length > String(got.label).length) got.label = r.title;
      map.set(k, got);
    });

    return [...map.values()].sort((a, b) =>
      b.meets.length - a.meets.length || a.key.localeCompare(b.key, "ko"));
  }

  function drawPeople() {
    if (extraRows === null) loadExtraMeets();      // 명함·달력 만남은 천천히 보태고 다시 그립니다
    const s = q.value.trim().toLowerCase();
    const all = peopleIndex();
    /* 이름으로도, 그 사람과 얽힌 글(제목·장소·행사)로도 찾습니다.
       「강남」 을 치면 강남에서 만난 사람들이 나옵니다. */
    const hit = all.filter((p) => !s ||
      p.label.toLowerCase().includes(s) ||
      p.meets.some((r) => s.split(/\s+/).every((w) => hayOf(r).includes(w))));

    const meets = hit.reduce((n, p) => n + p.meets.length, 0);
    countEl.textContent = `사람 ${hit.length}명 · 만남 ${meets}번` +
      (all.length !== hit.length ? ` · 모두 ${all.length}명` : "");

    if (!all.length) {
      list.innerHTML = "";
      emptyEl.hidden = false;
      emptyEl.textContent = "글의 「만난 사람」 칸을 채우시면 여기에 모입니다.";
      return;
    }
    emptyEl.hidden = true;

    /* 두 갈래 단추는 갈래 줄 오른쪽에 있습니다 (여기서 채워 넣습니다) */
    const sw = document.getElementById("nPeopleSw");
    sw.hidden = false;
    sw.innerHTML = [["list", "사람들"], ["net", "네트워크망"]].map(([k, label]) =>
      `<button type="button" class="ptab${k === peopleTab ? " on" : ""}" ` +
      `data-t="${k}">${label}</button>`).join("");
    sw.querySelectorAll(".ptab").forEach((b) =>
      b.addEventListener("click", () => { peopleTab = b.dataset.t; drawPeople(); }));

    /* 찾는 중일 때는 셈판을 접습니다 — 찾은 사람에 눈이 가야 하니까 */
    list.innerHTML = (peopleTab === "net"
      ? (s ? "" : statsHtml())
      : peopleHtml(hit, s));
    wirePeople();
  }

  /* ── Uploads — 여러 게시판에 흩어진 붙임 파일을 한자리에 ──
     Schedule 에서도, 회의록에서도, 일상에서도 자료를 올립니다.
     그 글들을 하나씩 열어 보지 않고 여기서 훑고 곧바로 받습니다.
     보관함이 비공개라 주소는 누른 그때 임시로 받아 옵니다. */
  let upGroup = "all";                 // 종류 거르개 (전체·그림·PDF·표·문서)
  let upBoard = "all";                 // 게시판 거르개

  function drawUploads() {
    const all = UP.fileRows(rows, CAT_NAME);
    const s = q.value.trim();

    /* 사람들 화면과 같은 자리를 나눠 쓰므로, 무엇보다 먼저 비웁니다.
       전에는 자료가 0개일 때 아래에서 일찍 돌아서느라
       「사람들 · 네트워크망」 단추가 그대로 남아 있었습니다. */
    const sw = document.getElementById("nPeopleSw");
    if (sw) { sw.hidden = false; sw.innerHTML = ""; }

    /* 골라 둔 게시판이 지금은 없는 곳이면 되돌립니다.
       안 그러면 칩 줄이 사라진 채 거르개만 남아, 있는 자료를 못 찾고
       되돌릴 단추도 화면에 없습니다. */
    if (upBoard !== "all" && !all.some((x) => x.cat === upBoard)) upBoard = "all";
    /* 분류도 마찬가지 — 없는 분류를 골라 둔 채로 두면 거르개 단추가
       화면에서 사라지고 되돌릴 길이 없어집니다. */
    if (upGroup !== "all" && !UP.GROUPS.some(([k]) => k === upGroup)) upGroup = "all";

    /* 분류 단추의 숫자는 「지금 고른 게시판·찾는 말」 안에서 셉니다 —
       눌러 보면 몇 개가 나올지 숫자가 그대로 알려 줍니다. */
    /* 같은 자료가 Schedule 과 회의록 게시판에 함께 붙어 있으면 한 줄로 —
       「같은 자료는 스케쥴쪽에서 한번만 올라오게」. 게시판을 하나 고르셨을 때는
       그 게시판의 것을 그대로 보여 드립니다 (골라 놓고 안 보이면 더 이상합니다). */
    const one = (l) => (upBoard === "all" ? UP.dedupeBoards(l, ["schedule"]) : l);
    const inBoard = one(UP.pickFiles(all, "all", s, upBoard));
    const hit = one(UP.pickFiles(all, upGroup, s, upBoard));
    const cnt = UP.counts(inBoard);

    /* 「자료 3개」 — 거르개를 걸었으면 전체 수도 함께 알려 줍니다 */
    const allN = one(UP.pickFiles(all, "all", s, "all")).length;
    countEl.textContent = UP.summary(hit) +
      (allN !== hit.length ? ` (전체 ${allN}개 가운데)` : "");

    if (!all.length) {
      list.innerHTML = "";
      emptyEl.hidden = false;
      emptyEl.textContent =
        "아직 올린 자료가 없습니다. 글을 쓸 때 파일을 붙이시면 여기에 모입니다.";
      return;
    }
    emptyEl.hidden = true;

    /* 분류 단추는 사람들 화면과 같은 자리(찾는 칸 줄)에 둡니다 */
    sw.innerHTML = UP.GROUPS
      .filter(([k]) => k === "all" || cnt[k])          // 없는 분류는 안 보입니다
      .map(([k, label]) =>
        `<button type="button" class="ptab${k === upGroup ? " on" : ""}" data-g="${k}">` +
        `${esc(label)}<span class="n">${cnt[k] || 0}</span></button>`).join("");
    sw.querySelectorAll(".ptab").forEach((b) =>
      b.addEventListener("click", () => { upGroup = b.dataset.g; drawUploads(); }));

    /* 어느 게시판에서 온 자료인지 — 여러 곳에서 올라오므로 골라 볼 수 있게 */
    const boards = UP.byBoard(UP.pickFiles(all, upGroup, s, "all"));
    /* 게시판을 골라 둔 상태에서는 하나뿐이어도 줄을 그립니다 —
       그래야 「모든 게시판」 으로 되돌릴 단추가 화면에 남습니다. */
    const chips = (boards.length > 1 || upBoard !== "all"
      ? '<div class="uchips">' +
        `<button type="button" class="uchip${upBoard === "all" ? " on" : ""}" data-c="all">` +
        `모든 게시판<span class="n">${UP.pickFiles(all, upGroup, s, "all").length}</span></button>` +
        boards.map((b) =>
          `<button type="button" class="uchip${b.cat === upBoard ? " on" : ""}" data-c="${esc(b.cat)}" ` +
          `style="--c:${CAT_COLOR[b.cat] || "#888"}">${esc(b.label)}<span class="n">${b.n}</span></button>`
        ).join("") + "</div>"
      : "");

    list.innerHTML = chips + (hit.length
      ? '<div class="ulist">' + hit.map(uploadHtml).join("") + "</div>"
      : '<p class="nempty">이 조건에 맞는 자료가 없습니다.</p>');

    list.querySelectorAll(".uchip").forEach((b) =>
      b.addEventListener("click", () => { upBoard = b.dataset.c; drawUploads(); }));
    wireUploads(hit);
  }

  const UP_ICON = { pic: "🖼", minutes: "🗒", brief: "📋", doc: "📄" };
  const UP_NAME = { pic: "Pictures", minutes: "회의록", brief: "개최개요", doc: "자료" };
  const UP_COLOR = { pic: "#2e6a8f", minutes: "#b3543b", brief: "#8a6bb0", doc: "#7d7768" };

  function uploadHtml(x, i) {
    return '<div class="urow">' +
      `<span class="uicon" aria-hidden="true">${UP_ICON[x.group] || "📄"}</span>` +
      /* 무엇인지 맨 앞에 — 회의록·개최개요·Pictures·자료 */
      `<span class="ncat ukind" style="--c:${UP_COLOR[x.group] || "#888"}">` +
        `${esc(UP_NAME[x.group] || "자료")}</span>` +
      '<span class="uname">' +
        `<b>${esc(x.name)}</b>` +
        `<em>${x.size ? esc(UP.niceSize(x.size)) : ""}</em>` +
      "</span>" +
      '<span class="uwhere">' +
        `<span class="ncat" style="--c:${CAT_COLOR[x.cat] || "#888"}">${esc(x.catLabel)}</span>` +
        ((x.alsoLabels || []).length
          ? `<span class="ualso" title="같은 자료가 ${esc(x.alsoLabels.join(" · "))} 게시판에도 붙어 있습니다">＋${esc(x.alsoLabels.join(" · "))}</span>` : "") +
        `<button type="button" class="ulink" data-post="${esc(x.postId)}" ` +
        `title="이 자료가 붙은 글 열기">${esc(x.postTitle)}</button>` +
      "</span>" +
      `<span class="udate">${x.date ? esc(ymd(x.date)) : ""}</span>` +
      '<span class="uact">' +
        `<button type="button" class="nbtn ubtn" data-see="${i}">보기</button>` +
        `<button type="button" class="nbtn ubtn" data-get="${i}">⤓ 받기</button>` +
      "</span>" +
    "</div>";
  }

  function wireUploads(hit) {
    /* 붙은 글로 건너뛰기 */
    list.querySelectorAll(".ulink").forEach((b) =>
      b.addEventListener("click", () =>
        openRow(rows.find((r) => String(r.id) === b.dataset.post))));

    /* 주소는 누른 그때 받아 옵니다 — 미리 다 받아 두면 자료가 많을 때 느립니다 */
    const go = async (btn, x, download) => {
      const was = btn.textContent;
      btn.disabled = true;
      btn.textContent = "여는 중…";
      try {
        const u = download
          ? await NF.downloadUrl(x.path, x.name)
          : await NF.signedUrl(x.path);
        if (!u) throw new Error("주소를 받지 못했습니다");
        /* 창이 막히면 window.open 이 null 을 줍니다 —
           그냥 두면 아무 일도 안 일어난 것처럼 보입니다.
           그때는 이 자리에 눌러서 열 수 있는 고리를 놓아 드립니다. */
        const w = window.open(u, "_blank", "noopener");
        if (!w) {
          btn.insertAdjacentHTML("afterend",
            '<a class="nbtn ubtn ubtn--fall" href="' + u + '" target="_blank" ' +
            'rel="noopener"' + (download ? ' download' : "") + '>새 창이 막혔습니다 — 여기를 누르세요</a>');
        }
      } catch (e) {
        alert(`「${x.name}」 을 열지 못했습니다.${String.fromCharCode(10)}` +
              "보관함에서 지워졌거나 권한이 없을 수 있습니다.");
      }
      btn.disabled = false;
      btn.textContent = was;
    };
    list.querySelectorAll("[data-see]").forEach((b) =>
      b.addEventListener("click", () => go(b, hit[+b.dataset.see], false)));
    list.querySelectorAll("[data-get]").forEach((b) =>
      b.addEventListener("click", () => go(b, hit[+b.dataset.get], true)));
  }

  /* 셈과 그림에 넘길 글 — 사람들 글은 뺍니다.
     저절로 만들어진 글이라 「만남」 이 아닌데, people 칸에 이름이 들어 있어
     그냥 두면 한 사람을 두 번 만난 것으로 세어집니다. */
  /* 명함 등록일과 구글 달력 일정에서 찾은 만남을 보탭니다 —
     「명함과 캘린더에서 파악할 수 있는 만난 횟수를 모두 업데이트」.
     한 번 모으면(extraRows) 그 뒤로는 그대로 씁니다. */
  let extraRows = null, extraBusy = false;
  const statRows = () => ST.mergeMeets(rows.filter((r) => r.category !== PEOPLE_CAT), extraRows || []);
  async function loadExtraMeets() {
    if (extraRows !== null || extraBusy) return;
    extraBusy = true;
    const got = [];
    let cards = [];
    try { cards = (await addrCards()) || []; } catch (e) { cards = []; }
    try { got.push(...ST.cardMeets(cards)); } catch (e) {}
    try {
      if (GC.ready() && GC.connected()) {
        const names = new Set(ST.byPerson(rows).map((p) => p.key).concat(cards.map((c) => c && c.name)));
        const now = new Date(), evs = [];
        for (let k = 0; k < 24; k++) {              // 지난 두 해
          const d = new Date(now.getFullYear(), now.getMonth() - k, 1);
          try { evs.push(...(await GC.month(d.getFullYear(), d.getMonth()) || [])); } catch (e) {}
        }
        got.push(...ST.calendarMeets(evs, names));
      }
    } catch (e) {}
    extraRows = got; extraBusy = false;
    if (cur === PEOPLE_CAT) drawPeople();
  }

  /* 낱말 구름 — 사람 · 기관 · 주제(연구 주제 사전 + 행사 낱말). 사람들 갈래와 네트워크망 갈래가 같이 씁니다.
     「사람, 기관, 주제키워드 세가지가 모두 알수있는 텍스트마이닝」 */
  function cloudsHtml(rs) {
    const cloud = (title, arr, kind) => {
      const sc = ST.scale(arr);
      return '<div class="pcloud"><h5>' + esc(title) + "</h5>" +
        (sc.length
          ? '<div class="pcloud__in">' + sc.map((w) =>
              `<button type="button" class="pw" data-kind="${kind}" ` +
                `data-w="${esc(w.word)}" title="${esc(w.word)} — ${w.n}번" ` +
                `style="font-size:${(0.78 + w.t * 1.15).toFixed(2)}rem;` +
                `opacity:${(0.55 + w.t * 0.45).toFixed(2)}">` +
              esc(w.word) + "</button>").join("") + "</div>"
          : '<p class="pcloud__no">아직 모인 말이 없습니다.</p>') +
        "</div>";
    };
    const themes = ST.themeWords(rs, 14).map((t) => ({ word: t.word, n: t.n }));
    const evs = ST.wordsEvent(rs, 40).filter((w) => !themes.some((t) => t.word === w.word));
    return '<section class="pbox"><h4>말로 본 만남' +
      '<span class="phint">글자가 클수록 자주 나온 말입니다 · 눌러서 좁혀 보세요</span></h4>' +
      '<div class="pclouds">' +
        cloud("① 사람", ST.wordsPeople(rs, 40), "who") +
        cloud("② 기관", ST.wordsOrg(rs, 40), "org") +
        cloud("③ 주제 키워드", themes.concat(evs).slice(0, 40), "ev") +
      "</div></section>";
  }

  /* 사람들 갈래 맨 위의 셈판 — 한눈에 · 자주 만난 분과 주로 만난 키워드 · 낱말 구름 */
  function peopleStatsHtml() {
    const rs = statRows();
    const sm = ST.summary(rs), sc = ST.srcCounts(rs);
    const card = (v, k, t) => `<div class="pstat" title="${esc(t || "")}"><b>${esc(v)}</b><span>${esc(k)}</span></div>`;
    const head = '<div class="pstats">' +
      card(sm.people + "명", "만난 사람") +
      card(sm.meets + "번", "만난 자리", "글 " + sc.notes + " · 명함 " + sc.card + " · 구글 달력 " + sc.gcal) +
      card(sc.card + "번", "명함으로 센 만남", "명함 등록일을 만난 날로 봅니다") +
      card(sc.gcal + "번", "달력으로 센 만남", "구글 달력 제목에 아는 이름이 있는 일정" + (GC.ready() && GC.connected() ? "" : " — 달력을 이으면 셉니다")) +
      "</div>";
    const top = ST.topPeople(rs, 10);
    const thi = Math.max(1, top.length ? top[0].meets.length : 1);
    const rank = '<section class="pbox"><h4>자주 만난 분 · 주로 만난 키워드' +
      '<span class="phint">이름을 누르면 그 분 글을 씁니다</span></h4>' +
      '<ol class="ptop">' + top.map((p, i) => {
        const n = p.meets.length, kw = ST.personKeywords(p.meets, 4);
        return `<li><em>${i + 1}</em>` +
          `<button type="button" class="ptop__go" data-write="${esc(p.key)}" data-label="${esc(p.label)}">` +
            `<b>${esc(p.key)}</b>` + (p.org ? `<span class="ptop__org">${esc(p.org)}</span>` : "") +
          "</button>" +
          `<span class="ptop__bar"><i style="width:${Math.round(n / thi * 100)}%"></i></span>` +
          `<span class="ptop__n">${n}번</span>` +
          (kw.length ? `<span class="ptop__kw">${kw.map(esc).join(" · ")}</span>` : "") +
          "</li>";
      }).join("") + "</ol></section>";
    return head + rank + cloudsHtml(rs);
  }

  /* ── 셈판 ── 요약 · 달마다 · TOP 10 · 낱말 구름 ── */
  function statsHtml() {
    const rs = statRows();
    const sm = ST.summary(rs);
    const mm = ST.monthly(rs, 12);
    const top = ST.topPeople(rs, 10);

    /* ① 한눈 요약 */
    const card = (v, k) => `<div class="pstat"><b>${esc(v)}</b><span>${esc(k)}</span></div>`;
    const head = '<div class="pstats">' +
      card(sm.people + "명", "만난 사람") +
      card(sm.meets + "번", "만난 자리") +
      card(sm.thisMonth + "명", "이번 달") +
      card(sm.most ? sm.most.label.replace(/\s*\(.*$/, "") : "—", "가장 자주") +
      "</div>";

    /* ② 달마다 — 지난 열두 달 */
    /* 잣대는 두 값 가운데 큰 쪽 — 같은 분을 다섯 번 만나면
       자리(5)가 사람(1)보다 커져, 사람만 잣대로 삼으면 막대가 넘칩니다 */
    const hi = Math.max(1, ...mm.map((x) => Math.max(x.people, x.meets)));
    const bars = '<section class="pbox"><h4>지난 열두 달' +
      '<span class="pleg"><i class="a"></i>만난 사람<i class="b"></i>만난 자리</span></h4>' +
      '<div class="pbars">' + mm.map((x) =>
        `<div class="pbar" title="${esc(x.ym)} — 사람 ${x.people}명 · 자리 ${x.meets}번">` +
          '<span class="pbar__v">' + (x.people || "") + "</span>" +
          '<span class="pbar__stack">' +
            `<i class="pbar__a" style="height:${Math.round(x.people / hi * 100)}%"></i>` +
            `<i class="pbar__b" style="height:${Math.round(x.meets / hi * 100)}%"></i>` +
          "</span>" +
          `<small>${esc(x.label)}</small>` +
        "</div>").join("") + "</div></section>";

    /* ③ TOP 10 */
    const thi = Math.max(1, top.length ? top[0].meets.length : 1);
    const rank = '<section class="pbox"><h4>가장 자주 만난 열 분</h4>' +
      '<ol class="ptop">' + top.map((p, i) => {
        const n = p.meets.length;
        return `<li><em>${i + 1}</em>` +
          `<button type="button" class="ptop__go" data-k="${esc(p.key)}">` +
            `<b>${esc(p.key)}</b>` +
            (p.org ? `<span class="ptop__org">${esc(p.org)}</span>` : "") +
          "</button>" +
          `<span class="ptop__bar"><i style="width:${Math.round(n / thi * 100)}%"></i></span>` +
          `<span class="ptop__n">${n}번</span></li>`;
      }).join("") + "</ol></section>";

    /* ④ 낱말 구름 — 사람 · 기관 · 행사 */
    const clouds = cloudsHtml(rs);
    const cloud = (title, arr, kind) => {
      const sc = ST.scale(arr);
      return '<div class="pcloud"><h5>' + esc(title) + "</h5>" +
        (sc.length
          ? '<div class="pcloud__in">' + sc.map((w) =>
              `<button type="button" class="pw" data-kind="${kind}" ` +
                `data-w="${esc(w.word)}" title="${esc(w.word)} — ${w.n}번" ` +
                `style="font-size:${(0.78 + w.t * 1.15).toFixed(2)}rem;` +
                `opacity:${(0.55 + w.t * 0.45).toFixed(2)}">` +
              esc(w.word) + "</button>").join("") + "</div>"
          : '<p class="pcloud__no">아직 모인 말이 없습니다.</p>') +
        "</div>";
    };
    void cloud;

    /* 이 셈이 어느 자료를 다루는지 — 기간·건수·게시판을 밝혀 둡니다.
       기간이 안 적힌 그림은 읽는 사람이 「요즘 것」 으로 오해합니다. */
    const sp = ST.span(rs);
    const dot = (d) => (d || "").replace(/-/g, ".");
    const catBits = Object.entries(sp.byCat)
      .sort((a, b) => b[1] - a[1])
      .map(([k, n]) => (CAT_NAME[k] || k) + " " + n + "건").join(" · ");
    const desc = sp.count
      ? '<p class="pdesc">이 셈판은 「만난 사람」 칸이 있는 글 <b>' + sp.count + "건</b>을 봅니다 — " +
        "<b>" + dot(sp.from) + " ~ " + dot(sp.to) + "</b>" +
        (sp.months > 1 ? " (" + ST.spanWord(sp.months) + " 치)" : "") +
        (catBits ? " · " + catBits : "") + ".<br>" +
        "「지난 열두 달」 막대만 최근 12개월이고, " +
        "TOP 10 · 관계망 · 낱말 구름은 이 기간 <b>전체</b>를 셉니다.</p>"
      : "";

    /* ⑤ 관계망 — 점은 사람, 글자 점은 기관·주제, 선은 함께한 횟수 */
    const hasAlma = !!(almaSet && almaSet.size);
    const net = '<section class="pbox"><h4>관계망' +
      '<span class="phint">점 = 사람 (크기·선 굵기 = 만난 횟수, 이름은 잔글씨) · ' +
      '글자 점 = <i class="plg plg--theme"></i>연구 주제 · ' +
      '<i class="plg plg--org"></i>기관 · <i class="plg plg--topic"></i>행사 주제' +
      (hasAlma ? ' · <i class="plg plg--alma"></i>동경대 동문' : "") +
      ' · 점을 누르면 그 사람·그 말로 갑니다</span></h4>' +
      '<div class="pnet"><canvas id="pNet"></canvas>' +
      '<div class="pnet__tip" id="pNetTip" hidden></div>' +
      '<div class="pnet__card" id="pNetCard" hidden></div></div>' +
      /* 그림의 출처 — 보는 날을 기준으로, 어느 자료를 언제까지 센 것인지 */
      '<p class="pnet__src">기준일 <b>' + dot(iso(new Date())) + "</b> (그림을 여는 날마다 다시 셉니다)" +
      (sp.from ? " · 자료 <b>" + dot(sp.from) + " ~ " + dot(sp.to) + "</b> · 글 " + sp.count + "건" : "") +
      " · 출처: 이 게시판의 「만난 사람」·행사명·말머리·제목" +
      (hasAlma
        ? " · 동경대 총동문회 주소록 " + almaSet.size + "명 — 내 컴퓨터 안에서만 이름을 맞춰 보고, 어디로도 보내지 않습니다"
        : "") + "</p></section>";

    return head + desc + net + bars + rank + clouds;
  }

  /* ── 관계망 그리기 ──
     셈(그래프·자리)은 notes-network.js 가 하고, 여기서는 붓질만 합니다. */
  function drawNet(openPerson) {
    const cv = document.getElementById("pNet");
    if (!cv || typeof cv.getContext !== "function") return;   // 시험 틀에서는 조용히
    const box = cv.parentElement;
    const W = Math.max(340, box.clientWidth || 900);
    const H = Math.round(Math.min(560, Math.max(380, W * 0.48)));
    const dpr = window.devicePixelRatio || 1;
    cv.width = W * dpr; cv.height = H * dpr;
    cv.style.height = H + "px";

    /* 동문 명부는 처음 한 번만 읽습니다. 다 읽히면 그림을 새로 그립니다. */
    if (almaSet === null) {
      almaSet = new Set();               // 읽는 동안은 없는 셈 치고 먼저 그립니다
      alumniNames().then((got) => {
        if (got && got.size) {
          almaSet = got;
          if (cur === PEOPLE_CAT && !q.value.trim()) drawPeople();
        }
      }).catch(() => {});
    }
    const g = NW.layout(NW.buildGraph(statRows(), { alumni: almaSet }), W, H);
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    /* alma 의 옅은 파랑은 동경대의 상징색입니다 */
    const COL = { who: "#5c9e4a", org: "#d9822b", topic: "#c95fb0",
                  theme: "#d1493f", alma: "#3d7dc0" };
    const maxW = Math.max(1, ...g.edges.map((e) => e.w));

    function paint(litId) {
      ctx.clearRect(0, 0, W, H);
      /* 선 — 끝점 가운데 글자 점 쪽 빛깔을 따릅니다. 사람끼리면 초록. */
      g.edges.forEach((e) => {
        const a = g.nodes[e.a], b = g.nodes[e.b];
        const lit = litId != null && (e.a === litId || e.b === litId);
        const c = COL[a.type !== "who" ? a.type : b.type];
        ctx.strokeStyle = c;
        ctx.globalAlpha = litId == null
          ? 0.13 + 0.35 * (e.w / maxW)
          : (lit ? 0.75 : 0.05);
        ctx.lineWidth = 0.6 + 2.8 * (e.w / maxW) + (lit ? 0.6 : 0);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      });
      ctx.globalAlpha = 1;
      /* 점 */
      g.nodes.forEach((n) => {
        const dim = litId != null && n.id !== litId &&
          !g.edges.some((e) => (e.a === litId && e.b === n.id) || (e.b === litId && e.a === n.id));
        ctx.globalAlpha = dim ? 0.25 : 1;
        ctx.fillStyle = COL[n.type];
        ctx.beginPath(); ctx.arc(n.x, n.y, n.size, 0, Math.PI * 2); ctx.fill();
        if (n.type !== "who") {
          /* 글자 점 — 흰 테를 둘러 선 위에서도 읽히게 */
          ctx.font = "600 " + Math.round(11 + n.size * 0.45) + "px Pretendard, sans-serif";
          ctx.textAlign = "left"; ctx.textBaseline = "middle";
          const tx = n.x + n.size + 5, ty = n.y;
          ctx.lineWidth = 3.5; ctx.strokeStyle = "rgba(255,255,255,.92)";
          ctx.strokeText(n.label, tx, ty);
          ctx.fillStyle = n.type === "theme" ? COL.theme : "#3a362e";
          ctx.fillText(n.label, tx, ty);
        } else {
          /* 사람 점 — 이름을 작게 아래에 답니다 (기관은 빼고 이름만) */
          ctx.font = "500 9.5px Pretendard, sans-serif";
          ctx.textAlign = "center"; ctx.textBaseline = "top";
          const nm = ST.justName(n.label), ty = n.y + n.size + 2.5;
          ctx.lineWidth = 2.6; ctx.strokeStyle = "rgba(255,255,255,.9)";
          ctx.strokeText(nm, n.x, ty);
          ctx.fillStyle = "#4a4639";
          ctx.fillText(nm, n.x, ty);
        }
      });
      ctx.globalAlpha = 1;
    }
    paint(null);

    /* 어루만지기 — 가까운 점을 찾아 밝히고, 이름을 알려 줍니다 */
    const tip = document.getElementById("pNetTip");
    const near = (mx, my) => {
      let best = null, bd = 1e9;
      g.nodes.forEach((n) => {
        const d = Math.hypot(n.x - mx, n.y - my) - n.size;
        if (d < bd) { bd = d; best = n; }
      });
      return bd <= 8 ? best : null;
    };
    const at = (ev) => {
      const r = cv.getBoundingClientRect();
      return [ev.clientX - r.left, ev.clientY - r.top];
    };
    cv.onmousemove = (ev) => {
      const [mx, my] = at(ev);
      const n = near(mx, my);
      paint(n ? n.id : null);
      cv.style.cursor = n ? "pointer" : "";
      if (!n) { tip.hidden = true; return; }
      tip.hidden = false;
      tip.textContent = n.type === "alma"
        ? "◎ 동경대 동문 — " + n.n + "명"
        : (n.type === "who" ? "○ " : n.type === "org" ? "◈ "
           : n.type === "theme" ? "◆ " : "# ") +
          n.label + " — " + n.n + "번";
      tip.style.left = Math.min(mx + 14, W - 150) + "px";
      tip.style.top = (my + 14) + "px";
    };
    cv.onmouseleave = () => { paint(null); tip.hidden = true; };
    /* ── 점을 누르면 뜨는 작은 카드 ── */
    const card = document.getElementById("pNetCard");
    const hideCard = () => { card.hidden = true; };

    function meetLine(r) {
      return `<button type="button" class="pnc__meet" data-id="${r.id}">` +
        `<span>${r.event_date ? ymd(r.event_date) : ""}</span>` +
        `<b>${esc(r.title)}</b></button>`;
    }

    function showCard(n, mx, my) {
      let head = "", body = "", foot = "";
      if (n.type === "alma") {
        // 내가 만난 사람 가운데 동문 명부와 이름이 같은 분들
        const hit = ST.byPerson(statRows()).filter((p) => almaSet.has(p.key));
        head = '<b class="pnc__name">◎ 동경대 동문</b>';
        body = `<p class="pnc__n">만난 사람 가운데 ${hit.length}명이 명부와 이름이 같습니다</p>` +
          `<p class="pnc__who">${esc(hit.map((p) =>
            p.key + " " + p.meets.length + "번").join(", "))}</p>` +
          '<p class="pnc__n">이름만 맞춰 본 것이라 동명이인일 수 있습니다.</p>';
        foot = "";
      } else if (n.type === "who") {
        // 이 사람과의 만남 — 요즘 것부터 석 줄
        const meets = statRows().filter((r) =>
          ST.peopleOf(r).some((one) => ST.splitPerson(one).name === n.label))
          .sort((a, b) => String(b.event_date || "").localeCompare(String(a.event_date || "")));
        head = `<b class="pnc__name">○ ${esc(n.label)}</b>` +
          (n.org ? `<span class="pnc__org">◈ ${esc(n.org)}</span>` : "") +
          (almaSet && almaSet.has(n.label)
            ? '<span class="pnc__alma">◎ 동경대 동문 명부에 같은 이름이 있습니다</span>' : "");
        body = `<p class="pnc__n">${meets.length}번 만났습니다</p>` +
          meets.slice(0, 3).map(meetLine).join("");
        foot = `<button type="button" class="nbtn nbtn--go pnc__go" data-who="${esc(n.label)}">` +
          "만남 모두 보기 →</button>";
      } else {
        // 기관·주제 — 함께 나온 사람들
        const isOrg = n.type === "org";
        const isTheme = n.type === "theme";
        /* 연구 주제는 점을 만들 때와 똑같은 잣대로 뒤집니다 —
           본문에만 「드론」 이 적힌 글도 이 카드에 나와야 합니다. */
        const hit = statRows().filter((r) => isOrg
          ? (ST.peopleOf(r).some((one) => (ST.splitPerson(one).org || "").includes(n.label)) ||
             [r.event, r.title, r.place].filter(Boolean).join(" ").includes(n.label))
          : isTheme
            ? ST.themesOf(r).indexOf(n.label) >= 0
            : [r.event, r.tag, r.title].filter(Boolean).join(" ").includes(n.label));
        const who = [...new Set(hit.flatMap((r) =>
          ST.peopleOf(r).map((one) => ST.splitPerson(one).name)))];
        head = `<b class="pnc__name">${isOrg ? "◈" : isTheme ? "◆" : "#"} ` +
          `${esc(n.label)}</b>`;
        body = `<p class="pnc__n">${n.n}번 나왔습니다` +
          (who.length ? ` · 함께한 사람 ${who.length}명` : "") + "</p>" +
          (who.length
            ? `<p class="pnc__who">${esc(who.slice(0, 8).join(", "))}` +
              (who.length > 8 ? " …" : "") + "</p>"
            : "") +
          hit.slice(0, 3).map(meetLine).join("");
        /* 연구 주제는 낱말 사전으로 찾은 것이라 「이 말로 찾기」 가 안 통합니다
           (본문에 「K컬처」 가 아니라 「한류」 라고 적혀 있을 수 있으니까요).
           그래서 주제 점에는 그 단추를 두지 않습니다. */
        foot = isTheme ? ""
          : `<button type="button" class="nbtn nbtn--go pnc__go" data-q="${esc(n.label)}">` +
            "이 말로 찾기 →</button>";
      }
      card.innerHTML =
        '<button type="button" class="pnc__x" aria-label="닫기">✕</button>' +
        head + body + `<div class="pnc__foot">${foot}</div>`;
      card.hidden = false;
      // 틀 밖으로 나가지 않게 자리를 잡습니다
      const cw = Math.min(300, W - 24);
      card.style.width = cw + "px";
      card.style.left = Math.max(8, Math.min(mx + 12, W - cw - 8)) + "px";
      card.style.top = Math.max(8, Math.min(my + 12, H - 60)) + "px";

      card.querySelector(".pnc__x").onclick = hideCard;
      card.querySelectorAll(".pnc__meet").forEach((b) =>
        b.addEventListener("click", () =>
          openRow(rows.find((x) => x.id === b.dataset.id))));
      const go = card.querySelector(".pnc__go");
      if (!go) return;
      go.onclick = () => {
        hideCard();
        if (go.dataset.who) { openPerson(go.dataset.who); return; }
        q.value = go.dataset.q;
        drawPeople();
      };
    }

    cv.onclick = (ev) => {
      const [mx, my] = at(ev);
      const n = near(mx, my);
      if (!n) { hideCard(); return; }
      paint(n.id);
      showCard(n, mx, my);
    };
  }

  /* ── 사람들 화면 ──
     위에는 사람마다 쌓인 글 목록 (누르면 본문이 곧바로 열립니다),
     아래에는 만난 사람을 이름만 적은 알약으로 늘어놓습니다. */
  function peopleHtml(hit, s) {
    const posts = rows.filter((r) => r.category === PEOPLE_CAT).filter(match)
      .sort((a, b) => String(a.title).localeCompare(String(b.title), "ko"));

    if (!posts.length && !hit.length) {
      return '<p class="nempty" style="margin:1.4rem 0">그런 사람을 못 찾았습니다.</p>';
    }

    let h = "";
    if (!s) h += peopleStatsHtml();               // 찾는 중이 아닐 때만 셈판
    if (posts.length) {
      h += '<section class="pbox"><h4>' + (s ? "찾은 글" : "사람마다 적어 둔 글") +
        `<span class="phint">${posts.length}건 · 누르면 본문이 열립니다</span></h4>` +
        posts.map(rowHtml).join("") + "</section>";
    }
    if (hit.length) {
      h += '<section class="pbox"><h4>' + (s ? "찾은 사람" : "만난 사람 모두") +
        `<span class="phint">${hit.length}명 · 이름을 누르면 그 분 글을 씁니다 · 🔍 는 그 사람만 보기</span></h4>` +
        '<div class="npeople">' + hit.map((p) => {
          const kw = ST.personKeywords(p.meets, 3);
          return '<div class="nperson">' +
            `<button type="button" class="nperson__name" data-write="${esc(p.key)}" data-label="${esc(p.label)}" ` +
              `title="${esc(p.label)}${kw.length ? " — " + esc(kw.join(" · ")) : ""} · 누르면 이 분 글 쓰기">` +
              `<b>${esc(ST.justName(p.label || p.key))}</b>` +
              `<span class="n">${p.meets.length}</span>` +
              ((p.notes && p.notes.length)
                ? `<span class="n n--note" title="적어 둔 글">✎${p.notes.length}</span>`
                : "") + "</button>" +
            `<button type="button" class="nperson__find" data-k="${esc(p.key)}" title="이 사람만 보기">🔍</button>` +
          "</div>"; }).join("") + "</div></section>";
    }
    return h;
  }

  /** 셈판과 알약에 손을 달아 줍니다 */
  function wirePeople() {
    /* 이름을 누르면 그 사람만 남깁니다. 적어 둔 글은 이미 카드에 펼쳐져 있으니
       한 번 더 누를 일이 없습니다. 다시 보려면 찾는 칸을 비우시면 됩니다. */
    const openPerson = (k) => {
      openWho = k;
      if (peopleTab === "net") peopleTab = "list";   // 관계망에서 눌렀으면 사람들로
      q.value = k;
      drawPeople();
      if (list.scrollIntoView) list.scrollIntoView({ block: "start", behavior: "smooth" });
    };
    if (peopleTab === "net") drawNet(openPerson);   // 관계망은 그 갈래에서만
    /* 이름을 누르면 그 분 글을 씁니다 — 사람들 게시판 글이 있으면 그것을, 없으면 새 글에
       이름·소속을 채워 엽니다. 「사람이름 박스를 클릭하면 해당 사람에 대한 글을 쓸 수 있도록」 */
    const writeAbout = (key, label) => {
      const post = rows.find((r) => r.category === PEOPLE_CAT &&
        String(r.title || "").trim().split(/\s+/)[0] === key);
      if (post) { open(post); return; }
      if (!isAdmin) { openPerson(key); return; }
      open(null);
      try {
        mCat.value = PEOPLE_CAT;
        mCat.dispatchEvent(new Event("change"));
        document.getElementById("nmT").value = (label || key).slice(0, 120);
        const w = document.getElementById("nmW");
        if (w) w.value = key;
      } catch (e) {}
    };
    list.querySelectorAll("[data-write]").forEach((b) =>
      b.addEventListener("click", () => writeAbout(b.dataset.write, b.dataset.label)));
    list.querySelectorAll(".nperson__find").forEach((b) =>
      b.addEventListener("click", () => openPerson(b.dataset.k)));
    /* 위쪽 글 목록도 여느 게시판처럼 눌러 열고 지울 수 있게 */
    list.querySelectorAll(".nrow__open").forEach((b) =>
      b.addEventListener("click", () => openRow(rows.find((x) => x.id === b.dataset.id))));
    list.querySelectorAll(".nrow__del").forEach((b) =>
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        removePost(rows.find((x) => x.id === b.dataset.id), b);
      }));
    list.querySelectorAll(".ptop__go").forEach((b) =>
      b.addEventListener("click", () => openPerson(b.dataset.k)));
    list.querySelectorAll(".pnote").forEach((b) =>
      b.addEventListener("click", () => openRow(rows.find((x) => x.id === b.dataset.id))));
    /* 낱말을 누르면 — 사람이면 그 사람을 펴고, 기관·행사면 그 말로 좁힙니다 */
    list.querySelectorAll(".pw").forEach((b) =>
      b.addEventListener("click", () => {
        if (b.dataset.kind === "who") { openPerson(b.dataset.w); return; }
        q.value = b.dataset.w;
        drawPeople();
      }));
  }

  /* 목록의 한 줄. 사람들 화면에서도 같은 모습으로 씁니다.
     단추 안에 단추를 넣을 수 없어, 줄은 상자로 두고
     「펴 보기」와 「지우기」를 나란히 둡니다. */
  function rowHtml(r) {
    const nf = Array.isArray(r.files) ? r.files.length : 0;
    const sub = [r.event ? "◇ " + esc(r.event) : "",
                 r.place ? "⊙ " + esc(r.place) : "",
                 r.people ? "○ " + esc(r.people) : "",
                 nf ? "□ " + nf : ""].filter(Boolean).join("   ");
    return `<div class="nrow">` +
        `<button type="button" class="nrow__open" data-id="${r.id}">` +
          `<span class="ncat" style="--c:${CAT_COLOR[catOf(r)] || "#888"}">` +
            `${esc(CAT_NAME[catOf(r)] || "")}</span>` +
          `<span class="nrow__main">` +
            `<b>${r.tag ? `<span class="ntag">[${esc(r.tag)}]</span> ` : ""}${esc(r.title)}</b>` +
            (sub ? `<small>${sub}</small>` : "") +
          `</span>` +
          `<span class="nrow__date">${r.event_date ? ymd(r.event_date) : ""}</span>` +
        `</button>` +
        (isAdmin
          ? `<button type="button" class="nrow__del" data-id="${r.id}" ` +
            `title="이 글 지우기" aria-label="${esc(r.title)} 지우기">✕</button>`
          : "") +
      `</div>`;
  }

  function draw() {
    const mk = (k, label) => {
      /* Uploads 는 글이 아니라 「붙임 파일」 을 셉니다 —
         여러 게시판에 흩어진 자료를 모아 보여 주는 화면이라서. */
      /* Uploads 는 글이 아니라 「붙임 파일」 을 셉니다. 게다가 화면이 쓰는
         잣대(파일 이름·글 제목·게시판 이름…)와 같아야 합니다 —
         글 단위 match() 로 세면 「파일 이름에만 있는 말」 을 찾을 때
         단추에는 0 이 붙는데 목록에는 자료가 나오는 어긋남이 생깁니다. */
      const n = k === UPLOADS_CAT
        ? UP.pickFiles(UP.fileRows(rows, CAT_NAME), "all", q.value, "all").length
        : (k === "all" ? rows : rows.filter((r) => catOf(r) === k)).filter(match).length;
      return `<button type="button" data-k="${k}"${k === cur ? ' class="on"' : ""}>` +
             `${esc(label)}<span class="n">${n}</span></button>`;
    };
    tabs.innerHTML = (isAdmin ? mk("all", "전체") : "") +
      VIEW.map(([k, v]) => mk(k, v)).join("");
    tabs.querySelectorAll("button").forEach((b) =>
      b.addEventListener("click", () => {
        cur = b.dataset.k;
        const p = new URLSearchParams(location.search);
        if (cur === "all") p.delete("cat"); else p.set("cat", cur);
        history.replaceState(null, "", location.pathname + (p.toString() ? "?" + p : ""));
        draw();
        autoCal();
      }));

    const l = shown();
    countEl.textContent = searching()
      ? `「${q.value.trim()}」 — 모든 게시판에서 ${l.length}건`
      : `${cur === "all" ? "전체" : CAT_NAME[cur] || ""} ${l.length}건` +
        (rows.length !== l.length ? ` · 모두 ${rows.length}건` : "");

    // Diary 일 때만 머리그림을 폅니다. 그때는 위 머리 칸을 접어 자리를 내줍니다.
    const dbg = document.getElementById("nDiaryBg");
    const isDiary = (cur === "diary");
    if (dbg) dbg.hidden = !isDiary;
    document.body.classList.toggle("diary-on", isDiary);

    if (!calBox.hidden) drawCal();

    // 「사람들」 과 「Uploads」 는 글 목록이 아니라 찾아보기 화면입니다
    const sw0 = document.getElementById("nPeopleSw");
    if (sw0) sw0.hidden = (BROWSE_CATS.indexOf(cur) < 0);
    /* 글을 기준으로 도는 단추들은 찾아보기 화면에서 뜻이 없습니다 */
    const offOnBrowse = ["nXls", "nCal", "nFill"];
    offOnBrowse.forEach((id) => {
      const b = document.getElementById(id);
      if (b) b.hidden = (cur === UPLOADS_CAT);
    });
    if (cur === PEOPLE_CAT) { drawPeople(); return; }
    if (cur === UPLOADS_CAT) { drawUploads(); return; }

    if (!l.length) {
      list.innerHTML = "";
      emptyEl.hidden = false;
      if (q.value.trim()) {
        emptyEl.textContent = "찾으시는 글이 없습니다.";
      } else if (rows.length) {
        emptyEl.textContent = "이 갈래에는 글이 없습니다.";
      } else if (dbAdmin === false) {
        /* 자료 쪽에서 관리자로 보지 않으면 오류 없이 0건으로 옵니다.
           「글이 없다」와 「못 보게 막혔다」를 가려 드립니다. */
        emptyEl.innerHTML =
          "<b>글이 없는 게 아니라, 지금 계정이 자료 쪽에서 관리자로 잡히지 않았습니다.</b><br>" +
          "들어온 계정 : " + esc(mail || "(모름)") + "<br>" +
          "Supabase SQL Editor 에서 <b>auth/roles_setup.sql</b> 을 한 번 돌리시면 " +
          "이 계정이 관리자가 되고 글이 다시 보입니다.";
      } else {
        emptyEl.textContent = "아직 적어둔 글이 없습니다.";
      }
      return;
    }
    emptyEl.hidden = true;
    list.innerHTML = l.map(rowHtml).join("");

    list.querySelectorAll(".nrow__open").forEach((btn) =>
      btn.addEventListener("click", () => openRow(rows.find((x) => x.id === btn.dataset.id))));
    list.querySelectorAll(".nrow__del").forEach((btn) =>
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        removePost(rows.find((x) => x.id === btn.dataset.id), btn);
      }));
  }

  /* ── 글 지우기 ──
     붙임 파일도 보관함에서 함께 치웁니다. 안 그러면 아무도 안 보는
     파일만 보관함에 쌓입니다. */
  async function removePost(r, btn) {
    if (!r) return false;
    const nf = Array.isArray(r.files) ? r.files.length : 0;
    if (!confirm(`「${r.title}」 을 지울까요?` +
                 (nf ? `${String.fromCharCode(10)}붙임 파일 ${nf}개도 함께 지웁니다.` : "") +
                 `${String.fromCharCode(10)}되돌릴 수 없습니다.`)) return false;
    if (btn) btn.disabled = true;
    const { error } = await sb.from("notes").delete().eq("id", r.id);
    if (error) {
      alert(friendly(error.message));
      if (btn) btn.disabled = false;
      return false;
    }
    // 글이 지워진 뒤에 파일을 치웁니다 (실패해도 글은 이미 없어졌습니다).
    //   다른 글이 같은 파일을 함께 쓰고 있으면(일정 글 ↔ 회의록 게시판) 보관함에 그대로 둡니다 —
    //   한쪽을 지웠다고 다른 쪽 붙임이 깨지면 안 됩니다.
    const shared = (path) => rows.some((o) =>
      o && String(o.id) !== String(r.id) &&
      (Array.isArray(o.files) ? o.files : []).some((g) => g && g.path === path));
    for (const f of (Array.isArray(r.files) ? r.files : [])) {
      if (!f || !f.path || shared(f.path)) continue;
      try { await NF.remove(f.path); } catch (e) {}
    }
    await load();
    return true;
  }

  /* ── 글 하나 자세히 보기 ── */
  async function detail(r) {
    if (!r) return;
    const box = document.getElementById("nDetail");
    const nf = Array.isArray(r.files) ? r.files : [];
    box.innerHTML =
      '<div class="ndet__box">' +
        '<button type="button" class="ndet__x" id="ndX">✕</button>' +
        `<span class="ncat" style="--c:${CAT_COLOR[catOf(r)] || "#888"}">` +
          `${esc(CAT_NAME[catOf(r)] || "")}</span>` +
        `<h3>${r.tag ? `<span class="ntag">[${esc(r.tag)}]</span> ` : ""}${esc(r.title)}</h3>` +
        '<p class="ndet__meta">' +
          (r.event_date ? `<b>${ymd(r.event_date)}</b>` : "") +
          (r.event_time ? ` <b>${esc(r.event_time)}</b>` : "") +
          (r.event ? ` · ◇ ${esc(r.event)}` : "") +
          (r.place ? ` · ⊙ ${esc(r.place)}` : "") +
          (r.contact ? ` · ✆ ${esc(r.contact)}` : "") +
          (r.people ? ` · ○ ${esc(r.people)}` : "") +
        "</p>" +
        (r.body ? `<div class="ndet__body">${esc(r.body).split(String.fromCharCode(10)).join("<br>")}</div>` : "") +
        (nf.length ? '<div class="nfilerow" id="ndFiles"></div>' : "") +
        '<div class="ndet__foot">' +
          (isAdmin ? '<button type="button" class="nbtn" id="ndEdit">✎ 고치기</button>' : "") +
          '<button type="button" class="nbtn" id="ndClose">닫기</button>' +
        "</div>" +
      "</div>";
    box.classList.add("on");

    const shut = () => box.classList.remove("on");
    document.getElementById("ndX").addEventListener("click", shut);
    document.getElementById("ndClose").addEventListener("click", shut);
    // onclick 으로 두어야 볼 때마다 새로 갈립니다 (addEventListener 는 쌓입니다)
    box.onclick = (e) => { if (e.target === box) shut(); };
    const ed = document.getElementById("ndEdit");
    if (ed) ed.addEventListener("click", () => { shut(); open(r); });

    // 붙임 파일 — 비공개라 볼 때마다 임시 주소를 받습니다
    if (nf.length) {
      const wrap = document.getElementById("ndFiles");
      const parts = [];
      for (const f of nf) {
        const u = await NF.signedUrl(f.path);
        if (!u) continue;
        parts.push(f.type === "image"
          ? '<span class="nshotwrap">' +
            `<a href="${u}" target="_blank" rel="noopener" class="nshot">` +
            `<img src="${u}" alt="${esc(f.name)}" loading="lazy"></a>` +
            (isAdmin
              ? `<button type="button" class="nshot__tag" data-tag="${esc(u)}" ` +
                'title="사진 속 얼굴에 이름을 달면 주소록과 9.FACE 에 저장됩니다">' +
                "🙂 얼굴 이름</button>"
              : "") + "</span>"
          : `<a href="${u}" target="_blank" rel="noopener" class="nfile nfile--dl">` +
            `<b>${esc(f.name)}</b><em>${NF.niceSize(f.size || 0)}</em></a>`);
      }
      wrap.innerHTML = parts.join("");
      wrap.querySelectorAll("[data-tag]").forEach((b) =>
        b.addEventListener("click", (ev) => {
          ev.preventDefault(); ev.stopPropagation();
          faceTag(b.dataset.tag, r);
        }));
    }
  }

  /* ── 사진 속 얼굴에 이름 달기 ──
     사진 위에 네모를 두르고 이름을 고르면, 그 자리를 잘라
     그 사람의 얼굴 사진으로 씁니다 (주소록 + 9.FACE 폴더).
     얼굴을 알아보는 일은 하지 않습니다 — 어디가 누구인지는 사람이 정합니다.

     @param host       그려 넣을 자리
     @param url        사진 주소
     @param getPeople  그 글의 「만난 사람」 을 돌려주는 함수 (이름 추천에 씁니다)
  */
  async function mountFaceTag(host, url, getPeople) {
    if (!host) return;
    host.innerHTML =
      '<div class="ftwrap">' +
        '<img class="ftimg" alt="" draggable="false">' +
        '<div class="ftbox" hidden></div>' +
        '<div class="ftmarks"></div>' +
      "</div>" +
      '<div class="ftask" hidden>' +
        '<input type="search" class="ftq" placeholder="이름을 치거나 아래에서 고르세요" ' +
          'autocomplete="off">' +
        '<div class="fthits"></div>' +
      "</div>" +
      '<p class="ftmsg">사진을 여는 중…</p>' +
      '<div class="ftdone" hidden><p class="ftdone__head">이름을 단 얼굴</p>' +
        '<div class="ftdone__list"></div></div>';

    const $ = (c) => host.querySelector(c);
    const img = $(".ftimg"), sel = $(".ftbox"), marks = $(".ftmarks");
    const ask = $(".ftask"), q = $(".ftq"), hits = $(".fthits"), msg = $(".ftmsg");
    const doneBox = $(".ftdone"), doneList = $(".ftdone__list");
    const tags = [];
    let cards = [];

    /* 보관함의 사진은 다른 곳(supabase.co)에서 옵니다.
       그대로 canvas 에 그리면 「더렵혀져(tainted)」 잘라낼 수 없습니다
       — Tainted canvases may not be exported.
       그래서 먼저 받아 와 내 쪽 주소(blob:)로 바꿔 그립니다. */
    let src = url, mine = false;
    if (!/^blob:|^data:/i.test(url)) {
      try {
        const r = await fetch(url, { mode: "cors", credentials: "omit" });
        if (r.ok) { src = URL.createObjectURL(await r.blob()); mine = true; }
      } catch (e) { /* 못 받으면 아래에서 알려 드립니다 */ }
    } else { mine = true; }
    img.src = src;
    await new Promise((ok) => {
      if (img.complete && img.naturalWidth) return ok();
      img.onload = ok; img.onerror = ok;
    });
    msg.textContent = !img.naturalWidth
      ? "사진을 열지 못했습니다."
      : mine
        ? "얼굴을 네모로 두르세요."
        : "사진은 보이지만 잘라낼 수 없습니다 — 보관함에서 그림을 받아오지 못했습니다. " +
          "잠시 뒤 다시 열어 보세요.";
    if (mine && src !== url) host.__revoke = () => URL.revokeObjectURL(src);
    try { cards = await addrCards(); } catch (e) {}
    /* 파일 이름을 「이름_소속」 으로 짓기 위해 소속을 찾습니다 */
    const orgOf = (n) => {
      const k = CD.keyOf(n);
      const hit = cards.find((c) => CD.keyOf(c.name) === k);
      return (hit && hit.company) || "";
    };

    let from = null, cur = null;
    const at = (e) => {
      const r0 = img.getBoundingClientRect();
      return { x: e.clientX - r0.left, y: e.clientY - r0.top };
    };
    const place = (el, b) => {
      const r0 = img.getBoundingClientRect();
      el.style.left = (b.x * r0.width) + "px";
      el.style.top = (b.y * r0.height) + "px";
      el.style.width = (b.w * r0.width) + "px";
      el.style.height = (b.h * r0.height) + "px";
    };

    img.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      from = at(e); cur = null; ask.hidden = true; sel.hidden = true;
      try { img.setPointerCapture(e.pointerId); } catch (x) {}
    });
    img.addEventListener("pointermove", (e) => {
      if (!from) return;
      const r0 = img.getBoundingClientRect();
      const b = FT.boxFromDrag(from, at(e), r0.width, r0.height);
      if (!b) return;
      cur = b; sel.hidden = false; place(sel, b);
    });
    const done = () => {
      if (!from) return;
      from = null;
      if (!cur) { sel.hidden = true; return; }
      ask.hidden = false;
      q.value = ""; showHits("");
      try { q.focus({ preventScroll: true }); } catch (x) {}
    };
    img.addEventListener("pointerup", done);
    img.addEventListener("pointercancel", done);

    function showHits(text) {
      const people = typeof getPeople === "function" ? getPeople() : "";
      /* 동명이인이면 소속·직함을 같이 보여 골라 잡게 합니다 */
      const list = FT.nameHints(people, CD.splitPeople, cards, text);
      hits.innerHTML = list.length
        ? list.map((x, i) =>
            '<button type="button" class="fthit' + (x.here ? " here" : "") + (x.twin ? " twin" : "") +
            '" data-i="' + i + '">' + esc(x.name) +
            (x.twin && (x.org || x.title)
              ? "<small>" + esc([x.org, x.title].filter(Boolean).join(" · ")) + "</small>" : "") +
            (x.here ? "<em>이 자리</em>" : "") + "</button>").join("")
        : '<span class="ftnone">치신 이름을 그대로 씁니다 — Enter</span>';
      hits.querySelectorAll(".fthit").forEach((b) =>
        b.addEventListener("click", () => {
          const x = list[+b.dataset.i];
          take(x.name, x.twin ? x.org : "");
        }));
    }
    q.addEventListener("input", () => showHits(q.value));
    q.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      const t = q.value.trim();
      if (t) take(t);
    });

    async function take(name, pickedOrg) {
      if (!cur || !name) return;
      const at2 = cur;
      msg.textContent = "자르는 중…";
      ask.hidden = true; sel.hidden = true; cur = null;
      try {
        const blob = await cropFace(img, at2);
        /* 동명이인을 골라 잡았으면 소속까지 열쇠에 넣어 그분에게만 붙입니다 */
        await addrSavePhoto(name, blob, pickedOrg || undefined);
        /* 파일 이름은 「이름_소속」 — 동명이인을 눈으로 가릴 수 있게.
           다시 읽을 때는 밑줄 앞만 보므로 같은 사람으로 되찾힙니다. */
        const org = pickedOrg || orgOf(name);
        const saved = await addrToFolder(org ? name + "_" + org : name, blob);
        tags.push({ name: name, box: at2 });
        drawMarks();
        addDone(name, blob, saved);
        msg.textContent = saved
          ? name + " — 주소록과 9.FACE 폴더(" + saved + ")에 넣었습니다."
          : name + " — 주소록에 넣었습니다. " +
            "(폴더에도 남기시려면 주소록에서 「🙂 얼굴 사진 폴더」 로 9.FACE 를 골라 주세요)";
      } catch (e) {
        msg.textContent = "자르지 못했습니다 — " + (e && e.message);
      }
    }

    /* 이름을 단 얼굴을 사진 아래에 하나씩 쌓습니다 —
       무엇을 넣었는지 눈으로 확인할 수 있어야 합니다. */
    function addDone(name, blob, savedName) {
      doneBox.hidden = false;
      const el = document.createElement("span");
      el.className = "ftface";
      const url = URL.createObjectURL(blob);
      el.innerHTML = '<img src="' + url + '" alt="">' +
        "<b>" + esc(name) + "</b>" +
        '<small>' + (savedName ? esc(savedName) : "주소록에만") + "</small>" +
        '<button type="button" class="ftface__x" title="이 얼굴 되돌리기">✕</button>';
      el.querySelector(".ftface__x").addEventListener("click", async () => {
        try { await addrDropPhoto(name); } catch (e) {}
        const i = tags.findIndex((t) => t.name === name);
        if (i >= 0) tags.splice(i, 1);
        drawMarks();
        URL.revokeObjectURL(url);
        el.remove();
        if (!doneList.children.length) doneBox.hidden = true;
        msg.textContent = name + " — 되돌렸습니다. " +
          "(9.FACE 폴더에 저장된 파일은 그대로 남습니다)";
      });
      doneList.appendChild(el);
    }

    function drawMarks() {
      marks.innerHTML = "";
      tags.forEach((t) => {
        const el = document.createElement("span");
        el.className = "ftmark";
        el.innerHTML = "<b>" + esc(t.name) + "</b>";
        marks.appendChild(el);
        place(el, t.box);
      });
    }
    const onResize = () => drawMarks();
    window.addEventListener("resize", onResize);
    host.__offResize = () => window.removeEventListener("resize", onResize);
  }

  /** 창을 띄워 얼굴에 이름을 답니다 (글 자세히 보기에서 씁니다) */
  function faceTag(url, row) {
    const box = document.getElementById("nFace");
    box.querySelector(".ndet__box").innerHTML =
      '<button type="button" class="ndet__x" aria-label="닫기">✕</button>' +
      "<h3>사진 속 얼굴에 이름 달기</h3>" +
      '<div id="ftHost"></div>';
    box.classList.add("on");
    const host = document.getElementById("ftHost");
    mountFaceTag(host, url, () => (row && row.people) || "");
    box.onclick = (e) => {
      if (e.target === box || e.target.closest(".ndet__x")) {
        box.classList.remove("on");
        if (host.__offResize) host.__offResize();
        if (host.__revoke) host.__revoke();
      }
    };
  }

  /** 네모 자리를 잘라 작은 그림으로 만듭니다 */
  async function cropFace(img, boxRatio) {
    const nw = img.naturalWidth || img.width;
    const nh = img.naturalHeight || img.height;
    const r = FT.cropRect(boxRatio, nw, nh);
    if (!r) throw new Error("자를 자리를 못 찾았습니다");
    const size = FT.fitSize(r.w, r.h, 480);
    const c = document.createElement("canvas");
    c.width = size.w; c.height = size.h;
    c.getContext("2d").drawImage(img, r.x, r.y, r.w, r.h, 0, 0, size.w, size.h);
    try {
      return await new Promise((ok, no) =>
        c.toBlob((b) => (b ? ok(b) : no(new Error("그림으로 못 만들었습니다"))),
                 "image/jpeg", 0.9));
    } catch (e) {
      if (/taint/i.test(e && e.message)) {
        throw new Error("보관함에서 그림을 받아오지 못해 자를 수 없습니다. " +
                        "창을 닫고 다시 열어 보세요.");
      }
      throw e;
    }
  }

  /* ── 달력 ── */
  /* 달력 칸의 빈 곳(항목·숫자 말고)을 누르면 그날을 모아 봅니다.
     calBox 는 안(innerHTML)만 갈리는 그릇이라 여기 한 번만 겁니다. */
  calBox.addEventListener("click", (e) => {
    if (e.target.closest("button")) return;     // 일정·숫자·이동 단추는 제 일을 합니다
    const cell = e.target.closest(".ccell");
    if (cell && cell.dataset.day) dayView(cell.dataset.day);
  });

  /* 날짜 창을 열 때마다 하나씩 올립니다.
     동경대 기록은 바깥에서 받아 오느라 늦게 옵니다. 그 사이에 다른 날짜를
     열면, 늦게 온 답이 새 창에 붙어 「9월 5일」 자리에 9월 1일 기록이
     그려질 수 있습니다. 번호가 어긋나면 조용히 물러납니다. */
  let dayGen = 0;

  /* ── 그날 만난 사람의 명함 ──
     일정에 적힌 「만난 사람」 을 내 명함첩과 맞춰, 걸리면 명함을 얹습니다.
     명함첩은 내 컴퓨터의 엑셀이라 어디로도 나가지 않습니다.
     폴더를 아직 안 고르셨으면 아무것도 안 보입니다 (조용히). */
  let cardIdx = null;                  // 이 탭에서 한 번만 만듭니다

  async function drawDayCards(key, mine) {
    const box = document.getElementById("nDayCards");
    if (!box) return;
    box.innerHTML = "";
    if (!isAdmin || !mine.length) return;
    const gen = dayGen;                // 그 사이 다른 날을 열었으면 버립니다
    try {
      if (!cardIdx) cardIdx = CD.buildIndex(await addrCards());
      if (gen !== dayGen) return;
      const hits = CD.cardsForDay(mine, cardIdx);
      if (!hits.length) return;
      box.innerHTML =
        `<p class="ndet__meta ncard__head">이날 만난 분 ${hits.length}명 — 명함첩에서</p>` +
        '<div class="ncards">' + hits.map(cardHtml).join("") + "</div>";
      box.querySelectorAll(".ncard").forEach((el) =>
        el.addEventListener("click", () => {
          const h = hits[+el.dataset.i];
          if (h) showCard(h);
        }));
      /* 00.주소록/명함사진/ 에 넣어 두신 그림이 있으면 얹습니다.
         없으면 글자 명함 그대로입니다 (조용히). */
      hits.forEach(async (h, i) => {
        try {
          const u = await addrPhoto(h.name);
          if (!u || gen !== dayGen) return;
          const el = box.querySelector('.ncard[data-i="' + i + '"] .ncard__face');
          if (el) el.insertAdjacentHTML("afterbegin",
            '<img class="ncard__photo" src="' + u + '" alt="" loading="lazy">');
        } catch (e) {}
      });
    } catch (e) { /* 명함첩이 없어도 달력은 그대로 */ }
  }

  /** 명함 한 장 — 리멤버 엑셀에는 스캔 그림이 없어 글자로 그립니다.
      뒷날 그림이 생기면 face.image 자리에 그대로 들어갑니다. */
  function cardHtml(hit, i) {
    const c = hit.one || hit.cards[0];
    const f = CD.cardFace(c);
    const many = hit.cards.length > 1;
    return `<button type="button" class="ncard" data-i="${i}" ` +
      `title="${esc(f.name)} — 눌러서 자세히">` +
      (f.image
        ? `<img class="ncard__img" src="${esc(f.image)}" alt="${esc(f.name)} 명함" loading="lazy">`
        : '<span class="ncard__face">' +
          `<b class="ncard__name">${esc(f.name)}` +
            (f.title ? `<em>${esc(f.title)}</em>` : "") + "</b>" +
          (f.company ? `<span class="ncard__co">${esc(f.company)}</span>` : "") +
          (f.dept ? `<span class="ncard__dept">${esc(f.dept)}</span>` : "") +
          (f.lines.length ? `<span class="ncard__tel">${esc(f.lines[0])}</span>` : "") +
        "</span>") +
      (many ? `<span class="ncard__many">같은 이름 ${hit.cards.length}장</span>` : "") +
    "</button>";
  }

  /** 명함을 누르면 그 사람의 자세한 것을 폅니다 */
  function showCard(hit) {
    const box = document.getElementById("nCard");
    box.querySelector(".ndet__box").innerHTML =
      '<button type="button" class="ndet__x" aria-label="닫기">✕</button>' +
      `<h3>${esc(hit.name)}</h3>` +
      (hit.cards.length > 1
        ? `<p class="ndet__meta">같은 이름으로 ${hit.cards.length}장이 있습니다.</p>` : "") +
      hit.cards.map((c) => {
        const f = CD.cardFace(c);
        return '<div class="ncard__full">' +
          `<p class="ncard__full-top"><b>${esc(f.company || "(회사 없음)")}</b>` +
            (f.title ? ` · ${esc(f.title)}` : "") + "</p>" +
          "<dl>" + CD.cardDetail(c).map(([k, v]) =>
            `<dt>${esc(k)}</dt><dd>${
              /메일/.test(k) ? `<a href="mailto:${esc(v)}">${esc(v)}</a>`
              : /폰|직통/.test(k) ? `<a href="tel:${esc(v.replace(/[^0-9+]/g, ""))}">${esc(v)}</a>`
              : esc(v)}</dd>`).join("") + "</dl>" +
        "</div>";
      }).join("") +
      /* 이 사람과 만난 자리 — 사람들 화면과 같은 셈을 씁니다 */
      (() => {
        const meets = statRows().filter((r) =>
          CD.splitPeople(r.people).some((n) => CD.keyOf(n) === CD.keyOf(hit.name)));
        if (!meets.length) return "";
        return `<p class="ndet__meta">이 분과 만난 자리 ${meets.length}번</p>` +
          '<div class="nperson__meets">' + meets.slice(0, 8).map((r) =>
            `<button type="button" class="npmeet" data-open="${r.id}">` +
              `<span class="ncat" style="--c:${CAT_COLOR[catOf(r)] || "#888"}">` +
                `${esc(CAT_NAME[catOf(r)] || "")}</span>` +
              `<span class="npmeet__t"><b>${esc(r.title)}</b></span>` +
              `<span class="npmeet__d">${r.event_date ? esc(ymd(r.event_date)) : ""}</span>` +
            "</button>").join("") + "</div>";
      })();

    box.classList.add("on");
    /* 사진이 있으면 제목 옆에 둥글게 */
    addrPhoto(hit.name).then((u) => {
      if (!u) return;
      const h3 = box.querySelector("h3");
      if (h3) h3.insertAdjacentHTML("afterbegin",
        '<img class="ncard__photo ncard__photo--big" src="' + u + '" alt="">');
    }).catch(() => {});
    box.onclick = (e) => {
      if (e.target === box || e.target.closest(".ndet__x")) {
        box.classList.remove("on"); return;
      }
      const go = e.target.closest("[data-open]");
      if (go) {
        box.classList.remove("on");
        document.getElementById("nDay").classList.remove("on");
        openRow(rows.find((r) => String(r.id) === go.dataset.open));
      }
    };
  }

  /** 글 창의 「만난 사람」·본문에 적힌 사람 가운데 명함첩(주소록)에 있는 분을 알약으로 늘어놓습니다 —
   *  누르면 그 분 명함(주소록 정보)이 열립니다.
   *  「해당 내용에 내가 만난 사람들이 있으면 그 이름을 클릭하면 주소록 정보로 링크되서 내용을 열 수 있게」
   *  만난 사람 칸의 이름은 모두, 본문은 석 자 이상 이름만(두 자 이름은 흔한 낱말과 겹칩니다). */
  let whoGen = 0;
  async function linkPeopleForm(row) {
    const box = document.getElementById("nmWho");
    if (!box) return;
    box.hidden = true; box.innerHTML = "";
    if (!isAdmin) return;
    const gen = ++whoGen;
    try {
      if (!cardIdx) cardIdx = CD.buildIndex(await addrCards());
    } catch (e) { return; }
    if (gen !== whoGen || !cardIdx || !cardIdx.size) return;
    const people = document.getElementById("nmW").value;
    const body = document.getElementById("nmB").value;
    const hits = new Map();
    CD.matchPeople(people, cardIdx).forEach((h) => hits.set(h.name, h));
    if (body) {
      cardIdx.forEach((cards, k) => {
        const name = cards[0] && cards[0].name;
        if (!name || name.length < 3 || hits.has(name)) return;
        if (body.indexOf(name) >= 0) hits.set(name, { name, cards, one: cards.length === 1 ? cards[0] : null });
      });
    }
    if (!hits.size) return;
    const list = [...hits.values()];
    box.innerHTML = '<span class="npl-lab">명함</span>' + list.map((h, i) => {
      const f = CD.cardFace(h.one || h.cards[0]);
      return '<button type="button" class="npl" data-i="' + i + '" title="' + esc(h.name) + (f.company ? " · " + esc(f.company) : "") + ' — 명함 보기">' +
        esc(h.name) + (f.company ? '<small>' + esc(f.company) + '</small>' : "") + "</button>";
    }).join("");
    box.hidden = false;
    box.querySelectorAll(".npl").forEach((b) => b.addEventListener("click", (e) => {
      e.preventDefault(); e.stopPropagation();
      const h = list[+b.dataset.i];
      if (h) showCard(h);
    }));
  }
  /* 만난 사람·본문을 고치면 알약도 따라갑니다 (조용히, 잠깐 뒤에) */
  let whoTimer = null;
  ["nmW", "nmB"].forEach((id) => document.getElementById(id).addEventListener("input", () => {
    clearTimeout(whoTimer); whoTimer = setTimeout(() => linkPeopleForm(null), 600);
  }));

  /** 그날의 모든 일정을 한 창에 — 내 글과 구글 일정을 함께 폅니다 */
  function dayView(key) {
    dayGen += 1;
    const dbox = document.getElementById("nDay");
    const mine = rows.filter((r) => (r.event_date || "").slice(0, 10) === key)
      .sort((a, b) => String(a.event_time || "99:99").localeCompare(String(b.event_time || "99:99")));
    const g = gShown().filter((x) => x.date === key);
    const d = new Date(key + "T00:00:00");

    dbox.querySelector(".ndet__box").innerHTML =
      '<button type="button" class="ndet__x" aria-label="닫기">✕</button>' +
      `<h3>${key.replace(/-/g, ".")} (${WEEK[d.getDay()]})</h3>` +
      `<p class="ndet__meta">내 글 ${mine.length}건` +
        (g.length ? ` · 구글 일정 ${g.length}건` : "") + "</p>" +
      '<div class="nperson__meets">' +
      mine.map((r) =>
        `<button type="button" class="npmeet" data-open="${r.id}">` +
          `<span class="ncat" style="--c:${CAT_COLOR[catOf(r)] || "#888"}">` +
            `${esc(CAT_NAME[catOf(r)] || "")}</span>` +
          `<span class="npmeet__t"><b>${esc(r.title)}</b>` +
            ((r.place || r.people)
              ? `<small>${r.place ? "⊙ " + esc(r.place) : ""}` +
                `${r.place && r.people ? "   " : ""}` +
                `${r.people ? "○ " + esc(r.people) : ""}</small>` : "") +
          "</span>" +
          `<span class="npmeet__d">${r.event_time ? esc(r.event_time) : ""}</span>` +
        "</button>").join("") +
      g.map((x, gi) =>
        `<button type="button" class="npmeet" data-gi="${gi}">` +
          `<span class="ncat" style="--c:${esc(x.color || "#4285f4")}">구글</span>` +
          `<span class="npmeet__t"><b>${esc(x.title)}</b>` +
            ((x.place || x.cal)
              ? `<small>${x.place ? "⊙ " + esc(x.place) : ""}` +
                `${x.place && x.cal ? "   " : ""}${x.cal ? esc(x.cal) : ""}</small>` : "") +
          "</span>" +
          `<span class="npmeet__d">${x.time ? esc(x.time) : ""}</span>` +
        "</button>").join("") +
      ((!mine.length && !g.length)
        ? '<p class="nempty" style="margin:.6rem 0">이날은 잡힌 일정이 없습니다.</p>' : "") +
      "</div>" +
      /* 동경대 쪽 기록이 들어올 자리 — 있을 때만 채웁니다 */
      '<div id="nDayUT"></div>' +
      (isAdmin
        ? '<div class="ndet__foot">' +
          '<button type="button" class="nbtn" data-write="diary">✎ 이날 일기</button>' +
          '<button type="button" class="nbtn nbtn--go" data-write="schedule">📅 이날 일정 쓰기</button>' +
          "</div>"
        : "");

    dbox.classList.add("on");
    drawDayCards(key, mine);         // 그날 만난 사람의 명함 (조용히)
    drawUTokyo(key);                 // 그날 동경대에 남긴 내 기록 (조용히)
    /* 듣는 이가 쌓이지 않게 onclick 하나로 받습니다 (자세히 보기와 같은 까닭) */
    dbox.onclick = (e2) => {
      if (e2.target === dbox || e2.target.closest(".ndet__x")) {
        dbox.classList.remove("on"); return;
      }
      const o = e2.target.closest("[data-open]");
      if (o) {
        const r = rows.find((x) => String(x.id) === o.dataset.open);
        if (r) { dbox.classList.remove("on"); openRow(r); }
        return;
      }
      const gb = e2.target.closest("[data-gi]");
      if (gb && isAdmin) {
        const x = g[+gb.dataset.gi];
        if (x) { dbox.classList.remove("on"); fromGoogle(x); }
        return;
      }
      const w = e2.target.closest("[data-write]");
      if (w) {
        dbox.classList.remove("on");
        if (w.dataset.write === "diary") { newDiary(key); return; }
        open(null);
        mCat.value = "schedule";
        syncTag();
        document.getElementById("nmD").value = ymd(key);
      }
    };
  }

  /* ── 그날 동경대에 남긴 내 기록 ──────────────────────────
     동문회 홈페이지(u-tokyo.kr)는 다른 Supabase 프로젝트라 연결이 따로입니다.
     글을 옮겨 오지 않고 제목만 보여 주며, 누르면 그쪽 글로 넘어갑니다.
     이어져 있지 않거나 그날 남긴 것이 없으면 아무것도 그리지 않습니다. */
  async function drawUTokyo(key) {
    const mine = dayGen;                     // 이 그리기가 어느 창의 것인지
    const box = document.getElementById("nDayUT");
    if (!box) return;
    box.innerHTML = "";
    if (!isAdmin) return;                    // 남의 기록을 보여 줄 일이 없습니다

    let rec = null;
    try { rec = await UT.dayRecords(key); } catch (e) { return; }
    if (mine !== dayGen || !box.isConnected) return;   // 그 사이 다른 날짜가 열렸습니다
    const linked = !!(await UT.me().catch(() => null));
    if (mine !== dayGen || !box.isConnected) return;

    if (!linked) { box.innerHTML = utLoginHtml(); wireUTLogin(key); return; }
    if (!rec || !UT.total(rec)) return;      // 그날 남긴 것이 없으면 조용히

    const row = (href, tagText, tagColor, title, sub) =>
      `<a class="npmeet" href="${esc(href)}" target="_blank" rel="noopener">` +
        `<span class="ncat" style="--c:${tagColor}">${esc(tagText)}</span>` +
        `<span class="npmeet__t"><b>${esc(title)}</b>` +
        (sub ? `<small>${esc(sub)}</small>` : "") + "</span>" +
        '<span class="npmeet__d">↗</span></a>';

    box.innerHTML =
      '<h4 class="utday__h">동경대에 남긴 기록' +
        `<span class="utday__n">${UT.total(rec)}건</span>` +
        '<button type="button" class="utday__out" title="동경대 연결 끊기">연결 끊기</button></h4>' +
      '<div class="nperson__meets">' +
      rec.posts.map((x) =>
        row(UT.postUrl(x.id, x.org), "글", "#c9a24b", x.title || "(제목 없음)", "")).join("") +
      rec.comments.map((x) =>
        row(UT.postUrl(x.post_id), "댓글", "#5c9e4a",
            String(x.content || "").replace(/\s+/g, " ").slice(0, 60), "")).join("") +
      rec.photos.map((x) =>
        row(UT.albumUrl(x), "사진", "#7a6bb0",
            x.caption || "(설명 없는 사진)", x.category || "")).join("") +
      "</div>";

    const out = box.querySelector(".utday__out");
    if (out) out.addEventListener("click", async () => {
      await UT.signOut();
      drawUTokyo(key);
    });
  }

  /** 동경대 계정으로 잇는 작은 칸.
      동경대 계정은 다른 분들 자료가 담긴 사이트의 열쇠라, 비밀번호가
      이 홈페이지 쪽을 지나가지 않도록 **메일로 온 숫자**를 먼저 씁니다. */
  function utLoginHtml() {
    return '<details class="utday__login"><summary>동경대 기록 보기</summary>' +
      '<p class="utday__hint">동문회 홈페이지(u-tokyo.kr) 계정으로 한 번 이으면 ' +
      '그날 남기신 글·댓글·사진을 여기서 함께 봅니다. ' +
      '개인 홈피 로그인과는 따로라 서로 밀어내지 않습니다.</p>' +
      '<div class="utday__form">' +
        '<input type="email" id="utEm" placeholder="동경대 계정 이메일" autocomplete="email">' +
        '<button type="button" class="nbtn nbtn--go" id="utSend">메일로 숫자 받기</button>' +
      "</div>" +
      '<div class="utday__form" id="utCodeBox" hidden>' +
        '<input type="text" id="utCode" placeholder="메일로 온 여섯 자리" ' +
          'inputmode="numeric" autocomplete="one-time-code" maxlength="8">' +
        '<button type="button" class="nbtn nbtn--go" id="utGo">잇기</button>' +
      "</div>" +
      '<p class="utday__msg" id="utMsg"></p>' +
      '<p class="utday__alt"><button type="button" id="utPwToggle">' +
        '메일이 안 오면 — 비밀번호로 잇기</button></p>' +
      '<div class="utday__form" id="utPwBox" hidden>' +
        '<input type="password" id="utPw" placeholder="비밀번호">' +
        '<button type="button" class="nbtn" id="utPwGo">비밀번호로 잇기</button>' +
      "</div></details>";
  }

  function wireUTLogin(key) {
    const $ = (id) => document.getElementById(id);
    const msg = $("utMsg");
    if (!msg) return;
    const email = () => ($("utEm").value || "").trim();
    const done = () => { msg.textContent = ""; drawUTokyo(key); };
    const fail = (err) => { msg.textContent = "잇지 못했습니다 — " + ((err && err.message) || ""); };

    const send = async () => {
      if (!email()) { msg.textContent = "이메일을 적어 주세요."; return; }
      $("utSend").disabled = true; msg.textContent = "메일을 보내는 중…";
      try {
        await UT.sendCode(email());
        $("utCodeBox").hidden = false;
        msg.textContent = "메일로 여섯 자리 숫자를 보냈습니다. 받은 숫자를 적어 주세요.";
        $("utCode").focus();
      } catch (err) { fail(err); } finally { $("utSend").disabled = false; }
    };
    const verify = async () => {
      const code = ($("utCode").value || "").trim();
      if (!code) { msg.textContent = "메일로 온 숫자를 적어 주세요."; return; }
      $("utGo").disabled = true; msg.textContent = "잇는 중…";
      try { await UT.verifyCode(email(), code); done(); }
      catch (err) { fail(err); } finally { $("utGo").disabled = false; }
    };
    const byPw = async () => {
      const pw = $("utPw").value || "";
      if (!email() || !pw) { msg.textContent = "이메일과 비밀번호를 적어 주세요."; return; }
      $("utPwGo").disabled = true; msg.textContent = "잇는 중…";
      try { await UT.signIn(email(), pw); done(); }
      catch (err) { fail(err); } finally { $("utPwGo").disabled = false; }
    };

    $("utSend").addEventListener("click", send);
    $("utGo").addEventListener("click", verify);
    $("utPwGo").addEventListener("click", byPw);
    $("utPwToggle").addEventListener("click", () => {
      const b = $("utPwBox");
      b.hidden = !b.hidden;
      if (!b.hidden) $("utPw").focus();
    });
    $("utEm").addEventListener("keydown", (e) => { if (e.key === "Enter") send(); });
    $("utCode").addEventListener("keydown", (e) => { if (e.key === "Enter") verify(); });
    $("utPw").addEventListener("keydown", (e) => { if (e.key === "Enter") byPw(); });
  }

  function drawCal() {
    const y = calAt.getFullYear(), m = calAt.getMonth();
    const first = new Date(y, m, 1);
    const start = new Date(first); start.setDate(1 - first.getDay());
    const byDay = {};
    shown().forEach((r) => {
      if (!r.event_date) return;
      (byDay[r.event_date.slice(0, 10)] ||= []).push(r);
    });
    // 구글에서 받아 온 일정도 같은 칸에 얹습니다
    const gByDay = {};
    gShown(shown()).forEach((e) => { (gByDay[e.date] ||= []).push(e); });
    const todayIso = iso(new Date());

    let cells = "";
    for (let i = 0; i < 42; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      const key = iso(d);
      const out = d.getMonth() !== m;
      /* 사진이 붙은 일정은 오른쪽 끝에 아주 작은 표를 답니다 —
         있는지 없는지만 한눈에 보이면 됩니다. */
      const hasPic = (r) => (Array.isArray(r.files) ? r.files : [])
        .some((f) => f && (f.type === "image" ||
          /\.(jpe?g|png|gif|webp|avif|bmp)$/i.test(f.name || "")));
      const items = (byDay[key] || []).map((r) =>
        `<button type="button" class="cev" data-open="${r.id}" ` +
        `style="--c:${CAT_COLOR[catOf(r)] || CAT_COLOR.schedule}" ` +
        `title="${esc(r.title)}${hasPic(r) ? " · 사진 있음" : ""}">` +
        `<span class="cev__t">${esc(r.title)}</span>` +
        (hasPic(r) ? '<i class="cev__pic" aria-label="사진 있음">▣</i>' : "") +
        "</button>").join("")
        + (gByDay[key] || []).map((e, gi) =>
        `<${isAdmin ? "button type=\"button\"" : "span"} class="cev cev--g" ` +
        `style="--c:${esc(e.color || "#4285f4")}" ` +
        `${isAdmin ? `data-g="${key}|${gi}" ` : ""}` +
        `title="${esc(e.title)}${e.place ? " · " + esc(e.place) : ""}` +
        `${e.cal ? " · " + esc(e.cal) : ""}${isAdmin ? " — 누르면 글로 옮깁니다" : ""}">` +
        `${e.time ? esc(e.time) + " " : ""}${esc(e.title)}` +
        `</${isAdmin ? "button" : "span"}>`).join("");
      cells += `<div class="ccell${out ? " out" : ""}${key === todayIso ? " today" : ""}" data-day="${key}">` +
        (isAdmin
          ? `<button type="button" class="cday cdaybtn${d.getDay() === 0 ? " sun" : d.getDay() === 6 ? " sat" : ""}" ` +
            `data-new="${key}" title="이 날 일기 쓰기">${d.getDate()}</button>`
          : `<span class="cday${d.getDay() === 0 ? " sun" : d.getDay() === 6 ? " sat" : ""}">${d.getDate()}</span>`) +
        items + "</div>";
    }
    calBox.innerHTML =
      '<div class="chead">' +
        '<button type="button" class="cnav" id="cPrev">‹</button>' +
        `<b>${y}년 ${m + 1}월</b>` +
        '<button type="button" class="cnav" id="cNext">›</button>' +
        '<button type="button" class="cnav ctoday" id="cToday">오늘</button>' +
      "</div>" +
      '<div class="cgrid chdr">' +
        ["일", "월", "화", "수", "목", "금", "토"].map((d, i) =>
          `<div class="cwd${i === 0 ? " sun" : i === 6 ? " sat" : ""}">${d}</div>`).join("") +
      "</div>" +
      '<div class="cgrid">' + cells + "</div>";
    const hop = async (d) => {
      calAt.setMonth(m + d);
      /* 열쇠는 한 시간마다 만료됩니다. 여기서 조용히 다시 받지 않으면,
         한 시간 뒤에 달을 넘기는 순간 구글 일정이 말없이 사라졌습니다. */
      if (!GC.connected() && GC.everLinked && GC.everLinked() && GC.silent) {
        try { await GC.silent(); } catch (e) {}
      }
      if (GC.connected()) {
        try { gEvents = await GC.month(calAt.getFullYear(), calAt.getMonth()); await importGoogle(); } catch (e) {}
      }
      drawCal();
    };
    /* 내 글 일정을 누르면 그 글이 열립니다 */
    calBox.querySelectorAll("button[data-open]").forEach((b) =>
      b.addEventListener("click", () => {
        const r = rows.find((x) => String(x.id) === b.dataset.open);
        if (r) openRow(r);
      }));

    /* 날짜 숫자를 누르면 그날 일기를 새로 씁니다 */
    calBox.querySelectorAll("button[data-new]").forEach((b) =>
      b.addEventListener("click", () => newDiary(b.dataset.new)));

    // 구글 일정을 누르면 그 내용으로 새 글을 씁니다
    if (isAdmin) {
      calBox.querySelectorAll("button[data-g]").forEach((b) =>
        b.addEventListener("click", () => {
          const [day, gi] = b.dataset.g.split("|");
          const e = (gShown(shown()).filter((x) => x.date === day) || [])[+gi];
          if (e) fromGoogle(e);
        }));
    }
    document.getElementById("cPrev").addEventListener("click", () => hop(-1));
    document.getElementById("cNext").addEventListener("click", () => hop(1));
    document.getElementById("cToday").addEventListener("click", () => {
      calAt = new Date(); calAt.setDate(1); drawCal();
    });
  }

  /** 그날의 일기를 새로 씁니다 — 달력의 날짜 숫자에서 옵니다 */
  function newDiary(day) {
    open(null, day);
    mCat.value = "diary";
    syncTag();                       // 갈래를 바꿨으니 그날 제목으로 다시 찍습니다
    const t = document.getElementById("nmT");
    t.focus();
    try { t.setSelectionRange(t.value.length, t.value.length); } catch (e) {}
    msg.textContent = "";
  }

  /* 구글 일정을 새 글로 옮깁니다 — Schedule 갈래로, 날짜·장소를 채워서 */
  function fromGoogle(e) {
    open(null);
    /* 어느 구글 일정에서 왔는지 기억해 둡니다 —
       아직 저장 안 한 새 글이라 지울 「글」 은 없지만, 사람이 지우고 싶은 것은
       구글 쪽 일정입니다. 「삭제」 를 누르면 그것을 지울 수 있게 합니다. */
    fromG = { gid: e.gid || "", calId: e.calId || "", title: e.title || "", date: e.date || "" };
    mCat.value = "schedule";
    syncTag();
    document.getElementById("nmT").value = e.title || "";
    document.getElementById("nmD").value = ymd(e.date);
    document.getElementById("nmP").value = e.place || "";
    const lines = [];
    if (e.time) lines.push("시각: " + e.time);
    if (e.place) lines.push("장소: " + e.place);
    if (e.cal) lines.push("캘린더: " + e.cal);
    document.getElementById("nmB").value = lines.join(String.fromCharCode(10));
    /* 아래 「지우기」 도 내놓습니다 — 구글 쪽 일정을 지울 수 있으니까요 */
    document.getElementById("nmDel").hidden = false;
    msg.textContent = "구글 일정을 옮겨 왔습니다. 고쳐서 저장하세요." +
      (fromG.gid ? " (「삭제」 를 누르면 구글 쪽 일정을 지웁니다)" : "");
  }

  /* ── 아래 칸 → 본문 자동 반영 ──────────────────────────────
     장소·시간·만난 사람·행사명을 고치면 본문의 해당 줄을 갈아 끼웁니다.
     본문에 그 줄이 없으면 맨 앞에 넣고, 칸을 비우면 줄을 지웁니다.
     손으로 쓴 다른 글은 건드리지 않습니다. */
  const SYNC = [
    ["nmTm", "시각"],
    ["nmP",  "장소"],
    ["nmW",  "만난 사람"],
    ["nmE",  "행사"],
  ];

  function syncBody(label, value) {
    const b = document.getElementById("nmB");
    const NL = String.fromCharCode(10);
    const re = new RegExp("^" + label + ":.*$", "m");
    const v = (value || "").trim();
    let t = b.value;

    if (!v) {                                   // 칸을 비우면 그 줄을 지웁니다
      if (!re.test(t)) return;
      t = t.replace(re, "").replace(/\n{3,}/g, NL + NL).replace(/^\n+/, "");
    } else if (re.test(t)) {                    // 있으면 갈아 끼웁니다
      t = t.replace(re, label + ": " + v);
    } else {                                    // 없으면 맨 앞에 넣습니다
      t = label + ": " + v + (t ? NL + t : "");
    }
    if (t !== b.value) { b.value = t; dirty = true; }
  }

  SYNC.forEach(([id, label]) => {
    const el = document.getElementById(id);
    if (!el) return;
    // 다 치고 칸을 떠날 때 한 번만 — 한 글자마다 본문이 들썩이면 성가십니다
    el.addEventListener("change", () => syncBody(label, el.value));
    el.addEventListener("blur",   () => syncBody(label, el.value));
  });

  /* ── 글 쓰기·고치기 ── */
  /** row 를 고칠 때는 그 글로, 새 글이면 day(2026-08-26)가 있으면 그날로 엽니다 */
  function open(row, day) {
    editing = row || null;
    fromG = null;                        // 새로 여니 「구글에서 옮겨 옴」 표시를 지웁니다
    dirty = false;                       // 새로 여는 것이므로 고친 것이 없습니다
    document.getElementById("nDetail").classList.remove("on");   // 위에 덮인 창을 걷습니다
    document.getElementById("nmTitle").textContent = row ? "글 고치기" : "새 글";
    /* 아래 「지우기」 는 고칠 때만 나옵니다.
       위 「삭제」 는 늘 보이되, 새 글일 때는 눌리지 않습니다 —
       숨겨 두었더니 「단추가 없다」 고 찾으시는 일이 잦았습니다. */
    document.getElementById("nmDel").hidden = !row;
    const delTop = document.getElementById("nmDelTop");
    delTop.hidden = false;
    /* 늘 누를 수 있게 둡니다 — 꺼 두었더니 「눌러도 안 된다」 는 말씀이 잦았습니다.
       누르면 지울 것이 있으면 지우고, 없으면 왜 없는지 알려 드립니다. */
    delTop.disabled = false;
    delTop.title = row ? "이 글을 지웁니다" : "구글에서 옮겨 온 일정이면 구글 쪽을 지웁니다";
    fillCats(row ? row.category : "");     // 그 글의 갈래에 자리를 내어 줍니다
    mCat.value = row ? row.category
                     : ((cur === "all" || BROWSE_CATS.indexOf(cur) >= 0) ? "schedule" : cur);
    if (!mCat.value) mCat.value = "etc";   // 없어진 갈래의 옛 글을 열었을 때
    document.getElementById("nmT").value = row ? row.title || "" : "";
    document.getElementById("nmB").value = row ? row.body || "" : "";
    document.getElementById("nmE").value = row ? row.event || "" : "";
    /* 본문에 남아 있는 「맛집: …」 을 칸으로 되돌립니다.
       그래야 예전 글을 열어 저장만 해도 지도에 올라갑니다. */
    const fm = row && row.body ? String(row.body).match(/^맛집:[ \t]*(.+)$/m) : null;
    document.getElementById("nmFood").value = fm ? fm[1].trim() : "";
    autoFill.people = ""; autoFill.place = "";
    /* 날짜를 제목보다 먼저 넣습니다 — 거꾸로 하면 제목만 오늘로 찍혀 어긋납니다 */
    document.getElementById("nmD").value =
      row ? ymd(row.event_date) : (day ? ymd(day) : "");
    document.getElementById("nmTm").value = row ? row.event_time || "" : "";
    document.getElementById("nmC").value = row ? row.contact || "" : "";
    document.getElementById("nmP").value = row ? row.place || "" : "";
    document.getElementById("nmW").value = row ? row.people || "" : "";
    linkPeopleForm(row);                 // 주소록에 있는 이름은 알약으로 — 누르면 명함
    fillTags(mCat.value);
    mTag.value = row ? (row.tag || "") : "";
    syncTag();
    picked = [];
    attached = (row && Array.isArray(row.files)) ? row.files.slice() : [];
    drawFiles();
    msg.textContent = "";
    modal.classList.add("on");
    if (!row && mCat.value === "diary") stampToday();
    const t = document.getElementById("nmT");
    t.focus();
    // 이어서 쓰기 좋게 커서를 끝에. 이 한 줄 때문에 창이 안 열리면 안 되므로 감쌉니다.
    try { t.setSelectionRange(t.value.length, t.value.length); } catch (e) {}
  }
  /* 저장하는 동안에는 창이 닫히지 않게 잠급니다.
     고치던 글이 있는데 바깥을 잘못 눌러 창이 사라지면 적은 것이 날아갑니다. */
  let busy = false;      // 저장·올리기가 도는 중
  let dirty = false;     // 무언가 고치셨는지

  const close = () => { dirty = false; modal.classList.remove("on"); };
  const tryClose = () => {
    if (busy) return;                                  // 저장 중에는 안 닫습니다
    if (dirty && !confirm("적으신 것이 저장되지 않았습니다. 그래도 닫을까요?")) return;
    close();
    if (fromApp) backToApp();                          // 앱에서 왔으면 앱 달력으로
  };

  // 글쓰기 창 안에서 무엇이든 건드리면 「고치는 중」으로 봅니다
  modal.addEventListener("input", () => { dirty = true; });
  modal.addEventListener("change", () => { dirty = true; });

  const nNewBtn = document.getElementById("nNew");
  if (nNewBtn) nNewBtn.addEventListener("click", () => open(null));
  /* 「✎ 이 날 새 글」 — 열려 있는 글의 날짜를 그대로 안고 빈 글을 엽니다.
     달력에서 날짜를 눌러 들어온 뒤, 그날에 다른 일정을 하나 더 적을 때 씁니다. */
  const newDayBtn = document.getElementById("nmNewDay");
  if (newDayBtn) newDayBtn.addEventListener("click", () => {
    if (busy) return;
    if (dirty && !confirm("적으신 것이 저장되지 않았습니다. 새 글을 열까요?")) return;
    const d = ymd(document.getElementById("nmD").value) ||
              (editing && String(editing.event_date || "").slice(0, 10)) || "";
    dirty = false;
    open(null, d || undefined);
  });
  document.getElementById("nmCancel").addEventListener("click", tryClose);
  /* 위 단추는 아래 단추와 같은 일을 합니다 —
     저장·지우기 규칙이 두 곳으로 갈라지지 않게, 아래 단추에 듣는 이를 겹쳐 답니다.
     (click() 을 대신 부르는 방식은 시늉 화면에서 통하지 않았습니다) */
  const alsoOn = (topId, bottomId) => {
    const top = document.getElementById(topId);
    const bottom = document.getElementById(bottomId);
    if (!top || !bottom) return;
    top.addEventListener("click", (e) => {
      e.preventDefault();
      /* 한 번만 돌아야 합니다.
         전에는 손을 직접 부르고 그다음 진짜 클릭도 보냈습니다. 진짜
         브라우저에서는 둘 다 돌아 글이 두 줄 들어갔습니다 (달력에
         같은 일정이 두 번 뜨던 까닭). 시늉 화면에서는 click() 이
         아무 일도 안 해서 시험이 이를 못 잡았습니다.
         이제 진짜 클릭을 먼저 보내고, 그것이 안 먹혔을 때만 손을 부릅니다. */
      bottom.__fired = false;
      if (typeof bottom.click === "function") bottom.click();
      if (bottom.__fired) return;
      const ev = { target: bottom, currentTarget: bottom, preventDefault() {} };
      (bottom.__handlers || []).forEach((fn) => fn(ev));
    });
  };
  /* 아래 단추에 달리는 손을 기억해 두었다가 위에서도 부릅니다 */
  ["nmSave", "nmDel"].forEach((id) => {
    const el = document.getElementById(id);
    if (!el || el.__wrapped) return;
    el.__wrapped = true;
    el.__handlers = [];
    el.__fired = false;
    const orig = el.addEventListener.bind(el);
    el.addEventListener = (type, fn, opt) => {
      if (type !== "click") { orig(type, fn, opt); return; }
      /* 돌았다는 표시를 남깁니다 — 위 단추가 두 번 부르지 않게 */
      const mark = (ev) => { el.__fired = true; return fn(ev); };
      el.__handlers.push(mark);
      orig(type, mark, opt);
    };
  });
  alsoOn("nmSaveTop", "nmSave");
  alsoOn("nmDelTop", "nmDel");
  document.getElementById("nmXTop").addEventListener("click", tryClose);
  /* 바깥을 눌러도 닫지 않습니다.
     글을 적는 창이라, 칸 옆 빈 곳을 잘못 눌렀다고 적던 것이 사라지면 안 됩니다.
     닫으실 때는 「취소」나 Esc 를 쓰십시오. */
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal.classList.contains("on")) tryClose();
  });

  /* ── 붙임 파일 ── */
  let picked = [];              // 아직 안 올린 것
  let attached = [];            // 이미 올라간 것 (고칠 때)
  const fList = document.getElementById("nmFileList");
  const fDrop = document.getElementById("nmDrop");
  const fMsg  = document.getElementById("nmDropMsg");

  function drawFiles() {
    /* 그림이면 「얼굴」 단추를 함께 답니다 — 누르면 사진이 열리고
       얼굴마다 이름을 달 수 있습니다. */
    /* 그림인지는 isPicF 가 가립니다 (아래에 한 곳에 두었습니다) */
    const isPic = isPicF;
    const chip = (f, i, isNew) =>
      '<span class="nfile" data-i="' + i + '" data-new="' + (isNew ? 1 : 0) + '">' +
      '<b>' + esc(f.name) + "</b>" +
      '<em>' + NF.niceSize(f.size || 0) + "</em>" +
      (isPic(f)
        ? '<button type="button" class="nfile__face" data-face="1" ' +
          'title="사진 속 얼굴에 이름을 달면 주소록과 9.FACE 에 저장됩니다">🙂 얼굴</button>'
        : "") +
      '<button type="button" class="nfile__x" title="빼기">✕</button></span>';
    fList.innerHTML =
      attached.map((f, i) => chip(f, i, false)).join("") +
      picked.map((f, i) => chip(f, i, true)).join("");
    fList.querySelectorAll(".nfile__x").forEach((b) =>
      b.addEventListener("click", (ev) => {
        ev.preventDefault();
        const el = b.closest(".nfile");
        const i = +el.dataset.i;
        if (el.dataset.new === "1") picked.splice(i, 1); else attached.splice(i, 1);
        drawFiles();
      }));
    /* 「얼굴」 — 새로 담은 것은 그대로, 이미 올라간 것은 임시 주소를 받아 엽니다 */
    fList.querySelectorAll(".nfile__face").forEach((b) =>
      b.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const el = b.closest(".nfile");
        const i = +el.dataset.i;
        const isNew = el.dataset.new === "1";
        const f = isNew ? picked[i] : attached[i];
        if (!f) return;
        const was = b.textContent;
        b.disabled = true; b.textContent = "여는 중…";
        try {
          const url = isNew ? URL.createObjectURL(f) : await NF.signedUrl(f.path);
          if (!url) throw new Error("그림을 열지 못했습니다");
          faceTag(url, { people: document.getElementById("nmW").value });
        } catch (e) {
          fMsg.textContent = "얼굴 이름 달기를 열지 못했습니다 — " + (e && e.message);
        }
        b.disabled = false; b.textContent = was;
      }));
    /* 그림은 곧바로 펴서 보입니다 — 누르지 않아도 얼굴에 이름을 달 수 있게 */
    showPics();

    const bits = [];
    if (attached.length) bits.push("이미 올라간 파일 " + attached.length + "개");
    if (picked.length)   bits.push("새로 담은 " + picked.length + "개 (저장할 때 올라갑니다)");
    fMsg.textContent = bits.length
      ? bits.join(" · ")
      : "그림 · 엑셀 · PDF · 문서를 올리실 수 있습니다. 엑셀과 PDF 는 내 이름이 든 줄을 뽑아 아래에 적어 드립니다.";
  }

  /* 그림인지 가립니다.
     · 새로 담은 것 : type 이 "image/png" 같은 MIME
     · 이미 올라간 것 : type 이 우리가 적어 둔 "image"
     · 둘 다 아니면 이름의 확장자로 봅니다 (전에는 이걸 안 봐서
       올라간 PNG 에 「얼굴」 단추가 안 나왔습니다) */
  const isPicF = (f) => !!f && (f.type === "image" ||
    /^image\//i.test(f.type || "") ||
    /\.(jpe?g|png|gif|webp|avif|bmp)$/i.test(f.name || ""));

  /* 붙임 그림을 글쓰기 창 안에 펴 놓습니다 — 누르지 않아도 바로 보입니다.
     얼굴을 네모로 두르고 이름을 고르면 그 자리를 잘라
     주소록과 9.FACE 폴더에 넣습니다. */
  let picsShown = "";
  async function showPics() {
    const host = document.getElementById("nmPics");
    if (!host) return;
    const pics = attached.filter(isPicF).map((f) => ({ f: f, isNew: false }))
      .concat(picked.filter(isPicF).map((f) => ({ f: f, isNew: true })));
    /* 같은 것을 다시 그리면 두르던 네모가 사라집니다 — 달라졌을 때만 */
    const key = pics.map((p) => (p.isNew ? "n:" : "a:") + p.f.name +
                                "|" + (p.f.size || 0)).join(",");
    if (key === picsShown) return;
    picsShown = key;
    host.innerHTML = "";
    if (!pics.length) return;
    for (const p of pics) {
      let url = "";
      try {
        url = p.isNew ? URL.createObjectURL(p.f) : await NF.signedUrl(p.f.path);
      } catch (e) {}
      if (!url) continue;
      const wrap = document.createElement("div");
      wrap.className = "nmpic";
      wrap.innerHTML = '<p class="nmpic__head">' + esc(p.f.name) +
        " <small>얼굴을 네모로 두르면 이름을 달 수 있습니다</small></p>" +
        '<div class="nmpic__stage"></div>';
      host.appendChild(wrap);
      mountFaceTag(wrap.querySelector(".nmpic__stage"), url,
                   () => document.getElementById("nmW").value);
    }
  }

  /* 이 이름이면 안내문으로 보고 그림도 글자를 읽습니다.
     아무 사진이나 읽으면 느리고 쓸모도 없습니다. */
  const LOOKS_BRIEF =
    /개최|개요|건의|안내|초청|프로그램|일정표|식순|심포|세미나|포럼|학술|대회|총회|공고|계획/;

  /* 파일 하나에서 뽑은 것을 글에 얹습니다.
     손으로 적어 두신 것은 지우지 않습니다 —
     행사명은 비었을 때만 채우고, 사람은 있는 것에 더하고,
     본문은 같은 파일의 옛 덩이만 갈아 끼웁니다. */
  /* 행사 안내문으로 볼 그림 이름 — 이 이름일 때만 글자를 읽습니다(무거운 일이라) */
  const BRIEF_PIC = /(개최\s*개요|개최\s*건의|안내|포스터|프로그램|초청|리플렛|식순|일정표|brief|poster|program)/i;

  async function applyOne(f, opt) {
    const body  = document.getElementById("nmB");
    const evEl  = document.getElementById("nmE");
    const whoEl = document.getElementById("nmW");
    let r;
    try {
      r = await NF.extract(f, null, {
        ocr: !!(opt && opt.ocr),
        say: (m) => { fMsg.textContent = f.name + " — " + m; },
      });
    } catch (err) {
      r = { total: 0, mine: [], head: [], people: [], event: "", lines: [],
            error: err.message };
    }

    const t = NF.asText(f.name, r);
    if (t) body.value = mergeBlock(body.value, f.name, t);

    autofill();   // 본문이 바뀐 뒤 날짜·장소를 먼저 훑습니다

    if (r.event && (!evEl.value.trim() || (opt && opt.force))) evEl.value = r.event;
    if (r.people && r.people.length) whoEl.value = mergePeople(whoEl.value, r.people);

    /* ── 개최개요·프로그램에서 더 뽑습니다 ──────────────────
       심포지엄 안내문이나 자문회의 개최건의를 붙이면
       행사명·날짜·시각·장소·만난 사람이 한꺼번에 들어옵니다.
       손으로 적어 두신 칸은 건드리지 않습니다. */
    try {
      const b = readBrief(r.lines || []);
      const fill = (id, v) => {
        if (!v) return;
        const el = document.getElementById(id);
        if (!el) return;
        if (el.value.trim() && !(opt && opt.force)) return;   // 적어 두신 것이 먼저
        el.value = v;
      };
      /* 세미나·토론회 안내문이면 발제자·토론자·사회·좌장까지 —
         readBrief 는 「참석자」 줄만 보지만, 안내문에는 발제·토론이 따로 적힙니다. */
      try {
        const txt = (r.lines || []).join(String.fromCharCode(10));
        const br = SM.parseBrief(txt, { date: document.getElementById("nmD").value || "" });
        const ppl = SM.briefPeople(br, NF.MINE);
        if (ppl.length) whoEl.value = mergePeople(whoEl.value, ppl);
        if (br.title && (!evEl.value.trim() || (opt && opt.force))) evEl.value = br.title;
        if (br.time) fill("nmTm", br.time);
        if (br.place) { fill("nmP", br.place); autoFill.place = br.place; }
        if (br.date)  fill("nmD", br.date);
      } catch (e) { /* 안내문이 아니면 그냥 지나갑니다 */ }
      if (b.event) fill("nmE", b.event);
      if (b.date)  fill("nmD", ymd(b.date));
      if (b.time)  fill("nmTm", b.time);
      if (b.place) { fill("nmP", b.place); autoFill.place = b.place; }
      if (b.people && b.people.length) {
        whoEl.value = mergePeople(whoEl.value, b.people);
        autoFill.people = whoEl.value;
      }
      /* 일기 제목이 아직 비어 있고 날짜를 알아냈으면 그날로 찍어 둡니다 */
      if (b.date && mCat.value === "diary") stampToday();
      r.brief = b;
    } catch (e) { /* 못 읽어도 나머지는 그대로 씁니다 */ }
    return r;
  }

  async function addFiles(list) {
    const arr = [...list];
    if (!arr.length) return;
    dirty = true;
    picked = picked.concat(arr);
    drawFiles();
    for (const f of arr) {
      const k = NF.kind(f);
      if (k === "file") continue;
      /* 그림은 글자 읽개가 무거워, 안내문처럼 보이는 이름일 때만 읽습니다
         (개최개요·프로그램·안내·초청·심포지엄·세미나·포럼…). */
      if (k === "image" && !LOOKS_BRIEF.test(f.name)) continue;
      fMsg.textContent = f.name + " 에서 글을 뽑는 중…";
      const r = await applyOne(f, { ocr: k === "image" });
      if (r.error) fMsg.textContent = f.name + " — " + r.error;
    }
    drawFiles();
  }

  /* 이미 올라간 붙임 파일을 도로 내려받아 다시 읽습니다.
     예전에 올린 글도 이 단추로 요약·사람·행사명을 채울 수 있습니다. */
  async function reExtract(btn) {
    const all = attached.concat(picked.map((f) => ({ name: f.name, _file: f })));
    /* 그림도 읽습니다 — 행사 안내문(개최개요 포스터)이 그림으로 붙는 일이 많고,
       거기에 발제자·토론자가 적혀 있습니다. 「info에 행사정보가 있으니…
       토론자, 발표자가 안 들어가있어」 */
    const todo = all.filter((f) => {
      const k = NF.kind(f._file || { name: f.name, type: "" });
      if (k === "image") return BRIEF_PIC.test(f.name);     // 개최개요·포스터·안내문만
      return k !== "file";
    });
    if (!todo.length) {
      /* 붙임이 아예 없으면 읽을 것도 없습니다 — 어디서 채우는지 알려 드립니다 */
      fMsg.textContent = all.length
        ? "다시 읽을 엑셀·PDF·문서가 없습니다 (그림은 개최개요·안내문·포스터 이름일 때만 읽습니다)."
        : "붙임 파일이 없어 읽을 것이 없습니다 — 행사 폴더째 올리시려면 글 목록 위의 「📂 워크샵 올리기」 로 1.세미나_토론 폴더를 고르시거나, 여기에 개최개요 그림·PDF 를 끌어다 놓아 주세요.";
      return;
    }

    if (btn) btn.disabled = true;
    dirty = true;
    busy = true;
    for (let i = 0; i < todo.length; i++) {
      const f = todo[i];
      fMsg.textContent = "다시 읽는 중… (" + (i + 1) + "/" + todo.length + ") " + f.name;
      try {
        const file = f._file || await NF.fileFromStore(f);
        /* 그림이면 글자를 읽어(OCR) 뽑습니다 */
        await applyOne(file, { force: true, ocr: NF.kind(file) === "image" });
      } catch (err) {
        fMsg.textContent = f.name + " — 내려받지 못했습니다: " + friendly(err.message);
      }
    }
    busy = false;
    if (btn) btn.disabled = false;
    fMsg.textContent = todo.length + "개를 다시 읽었습니다. 확인하시고 저장을 눌러 주세요.";
  }

  document.getElementById("nmRe").addEventListener("click", (e) => reExtract(e.target));

  document.getElementById("nmFiles").addEventListener("change", (e) => {
    addFiles(e.target.files); e.target.value = "";
  });
  fDrop.addEventListener("dragover", (e) => { e.preventDefault(); fDrop.classList.add("over"); });
  fDrop.addEventListener("dragleave", () => fDrop.classList.remove("over"));
  fDrop.addEventListener("drop", (e) => {
    e.preventDefault(); fDrop.classList.remove("over");
    addFiles(NF.filesFrom(e));
  });
  document.addEventListener("paste", (e) => {
    if (!modal.classList.contains("on")) return;
    const f = NF.filesFrom(e);
    if (f.length) { e.preventDefault(); addFiles(f); }
  });

  /* 제목·내용을 적으면 날짜·장소·사람을 저절로 채웁니다 (비어 있을 때만) */
  /* 제목에서 저절로 넣은 값을 적어 둡니다.
     그 값 그대로면 계속 고쳐 쓰고, 손대신 뒤에는 그냥 둡니다. */
  const autoFill = { people: "", place: "" };

  function autofill() {
    const text = document.getElementById("nmT").value + "\n" + document.getElementById("nmB").value;
    const dEl = document.getElementById("nmD");
    const pEl = document.getElementById("nmP");
    const wEl = document.getElementById("nmW");
    if (!dEl.value) { const d = findDate(text); if (d) dEl.value = ymd(d); }
    const tEl = document.getElementById("nmTm");
    if (!tEl.value) { const t = findTime(text); if (t) tEl.value = t; }
    // 「장소:」 「사람:」 을 적으시면 늘 그 값으로 맞춥니다.
    // 비었을 때만 채우면, 적어 넣어도 칸이 그대로여서 헷갈립니다.
    const p = findField(text, ["장소", "place", "위치"]);
    if (p) pEl.value = p;
    const w = findField(text, ["만난 사람", "참석자", "사람", "만난", "people", "참석"]);
    if (w) wEl.value = w;

    /* 일기는 제목이 「날짜 (요일) 누구와 어디」 꼴입니다.
       제목을 고칠 때마다 다시 읽어 채웁니다 —
       「비었을 때만」 채우면 한글을 치는 도중의 「ㄱ」 같은 조각이 굳어 버립니다.
       손으로 고치신 값은 건드리지 않습니다. */
    if (mCat.value === "diary") {
      const g = fromDiaryTitle(document.getElementById("nmT").value);
      if (g.people && (!wEl.value.trim() || wEl.value === autoFill.people)) {
        wEl.value = g.people; autoFill.people = g.people;
      }
      if (g.place && (!pEl.value.trim() || pEl.value === autoFill.place)) {
        pEl.value = g.place; autoFill.place = g.place;
      }
    }
  }
  document.getElementById("nmT").addEventListener("input", autofill);
  document.getElementById("nmB").addEventListener("input", autofill);

  /* ── 글 한 건 저장 ──
     event · event_time · contact 는 auth/event_setup.sql 로 뒤늦게 생긴 칸입니다.
     아직 안 돌리셨으면 그 칸만 빼고 다시 넣어, 글을 통째로 잃지 않게 합니다.
     event 가 event_time 에도 들어 있으므로 긴 이름부터 봅니다. */
  const LATE = ["event_time", "contact", "event", "gcal_id"];
  const LATE_NAME = { event_time: "시간", contact: "연락처", event: "행사명",
                      gcal_id: "구글 일정 번호" };
  /* 그 칸을 만들어 주는 SQL 이 서로 다릅니다 */
  const LATE_SQL = { gcal_id: "auth/notes_gcal.sql" };

  async function putNote(patch, id) {
    const p = { ...patch };
    if (BOARD_TAG[p.category]) { p.tag = BOARD_TAG[p.category]; p.category = "etc"; }
    else if (p.category === "etc" && Object.values(BOARD_TAG).indexOf(p.tag) >= 0) p.tag = null;
    const dropped = [];
    for (let i = 0; i <= LATE.length; i++) {
      const r = id
        ? await sb.from("notes").update(p).eq("id", id)
        : await sb.from("notes").insert({ ...p, created_by: user.id });
      if (!r.error) return { error: null, dropped };
      const m = r.error.message || "";
      const bad = /column|schema cache/i.test(m)
        ? LATE.find((c) => c in p && m.indexOf(c) >= 0) : null;
      if (!bad) return { error: r.error, dropped };
      delete p[bad];
      dropped.push(bad);
    }
    return { error: null, dropped };
  }

  /* ── 주간점검회의 자료로 일정 맞추기 ──
     「주간점검회의에 남지현 이름으로 올라오는 수정내용이 있으면 내 캘린더에 반영 — 추가하지 말고 기존 내용을 수정」
     PDF 에서 내 이름이 든 항목을 뽑아, 같은 날의 일정 글에 시각·장소·행사명을 맞춥니다. 확인창 없이 곧바로. */
  const weekIn = document.getElementById("nWeek");
  if (weekIn) weekIn.addEventListener("change", async () => {
    const files = [...(weekIn.files || [])];
    weekIn.value = "";
    if (!files.length) return;
    const btn = document.getElementById("nWeekBtn");
    const was = btn.textContent;
    btn.textContent = "읽는 중…";
    const NLw = String.fromCharCode(10);
    const done = [], skipped = [], failed = [];
    try {
      try { await load(); } catch (e) {}
      for (const f of files) {
        let text = "";
        try {
          if (/\.txt$/i.test(f.name)) text = await f.text();
          else {
            const r = await NF.extract(f, ["남지현"]);
            const bl = r && r.lines && r.lines.blocks;
            text = bl && bl.length ? bl.map((b) => b.text).join(NLw) : ((r && r.lines) || []).map((x) => x.line).join(NLw);
          }
        } catch (e) { failed.push(f.name + " — 읽지 못했습니다 (" + ((e && e.message) || "") + ")"); continue; }
        const items = WK.parseWeekly(text, { names: ["남지현"] });
        if (!items.length) { failed.push(f.name + " — 남지현 항목을 못 찾았습니다"); continue; }
        const { changes, skipped: sk } = WK.matchItems(items, rows);
        for (const c of changes) {
          btn.textContent = "맞추는 중… " + c.item.date;
          const r2 = await sb.from("notes").update(c.patch).eq("id", c.row.id);
          if (r2.error) { failed.push(c.item.date + " " + c.row.title + " — " + r2.error.message); continue; }
          Object.assign(c.row, c.patch);
          done.push(c.item.date + " 「" + c.row.title + "」 ← " +
            Object.entries(c.patch).map(([k, v]) => ({ event_time: "시각", place: "장소", event: "행사명" }[k] || k) + " " + v).join(" · "));
        }
        sk.forEach((x) => skipped.push(x.item.date + " " + x.item.title.slice(0, 40) + " — " + x.why));
      }
      await load();
    } finally { btn.textContent = was; }
    alert((done.length ? "맞췄습니다:" + NLw + done.join(NLw) : "고친 것이 없습니다.") +
      (skipped.length ? NLw + NLw + "건너뜀:" + NLw + skipped.join(NLw) : "") +
      (failed.length ? NLw + NLw + "실패:" + NLw + failed.join(NLw) : ""));
  });

  /* ── 워크샵·세미나 폴더 올리기 ──
     「워크샵 등의 경우 여기처럼 사진, 회의록이 있는 경우 전부 Schedule 게시판에
       정보가 올라가게 해줘. 폴더명으로 게시판글 이름으로 해주면되.
       회의록 아래에 사진이 쭉 붙게 해주면되.」
     1.세미나_토론 폴더(행사 폴더 여럿)를 고르셔도, 행사 폴더 하나를 고르셔도 됩니다.
     폴더 이름이 곧 글 제목입니다. 회의록(hwpx)은 안의 글을 본문에, 붙여 넣은
     사진을 붙임으로 꺼냅니다. 그다음 행사 정보 · 발표자료 · 폴더의 사진이 차례로 붙습니다.
     회의록에 이름 옆에 얼굴 사진이 붙어 있으면 그 이름의 주소록 사진으로도 갑니다. */
  let wsBusy = false;
  /** 행사 폴더의 정보에서 개요를 — 개최개요.json 이 있으면 그것을, 없으면 info 의 PDF·그림(글자 읽기)을 읽습니다.
   *  읽어 만든 것은 개최개요.json 으로 폴더에 놓아 둡니다 (세미나회의록.py 가 머리 상자에 씁니다). */
  async function seminarBrief(job, hs, dirHandle, say) {
    const readJson = async (p) => { try { return JSON.parse(await (await hs[p].getFile()).text()); } catch (e) { return null; } };
    const jp = Object.keys(hs).find((p) => /^개최개요\.json$/i.test(p));
    if (jp) {
      const b = SM.briefFromJson(await readJson(jp), job);
      if (b && (b.presenters.length || b.discussants.length || b.time || b.place)) return b;
    }
    /* PDF·글 파일을 먼저 읽고, 거기서 사람·시각이 나오면 그림(글자 읽기는 느리고 오독이 섞입니다)은 건너뜁니다 */
    const docs = (job.info || []).filter((p) => /\.(pdf|txt)$/i.test(p)).slice(0, 4);
    const pics = (job.info || []).filter((p) => /\.(jpe?g|png|webp)$/i.test(p)).slice(0, 3);
    if (!docs.length && !pics.length) return null;
    const enough = (b) => !!(b && (b.presenters.length || b.discussants.length || b.time));
    const read = async (paths) => {
      const chunks = [];
      for (const p of paths) {
        const f = hs[p] ? await hs[p].getFile() : null;
        if (!f) continue;
        if (say) say("행사 정보 읽는 중… " + f.name);
        const r = await NF.extract(f, NF.MINE, { ocr: true, say });
        const lines = (r && r.lines) || [];
        if (lines.length) chunks.push(lines.map((x) => (typeof x === "string" ? x : x.line)).join(String.fromCharCode(10)));
      }
      return chunks.join(String.fromCharCode(10));
    };
    let used = docs.slice();
    let b = docs.length ? SM.parseBrief(await read(docs), job) : null;
    if (!enough(b) && pics.length) {
      const t2 = await read(pics);
      const b2 = SM.parseBrief(t2, job);
      if (!b || enough(b2)) { b = b2; used = pics.slice(); }
    }
    if (!b) return null;
    b.src = used.map((p) => p.split("/").pop()).join(", ");
    if (!(b.presenters.length || b.discussants.length || b.time || b.place || b.mc.length || b.chair.length)) return null;
    /* 폴더에 놓아 둡니다 — 못 써도(읽기만 허락) 조용히 */
    if (dirHandle && dirHandle.getFileHandle) {
      try {
        const fh = await dirHandle.getFileHandle("개최개요.json", { create: true });
        const w = await fh.createWritable();
        await w.write(JSON.stringify(SM.briefJson(b, job), null, 1));
        await w.close();
      } catch (e) {}
    }
    return b;
  }

  async function attachWorkshops(dir) {
    const NL = String.fromCharCode(10);
    const folders = [], bag = new Map();          // 폴더이름 → {경로: 손잡이}
    const dirs = new Map();                        // 폴더이름 → 폴더 손잡이 (개최개요.json 을 놓아 두려고)
    const walk = async (h, base, out, hs, depth) => {
      for await (const e of h.values()) {
        const p = base ? base + "/" + e.name : e.name;
        if (e.kind === "file") { out.push({ path: p, name: e.name }); hs[p] = e; continue; }
        if (e.kind === "directory" && depth < 3 && !WS.skipDir(e.name)) {
          try { await walk(e, p, out, hs, depth + 1); } catch (x) { /* 못 읽는 폴더는 건너뜁니다 */ }
        }
      }
    };
    try {
      const one = WS.parseFolder(dir.name).date ? [dir] : [];
      if (!one.length) {
        for await (const e of dir.values()) {
          if (e.kind === "directory" && WS.parseFolder(e.name).date) one.push(e);
        }
      }
      for (const e of one) {
        const out = [], hs = {};
        try { await walk(e, "", out, hs, 0); } catch (x) {}
        folders.push({ name: e.name, files: out });
        bag.set(e.name, hs);
        dirs.set(e.name, e);
      }
    } catch (err) {
      alert("폴더를 읽지 못했습니다 — " + (err && err.message));
      return;
    }
    const { jobs, skip } = WS.plan(folders);
    if (!jobs.length) {
      alert("올릴 행사 폴더를 못 찾았습니다." + NL +
        "1.세미나_토론 처럼 「20260910_[참석] …」 꼴 폴더가 든 곳이나, 그 폴더 하나를 골라 주세요." +
        (skip.length ? NL + NL + skip.map((x) => "· " + x.name + " — " + x.why).join(NL) : ""));
      return;
    }
    const cnt = (k) => jobs.reduce((n, j) => n + (j[k] || []).length, 0);
    if (!confirm("행사 " + jobs.length + "건을 Schedule 글로 올립니다 — 글 제목은 폴더 이름입니다." + NL +
      "회의록 " + cnt("minutes") + " · 행사 정보 " + cnt("info") + " · 발표자료 " + cnt("slides") +
      " · 사진 " + cnt("pics") + "장 (회의록 안에 붙여 넣은 사진은 따로 더 꺼냅니다)" + NL +
      "같은 제목의 글이 있으면 거기에 이어 붙입니다. 녹음은 올리지 않습니다." + NL +
      "행사 정보(info)가 있으면 발제자·토론자·일시·장소를 읽어 그날 일정의 시각·장소·만난 사람·개요를 채우고, 구글 일정도 바로잡습니다. 계속할까요?")) return;

    const btn = document.getElementById("nWs");
    wsBusy = true; btn.disabled = true;
    const was = btn.textContent;
    const say = (t) => { btn.textContent = t; };
    try {
      try { await load(); } catch (e) {}
      const done = [], failed = [], faceNote = [];
      skip.forEach((x) => failed.push(x.name + " — " + x.why));
      /* 주소록에 있는 이름 — 회의록에 직함 없이 이름만 적혀도 알아보려고 */
      let known = new Set();
      try { known = new Set((await addrCards() || []).map((c) => c && c.name).filter(Boolean)); }
      catch (e) {}

      for (const job of jobs) {
        const hs = bag.get(job.raw) || {};
        const ups = [], notes = [];
        try {
          say("올리는 중… " + job.raw);
          /* 행사 정보(info) → 개요. 폴더에 개최개요.json 이 있으면 그것을, 없으면 PDF·그림을 읽어 만들고 놓아 둡니다 */
          let brief = null;
          job.rest = WS.parseFolder(job.raw).rest;      // 개요 짝짓기·본문에 씁니다
          try { brief = await seminarBrief(job, hs, dirs.get(job.raw), say); }
          catch (e) { notes.push("행사 정보를 읽지 못했습니다 (" + ((e && e.message) || "") + ")"); }
          let row = rows.find((r) => r.category === "schedule" && WS.sameTitle(r.title, job.raw));
          /* 같은 제목이 없어도 그날 글(예: 구글에서 온 「LH이미홍—토론」)이 이 행사면 그 글을 채웁니다 */
          if (!row && brief) row = SM.pickRow(rows, job, brief, WS.sameTitle) || null;
          const have = row ? (row.files || []) : [];
          const put = async (file) => {
            if (!file) return false;
            if (MN.alreadyHas(have, file.name) || ups.some((u) => u.name === file.name)) return false;
            if (file.size > WS.MAXSIZE) { notes.push(file.name + " — 20MB 를 넘어 뺍니다"); return false; }
            ups.push(await NF.upload(file));
            return true;
          };
          const fileAt = async (p) => (hs[p] ? await hs[p].getFile() : null);

          /* ① 회의록 — hwpx 는 안을 열어 글과 사진을 꺼냅니다 */
          let text = "", paras = [];
          const inside = [];
          /* 「이상한 다른 파일들은 올리지 말고, 회의록 pdf 하나만 올려줘. 개최개요랑 두개.」
             → 글에 붙이는 것은 회의록 PDF 하나 · 개최개요 하나 · (사진 폴더의 단체사진) 뿐입니다.
             녹취·회의록 글(md)·한글 원본·발표자료는 붙이지 않고 내 컴퓨터에 둡니다.
             회의록 hwpx 는 글과 사진을 꺼내는 데에만 씁니다. */
          const onlyPdf = job.minutes.filter((x) => /\.pdf$/i.test(x));
          const minutesUp = onlyPdf.length ? [onlyPdf[0]] : [];
          for (const p of job.minutes) {
            const f = await fileAt(p);
            if (!f) continue;
            const 붙임 = minutesUp.indexOf(p) >= 0;
            /* 가장 새 판(첫 번째) 하나에서만 글과 사진을 꺼냅니다 —
               v1 과 원본에 같은 사진이 들어 있어, 둘 다 열면 사진이 두 번 붙습니다. */
            if (/\.hwpx$/i.test(f.name) && !text && !inside.length) {
              try {
                const r = await HX.readHwpx(f);
                if (r.text) { text = r.text; paras = r.paras || []; }
                r.images.forEach((im) => inside.push(im));
              } catch (e) { notes.push(f.name + " — 안을 읽지 못했습니다"); }
            }
            if (붙임) await put(f);          // 붙이는 것은 가장 새 PDF 하나뿐
          }
          /* 회의록 글(txt·md) — 「회의록_HP」(홈페이지용 최종본)가 있으면 그 글이 hwpx 보다 앞섭니다 */
          let hpText = "";
          for (const p of job.text) {
            const f = await fileAt(p);
            if (!f) continue;
            /* 글만 읽어 본문에 담고, 파일은 붙이지 않습니다 */
            if (WS.isHP(p) && !hpText) { try { hpText = (await f.text()).replace(/\r/g, "").trim(); } catch (e) {} }
            else if (!text) { try { text = await f.text(); } catch (e) {} }
          }
          if (hpText) text = hpText;
          /* ② 행사 정보 · 발표자료 · 그 밖의 자료 */
          /* 개최개요(행사 정보) 하나만 — 발표자료·그 밖의 자료는 붙이지 않습니다 */
          if (job.info.length) await put(await fileAt(job.info[0]));

          /* ③ 사진 — 회의록 안의 것 먼저 (BMP 는 JPEG 로 줄여서), 그다음 폴더의 것.
             게시판은 그림을 본문 아래에 펼쳐 보이므로 회의록 아래에 쭉 이어집니다. */
          const faces = [];
          let n = 0;
          for (const im of inside) {
            n++;
            say("회의록 사진 꺼내는 중… " + n + "/" + inside.length);
            try {
              const raw = new Blob([im.bytes], { type: im.type });
              const { blob } = await HX.shrinkImage(raw);
              const ext = blob.type === "image/jpeg" ? "jpg"
                        : ((im.name.split(".").pop() || "jpg").toLowerCase());
              const fname = job.date.replace(/-/g, "") + "_회의록_사진" +
                            String(n).padStart(2, "0") + "." + ext;
              await put(new File([blob], fname, { type: blob.type }));
              /* 얼굴 하나짜리면 그 앞에 적힌 사람의 주소록 사진으로 */
              const who = WS.nameForImage(paras, im.id, known);
              if (who) {
                const face = await onlyFace(blob);
                if (face) faces.push({ who: who, blob: face, from: fname });
              }
            } catch (e) {
              notes.push("회의록 사진 " + n + " — 꺼내지 못했습니다 (" + ((e && e.message) || "") + ")");
            }
          }
          for (const p of job.pics) {
            const f = await fileAt(p);
            if (!f) continue;
            try {
              const { blob, changed } = await HX.shrinkImage(f);
              await put(changed
                ? new File([blob], f.name.replace(/\.[^.]+$/, "") + ".jpg", { type: blob.type })
                : f);
            } catch (e) { notes.push(f.name + " — 올리지 못했습니다"); }
          }

          if (!ups.length && !row && !brief) {
            failed.push(job.raw + " — 올릴 파일이 없습니다" +
                        (notes.length ? " (" + notes.join(", ") + ")" : ""));
            continue;
          }

          /* ④ 글 — 같은 제목이 있으면 이어 붙이고, 없으면 새로 */
          const body = WS.buildBody(job, text);
          let target = row;
          if (row) {
            const patch = { files: have.concat(ups) };
            /* 본문은 비어 있을 때 채우고, 최종본(회의록_HP)이 있으면 그 글로 새로 씁니다 */
            if (!String(row.body || "").trim() || hpText) patch.body = body;
            if (!row.tag && job.tag) patch.tag = job.tag;
            if (!row.event_date) patch.event_date = job.date;
            const r2 = await sb.from("notes").update(patch).eq("id", row.id);
            if (r2.error) throw r2.error;
            Object.assign(row, patch);
            done.push("「" + job.raw + "」 에 " + ups.length + "건 이어 붙였습니다" +
                      (WS.sameTitle(row.title, job.raw) ? "" : " (그날 글 「" + row.title + "」)"));
          } else {
            const fresh = {
              category: "schedule", tag: job.tag || null, title: job.title,
              body: body, event_date: job.date, files: ups, created_by: user.id,
            };
            const r2 = await sb.from("notes").insert(fresh).select();
            if (r2.error) throw r2.error;
            const made = (r2.data && r2.data[0]) || null;
            if (made) { rows.unshift(made); target = made; }
            done.push("새 글 「" + job.raw + "」 (" + ups.length + "건)");
          }
          /* ④-2 개요를 얹습니다 — 시각(01:30 → 13:30 같은 것)·장소·행사명·만난 사람·본문 개요.
             구글에 넘어간 글(gcal_id)이면 구글 일정도 같이 바로잡습니다. */
          if (brief && target) {
            const patch = SM.patchFor(brief, target, job, NF.mergePeople, NF.MINE);
            if (Object.keys(patch).length) {
              const r3 = await putNote(patch, target.id);
              if (r3.error) throw r3.error;
              Object.assign(target, patch);
              const what = Object.keys(patch).map((k) => ({ event_time: "시각 " + patch.event_time, place: "장소", event: "행사명", people: "만난 사람", body: "개요", tag: "말머리", event_date: "날짜" }[k] || k));
              done.push("  ↳ 행사 정보로 채움: " + what.join(" · ") +
                        (brief.presenters.length ? " · 발제 " + brief.presenters.length : "") +
                        (brief.discussants.length ? " · 토론 " + brief.discussants.length : ""));
            }
            if (target.gcal_id && GC.ready() && GC.connected() && (patch.event_time || patch.place)) {
              try {
                const okg = await GC.updateEvent(target.gcal_id, {
                  date: (target.event_date || job.date).slice(0, 10), time: target.event_time || "",
                  title: (target.tag ? "[" + target.tag + "] " : "") + target.title, place: target.place || "" });
                done.push(okg ? "  ↳ 구글 일정도 " + (target.event_time || "종일") + " 으로 맞췄습니다" : "  ↳ 구글 일정은 이미 없어 두었습니다");
              } catch (e) { notes.push("구글 일정은 못 고쳤습니다 — " + ((e && e.message) || "")); }
            }
          }
          notes.forEach((x) => failed.push(job.raw + ": " + x));

          /* ⑤ 회의록 안 얼굴 사진 → 주소록 (이미 사진이 있는 분은 그대로 둡니다) */
          for (const f of faces) {
            try {
              const had = await addrPhoto(f.who.name);
              if (had) {
                faceNote.push(f.who.name + " — 이미 사진이 있어 그대로 둡니다 (" + f.from + ")");
                continue;
              }
              await addrSavePhoto(f.who.name, f.blob);
              const saved = await addrToFolder(f.who.org ? f.who.name + "_" + f.who.org : f.who.name, f.blob);
              faceNote.push(f.who.name + (f.who.org ? " (" + f.who.org + ")" : "") + " ← " + f.from +
                            (saved ? " · 9.FACE 에도 " + saved : ""));
            } catch (e) {
              faceNote.push(f.who.name + " — 못 넣었습니다 (" + ((e && e.message) || "") + ")");
            }
          }
        } catch (err) {
          /* 글에 못 붙였으면 올린 파일을 도로 치웁니다 */
          for (const u of ups) { try { await NF.remove(u.path); } catch (e) {} }
          failed.push(job.raw + " — " + ((err && err.message) || "실패"));
        }
      }
      await load();
      alert((done.length ? "올렸습니다:" + NL + done.join(NL) : "올린 것이 없습니다.") +
        (faceNote.length ? NL + NL + "주소록 사진:" + NL + faceNote.join(NL) : "") +
        (failed.length ? NL + NL + "건너뜀:" + NL + failed.join(NL) : ""));
    } finally {
      wsBusy = false; btn.disabled = false; btn.textContent = was;
    }
  }

  /** 얼굴이 **하나**이고 그림에서 꽤 크면(세로의 15% 넘게) 그 둘레를 잘라 돌려줍니다.
   *  아니면 null (단체사진·발표 화면 사진은 주소록으로 가지 않습니다).
   *  얼굴 찾기는 이 브라우저 안에서만 돕니다. */
  async function onlyFace(blob) {
    if (typeof createImageBitmap !== "function") return null;
    const find = await PP.faceBoxFinder();
    if (!find) return null;
    const { canvas, w, h } = await PP.toCanvas(blob, 1024);
    const boxes = await find(canvas);
    if (!boxes || boxes.length !== 1) return null;
    const b = boxes[0];
    if (b.h < canvas.height * 0.15) return null;
    const k = w / canvas.width;                       // 원본 크기로
    const pad = 0.6;
    const x0 = Math.max(0, (b.x - b.w * pad) * k), y0 = Math.max(0, (b.y - b.h * pad * 1.2) * k);
    const x1 = Math.min(w, (b.x + b.w * (1 + pad)) * k), y1 = Math.min(h, (b.y + b.h * (1 + pad)) * k);
    const bmp = await createImageBitmap(blob);
    const cw = x1 - x0, ch = y1 - y0;
    const s = Math.min(1, 480 / Math.max(cw, ch));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(cw * s)); c.height = Math.max(1, Math.round(ch * s));
    c.getContext("2d").drawImage(bmp, x0, y0, cw, ch, 0, 0, c.width, c.height);
    try { bmp.close(); } catch (e) {}
    return await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.9));
  }

  onceClick("nWs", "wsWired", async (ev) => {
    if (wsBusy) return;
    if (typeof window.showDirectoryPicker !== "function") {
      alert("컴퓨터에서 쓰는 기능입니다 — 자료가 컴퓨터 폴더에 있기 때문입니다.");
      return;
    }
    /* 한 번 고른 폴더는 기억해 둡니다 — 「한번 세팅하면 계속 유지되게」.
       Shift 를 누른 채 누르시면 폴더를 새로 고릅니다.
       읽고 쓰기 — 행사 정보에서 읽은 개최개요.json 을 폴더에 놓아 두려고. 쓰기를 안 허락하시면 읽기로 갑니다 */
    let dir = (await FK.pick("ws", { mode: "readwrite", id: "skyish-ws", again: !!(ev && ev.shiftKey) })).handle;
    if (!dir) {
      try { dir = await window.showDirectoryPicker({ id: "skyish-ws", mode: "read" }); }
      catch (e2) { return; }                // 고르다 닫으신 것
      await FK.remember("ws", dir);
    }
    await attachWorkshops(dir);
  });

  /* 단추 하나에 듣는 이는 한 번만, 그리고 누르자마자 잠급니다 —
     화면을 다시 그려 듣는 이가 겹치거나 두 번 눌러도 한 번만 돕니다.
     (겹치면 같은 자료가 두 벌씩 올라갑니다 — 「두번씩 자료가 올라와」) */
  function onceClick(id, key, fn) {
    const el = document.getElementById(id);
    if (!el || el.dataset[key] === "1") return;
    el.dataset[key] = "1";
    let busy = false;
    el.addEventListener("click", async (ev) => {
      if (busy) return;
      busy = true;
      try { await fn(ev); } finally { busy = false; }
    });
  }

  /* ── 회의록 붙이기 ──
     1.Record/받아쓰기.py 가 만든 txt(글로바꾼것 폴더)를 골라
     그날 Schedule 글에 합칩니다 — 요약은 본문에, 전문 txt 는 붙임으로.
     그날 글이 없으면 새로 만듭니다. 같은 이름이 이미 붙어 있으면 건너뜁니다. */
  let recBusy = false;                     // 도는 동안 두 번 눌리지 않게
  onceClick("nRec", "recWired", async (ev) => {
    if (recBusy) return;
    if (typeof window.showDirectoryPicker !== "function") {
      alert("컴퓨터에서 쓰는 기능입니다 — 회의록이 컴퓨터 폴더에 있기 때문입니다.");
      return;
    }
    /* 한 번 고른 폴더는 기억해 둡니다 (Shift 를 누른 채 누르면 새로 고릅니다).
       readwrite — 개최개요가 없는 폴더에 「개최개요.json」 을 놓아 두려면
       쓰기가 있어야 합니다. 그 파일 말고는 아무것도 건드리지 않습니다. */
    const dir = (await FK.pick("rec", { mode: "readwrite", id: "skyish-rec", again: !!(ev && ev.shiftKey) })).handle;
    if (!dir) return;                       // 고르다 닫으신 것

    /* 1.회의록 안은 회의 하나가 폴더 하나입니다.
       폴더 이름에서 날짜·기관·만난 사람을 읽고, 안의 「…_회의록.pdf」 를 붙입니다.
       녹음(m4a)과 한글 원본은 올리지 않습니다 — 회의록 PDF 만 갑니다. */
    const folders = [];
    const handles = new Map();              // 폴더이름 → {파일이름: 손잡이}
    const picHandles = new Map();           // 폴더이름 → {사진이름: 손잡이}
    const presHandles = new Map();          // 폴더이름 → {발표자료이름: 손잡이}
    const dirHandles = new Map();           // 폴더이름 → 그 폴더 손잡이 (개최개요를 놓을 때)
    try {
      for await (const e of dir.values()) {
        if (e.kind !== "directory") continue;
        const names = [], hs = {}, pics = [], ph = {}, pres = [], rh = {};
        for await (const f of e.values()) {
          if (f.kind === "file") { names.push(f.name); hs[f.name] = f; continue; }
          if (f.kind !== "directory") continue;
          /* 회의 폴더 안 「pictures(사진)」 — 그날 찍은 사진들입니다.
             그 가운데 얼굴이 가장 많은 한 장만 골라 함께 올립니다. */
          if (PP.isPicDir(f.name)) {
            try {
              for await (const g of f.values()) {
                if (g.kind !== "file" || !PP.IMG_RE.test(g.name)) continue;
                pics.push(g.name); ph[g.name] = g;
              }
            } catch (x) { /* 못 읽는 폴더가 섞여도 회의록은 붙입니다 */ }
            continue;
          }
          /* 「presentation」 — 발표자료입니다. 같은 이름의 pptx·pdf 가 함께 있으면
             PDF 한 개만 올립니다 (게시판에서는 PDF 가 보기 좋습니다). */
          if (MN.isPresDir(f.name)) {
            try {
              for await (const g of f.values()) {
                if (g.kind !== "file") continue;
                pres.push(g.name); rh[g.name] = g;
              }
            } catch (x) {}
          }
        }
        folders.push({ name: e.name, files: names, pics: pics, pres: pres });
        dirHandles.set(e.name, e);
        handles.set(e.name, hs);
        picHandles.set(e.name, ph);
        presHandles.set(e.name, rh);
      }
    } catch (err) {
      alert("폴더를 읽지 못했습니다 — " + (err && err.message));
      return;
    }

    /* 일정을 한 번 새로 읽습니다 — 방금 참석자 명단을 적으셨을 수 있고,
       폴더를 고르는 동안 다른 창에서 바뀌었을 수도 있습니다. */
    try { await load(); } catch (e) {}

    /* ── 개최개요가 없는 폴더에 그날 일정을 놓아 둡니다 ──
       「음성파일만있고, 개최개요가 없을 경우, 내가 schedule상에 참석자 명단을
         적어줬다면, 개최개요를 니가 확인해서 sample대로 회의록 작성」
       받아쓰기.py 가 이 파일을 개최건의 대신 읽습니다.
       이미 있으면(PDF 든 json 이든) 손대지 않습니다. */
    const brief = [];
    for (const f of folders) {
      const info = MN.parseFolder(f.name);
      if (!info.date || MN.hasBrief(f.files)) continue;
      const row = rows.find((r) =>
        r.category === "schedule" && (r.event_date || "").slice(0, 10) === info.date);
      /* 채울 거리를 여러 곳에서 찾습니다 —
         ① 그날 일정 글  ② 없으면 폴더 이름 (기관·만난 사람) */
      const got = MN.briefFromRow(row, info) || MN.briefFromFolder(info);
      if (!got) continue;
      try {
        const fh = await dirHandles.get(f.name).getFileHandle("개최개요.json", { create: true });
        const w = await fh.createWritable();
        await w.write(JSON.stringify(got, null, 1));
        await w.close();
        f.files.push("개최개요.json");
        brief.push(f.name + " ← " + (got["회의내용"] || got["출처"]));
      } catch (e) { /* 못 써도 회의록 붙이기는 그대로 갑니다 */ }
    }

    const { jobs, skip } = MN.plan(folders);
    if (!jobs.length) {
      /* 「…_회의록.pdf」 가 없어도 워크샵 폴더(회의록.hwpx · 사진 · 자료)일 수 있습니다 —
         그때는 폴더 이름을 제목 삼아 통째로 올리는 쪽으로 넘깁니다. */
      const wsLike = !!WS.parseFolder(dir.name).date ||
                     folders.some((f) => WS.parseFolder(f.name).date);
      if (wsLike && confirm("「…_회의록.pdf」 가 있는 회의 폴더는 없습니다." + String.fromCharCode(10) +
            "워크샵·세미나 폴더(회의록.hwpx · 자료 · 사진)로 보고, 폴더 이름을 제목 삼아 올릴까요?")) {
        await attachWorkshops(dir);
        return;
      }
      alert("붙일 회의록을 못 찾았습니다." + String.fromCharCode(10) +
        "1.회의록 폴더를 고르셨는지, 회의 폴더 안에 「…_회의록.pdf」 가 있는지 봐 주세요." +
        (skip.length ? String.fromCharCode(10) + String.fromCharCode(10) +
          skip.map((x) => "· " + x.name + " — " + x.why).join(String.fromCharCode(10)) : ""));
      return;
    }
    const nPic = jobs.filter((j) => (j.pics || []).length).length;
    const nBrief = jobs.filter((j) => j.brief).length;
    if (!confirm("회의록 " + jobs.length + "건을 그날 Schedule 글에 붙입니다." +
      String.fromCharCode(10) + "그날 글이 없으면 새로 만듭니다." +
      (nBrief ? String.fromCharCode(10) + "개최개요 " + nBrief + "건도 함께 올립니다." : "") +
      (nPic ? String.fromCharCode(10) +
        "사진 폴더가 있는 " + nPic + "건은 얼굴이 가장 많은 단체사진 한 장도 함께 올립니다." : "") +
      String.fromCharCode(10) +
      "녹음·한글 원본·발표자료는 올리지 않습니다 — 회의록 PDF 와 개최개요만 갑니다. 계속할까요?")) return;

    const recBtn = document.getElementById("nRec");
    recBusy = true; recBtn.disabled = true;
    const recWas = recBtn.textContent;
    recBtn.textContent = "붙이는 중…";
    try {

    const done = [], picNote = [], minutesJobs = [], albumJobs = [], albumDone = [];
    const failed = skip.map((x) => x.name + " — " + x.why);

    /* 날짜별로 묶습니다 — 하루에 회의가 둘이어도(오전·오후) 그날 글은
       한 번만 씁니다. 하나씩 쓰면 뒤엣것이 앞엣것의 붙임과 본문을
       통째로 덮어씁니다 (rows 는 도는 동안 다시 읽히지 않으니까요). */
    const NLc = String.fromCharCode(10);
    const byDate = new Map();
    jobs.forEach((j) => {
      const l = byDate.get(j.date) || [];
      l.push(j);
      byDate.set(j.date, l);
    });

    for (const [date, group] of byDate) {
      const ups = [];
      try {
        const row = rows.find((r) =>
          r.category === "schedule" && (r.event_date || "").slice(0, 10) === date);

        let body = row ? (row.body || "") : "";
        let people = row ? row.people : "";
        let place = row ? (row.place || "").trim() : "";
        const titles = [];
        let any = false;

        for (const job of group) {
          const hs = handles.get(job.raw) || {};
          const pdfH = hs[job.pdf];
          if (!pdfH) { failed.push(job.raw + " — 회의록 PDF 를 열지 못했습니다"); continue; }
          /* 같은 PDF 가 이미 붙어 있으면 파일은 다시 안 올립니다 —
             다만 회의록_HP(최종본 글)가 있으면 본문만 그 글로 새로 씁니다. */
          const pdfDone = !!(row && MN.alreadyHas(row.files, job.pdf));
          if (pdfDone && !(job.hp && hs[job.hp])) {
            failed.push(job.pdf + " — 이미 붙어 있습니다"); continue;
          }
          if (ups.some((u) => u.name === job.pdf)) {
            failed.push(job.pdf + " — 같은 이름이 두 번 나왔습니다"); continue;
          }

          /* 제목은 회의록내용.json 의 title 이 가장 좋습니다 */
          let jsonTitle = "";
          if (job.json && hs[job.json]) {
            try {
              const t = JSON.parse(await (await hs[job.json].getFile()).text());
              jsonTitle = (t && t.title) || "";
            } catch (e) {}
          }
          titles.push(MN.titleOf(job, jsonTitle));

          /* 본문에 담을 글 — **최종본**을 씁니다.
             「<회의록_v3> 처럼 마지막 번호가 붙은거든지..회의록_HP든지 최종본말야」
             ① 회의록_HP.md(.txt) 가 있으면 그 글 그대로
             ② 없으면 가장 새 판의 회의록내용 json(주제별 정리)
             ③ 그것도 없으면 받아쓴 txt 의 「전문」 앞 정리
             mergeBlock 이 나중에 이 덩이를 다시 찾을 수 있게 「━ 파일이름」 머리글을 붙여 넘깁니다. */
          let gist = "";
          if (job.hp && hs[job.hp]) {
            try { gist = (await (await hs[job.hp].getFile()).text()).replace(/\r/g, "").trim(); } catch (e) {}
          }
          if (!gist && job.json && hs[job.json]) {
            try { gist = MN.gistFromJson(JSON.parse(await (await hs[job.json].getFile()).text())); } catch (e) {}
          }
          if (!gist && job.txt && hs[job.txt]) {
            try {
              const text = await (await hs[job.txt].getFile()).text();
              const cut = text.indexOf("■ 전문");
              gist = (cut > 0 ? text.slice(0, cut) : text.slice(0, 1500)).trim();
            } catch (e) {}
          }

          /* 올린 파일 하나를 두 게시판이 함께 씁니다 — 「같은 자료는 스케쥴쪽에서 한번만」.
             이미 붙어 있으면 그 글에 적힌 붙임을 그대로 가리킵니다. */
          let pdfUp = pdfDone && row
            ? (row.files || []).find((f) => f && f.name === job.pdf) : null;
          if (!pdfDone) {
            pdfUp = await NF.upload(await pdfH.getFile());
            ups.push(pdfUp);
          }
          /* 회의록 게시판에도 모읍니다 — 아래에서 한꺼번에, 같은 파일로 */
          minutesJobs.push({ job: job, h: pdfH, up: pdfUp, title: MN.titleOf(job, jsonTitle) });
          any = true;

          /* 발표자료 — presentation 폴더가 있으면 그 안의 **PDF 를 모두** 올립니다.
             폴더가 없으면 회의 폴더에 흩어져 있는 발표자료 하나를 올립니다.
             회의록·개최건의는 빼고 봅니다 (그것들은 따로 다룹니다). */
          /* 「회의록 pdf 하나만 올려줘. 개최개요랑 두개.」
             개최개요(개최건의·개최계획·행사안내) 하나만 함께 올립니다.
             발표자료는 글에 붙이지 않습니다 — 내 컴퓨터에 둡니다. */
          const briefName = job.brief;
          if (briefName && hs[briefName] && !(row && MN.alreadyHas(row.files, briefName)) &&
              !ups.some((u) => u.name === briefName)) {
            try { ups.push(await NF.upload(await hs[briefName].getFile())); }
            catch (e) { failed.push(briefName + " — 개최개요를 올리지 못했습니다"); }
          }

          /* 그날 사진 폴더(pictures·사진)에서 **단체사진을 모두** 함께 올립니다 —
             「3인이상 사람 얼굴이 있으면 업로드해줘」. 얼굴 셋 이상인 사진을
             얼굴 많은 차례로 여덟 장까지 붙입니다(나머지는 아래 앨범에 그대로 담깁니다).
             셋 이상이 한 장도 없으면 전처럼 얼굴이 가장 많은 한 장만 올립니다.
             얼굴 세는 일은 이 브라우저 안에서만 일어납니다. */
          if ((job.pics || []).length) {
            /* 폴더의 사진이 모두 이미 붙어 있으면 다시 보지 않습니다.
               한 장이라도 새것이 있으면 다시 세어 단체사진만 더 붙입니다
               (이미 붙은 것은 아래에서 건너뜁니다). */
            const had = row && job.pics.every((nm) => MN.alreadyHas(row.files, nm));
            if (!had) {
              try {
                const ph = picHandles.get(job.raw) || {};
                const cand = [];
                for (const nm of job.pics) {
                  if (ph[nm]) cand.push({ name: nm, file: await ph[nm].getFile() });
                }
                if (cand.length) {
                  const { best, list } = await PP.bestPhoto(cand, (i, n) => {
                    recBtn.textContent = "사진 고르는 중… " + i + "/" + n;
                  });
                  recBtn.textContent = "붙이는 중…";
                  /* 얼굴 셋 이상인 단체사진 — 없으면 가장 많은 한 장 */
                  const group = PP.groupPhotos(list);
                  const pick = group.length ? group : (best ? [best] : []);
                  for (const g of pick) {
                    if (!g || !g.file || ups.some((u) => u.name === g.name)) continue;
                    if (row && MN.alreadyHas(row.files, g.name)) continue;
                    recBtn.textContent = "단체사진 올리는 중… " + (pick.indexOf(g) + 1) + "/" + pick.length;
                    try { ups.push(await NF.upload(g.file)); }
                    catch (e) { failed.push(g.name + " — 사진을 올리지 못했습니다"); }
                  }
                  recBtn.textContent = "붙이는 중…";
                  if (group.length) picNote.push(job.raw + " → " + PP.groupNote(group, cand.length));
                  else if (best) picNote.push(job.raw + " → " + PP.whyPicked(best, cand.length));
                  /* 사진이 여러 장이면 앨범에도 통째로 담습니다 —
                     「pictures에 사진이 많은건 앨범에 자동으로 넣어줘.
                       앨범 이름은 폴더명으로 하면되」 */
                  if (cand.length >= ALBUM_MIN) albumJobs.push({ job: job, pics: cand });
                }
              } catch (e) {
                recBtn.textContent = "붙이는 중…";
                failed.push(job.raw + " — 사진을 고르지 못했습니다 (" +
                            ((e && e.message) || "까닭 모름") + ")");
              }
            }
          }
          /* mergeBlock 은 「━ 파일이름」 으로 시작하는 줄로 덩이를 찾습니다.
             머리글 없이 넘기면 다시 찾지 못해, 같은 요약이 두 번 쌓이거나
             앞 덩이를 갈아 끼울 때 통째로 지워집니다. */
          /* 새 판(_v2)이면 같은 회의의 옛 판 덩이는 지웁니다 — 본문에는 최종본 하나만 */
          body = MN.dropOldBlocks(body, job.pdf);
          if (gist) body = mergeBlock(body, job.pdf, "━ " + job.pdf + NLc + gist);
          if ((job.people || []).length) people = NF.mergePeople(people, job.people);
          if (job.place && !place) place = job.place;
        }

        if (!any) continue;                    // 이 날은 새로 붙일 것이 없습니다

        if (row) {
          const patch = { body: body, files: (row.files || []).concat(ups) };
          if (people) patch.people = people;
          if (place && !(row.place || "").trim()) patch.place = place;
          const r2 = await sb.from("notes").update(patch).eq("id", row.id);
          if (r2.error) throw r2.error;
          /* 메모리의 글도 함께 갱신합니다 — 다시 돌릴 때 낡은 값을 밑감으로
             삼지 않게. (load() 는 다 끝난 뒤에야 부릅니다.) */
          Object.assign(row, patch);
          done.push(date + " → 「" + row.title + "」 에 " + (ups.length ? ups.length + "건 붙였습니다" : "최종본 글을 새로 썼습니다"));
        } else {
          const title = titles.length > 1 ? titles.join("  ·  ") : (titles[0] || date);
          const fresh = {
            category: "schedule", tag: "업무회의", title: title.slice(0, 200),
            body: body, event_date: date, place: place || null,
            people: people || null, files: ups, created_by: user.id,
          };
          const r2 = await sb.from("notes").insert(fresh).select();
          if (r2.error) throw r2.error;
          /* 만든 글을 rows 에 밀어 넣습니다 — 다시 돌릴 때 또 만들지 않게 */
          const made = (r2.data && r2.data[0]) || null;
          if (made) rows.unshift(made);
          done.push(date + " → 새 글 「" + fresh.title + "」 (" + ups.length + "건)");
        }
      } catch (err) {
        /* 글에 못 붙였으면 올린 파일을 도로 치웁니다 —
           안 그러면 아무도 안 보는 파일만 보관함에 쌓입니다. */
        for (const u of ups) { try { await NF.remove(u.path); } catch (e) {} }
        failed.push(date + " — " + ((err && err.message) || "실패"));
      }
    }
    /* ── 사진이 많으면 앨범에도 통째로 ──
       앨범 이름은 폴더 이름 그대로입니다. 같은 이름의 앨범이 있으면 건너뜁니다. */
    for (const a of albumJobs) {
      try {
        const had = await sb.from("gallery_albums").select("id").eq("title", a.job.raw).limit(1);
        if (had.error) throw had.error;
        if (had.data && had.data.length) continue;      // 이미 만들어 두셨습니다
        const made = await sb.from("gallery_albums").insert({
          category: ALBUM_CAT, title: a.job.raw, event_date: a.job.date,
          owner_admin: true, created_by: user.id,
        }).select().single();
        if (made.error) throw made.error;
        let n = 0;
        for (let i = 0; i < a.pics.length; i++) {
          recBtn.textContent = "앨범에 담는 중… " + (i + 1) + "/" + a.pics.length;
          try {
            const path = user.id + "/" + Date.now() + "_" + i + "_" +
                         a.pics[i].name.replace(/[^\w.\-가-힣]/g, "_");
            const up = await sb.storage.from("gallery").upload(path, a.pics[i].file,
                                                               { cacheControl: "3600" });
            if (up.error) throw up.error;
            const url = sb.storage.from("gallery").getPublicUrl(path).data.publicUrl;
            const r3 = await sb.from("gallery_photos").insert({
              album_id: made.data.id, image_url: url, storage_path: path, sort: i,
              owner_name: "", created_by: user.id,
            });
            if (r3.error) throw r3.error;
            n++;
          } catch (e) { /* 한 장이 안 들어가도 나머지는 담습니다 */ }
        }
        recBtn.textContent = "붙이는 중…";
        albumDone.push(a.job.raw + " — " + n + "장");
      } catch (e) {
        recBtn.textContent = "붙이는 중…";
        failed.push(a.job.raw + " — 앨범에 못 담았습니다 (" +
                    ((e && e.message) || "까닭 모름") + ")");
      }
    }

    /* ── 회의록 게시판에도 따로 모읍니다 ──
       「우선 calendar에 회의록 업로드해주고, 게시판의 회의록에도 따로 모아지도록」
       일정 글과 따로 올립니다 — 한쪽 글을 지워도 다른 쪽 파일이 사라지지 않게. */
    const minuteDone = [];
    for (const m of minutesJobs) {
      try {
        const has = rows.some((r) => r.category === "minutes" &&
          MN.alreadyHas(r.files, m.job.pdf));
        if (has) continue;
        /* 일정 글에 올린 그 파일을 그대로 씁니다 — 두 번 올리지 않습니다.
           (못 찾았을 때만 새로 올립니다) */
        const up = m.up || await NF.upload(await m.h.getFile());
        const r2 = await sb.from("notes").insert({
          category: "minutes", tag: "", title: (m.title || m.job.raw).slice(0, 200),
          body: "", event_date: m.job.date, place: m.job.place || null,
          people: (m.job.people || []).join(", ") || null,
          files: [up], created_by: user.id,
        }).select();
        if (r2.error) { if (!m.up) { await NF.remove(up.path); } throw r2.error; }
        const made = (r2.data && r2.data[0]) || null;
        if (made) rows.unshift(made);
        minuteDone.push(m.job.pdf);
      } catch (e) {
        failed.push(m.job.pdf + " — 회의록 게시판에 못 올렸습니다 (" +
                    ((e && e.message) || "까닭 모름") + ")");
      }
    }

    await load();
    const NL = String.fromCharCode(10);
    alert((brief.length
        ? "개최개요를 일정에서 만들어 폴더에 놓았습니다 —" + NL +
          "이제 받아쓰기를 돌리시면 회의록이 그 내용으로 채워집니다." + NL +
          brief.join(NL) + NL + NL
        : "") +
      (done.length ? "붙였습니다:" + NL + done.join(NL) : "") +
      (minuteDone.length
        ? NL + NL + "회의록 게시판에도 모았습니다:" + NL + minuteDone.join(NL) : "") +
      (albumDone.length
        ? NL + NL + "앨범에도 담았습니다 (앨범 이름은 폴더 이름):" + NL +
          albumDone.join(NL) : "") +
      (picNote.length ? NL + NL + "단체사진:" + NL + picNote.join(NL) : "") +
      ((done.length || picNote.length) && failed.length ? NL + NL : "") +
      (failed.length ? "건너뜀:" + NL + failed.join(NL) : ""));
    } finally {
      recBusy = false; recBtn.disabled = false; recBtn.textContent = recWas;
    }
  });

  document.getElementById("nmSave").addEventListener("click", async (e) => {
    const title = document.getElementById("nmT").value.trim();
    if (!title) { msg.textContent = "제목을 적어주세요."; return; }

    /* 구글로 보낼 참인데 아직 안 이어져 있으면, 사람이 누른 「지금」 창을 띄웁니다.
       저장이 다 끝난 뒤에 띄우려 하면 브라우저가 막습니다
       — 게시판에 떴던 「Failed to open popup window」 가 바로 그것입니다. */
    const gcWant = !editing && mCat.value === "schedule" && GC.ready() &&
      !document.getElementById("nmGcalBox").hidden &&
      document.getElementById("nmGcal").checked;
    /* 이어 둔 적이 있으면 창을 열지 않습니다 — addEvent() 가 조용히 새 열쇠를
       받아 옵니다. 열쇠는 한 시간마다 만료되므로, 전에는 멀쩡히 이어져 있는데도
       저장할 때마다 구글 창이 떴습니다. */
    const gcLink = (gcWant && !GC.connected() && !(GC.everLinked && GC.everLinked()))
      ? GC.connect().catch((err) => err)      // 창은 여기서 뜨고, 결과는 나중에 봅니다
      : null;
    const body = document.getElementById("nmB").value.trim();
    const dRaw = document.getElementById("nmD").value.trim();
    /* 맛집은 본문에도 한 줄 남깁니다 — 나중에 글만 봐도 알 수 있게.
       이미 있으면 덧붙이지 않고 갈아 끼웁니다. */
    const FOOD_LINE = /^맛집:.*$/m;
    const foodLine = (document.getElementById("nmFood").value || "").trim();
    const NL = String.fromCharCode(10);
    const bodyOut = foodLine
      ? (FOOD_LINE.test(body) ? body.replace(FOOD_LINE, "맛집: " + foodLine)
                              : (body ? body + NL : "") + "맛집: " + foodLine)
      : body.replace(FOOD_LINE, "").trim();

    const patch = {
      /* 고치던 글의 갈래는 손으로 바꾸지 않는 한 그대로 둡니다.
         고르개에 없는 갈래(사람들)라도 딴 데로 옮겨지지 않게. */
      category: (editing && !WRITE_CATS.some(([k]) => k === editing.category))
        ? editing.category : mCat.value,
      title, body: bodyOut || null,
      event_date: dRaw ? findDate(dRaw) : findDate(title + "\n" + body),
      place:  document.getElementById("nmP").value.trim() || null,
      people: document.getElementById("nmW").value.trim() || null,
      event:  document.getElementById("nmE").value.trim() || null,
      event_time: document.getElementById("nmTm").value.trim() || null,
      contact:    document.getElementById("nmC").value.trim() || null,
      tag:    tagsFor(mCat.value).length ? (mTag.value || null) : null,
    };
    e.target.disabled = true;
    busy = true;
    try {
    // 새로 담은 파일을 먼저 올립니다
    const up = [];
    for (let i = 0; i < picked.length; i++) {
      msg.textContent = "파일 올리는 중… (" + (i + 1) + "/" + picked.length + ")";
      try { up.push(await NF.upload(picked[i])); }
      catch (err) {
        msg.textContent = "파일 올리기 실패: " + friendly(err.message);
        return;
      }
    }
    patch.files = attached.concat(up);

    /* ── 새 일정을 구글 캘린더에도 넣습니다 ──
       고치기가 아니라 새 글일 때만 — 고칠 때마다 넣으면 겹겹이 쌓입니다.

       글을 저장하기 「전에」 넣습니다. 구글이 돌려주는 일정 번호를
       글에 함께 담아 두려고요. 그 번호가 있으면 달력에서 내 글과
       구글 사본을 확실히 짝지어 한 번만 그립니다.
       (번호 없이 이름·시각으로 짐작하면, 구글에만 적어 둔 진짜 약속을
        지워 버릴 수 있습니다.) */
    if (gcWant && patch.event_date) {
      msg.textContent = "구글 캘린더에 넣는 중…";
      try {
        if (gcLink) {                       // 아까 띄워 둔 창의 결과를 기다립니다
          const got = await gcLink;
          if (got instanceof Error) throw got;
        }
        const gid = await GC.addEvent({
          date: patch.event_date,
          time: patch.event_time || "",
          title: (patch.tag ? "[" + patch.tag + "] " : "") + patch.title,
          place: patch.place || "",
        });
        if (gid) patch.gcal_id = gid;
      } catch (err) {
        // 구글이 막혀도 글은 그대로 저장합니다 — 사정만 알립니다
        alert("구글 캘린더에는 못 넣었습니다. 글은 그대로 저장합니다." +
          String.fromCharCode(10) + (err && err.message || ""));
      }
    }

    msg.textContent = "저장하는 중…";
    const r = await putNote(patch, editing && editing.id);
    if (r.error) { msg.textContent = friendly(r.error.message); return; }
    if (r.dropped.length) {
      const sqls = [...new Set(r.dropped.map((c) => LATE_SQL[c] || "auth/event_setup.sql"))];
      alert("저장했습니다. 다만 " + r.dropped.map((c) => LATE_NAME[c]).join(" · ") +
            " 칸이 아직 없어 그것만 빠졌습니다." + String.fromCharCode(10) +
            "Supabase SQL Editor 에서 " + sqls.join(" · ") + " 을 한 번 돌려 주세요.");
    }

    /* ── 「(사람)」 메모를 사람들 게시판에 쌓습니다 ──
       한 사람에 글 하나. 여기저기서 적은 것이 그 글에 이어 붙습니다.
       이미 담긴 줄은 다시 넣지 않으므로 몇 번을 저장해도 안전합니다. */
    try {
      const notes = ST.personNotes(bodyOut);
      if (notes.length) {
        const people = ST.peopleOf({ people: patch.people });
        const 날 = (patch.event_date || "").slice(0, 10).replace(/-/g, ".");
        /* 어디서 가져온 글인지 한 줄로 —  날짜_회의명_사람_장소 */
        const 출처 = [날, (patch.event || title || "").trim(),
                     (patch.people || "").trim(), (patch.place || "").trim()]
                     .map((x) => String(x).trim()).filter(Boolean).join("_");
        const 몫 = new Map();                       // 이름 → [줄]
        notes.forEach((line) => {
          ST.noteOwners(line, people).forEach(({ name, text }) => {
            const arr = 몫.get(name) || [];
            if (arr.indexOf(text) < 0) arr.push(text);
            몫.set(name, arr);
          });
        });

        for (const [name, lines] of 몫) {
          // 그 사람의 글을 찾습니다 — 제목이 이름으로 시작하는 사람들 글
          const mine = rows.filter((r) => r.category === PEOPLE_CAT &&
            (r.title === name || String(r.title).startsWith(name + " ")));
          const old = mine[0] || null;

          /* 제목은 「이석준 이천시청 군협력담당관」 꼴 —
             소속·직함을 알아내면 붙이고, 모르면 이름만 씁니다. */
          const 직함 = ST.whoTitle(name, lines.concat(
            old ? [old.title] : []));
          const title = 직함 ? name + " " + 직함 : name;

          /* 본문 생김새
                [이석준] 이천시청 군협력담당관        ← 맨 첫 줄
                                                    (빈 줄)
                2026.08.25_회의명_사람_장소           ← 어디서 가져왔는지
                그날의 느낌…
                                                    (빈 줄)
                2026.09.02_…                         ← 다음에 적은 것
                그날의 느낌…                                              */
          const head = "[" + name + "]" + (직함 ? " " + 직함 : "");
          // 맨 앞의 [이름] 줄은 직함이 바뀔 수 있으므로 새로 씁니다
          let had = String((old && old.body) || "");
          if (had.charAt(0) === "[")   // 옛 머리줄을 걷어 냅니다
            had = had.slice((had.indexOf(NL) + 1) || had.length);
          had = had.trim();
          const fresh = lines.filter((l) => had.indexOf(l) < 0);
          if (old && !fresh.length && old.title === title
              && String(old.body || "").startsWith(head)) continue;

          const block = fresh.length
            ? ((출처 ? 출처 + NL : "") + fresh.join(NL)) : "";
          const body = [head, [had, block].filter(Boolean).join(NL + NL)]
            .filter(Boolean).join(NL + NL);

          const r2 = old
            ? await sb.from("notes").update({ title, body }).eq("id", old.id)
            : await sb.from("notes").insert({
                category: PEOPLE_CAT, title, body,
                people: name, created_by: user.id,
              });
          if (r2.error) console.warn("사람들 글:", r2.error.message);
        }
      }
    } catch (err) { console.warn("사람들 글 쌓기:", err && err.message); }

    /* ── 맛집을 지도에 올립니다 ──
       비어 있으면 아무것도 하지 않습니다.
       같은 가게가 이미 지도에 있으면 두 번 올리지 않습니다. */
    const foodText = (document.getElementById("nmFood").value || "").trim();
    if (foodText) {
      const list = parseFood(foodText);
      const done = [], same = [], skip = [];
      let needSql = "";
      for (let i = 0; i < list.length; i++) {
        const f = list[i];
        msg.textContent = "맛집을 지도에 올리는 중… (" + (i + 1) + "/" + list.length + ") " + f.name;
        if (!f.addr) { skip.push(f.name + " — 주소를 안 적으셨습니다"); continue; }

        // 이미 올라가 있으면 건너뜁니다
        const dup = await sb.from("map_places").select("id").eq("name", f.name).limit(1);
        if (!dup.error && dup.data && dup.data.length) { same.push(f.name); continue; }

        if (i) await new Promise((r) => setTimeout(r, 1100));   // OSM 은 잇달아 물으면 막습니다
        const g = await geoOf(f.addr);
        if (!g) { skip.push(f.name + " — 주소를 못 찾았습니다: " + f.addr); continue; }

        const put = await sb.from("map_places").insert({
          grp: "food", category: f.cat, name: f.name, address: f.addr,
          note: f.catText || null,
          lat: g.lat, lng: g.lng, owner_admin: true, created_by: user.id,
        });
        if (!put.error) { done.push(f.name); continue; }

        const m = put.error.message || "";
        if (/map_places_grp_check|map_places_category_check|violates check/.test(m)) {
          needSql = "지도 표가 아직 「맛집」 갈래를 받아들이지 못합니다." + NL +
                    "Supabase → SQL Editor 에서 auth/map_cats.sql 을 한 번 실행해주세요.";
          skip.push(f.name);
        } else if (/schema cache|does not exist|relation/i.test(m)) {
          needSql = "지도 표가 아직 없습니다 — auth/_ALL_setup.sql 을 한 번 실행해주세요.";
          skip.push(f.name);
        } else if (/row-level security|policy/i.test(m)) {
          needSql = "지도에 올릴 권한이 없습니다 — auth/roles_setup 부분을 실행해주세요.";
          skip.push(f.name);
        } else skip.push(f.name + " — " + m);
      }
      const say = [];
      if (done.length) say.push("지도에 올렸습니다 — " + done.join(", "));
      if (same.length) say.push("이미 지도에 있습니다 — " + same.join(", "));
      if (needSql)     say.push(needSql);
      if (skip.length) say.push("못 올린 것:" + NL + skip.join(NL));
      if (say.length) alert(say.join(NL + NL));
    }

    /* 앱에서 온 길(back=app)이면 저장을 마치고 앱 달력으로 되돌아갑니다. */
    if (fromApp) { msg.textContent = ""; backToApp(); return; }

    msg.textContent = "";      // 「저장하는 중…」을 지워 둡니다
    close();
    await load();
    } catch (err) {
      /* 무슨 일이 나든 「저장하는 중…」에서 멈추지 않게 합니다.
         까닭을 화면에 그대로 보여 드립니다. */
      msg.textContent = "저장하지 못했습니다 — " + friendly(err && err.message ? err.message : err);
    } finally {
      busy = false;
      e.target.disabled = false;
    }
  });

  document.getElementById("nmDel").addEventListener("click", async () => {
    /* ① 저장돼 있는 글이면 그 글을 지웁니다 */
    if (editing) {
      if (!await removePost(editing)) return;
      close();
      if (fromApp) backToApp();                        // 앱에서 왔으면 앱 달력으로
      return;
    }
    /* ② 구글에서 옮겨 온 새 글이면 — 지울 「글」 은 없고, 구글 쪽 일정이 있습니다.
       구글 달력에서 지우는 것은 되돌릴 수 없으므로 반드시 여쭙습니다. */
    if (fromG && fromG.gid) {
      const what = (fromG.date ? fromG.date + " " : "") + (fromG.title || "이 일정");
      if (!confirm("구글 캘린더에서 「" + what + "」 을 지웁니다." + NLm +
                   "되돌릴 수 없습니다. 지울까요?")) return;
      try {
        msg.textContent = "구글에서 지우는 중…";
        await GC.deleteEvent(fromG.gid, fromG.calId);
        gEvents = gEvents.filter((x) => x.gid !== fromG.gid);
        fromG = null;
        close();
        if (fromApp) { backToApp(); return; }
        drawCal();
        draw();
        alert("구글 캘린더에서 지웠습니다.");
      } catch (err) {
        msg.textContent = "지우지 못했습니다 — " + friendly((err && err.message) || err);
      }
      return;
    }
    /* ③ 그 밖 — 아직 아무 데도 저장되지 않았습니다 */
    alert("아직 저장하지 않은 새 글이라 지울 것이 없습니다." + NLm +
          "창을 닫으시려면 「취소」 를 누르세요.");
  });

  /* ── 달력 켜고 끄기 · 엑셀 ── */
  const calBtn = document.getElementById("nCal");
  calBtn.addEventListener("click", async () => {
    calBox.hidden = !calBox.hidden;
    calBtn.classList.toggle("on", !calBox.hidden);
    if (calBox.hidden) { gBox.hidden = true; return; }
    drawCal();
    // 달력을 열면 구글 일정도 함께 얹습니다 (한 번 허락하시면 그다음부터는 조용히)
    if (!GC.ready()) return;
    if (GC.connected()) { await pullGoogle(false, true); return; }
    if (GC.everLinked && GC.everLinked()) {
      /* 이어 둔 적이 있으면 창 없이 조용히 다시 받습니다.
         여기서 기다린 뒤에 구글 창을 열면, 기다리는 사이 「사람이 눌렀다」 는
         효력이 만료돼 브라우저가 막습니다 (Failed to open popup window).
         그래서 조용히만 하고, 안 되면 다시 이을 단추로 안내합니다. */
      try { await GC.silent(); } catch (e) {}
      await pullGoogle(false, true);
      if (!GC.connected()) {
        gBox.hidden = false;
        gBox.innerHTML = '<p class="ngcal__note">구글 연결이 풀렸습니다. ' +
          '<button type="button" class="nlink" id="gRelink">다시 잇기</button></p>';
        document.getElementById("gRelink").addEventListener("click", () => pullGoogle(false));
      }
      return;
    }
    // 아직 한 번도 이은 적이 없습니다 — 누르신 김에 창을 엽니다
    await pullGoogle(false, false);
  });
  /* 구글 일정 — 읽기 권한을 받아 달력에 함께 얹습니다 */
  const gBox = document.getElementById("nGcalBox");
  if (GC.ready() && GC.warm) GC.warm();     // 단추를 누르기 전에 미리 데워 둡니다

  /** 구글에만 있는 일정을 Schedule 글로 가져옵니다 — 「왜 아래 목록에 노란색 일정이 안 나오나」.
   *  내 글이 구글로 넘어간 것(번호·같은 날 같은 제목)은 dropMirrors 가 걸러 주므로 두 번 생기지 않습니다.
   *  휴일·생일 캘린더는 뺍니다. 가져온 글에는 구글 번호를 적어 두어 다음부터는 짝이 맞습니다. */
  let gImporting = false;
  async function importGoogle() {
    if (!isAdmin || gImporting || !gEvents.length) return 0;
    gImporting = true;
    let n = 0;
    try {
      const fresh = dropMirrors(rows, gEvents).filter((e) =>
        e.gid && e.date && !/holiday|휴일|공휴일|birthday|생일|주간\s*번호|week\s*number/i.test((e.cal || "") + " " + (e.calId || "")));
      for (const e of fresh) {
        const lines = [];
        if (e.time) lines.push("시각: " + e.time);
        if (e.place) lines.push("장소: " + e.place);
        lines.push("구글 캘린더에서 가져옴" + (e.cal ? " (" + e.cal + ")" : ""));
        const r = await putNote({
          category: "schedule", title: String(e.title || "(제목 없음)").slice(0, 200),
          body: lines.join(String.fromCharCode(10)), event_date: e.date,
          event_time: e.time || null, place: e.place || null, gcal_id: e.gid,
        });
        if (!r.error) n++;
      }
      if (n) { try { await load(); } catch (e) {} }
    } finally { gImporting = false; }
    return n;
  }

  async function pullGoogle(force, quiet) {
    if (!GC.ready()) {
      if (quiet) return;
      gBox.hidden = false;
      gBox.innerHTML = '<p class="ngcal__note">구글 일정을 불러오려면 연결 설정이 한 번 필요합니다. ' +
        '<b>auth/config.js</b> 의 GCAL_CLIENT_ID 를 채워 주세요. ' +
        '만드는 방법은 assets/js/gcal.js 맨 위에 적혀 있습니다.</p>';
      return;
    }
    /* 아직 이어져 있지 않은데 조용히 부르면 구글 창이 열립니다.
       사람이 누른 게 아니라 브라우저가 막고 「Failed to open popup window」가 뜹니다.
       그래서 조용한 호출은 이미 이어져 있을 때만 합니다. */
    if (quiet && !GC.connected()) return;

    const was = calBtn.textContent;
    calBtn.disabled = true;
    calBtn.textContent = "일정 불러오는 중…";
    try {
      /* 「다른 계정으로」 — 먼저 끊지 않습니다.
         전에는 여기서 끊어 버려, 구글 창을 취소하면 멀쩡하던 연결까지
         사라졌습니다. connect(true) 가 select_account 로 계정을 고르게 하고,
         새 열쇠를 받으면 그때 옛 것을 덮어씁니다. */
      await GC.connect(force);
      gEvents = await GC.month(calAt.getFullYear(), calAt.getMonth());
      const brought = await importGoogle();
      gBox.hidden = false;
      const cals = [...new Set(gEvents.map(function (e) { return e.cal; }).filter(Boolean))];
      gBox.innerHTML = '<p class="ngcal__note">구글 일정 <b>' + gEvents.length +
        '건</b>을 달력에 얹었습니다 (' + calAt.getFullYear() + '년 ' +
        (calAt.getMonth() + 1) + '월' +
        (cals.length ? ' · 캘린더 ' + esc(cals.join(", ")) : "") +
        '). 달을 옮기면 다시 받아 옵니다. ' +
        (brought ? '구글에만 있던 일정 <b>' + brought + '건</b>을 Schedule 글로 가져왔습니다. ' : '') +
        '<button type="button" class="nlink" id="gAgain">다른 계정으로</button></p>';
      document.getElementById("gAgain").addEventListener("click", () => pullGoogle(true));
      calBox.hidden = false;
      calBtn.classList.add("on");
      drawCal();
    } catch (e) {
      gBox.hidden = false;
      const friendly = /popup/i.test(e.message || "")
        ? "구글 창이 미처 뜨기 전에 브라우저가 막았습니다. 이제 준비해 두었으니 한 번만 다시 눌러 주세요."
        : esc(e.message);
      gBox.innerHTML = '<p class="ngcal__note">' + friendly +
        ' <button type="button" class="nlink" id="gRetry">구글 달력 다시 잇기</button></p>';
      document.getElementById("gRetry").addEventListener("click", () => pullGoogle(false));
    } finally {
      calBtn.disabled = false;
      calBtn.textContent = was;
    }
  }


  /* ── 이미 올라간 글을 한꺼번에 다시 읽기 ──
     붙임 파일이 있는 글을 모두 열어 행사명 · 만난 사람 · 요약을 채웁니다.
     손으로 적어 두신 것은 그대로 두고 빠진 것만 채웁니다. */
  async function fillAll(btn) {
    const todo = rows.filter((r) => Array.isArray(r.files) && r.files.some((f) => {
      const k = NF.kind({ name: f.name || "", type: "" });
      return k === "pdf" || k === "excel" || k === "csv" || k === "text";
    }));
    if (!todo.length) { alert("붙임 파일이 있는 글이 없습니다."); return; }
    if (!confirm(`붙임 파일이 있는 글 ${todo.length}건을 다시 읽습니다.\n` +
                 "손으로 적어 두신 것은 지우지 않습니다. 이어서 할까요?")) return;

    const was = btn.textContent;
    btn.disabled = true;
    let done = 0, failed = 0;

    for (const r of todo) {
      btn.textContent = `⟳ ${++done}/${todo.length}`;
      let body = r.body || "", people = r.people || "", event = r.event || "";
      let changed = false;

      for (const f of r.files) {
        const k = NF.kind({ name: f.name || "", type: "" });
        if (k === "image" || k === "file") continue;
        try {
          const file = await NF.fileFromStore(f);
          const x = await NF.extract(file);
          const t = NF.asText(f.name, x);
          if (t) { const nb = mergeBlock(body, f.name, t); if (nb !== body) { body = nb; changed = true; } }
          if (x.event && !event.trim()) { event = x.event; changed = true; }
          if (x.people && x.people.length) {
            const np = mergePeople(people, x.people);
            if (np !== people) { people = np; changed = true; }
          }
        } catch (err) { failed++; }
      }

      if (!changed) continue;
      const patch = { body: body || null, people: people || null, event: event || null };
      const up = await putNote(patch, r.id);
      if (up.error) failed++;
    }

    btn.disabled = false;
    btn.textContent = was;
    await load();
    alert(`${todo.length}건을 다시 읽었습니다.` + (failed ? `\n${failed}개는 실패했습니다.` : ""));
  }

  const fillBtn = document.getElementById("nFill");
  if (fillBtn) fillBtn.addEventListener("click", (e) => fillAll(e.currentTarget));

  /* ── 0_schedule 폴더에서 일정 글 만들기 ── */
  const folderEl = document.getElementById("nFolder");
  if (folderEl) folderEl.addEventListener("change", async (e) => {
    const list = e.target.files;
    e.target.value = "";                       // 같은 폴더를 다시 골라도 열리게
    if (!list || !list.length) return;
    const NFD = await import("./notes-folder.js?v=202609010300");
    await NFD.openImport(list, {
      user, rows,
      tags: tagsFor("schedule"),
      reload: load,
      save: putNote,
      // 달력이 이어져 있을 때만 맞춰 봅니다 (연결 창은 사람이 눌러서 띄웁니다)
      monthEvents: GC.connected() ? ((y, m0) => GC.month(y, m0)) : null,
    });
  });

  const nXlsBtn = document.getElementById("nXls");
  if (nXlsBtn) nXlsBtn.addEventListener("click", () => {
    const l = shown();
    if (!l.length) { alert("내려받을 글이 없습니다."); return; }
    const t = new Date();
    download(`기록_${cur === "all" ? "전체" : CAT_NAME[cur]}_` +
             `${t.getFullYear()}${pad(t.getMonth() + 1)}${pad(t.getDate())}.csv`, toCSV(l));
  });

  /* Schedule 갈래에서는 달력이 먼저 보입니다 (아래에 글 목록이 이어집니다) */
  async function autoCal() {
    if (cur !== "schedule" || !calBox.hidden) return;
    calBox.hidden = false;
    calBtn.classList.add("on");
    drawCal();
    /* 여기는 사람이 누른 자리가 아닙니다 (갈래를 열면 저절로 펴집니다).
       그래서 조용히 잇기만 해 보고, 안 되면 그냥 둡니다 — quiet 를 늘 참으로.
       구글 창을 띄우려 하면 브라우저가 막고 「Failed to open popup window」 가 뜹니다.
       못 이었으면 달력 단추를 눌러 주시면 그때 창이 뜹니다. */
    if (GC.ready()) {
      if (!GC.connected() && GC.silent) { try { await GC.silent(); } catch (e) {} }
      await pullGoogle(false, true);
    }
  }

  /* 첫 화면·앱 달력에서 넘어온 것을 받습니다.
       ?id=…                 그 글을 폅니다
       ?new=…                그날로 새 글 창을 폅니다
       ?new=…&gt=…&gtm=&gp=  구글에서 온 일정을 「글로 옮기기」 —
                             제목·시각·장소를 미리 채워 둡니다
     @returns 무언가 열었으면 참. 아무것도 못 열었으면 거짓 —
              그때만 달력을 폅니다 (열어 놓고 그 뒤에서 달력을 펴면,
              창을 닫는 순간 달력이 나타나 「글이 아니라 달력이 나온다」 가 됩니다). */
  async function openWanted() {
    const qs = new URLSearchParams(location.search);
    const tidy = (keys) => {
      const u = new URL(location.href);
      keys.forEach((k) => u.searchParams.delete(k));
      history.replaceState(null, "", u.pathname + (u.search || ""));
    };
    const day = qs.get("new");
    if (day && isAdmin && /^\d{4}-\d{2}-\d{2}$/.test(day)) {
      open(null, day);            // 날짜를 안고 열면 제목도 그날로 찍힙니다
      const gt = qs.get("gt");
      if (gt) {
        document.getElementById("nmT").value = gt.slice(0, 120);
        const gtm = qs.get("gtm");
        if (gtm) document.getElementById("nmTm").value = gtm.slice(0, 20);
        const gp = qs.get("gp");
        if (gp) document.getElementById("nmP").value = gp.slice(0, 120);
      }
      /* 구글에서 온 일정이면 그 번호를 쥐고 있습니다 —
         「삭제」 를 누르면 구글 쪽 일정을 지웁니다 (아직 여기 글은 없으니까요). */
      const gid = qs.get("gid");
      if (gid) {
        fromG = { gid: gid, calId: qs.get("gc") || "", title: gt || "", date: day };
        document.getElementById("nmDel").hidden = false;
      }
      tidy(["new", "gt", "gtm", "gp", "gid", "gc"]);
      return true;
    }
    const want = qs.get("id");
    if (!want) return false;
    const r = rows.find((x) => String(x.id) === want);
    // 주소는 정리해 둡니다 — 새로고침할 때마다 다시 열리면 성가십니다
    tidy(["id"]);
    if (!r) {
      /* 그 글이 없습니다 (지웠거나 남의 것). 말없이 지나가면 달력만 펴져
         「눌렀는데 아무 일도 안 났다」 가 됩니다. */
      alert("그 글을 찾지 못했습니다 — 지워졌거나 다른 게시판에 있습니다.");
      return false;
    }
    openRow(r);
    return true;
  }

  q.addEventListener("input", draw);
  q.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); draw(); } });
  document.getElementById("nGo").addEventListener("click", () => { draw(); q.focus(); });
  await load();
  const opened = await openWanted();
  if (!opened) await autoCal();      // 글을 열었으면 그 뒤에서 달력을 펴지 않습니다
}
