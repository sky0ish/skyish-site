// ─── 주소록 ────────────────────────────────────────────────
//
//  ※ 명함 자료는 어디로도 보내지 않습니다.
//     내 컴퓨터의 엑셀을 브라우저가 직접 읽어 화면에만 그립니다.
//     GitHub 에도 Supabase 에도 한 글자도 올라가지 않습니다.
//     (「그날 일정」 을 찾을 때만 Supabase 에 묻는데, 보내는 것은 **날짜 하나**
//      뿐입니다 — 이름도 회사도 나가지 않습니다.)
//     새로고침하면 사라지고, 다시 열려면 파일을 다시 고르면 됩니다.
//
//  읽는 것
//    00.주소록/개인명함첩_*.xlsx              리멤버 명함첩  (약 2,570명)   → 명함_*
//    00.주소록/경기연구원_직원명단.xlsx        직원 명단                     → 경기연구원
//    00.주소록/동경대 총동문회 주소록_*.xlsx   동문 명부     (약 1,310명)   → 동경대
//    00.주소록/西村中島研究室アジアのOBOG*.xlsx 연구실 OB/OG  (약 30명)      → 동경대
//    00.주소록/DOlDOKI_주소록_*.xlsx           돌도끼        (약 190명)     → SCSC
//    00.주소록/건축계획연구실 주소록_*.xls     서울대 건축계획연구실 (130명) → 서울대건축
//    00.주소록/건축의장연구실주소록_*.xls      서울대 건축의장연구실 (160명) → 서울대건축
//
//  두 파일의 「부서」는 뜻이 다릅니다 —
//    명함첩의 부서 = 다니는 회사의 팀,  동문 명부의 Department = 동경대 학부.
//    그래서 절대 한 칸에 합치지 않습니다.
//  옛 연구실 명부의 생일·자택 전화·자택 주소는 읽지 않습니다 — 화면에 쓸 일이 없는 것은
//  브라우저 안에도 담지 않습니다.
import { sb, currentUser, myProfile } from "../../auth/auth.js";
import { IMG_EXT, photoKey, nameFromFile, packText, readPack, packFileName, dataUrlType,
         orgKey, personKey, splitFileName, findKey, isSharedKey, readExtras, candidateKeys, faceFileStem, atDate } from "./addr-pack.js?v=202609091200";

/** 주인 이메일 — 이 사람만 주소록을 봅니다 */
export const OWNERS = ["whlove@gmail.com", "skyish76@gmail.com"];

const XLSX_LIB = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm";
const PAGE = 200;                     // 한 번에 그리는 줄 수 (3,900명을 통째로 그리면 느립니다)
const NL = String.fromCharCode(10);

const esc = (s) => String(s == null ? "" : s)
  .replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));


/* ── 동경대 전공 코드 → 한글 이름 ──
   코드는 명부의 4번째 칸(머리글이 비어 있는 영문 코드)에서 옵니다.
   16가지뿐이고 가장 적은 것도 12명이라 갈래로 쓰기 좋습니다. */
export const MAJORS = {
  AR:   "건축",
  CUE:  "도시·사회기반",
  EM:   "기계·전기",
  CM:   "화학·생명",
  EE:   "조선·해양",
  IN:   "정보",
  SC:   "이학",
  AG:   "농학·수의",
  MM:   "의학·약학",
  L:    "법학·정치",
  EC:   "경제",
  HS:   "인문사회",
  T:    "총합문화",
  LAB:  "연구소",
  ETC:  "기타",
  Z_N:  "미분류",
};


/* ── 명함을 갈래로 나누기 ──
   명함첩에는 「그룹」 칸이 있지만 12%만 채워져 있어 쓸 수 없습니다.
   그래서 회사 이름과 직함을 보고 갈라냅니다.
   (실제 2,569장으로 재보니 공무원 538 · 교수 382 · 공공기관 529 · 기타 1,047) */
const RE_PROF_TITLE = /(교수|총장|학장|명예교수|초빙|겸임|석좌)/;
const RE_PROF_ORG   = /(대학교|대학원|\b대학\b|University|Univ)/i;
const RE_GOV        = new RegExp(
  "(광역시|특별시|특별자치|[가-힣]{1,4}(시청|도청|군청|구청)|시\\s*청|도\\s*청|의회|" +
  "행정안전부|국토교통부|기획재정부|[가-힣]{2,4}부$|청$|처$|위원회|" +
  "[가-힣]{1,4}시$|[가-힣]{1,4}군$|[가-힣]{1,4}구$|[가-힣]{1,4}도$)");
const RE_PUBLIC     = new RegExp(
  "(연구원|연구소|공사|공단|진흥원|재단|공제회|협회|개발원|정보원|평가원|" +
  "관리원|사업단|본부|출연|LH|SH|GH|코레일|철도공사)");

/** 대학 소속이면 직함이 무엇이든 「교수」 갈래로 봅니다 —
 *  찾을 때 학교 사람은 한자리에 모여 있는 편이 편하기 때문입니다. */
export function kindOf(company, title) {
  const c = String(company || ""), t = String(title || "");
  if (RE_PROF_TITLE.test(t) || RE_PROF_ORG.test(c)) return "prof";
  if (RE_GOV.test(c))    return "gov";
  if (RE_PUBLIC.test(c)) return "public";
  return "etc";
}

/** 화면 위쪽 갈래 단추 — 갈래(kind) 하나에 명부(src)가 여럿 들 수 있습니다 */
export const GROUPS = [
  ["all",    "전체",         "#4f9d92"],
  ["gov",    "명함_공무원",   "#2a5fa8"],
  ["prof",   "명함_교수",     "#8a6bb0"],
  ["public", "명함_공공기관", "#b3543b"],
  ["etc",    "명함_기타",     "#7d7768"],
  ["gri",    "경기연구원",    "#2f7d6f"],
  ["alum",   "동경대",        "#c98a3f"],   // 총동문회 명부 + 西村中島研究室 OB/OG
  ["scsc",   "SCSC",         "#3b7dd8"],   // 돌도끼 주소록
  ["snu",    "서울대건축",    "#a04a7a"],   // 건축계획연구실 + 건축의장연구실
];
export const GROUP_NAME  = Object.fromEntries(GROUPS.map(([k, v]) => [k, v]));
export const GROUP_COLOR = Object.fromEntries(GROUPS.map(([k, , c]) => [k, c]));
/** 어느 명부에서 왔는지 — 갈래 아래 작은 글씨로 보입니다 (명함첩·경기연구원은 갈래가 곧 명부라 안 적습니다) */
export const SRC_NAME = {
  alum: "총동문회", lab: "西村中島研究室", scsc: "돌도끼",
  snuplan: "건축계획연구실", snudesign: "건축의장연구실",
};
/** 출처 한 줄 — 「동경대 · 西村中島研究室」 */
export const srcLabel = (r) => !r ? "" : r.src === "card" ? "명함첩"
  : [GROUP_NAME[r.kind] || "", SRC_NAME[r.src] || ""].filter(Boolean).join(" · ");
/** 이 줄이 이 갈래에 드는가 — 두 명부에서 합쳐진 줄은 두 갈래 모두에 듭니다 */
export const inKind = (r, k) => !!r && (k === "all" || r.kind === k ||
  (Array.isArray(r.also) && r.also.indexOf(k) >= 0));
/** 갈래 딱지 (+ 합쳐진 다른 갈래) + 명부 이름 — 표와 자세히 칸이 같이 씁니다 */
export function chips(r) {
  if (!r) return "";
  const one = (k) => `<span class="ncat" style="--c:${GROUP_COLOR[k] || "#7d7768"}">` +
    `${esc((GROUP_NAME[k] || k || "").replace("명함_", ""))}</span>`;
  return one(r.kind) + (r.also || []).map(one).join("") +
    (SRC_NAME[r.src] ? `<div class="asub">${esc(SRC_NAME[r.src])}</div>` : "");
}
/** 「명함첩 2,570명 · 동경대 총동문회 1,310명 · …」 — 읽은 뒤 알려 주는 한 줄 */
export function readSummary(rows) {
  const L = Array.isArray(rows) ? rows : [];
  const n = (src) => L.filter((r) => r && r.src === src).length;
  return [["card", "명함첩"], ["gri", "경기연구원"], ["alum", "동경대 총동문회"], ["lab", "西村中島研究室"],
          ["scsc", "SCSC 돌도끼"], ["snuplan", "건축계획연구실"], ["snudesign", "건축의장연구실"]]
    .map(([s, l]) => (n(s) ? `${l} ${n(s).toLocaleString("ko-KR")}명` : "")).filter(Boolean).join(" · ");
}


/* ── 값 다듬기 ─────────────────────────────────────────────── */
const txt   = (v) => (v == null ? "" : String(v).trim());
/** 전화번호에서 숫자만 남기고, 국제표기 82 를 0 으로 되돌립니다 */
export function tel(v) {
  let d = txt(v).replace(/[^0-9]/g, "");
  if (d.startsWith("82")) d = "0" + d.slice(2);
  if (d.length < 8) return "";                    // 4~5자리 쓰레기값을 버립니다
  if (d.startsWith("02")) {                       // 서울은 지역번호가 두 자리입니다
    if (d.length === 9)  return "02-" + d.slice(2, 5) + "-" + d.slice(5);
    if (d.length === 10) return "02-" + d.slice(2, 6) + "-" + d.slice(6);
  }
  if (d.length === 11) return d.slice(0, 3) + "-" + d.slice(3, 7) + "-" + d.slice(7);
  if (d.length === 10) return d.slice(0, 3) + "-" + d.slice(3, 6) + "-" + d.slice(6);
  return d;
}
/** 동문 명부는 동명이인을 이름 끝 숫자로 갈라 두었습니다 — 보여줄 땐 뗍니다 */
const cleanName = (v) => txt(v).replace(/\s*\d+$/, "");


/* ── 엑셀 한 장을 우리 꼴로 ───────────────────────────────── */
export function fromRemember(rows) {
  return rows.map((r) => {
    const company = txt(r["회사"]);
    const title   = txt(r["직함"]);
    return {
      src: "card",
      kind: kindOf(company, title),
      name: txt(r["이름"]),
      company, title,
      orgDept: txt(r["부서"]),               // 회사의 팀 — 학부가 아닙니다
      email: txt(r["전자 메일 주소"]).toLowerCase(),
      mobile: tel(r["휴대폰"]),
      phone: tel(r["근무처 전화"]),
      addr: txt(r["근무지 주소 번지"]),
      major: "", majorName: "", univDept: "", degree: "", degreeYear: "",
      city: "", tag: txt(r["그룹"]),
      at: txt(r["명함 등록일"]),
    };
  }).filter((x) => x.name || x.company);
}

/* ── 경기연구원 직원 명단 ──
   「주소록에 경기연구원 카테고리를 추가해서 … 소속 및 GRI+직책으로 넣어주고, 핸드폰과 회사전화번호 모두」
   그룹웨어·조직도에서 내보낸 표(엑셀·CSV·탭 글)를 받습니다. 머리글 이름은 느슨하게 봅니다:
     이름(성명) · 소속(부서·실·센터) · 직책(직위·직급) · 휴대폰(핸드폰·휴대전화·HP) · 회사전화(사무실·내선·전화) · 이메일 */
const GRI_COLS = {
  name:   /^(이름|성명|name)$/i,
  dept:   /(소속|부서|실|센터|팀|department)/i,
  title:  /(직책|직위|직급|title)/i,
  mobile: /(휴대폰|핸드폰|휴대전화|휴대|mobile|hp)/i,
  phone:  /(회사전화|사무실|내선|전화|tel|phone)/i,
  email:  /(메일|email)/i,
};
export function griColumns(headers) {
  const hs = (headers || []).map((h) => String(h == null ? "" : h).trim());
  const pick = (re, avoid) => hs.find((h) => h && re.test(h) && !(avoid && avoid.test(h))) || "";
  const col = {
    name: pick(GRI_COLS.name), dept: pick(GRI_COLS.dept), title: pick(GRI_COLS.title),
    mobile: pick(GRI_COLS.mobile), phone: pick(GRI_COLS.phone, GRI_COLS.mobile), email: pick(GRI_COLS.email),
  };
  return col.name && (col.mobile || col.phone || col.dept) ? col : null;
}
/** 경기연구원 명단인가 — 파일 이름이나 머리글로 */
export const looksGri = (fname, headers) =>
  /(경기연구원|GRI|직원|조직도)/i.test(String(fname || "")) && !!griColumns(headers);

export function fromGri(rows, headers) {
  const col = griColumns(headers);
  if (!col) return [];
  const extraCol = (headers || []).map((h) => String(h == null ? "" : h).trim()).find((h) => /겸직|겸임/.test(h)) || "";
  return rows.map((r) => {
    const extra = extraCol ? txt(r[extraCol]) : "";           // 「도시주택연구실 선임연구위원」 처럼 겸직 자리
    const t = [txt(r[col.title]), extra].filter(Boolean).join(" · ");
    return {
      src: "gri", kind: "gri",
      name: txt(r[col.name]).replace(/\s*\(.*\)$/, ""),
      company: "경기연구원",
      title: t ? (/^GRI/i.test(t) ? t : "GRI " + t) : "GRI",
      orgDept: txt(r[col.dept]),
      email: txt(r[col.email]).toLowerCase(),
      mobile: tel(r[col.mobile]), phone: tel(r[col.phone]),
      addr: "", major: "", majorName: "", univDept: "", degree: "", degreeYear: "",
      city: "", tag: "GRI", at: "",
    };
  }).filter((x) => /^[가-힣]{2,4}$/.test(x.name) || (x.name && (x.mobile || x.phone)));
}

/** 탭·쉼표로 나뉜 글(내보내기 txt/csv)을 표로 */
export function tableFromText(text) {
  const lines = String(text || "").replace(new RegExp(String.fromCharCode(13), "g"), "").split(String.fromCharCode(10)).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return { headers: [], rows: [] };
  const TAB = String.fromCharCode(9);
  const sep = lines[0].indexOf(TAB) >= 0 ? TAB : ",";
  const headers = lines[0].split(sep).map((h) => h.trim());
  const rows = lines.slice(1).map((l) => {
    const cells = l.split(sep); const o = {};
    headers.forEach((h, i) => { o[h] = (cells[i] || "").trim(); });
    return o;
  });
  return { headers, rows };
}

export function fromUtokyo(rows, headers) {
  // 4번째 칸은 머리글이 비어 있습니다 — 자리로 집어냅니다
  const codeKey = headers[3];
  return rows.map((r) => {
    const code = txt(r[codeKey]).toUpperCase();
    const company = txt(r["Company"]);
    return {
      src: "alum",
      kind: "alum",
      name: cleanName(r["Name_Korean"]),
      nameKanji: txt(r["Name_Kanji"]),
      company,
      title: txt(r["Job.Title"]),
      orgDept: "",
      email: (txt(r["E.mail.Address_1"]) || txt(r["E.mail.Address_2"])).toLowerCase(),
      mobile: tel(r["F"]),
      phone: tel(r["Business.Phone"]),
      addr: "",
      major: code,
      majorName: MAJORS[code] || code,
      univDept: txt(r["Department"]),          // 동경대 학부 — 회사 부서가 아닙니다
      degree: txt(r["Degree"]),
      degreeYear: (txt(r["Degree_year"]).match(/(19|20)\d{2}/) || [""])[0],
      lab: txt(r["LAB"]),
      city: txt(r["Home.City"]),
      tag: "",
      at: "",
    };
  }).filter((x) => x.name);
}


/* ── 옛 명부의 전화 ──
   「595-5891」 처럼 서울 지역번호를 뺀 7·8자리는 02 를 붙입니다 (2000년대 서울 명부).
   나라 번호가 붙은 것(+1 857 …, 86 411 …)은 손대지 않고 적힌 대로 둡니다 —
   tel() 은 한국 번호만 알아서 이런 것을 엉뚱하게 자릅니다. */
export function telOld(v) {
  const s = txt(v).replace(/[ \s]+/g, " ");
  if (!s) return "";
  const d = s.replace(/[^0-9]/g, "");
  /* 나라 번호(+39 …) · 내선이 붙은 것(783-7331(512)) · 두 번호를 한 칸에 적은 것은 적힌 대로 */
  if (/[+()]/.test(s) || d.length > 11 || (d.length >= 9 && !/^0/.test(d) && !/^82/.test(d))) return s;
  if (d.length === 7) return "02-" + d.slice(0, 3) + "-" + d.slice(3);
  if (d.length === 8 && !/^0/.test(d)) return "02-" + d.slice(0, 4) + "-" + d.slice(4);
  return tel(d);
}
/** 학번 — 「95」 「0」 「OO」(영문 O 로 친 것) → 「95」 「00」 */
export const cohort = (v) => {
  const s = txt(v).replace(/[oO]/g, "0").replace(/[^0-9]/g, "");
  return s ? s.slice(-2).padStart(2, "0") : "";
};
const year4 = (v) => (txt(v).match(/(19|20)\d{2}/) || [""])[0];
/** 「不明」 같은 「모름」 표시는 빈 칸으로 */
const known = (v) => { const s = txt(v); return /^(不明|未定|없음|모름|\?+|-+)$/.test(s) ? "" : s; };
const oneLine = (v) => txt(v).replace(/ /g, " ").replace(/\s+/g, " ").trim();


/* ── 서울대 돌도끼 (SCSC) ──
   DOlDOKI_주소록_*.xlsx — 「전체」 장(과 「95」 장)에 학번 · 이름 · 전화번호 · 이메일 · 직장.
   파일이 둘이라 같은 사람이 두 번 들어옵니다 — 이름+학번(dkey)으로 하나로 합칩니다. */
export const looksDoldoki = (fname, headers) =>
  /(DOlDOKI|돌도끼)/i.test(String(fname || "")) ||
  ["학번", "이름", "전화번호"].every((h) => (headers || []).indexOf(h) >= 0);

export function fromDoldoki(rows) {
  return (rows || []).map((r) => {
    const name = oneLine(r["이름"]);
    const yr = cohort(r["학번"]);
    if (!name || name === "이름") return null;
    return {
      src: "scsc", kind: "scsc",
      dkey: "scsc|" + name.replace(/\s+/g, "") + "|" + yr,
      name, company: oneLine(r["직장"]), title: "", orgDept: "",
      email: txt(r["이메일"]).toLowerCase(),
      mobile: telOld(r["전화번호"]), phone: "", addr: "",          // 해외 번호(+39 …)는 적힌 대로
      major: "", majorName: "", univDept: yr ? yr + "학번" : "", degree: "", degreeYear: "",
      lab: "돌도끼", city: "", tag: "SCSC", at: "",
    };
  }).filter(Boolean);
}


/* ── 동경대 西村中島研究室 아시아 OB/OG ──
   西村中島研究室アジアのOBOG*.xlsx — 出身国 · 名前 · 修了年 · 現在の所属 · 肩書き · 連絡先 · 備考欄.
   나라는 무리의 첫 줄에만 적혀 있어 아래로 이어 받습니다. */
export const looksNishimura = (headers) =>
  (headers || []).some((h) => /名前/.test(h)) && (headers || []).some((h) => /修了年/.test(h));

/* 한국 분은 이 명부에 한자로만 적혀 있습니다 — 읽는 소리를 달아 둡니다.
   총동문회 명부에 같은 한자가 있으면 그쪽 한글 이름이 우선합니다 (linkKanji). */
export const KANJI_KO = {
  "崔宣珠": "최선주", "李政炯": "이정형", "宋珍和": "송진화",
  "南知賢": "남지현", "鄭一止": "정일지", "尹柱善": "윤주선",
};
const COUNTRY_KO = {
  "韓国": "한국", "中国": "중국", "台湾": "대만", "タイ": "태국", "ベトナム": "베트남",
  "マレーシア": "말레이시아", "ネパール": "네팔", "バングラデシュ": "방글라데시",
  "インドネシア": "인도네시아", "日本": "일본",
};

export function fromNishimura(rows, headers) {
  const H = (headers || []).map(txt);
  const col = (re) => H.find((h) => re.test(h)) || "";
  const c = { country: col(/出身国|国/), name: col(/名前|氏名/), year: col(/修了年|卒業年/),
              org: col(/所属/), title: col(/肩書|職/), mail: col(/連絡先|メール|mail/i), note: col(/備考/) };
  let country = "";
  return (rows || []).map((r) => {
    if (txt(r[c.country])) country = txt(r[c.country]);
    const raw = oneLine(r[c.name]).replace(/[（）()]/g, "").replace(/　/g, " ").trim();
    if (!raw || /^(名前|氏名)$/.test(raw)) return null;
    /* 「胡宝哲 Hu Baozhe」 — 앞의 한자와 뒤의 로마자를 나눕니다 */
    const m = raw.match(/^([^A-Za-z]+?)\s+([A-Za-z][A-Za-z .'-]*)$/);
    let name = m ? m[1].trim() : raw, sub = m ? m[2].trim() : "";
    const ko = KANJI_KO[name.replace(/\s+/g, "")];
    if (ko) { sub = name; name = ko; }
    const email = known(r[c.mail]).toLowerCase();
    return {
      src: "lab", kind: "alum",
      name, nameKanji: sub,
      company: oneLine(known(r[c.org])), title: oneLine(known(r[c.title])), orgDept: "",
      email: /@/.test(email) ? email : "",
      mobile: "", phone: "", addr: "",
      major: "", majorName: "", univDept: "西村中島研究室",
      degree: year4(r[c.year]) ? "修了" : "", degreeYear: year4(r[c.year]),
      lab: "西村中島研究室", city: COUNTRY_KO[country] || country, tag: "", at: "",
      memo: oneLine(known(r[c.note])),
    };
  }).filter(Boolean);
}

/** 한자로만 적힌 이름에 총동문회 명부의 한글 이름을 달아 줍니다 (같은 한자가 있을 때) */
export function linkKanji(rows) {
  const L = (Array.isArray(rows) ? rows : []).filter(Boolean);
  const ko = new Map();
  L.forEach((r) => { if (r.src === "alum" && r.nameKanji && r.name) ko.set(norm(r.nameKanji), r.name); });
  if (!ko.size) return L;
  const CJK = /^[㐀-䶿一-鿿]+$/;
  return L.map((r) => {
    if (r.src !== "lab" || !CJK.test(String(r.name || "").replace(/\s+/g, ""))) return r;
    const k = ko.get(norm(r.name));
    return k ? { ...r, nameKanji: r.name, name: k } : r;
  });
}


/* ── 서울대 건축계획연구실 ──
   건축계획연구실 주소록_*.xls — 명부ID · 성명 · 학부 · 순번(입실 년도) · 석졸 · 박사 · 구분 ·
   이동통신 · e-mail · 직장명 · 직위 · 직장 주소 · 직장 전화 … · 석사논문 제목 · 박사논문 제목 */
export const looksSnuPlan = (headers) =>
  (headers || []).indexOf("성명") >= 0 && (headers || []).some((h) => /입실|명부ID/.test(h));

export function fromSnuPlan(rows, headers) {
  const H = (headers || []).map(txt);
  const col = (re) => H.find((h) => re.test(h)) || "";
  const c = { cohort: col(/^학부$/), in: col(/입실/), ms: col(/^석졸/), phd: col(/^박사$/), kind: col(/^구분$/),
              mobile: col(/이동통신|휴대/), email: col(/e-?mail/i), company: col(/직장명/), title: col(/^직위/),
              addr: col(/직장 ?주소/), phone: col(/직장 ?전화/), mt: col(/석사논문/), dt: col(/박사논문/) };
  return (rows || []).map((r) => {
    const name = oneLine(r["성명"]);
    if (!name || name === "성명") return null;
    const yr = cohort(r[c.cohort]);
    const memo = [txt(r[c.mt]) ? "석사논문: " + oneLine(r[c.mt]) : "",
                  txt(r[c.dt]) ? "박사논문: " + oneLine(r[c.dt]) : ""].filter(Boolean).join(NL);
    return {
      src: "snuplan", kind: "snu",
      name, company: oneLine(r[c.company]), title: oneLine(r[c.title]), orgDept: "",
      email: txt(r[c.email]).toLowerCase(),
      mobile: telOld(r[c.mobile]), phone: telOld(r[c.phone]), addr: oneLine(r[c.addr]),
      major: "", majorName: "",
      univDept: ["서울대 건축학과", yr ? yr + "학번" : ""].filter(Boolean).join(" "),
      degree: [oneLine(r[c.in]), oneLine(r[c.kind])].filter(Boolean).join(" · "),
      degreeYear: year4(r[c.phd]) || year4(r[c.ms]),
      lab: "건축계획연구실", city: "", tag: "", at: "", memo,
    };
  }).filter(Boolean);
}


/* ── 서울대 건축의장연구실 ──
   건축의장연구실주소록_*.xls — 위에 교내 전화표가 있고, 「이름 · (한자) · (학위) · 생일 · 핸드폰 번호 ·
   자택전화 · 직장 · 자택 주소 · 직장전화 · E-mail address · 출신학교 · 석사 · 석사학위논문 · 제출일 ·
   박사 · 박사학위논문 · 제출일」 머리글 아래부터 사람입니다. 머리글이 첫 줄이 아니라 칸(grid)으로 읽습니다.
   생일 · 자택전화 · 자택 주소는 읽지 않습니다. */
export function snuDesignHeader(grid) {
  for (let i = 0; i < Math.min((grid || []).length, 80); i++) {
    const row = (grid[i] || []).map(txt);
    if (row.indexOf("이름") >= 0 && row.some((h) => /핸드폰/.test(h)) && row.some((h) => /e-?mail/i.test(h)) &&
        row.some((h) => /출신학교|직장 ?전화/.test(h))) return i;      // 경기연구원 명단(휴대폰·회사전화)과 헷갈리지 않게
  }
  return -1;
}
export const looksSnuDesign = (grid) => snuDesignHeader(grid) >= 0;

export function fromSnuDesign(grid) {
  const hi = snuDesignHeader(grid);
  if (hi < 0) return [];
  const H = grid[hi].map(txt);
  const ix = (re) => H.findIndex((h) => re.test(h));
  const n = H.indexOf("이름");
  const c = { name: n, kanji: n + 1, deg: n + 2, mobile: ix(/핸드폰/), company: ix(/^직장$/),
              phone: ix(/직장 ?전화/), email: ix(/e-?mail/i), school: ix(/출신학교/),
              mt: ix(/석사학위논문/), dt: ix(/박사학위논문/) };
  const g = (row, i) => (i >= 0 ? oneLine(row[i]) : "");
  /* 논문 다음 칸이 「제출일」 이면 그 해를 학위 해로 씁니다 */
  const yearAfter = (row, i) => (i >= 0 && /제출/.test(H[i + 1] || "")) ? year4(row[i + 1]) : "";
  const out = [];
  for (let i = hi + 1; i < grid.length; i++) {
    const row = grid[i] || [];
    const name = g(row, c.name);
    if (!name) continue;
    const memo = [g(row, c.mt) ? "석사논문: " + g(row, c.mt) : "",
                  g(row, c.dt) ? "박사논문: " + g(row, c.dt) : ""].filter(Boolean).join(NL);
    out.push({
      src: "snudesign", kind: "snu",
      name, nameKanji: g(row, c.kanji).replace(/\s+/g, ""),
      company: g(row, c.company), title: "", orgDept: "",
      email: g(row, c.email).toLowerCase().replace(/\s+/g, ""),
      mobile: telOld(row[c.mobile]), phone: telOld(row[c.phone]), addr: "",
      major: "", majorName: "", univDept: g(row, c.school) || "서울대 건축학과",
      degree: g(row, c.deg).replace(/[()（）]/g, "").trim(),
      degreeYear: yearAfter(row, c.dt) || yearAfter(row, c.mt),
      lab: "건축의장연구실", city: "", tag: "", at: "", memo,
    });
  }
  return out;
}


/* ── 같은 사람이 두 번 들어온 것을 하나로 ──
   리멤버는 내보낼 때마다 새 파일을 만들고, 한 파일 안에도 같은 사람이
   두 번 들어 있는 일이 있습니다. 사람을 가르는 열쇠는
   「어디서 왔나 + 이름 + 회사」 입니다.
   같은 사람이면 **새 것**을 남깁니다 — 명함 등록일이 늦은 쪽,
   그것도 같으면 채워진 칸이 많은 쪽입니다. */
const META = ["src", "kind", "dkey", "fileAt", "also"];
const filled = (r) => Object.keys(r || {})
  .filter((k) => META.indexOf(k) < 0 && k.indexOf("__") !== 0)
  .reduce((n, k) => n + (String(r[k] == null ? "" : r[k]).trim() ? 1 : 0), 0);

export function dedupePeople(rows) {
  const best = new Map();
  const order = [];
  (Array.isArray(rows) ? rows : []).forEach((r) => {
    if (!r) return;
    /* 명부가 제 열쇠(dkey)를 주면 그것으로 — 돌도끼는 이름+학번으로 사람을 가릅니다 */
    const key = r.dkey || [r.src || "", String(r.name || "").replace(/\s+/g, ""),
                 String(r.company || "").replace(/\s+/g, "")].join("|").toLowerCase();
    const cur = best.get(key);
    if (!cur) { best.set(key, r); order.push(key); return; }
    /* 명함 등록일이 없으면 파일의 고친 날(fileAt)로 — 새 파일이 이깁니다 */
    const at = (x) => String((x && (x.at || x.fileAt)) || "");
    if (at(r) > at(cur) || (at(r) === at(cur) && filled(r) > filled(cur))) best.set(key, r);
  });
  return order.map((k) => best.get(k));
}


/* ── 완전히 같은 분을 한 줄로 ──────────────────────────────
   「완전히 같은건 데이타 베이스에서 아예 삭제해주고」

   같은 분이 명함첩과 동문 명부에 나란히 실리는 일이 있습니다.
   위 dedupePeople 은 **같은 출처 안에서만** 묶으므로 그런 줄은 둘로 남습니다.

   여기서는 **이름과 소속이 같고, 연락처(휴대폰·회사 전화·이메일) 가운데
   하나라도 똑같을 때만** 같은 분으로 봅니다.
   · 연락처가 하나도 안 겹치면 합치지 않습니다 — 동명이인이 같은 회사에
     다닐 수 있고, 둘 다 연락처가 비어 있다고 같은 사람이라 할 수 없습니다.
   · 소속이 다르면 합치지 않습니다 — 「시미즈 건설 고동희」 와
     「삼성물산 고동희」 는 옮기신 것일 수도, 다른 분일 수도 있어
     보시고 고르셔야 합니다.
   합칠 때는 지우지 않고 **빈 칸을 서로 채웁니다** — 동문 명부에만 있는
   전공·학부가 사라지면 안 되기 때문입니다. */
const norm = (v) => String(v == null ? "" : v).replace(/\s+/g, "").toLowerCase();

/** 이 두 줄이 「완전히 같은 분」 인가 */
export function samePerson(a, b) {
  if (!a || !b) return false;
  if (!norm(a.name) || norm(a.name) !== norm(b.name)) return false;
  if (norm(a.company) !== norm(b.company)) return false;
  const touch = ["mobile", "phone", "email"];
  return touch.some((f) => norm(a[f]) && norm(a[f]) === norm(b[f]));
}

export function mergeSame(rows) {
  const L = (Array.isArray(rows) ? rows : []).filter(Boolean);
  const out = [];
  L.forEach((r) => {
    /* 같은 이름·소속끼리만 견주면 되므로 뒤에서부터 조금만 훑습니다 */
    const hit = out.find((x) => samePerson(x, r));
    if (!hit) { out.push({ ...r }); return; }
    Object.keys(r).forEach((f) => {
      if (META.indexOf(f) >= 0) return;
      if (!String(hit[f] == null ? "" : hit[f]).trim() && String(r[f] == null ? "" : r[f]).trim()) {
        hit[f] = r[f];
      }
    });
    /* 갈래는 둘 다 기억합니다 — 명함첩과 돌도끼에 같이 있는 분은
       명함 갈래에서도, SCSC 갈래에서도 보여야 합니다 (also) */
    const kinds = new Set([hit.kind, r.kind].concat(hit.also || [], r.also || []));
    /* 출처는 명함첩을 남깁니다 — 내가 직접 받은 쪽이 더 새것입니다 */
    if (hit.src !== "card" && r.src === "card") { hit.src = r.src; hit.kind = r.kind; }
    kinds.delete(hit.kind); kinds.delete(undefined); kinds.delete("");
    if (kinds.size) hit.also = [...kinds];
    hit.__merged = true;
  });
  return out;
}


/* ── 손으로 지운 줄 ────────────────────────────────────────
   「내가보고 불필요한 옛날것은 삭제하게해줘」

   엑셀은 손대지 않습니다 (원본이니까요). 대신 「이 줄은 안 보이게」 를
   이 브라우저에 담아 두고, 엑셀을 다시 읽을 때마다 걸러 냅니다.
   지운 것은 되돌릴 수 있습니다 — 한 번 누르면 끝인 문은 만들지 않습니다. */

/** 이 줄을 가리키는 열쇠 — 엑셀을 다시 읽어도 같은 줄이면 같은 값입니다 */
export function rowKey(r) {
  if (!r) return "";
  return ["name", "company", "title", "mobile", "phone", "email"]
    .map((f) => norm(r[f])).join("|");
}

/** 지운 줄을 걸러 냅니다 */
export function dropHidden(rows, keys) {
  if (!keys || !keys.size) return rows || [];
  return (rows || []).filter((r) => !keys.has(rowKey(r)));
}


/* ── 리멤버 명함 이력 — 「최신정보」 와 「이전」 ─────────────
   「현직이 변경된 것은 기존 자료에 추가로 (최신정보)를 추가해서 추가로 넣어줘」

   리멤버는 한 사람의 명함을 쌓아 둡니다 — 대표 명함(main) 하나와 옛 명함들(subs).
   엑셀은 대표 명함만 내보내서 옛 소속·직함이 사라집니다.
   00.주소록/리멤버_명함이력.json (리멤버 웹 명함첩에서 내려받은 그 묶음,
   tools/addr/remember_images.py 가 그림을 받을 때 쓰는 파일) 을 함께 읽어,
   소속·부서·직함이 다른 옛 명함을 「이전」 으로 달고 그런 분에게 「최신정보」 딱지를 답니다.
   명함 그림 번호(cardId)도 함께 달아 자세히 칸에서 명함 스캔을 보입니다.
   인터넷에서 새로 긁어 오는 것이 아닙니다 — 내 명함첩에 이미 있던 것입니다. */
const digits = (v) => String(v == null ? "" : v).replace(/\D/g, "");
/* 「현직이 바뀐 것」 만 잡습니다 — 리멤버가 같은 명함을 두 번 읽어 「연구위원 공학박사」 와
   「연구위원 / 공학박사」 로 갈라 둔 것, (재)·사단법인 이 붙고 안 붙은 것, 못 읽어 빈 명함은 같은 것으로 봅니다. */
const orgN = (v) => orgKey(String(v == null ? "" : v).replace(/(사단법인|재단법인|주식회사|유한회사)/g, " "));
const posTokens = (v) => new Set(String(v == null ? "" : v).split(/[\s\/|ㅣ,·]+/)
  .map((t) => t.replace(/[.\-_()（）]/g, "").toLowerCase()).filter(Boolean));
/** 직함이 같은가 — 「부연구위원 / 지리학박사」 와 「부연구위원」 처럼 한쪽이 다른 쪽에 다 들어 있으면 같습니다.
 *  「부연구위원」 과 「연구위원」 은 다릅니다 (승진). 빈 것은 못 읽은 명함이라 같은 것으로. */
export function samePosition(a, b) {
  const A = posTokens(a), B = posTokens(b);
  if (!A.size || !B.size) return true;
  if ([...A].join("") === [...B].join("")) return true;        // 「연구위원 공학박사」 = 「연구위원 / 공학박사」
  const inside = (x, y) => [...x].every((t) => y.has(t));
  return inside(A, B) || inside(B, A);
}
const sameCard = (a, b) => {
  const oa = orgN(a && a.company), ob = orgN(b && b.company);
  return (!oa || !ob || oa === ob) && samePosition(a && a.position, b && b.position);
};

/** 이력 묶음 → 이름(공백 뺀 소문자) → [stack] */
export function remHistory(doc) {
  const by = new Map();
  const stacks = doc && Array.isArray(doc.stacks) ? doc.stacks : [];
  stacks.forEach((s) => {
    if (!s || !s.main) return;
    const n = norm(s.main.name);
    if (!n) return;
    if (!by.has(n)) by.set(n, []);
    by.get(n).push(s);
  });
  return by;
}

/** 이 줄에 맞는 stack — 이름이 같고 소속이 같거나, 휴대폰·이메일이 같은 것.
 *  동명이인은 소속·연락처로 가릅니다 — 하나도 안 맞으면 붙이지 않습니다. */
export function findStack(index, r) {
  if (!index || !r) return null;
  const L = index.get(norm(r.name)) || [];
  if (!L.length) return null;
  const same = (a, b) => !!norm(a) && norm(a) === norm(b);
  const sameNo = (a, b) => digits(a).length >= 8 && digits(a) === digits(b);
  return L.find((s) => same(s.main.company, r.company)) ||
         L.find((s) => sameNo(s.main.mobile, r.mobile) || same(s.main.email, r.email)) ||
         null;
}

/** 줄마다 hist(이전 명함들)·cardId·cardIds 를 답니다 — 옛 명함이 대표와 다를 때만 hist */
export function attachHistory(rows, index) {
  const L = Array.isArray(rows) ? rows : [];
  if (!index || !index.size) return L;
  L.forEach((r) => {
    const s = findStack(index, r);
    if (!s) return;
    const cards = [s.main].concat(Array.isArray(s.subs) ? s.subs : []);
    r.cardId = s.main.id;
    r.cardIds = cards.filter((c) => c && c.front).map((c) => c.id);
    const prev = [];
    cards.slice(1).filter(Boolean)
      .sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")))
      .forEach((c) => {
        if (!norm(c.company) && !norm(c.position)) return;          // 못 읽은 명함
        if (sameCard(s.main, c) || prev.some((p) => sameCard(p, c))) return;
        prev.push({ company: c.company || "", orgDept: c.department || "", title: c.position || "", position: c.position || "",
                    at: String(c.at || "").slice(0, 10), id: c.id,
                    /* 대표보다 새 명함이 다른 내용이면 — 리멤버가 대표를 옛것으로 두었을 수 있습니다 */
                    newer: !!c.at && String(c.at) > String(s.main.at || "") });
      });
    if (prev.length) r.hist = prev;
  });
  return L;
}
/** 「이전」 줄 한 줄 — 「2019.07 · 경기도 · 공정경제기획팀장」 */
export const histLine = (h) => [String(h.at || "").slice(0, 7).replace("-", "."), h.company, h.orgDept, h.title]
  .filter(Boolean).join(" · ");


/* ── 내 컴퓨터 파일 기억해 두기 (IndexedDB) ──
   고른 폴더를 다음에 와도 기억합니다. 자료가 아니라 「어느 폴더였는지」만 담습니다. */
const DB = "skyish-addr", STORE = "handle", KEY = "folder";
const CACHE_STORE = "cache";           // 폰처럼 폴더를 못 여는 곳을 위한 자료 보관 칸
const PHOTO_STORE = "photos";          // 붙여넣기로 넣어 두신 얼굴 사진
/* 나중에 명함을 받아 손수 채워 넣으신 것.
   엑셀은 리멤버가 주는 대로라 고칠 수 없으니, 고친 것만 따로 담아 두었다가
   엑셀 위에 덧씌웁니다. 엑셀을 새로 읽어도 덧쓴 것은 그대로 남습니다.
   이것도 이 브라우저 안에만 있습니다 — 어디로도 올라가지 않습니다. */
const EXTRA_STORE = "extra";
const openDb = () => new Promise((ok, no) => {
  const r = indexedDB.open(DB, 4);
  r.onupgradeneeded = () => {
    const d = r.result;
    if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE);
    if (!d.objectStoreNames.contains(CACHE_STORE)) d.createObjectStore(CACHE_STORE);
    if (!d.objectStoreNames.contains(PHOTO_STORE)) d.createObjectStore(PHOTO_STORE);
    if (!d.objectStoreNames.contains(EXTRA_STORE)) d.createObjectStore(EXTRA_STORE);
  };
  r.onsuccess = () => {
    const d = r.result;
    /* 다른 탭이 판을 올리려 하면 이 연결을 스스로 닫습니다.
       안 닫으면 그 탭이 영영 막혀(blocked) 「이어서 열기」 가 안 나옵니다. */
    d.onversionchange = () => { try { d.close(); } catch (e) {} };
    ok(d);
  };
  r.onerror = () => no(r.error);
  /* 다른 탭이 옛 판을 붙잡고 있으면 여기서 멈춥니다.
     멈춘 채로 두면 화면이 반만 그려진 채 끝나 버립니다 —
     실제로 판을 3에서 4로 올릴 때 「이어서 열기」 단추가 사라졌습니다. */
  r.onblocked = () => no(new Error(
    "다른 창에서 이 홈페이지를 열어 두셔서 자료방을 못 엽니다 — 다른 창을 닫고 새로고침해 주세요."));
  /* 그래도 답이 없으면 기다리다 끝냅니다 */
  if (typeof setTimeout === "function") {
    setTimeout(() => no(new Error("자료방이 답하지 않습니다 — 새로고침해 주세요.")), 3000);
  }
});

/** 판을 올리지 않고 「지금 있는 그대로」 엽니다.
 *  다른 창이 옛 판을 붙잡고 있어 판 올리기가 막혔을 때에도
 *  폴더 손잡이는 읽을 수 있어야 합니다 —
 *  그래야 「이어서 열기」 단추가 사라지지 않습니다. */
const openDbAny = () => new Promise((ok, no) => {
  const r = indexedDB.open(DB);            // 판 번호를 안 적으면 있는 그대로 엽니다
  r.onsuccess = () => {
    const d = r.result;
    d.onversionchange = () => { try { d.close(); } catch (e) {} };
    ok(d);
  };
  r.onerror = () => no(r.error);
  r.onblocked = () => no(new Error("자료방이 막혀 있습니다"));
  if (typeof setTimeout === "function") {
    setTimeout(() => no(new Error("자료방이 답하지 않습니다")), 3000);
  }
});

/* 읽은 주소록을 이 브라우저 안에 담아 둡니다 — 어디로도 나가지 않습니다.
   폰은 컴퓨터 폴더를 못 열어서, 한 번 읽힌 것을 여기 두고 다음부터 폅니다. */
async function putCache(rows) {
  try {
    const db = await openDb();
    await new Promise((ok, no) => {
      const t = db.transaction(CACHE_STORE, "readwrite");
      t.objectStore(CACHE_STORE).put({ rows, at: Date.now() }, "rows");
      t.oncomplete = ok; t.onerror = () => no(t.error);
    });
    db.close();
    return true;
  } catch (e) { return false; /* 못 담아도 이번 화면은 그대로 씁니다 */ }
}
async function getCache() {
  try {
    const db = await openDb();
    const v = await new Promise((ok, no) => {
      const r = db.transaction(CACHE_STORE, "readonly").objectStore(CACHE_STORE).get("rows");
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
    });
    db.close();
    return v || null;
  } catch (e) { return null; }
}
async function putHandle(h) {
  try {
    const db = await openDb();
    await new Promise((ok, no) => {
      const t = db.transaction(STORE, "readwrite");
      t.objectStore(STORE).put(h, KEY);
      t.oncomplete = ok; t.onerror = () => no(t.error);
    });
    db.close();
  } catch (e) { /* 기억 못 해도 쓰는 데 지장 없습니다 */ }
}
async function getHandle() {
  /* 있는 그대로 여는 쪽을 **먼저** 봅니다.
     손잡이를 읽는 데는 새 판이 필요 없습니다. 판 올리기를 먼저 걸면,
     다른 창이 옛 판을 붙잡고 있을 때 거기서 막혀 뒤엣것까지 못 갑니다 —
     그래서 「이어서 열기」 단추가 통째로 사라졌습니다. */
  for (const open of [openDbAny, openDb]) {
    try {
      const db = await open();
      if (!db.objectStoreNames.contains(STORE)) { db.close(); continue; }
      const v = await new Promise((ok, no) => {
        const r = db.transaction(STORE, "readonly").objectStore(STORE).get(KEY);
        r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
      });
      db.close();
      if (v) return v;
    } catch (e) { /* 다음 길로 */ }
  }
  return null;
}


/** 지난번에 고르신 폴더 손잡이 — 「이어서 열기」 가 이것으로 나옵니다.
 *  (시험에서도 이 길로 확인합니다.) */
export const readFolderHandle = () => getHandle();

/* ── 명함 스캔 그림 — 00.주소록/리멤버_명함/이름_소속_<번호>.jpg ──
   tools/addr/remember_images.py 가 받아 둔 것. 번호(리멤버 명함 번호)로 찾습니다 —
   같은 분의 옛 명함도 번호가 달라 모두 보입니다. 브라우저 안에서만 풀립니다 (blob:). */
let cardDirMap = null;                 // 번호 → 파일 손잡이
const cardUrls = new Map();            // 번호 → blob 주소
export const forgetCardDir = () => { cardDirMap = null; cardUrls.clear(); };
async function cardFiles() {
  if (cardDirMap) return cardDirMap;
  const m = new Map();
  try {
    const h = await getHandle();
    if (!h) return (cardDirMap = m);
    const st = await h.queryPermission({ mode: "read" }).catch(() => "prompt");
    if (st !== "granted") return m;                    // 허락이 돌아오면 다시 읽습니다
    const d = await h.getDirectoryHandle("리멤버_명함").catch(() => null);
    if (!d) return (cardDirMap = m);
    for await (const e of d.values()) {
      if (e.kind !== "file" || !IMG_EXT.test(e.name)) continue;
      const k = e.name.replace(IMG_EXT, "").match(/_(\d{5,})$/);
      if (k) m.set(+k[1], e);
    }
  } catch (e) { /* 폴더가 없어도 그냥 갑니다 */ }
  return (cardDirMap = m);
}
/** 명함 번호의 그림 주소 — 없으면 "" */
export async function cardImage(id) {
  if (!id) return "";
  if (cardUrls.has(id)) return cardUrls.get(id);
  const fh = (await cardFiles()).get(+id);
  if (!fh) return "";
  try {
    const u = URL.createObjectURL(await fh.getFile());
    cardUrls.set(id, u);
    return u;
  } catch (e) { return ""; }
}

/* ── 폴더에서 엑셀 두 개 찾아 읽기 ───────────────────────── */
async function readWorkbook(file, XLSX) {
  const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
  return wb;
}

function sheetRows(XLSX, wb, wanted) {
  const name = wb.SheetNames.find((n) => wanted.test(n)) || wb.SheetNames[0];
  const ws = wb.Sheets[name];
  const rows = XLSX.utils.sheet_to_json(ws, { defval: "" });
  const headers = XLSX.utils.sheet_to_json(ws, { header: 1 })[0] || [];
  return { rows, headers: headers.map((h) => txt(h)) };
}

/* 파일마다 읽은 결과를 이 브라우저(IndexedDB)에 담아 둡니다 — 이름·크기·고친 때가 같으면 다시 풀지 않습니다.
   엑셀 풀기(xlsx 라이브러리 내려받기 + 3,900줄 해석)가 주소록을 열 때 가장 오래 걸리던 일이라,
   두 번째부터는 곧바로 뜹니다. 「주소록 들어갈 때 로딩이 느려 — 더 빠르게」 */
const fileKey = (f) => "file:" + f.name + "|" + (f.size || 0) + "|" + (f.lastModified || 0);
async function cacheGet(key) {
  try {
    const db = await openDb();
    const v = await new Promise((ok, no) => {
      const r = db.transaction(CACHE_STORE, "readonly").objectStore(CACHE_STORE).get(key);
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
    });
    db.close();
    return v || null;
  } catch (e) { return null; }
}
async function cachePut(key, val) {
  try {
    const db = await openDb();
    await new Promise((ok, no) => {
      const t = db.transaction(CACHE_STORE, "readwrite");
      t.objectStore(CACHE_STORE).put(val, key);
      t.oncomplete = ok; t.onerror = () => no(t.error);
    });
    db.close();
  } catch (e) {}
}

export async function loadFromFiles(files, say) {
  let XLSX = null;                                   // 담아 둔 것이 없을 때만 내려받습니다
  let out = [];
  for (const f of files) {
    const n = f.name;
    if (!/\.(xlsx?|csv|txt)$/i.test(n) || /^~\$/.test(n)) continue;
    const hit = await cacheGet(fileKey(f));
    if (hit && Array.isArray(hit.rows)) { out = out.concat(hit.rows); continue; }
    if (say) say(n + " 읽는 중…");
    const before = out.length;
    /* 경기연구원 명단을 탭·쉼표 글로 내보낸 경우 — 엑셀 없이 바로 */
    if (/\.(csv|txt)$/i.test(n)) {
      const tb = tableFromText(await f.text());
      if (looksGri(n, tb.headers) || griColumns(tb.headers)) out = out.concat(fromGri(tb.rows, tb.headers));
      else if (say) say(n + " — 이름·소속·전화 머리글이 없어 건너뜁니다.");
      cachePut(fileKey(f), { rows: out.slice(before), at: Date.now() });
      continue;
    }
    if (!XLSX) XLSX = await import(/* @vite-ignore */ XLSX_LIB);
    const wb = await readWorkbook(f, XLSX);

    /* 어느 엑셀인지는 파일 이름이 아니라 「속」을 보고 가립니다.
       폰으로 내려받다 이름이 바뀌어도 (「문서 (1).xlsx」 처럼) 읽힙니다. */
    const isCard = /명함/.test(n) || wb.SheetNames.some((sn) => /remember/i.test(sn));
    const alumSheet = wb.SheetNames.find((sn) => /전체주소록/.test(sn) && !/사본/.test(sn));
    /* 그 밖의 명부는 첫 장의 머리글로 알아봅니다 */
    const ws0 = wb.Sheets[wb.SheetNames[0]];
    const grid0 = ws0 ? XLSX.utils.sheet_to_json(ws0, { header: 1 }) : [];
    const hdr0 = (grid0[0] || []).map(txt);
    const objs = (ws) => XLSX.utils.sheet_to_json(ws, { defval: "" });
    if (isCard) {
      const { rows } = sheetRows(XLSX, wb, /remember/i);
      out = out.concat(fromRemember(rows));
    } else if (alumSheet) {
      const ws = wb.Sheets[alumSheet];
      const headers = (XLSX.utils.sheet_to_json(ws, { header: 1 })[0] || []).map(txt);
      out = out.concat(fromUtokyo(objs(ws), headers));
    /* 돌도끼 · 서울대 두 연구실 · 西村中島研究室 — 경기연구원 머리글 짐작(griColumns)보다 앞에 둡니다.
       「전화번호」 「순번(입실 년도)」 가 그 느슨한 짐작에 걸려 경기연구원으로 읽혔습니다. */
    } else if (looksDoldoki(n, hdr0)) {
      /* 「전체」 장과 「95」 장에 같은 사람이 있습니다 — dkey 로 dedupePeople 이 합칩니다 */
      wb.SheetNames.forEach((sn) => {
        const ws = wb.Sheets[sn];
        const h = ws ? (XLSX.utils.sheet_to_json(ws, { header: 1 })[0] || []).map(txt) : [];
        if (looksDoldoki("", h)) out = out.concat(fromDoldoki(objs(ws)));
      });
    } else if (looksSnuPlan(hdr0)) {
      out = out.concat(fromSnuPlan(objs(ws0), hdr0));
    } else if (looksNishimura(hdr0)) {
      out = out.concat(fromNishimura(objs(ws0), hdr0));
    } else if (looksSnuDesign(grid0)) {
      out = out.concat(fromSnuDesign(grid0));
    } else if (looksGri(n, hdr0) || griColumns(hdr0)) {
      out = out.concat(fromGri(objs(ws0), hdr0));
    } else if (say) {
      say(n + " — 명함첩(remember)도 동문 명부(전체주소록)도 아닌 것 같아 건너뜁니다.");
    }
    /* 파일의 고친 날 — 같은 사람이 두 파일에 있을 때 새 파일이 이기도록 */
    const fileAt = f.lastModified ? new Date(f.lastModified).toISOString().slice(0, 10) : "";
    if (fileAt) out.slice(before).forEach((r) => { if (r && !r.fileAt) r.fileAt = fileAt; });
    cachePut(fileKey(f), { rows: out.slice(before), at: Date.now() });   // 다음에는 바로
  }
  return out;
}


/* ── 동문 이름만 꺼내 주기 ──
   「사람들」 관계망이 씁니다. 내가 만난 사람 가운데 누가 동경대 동문인지
   이름을 맞춰 보려는 것입니다.
   · 지난번에 골라 둔 폴더의 권한이 살아 있을 때만 읽습니다 (묻는 창을 띄우지 않습니다)
   · 이름 Set 만 돌려줍니다 — 명부의 다른 정보는 그 화면으로 가져가지 않습니다
   · 어디로도 올라가지 않습니다. 이 브라우저 안에서 끝납니다. */
export async function alumniNames() {
  try {
    if (typeof window.showDirectoryPicker !== "function") return new Set();
    const h = await getHandle();
    if (!h) return new Set();
    const st = await h.queryPermission({ mode: "read" }).catch(() => "prompt");
    if (st !== "granted") return new Set();

    const files = [];
    for await (const e of h.values()) {
      if (e.kind !== "file") continue;
      const n = e.name;
      if (!/\.xlsx?$/i.test(n) || /^~\$/.test(n)) continue;
      if (!/(총동문회|동문|동경대)/.test(n) || /명함/.test(n)) continue;   // 총동문회 명부만
      files.push(await e.getFile());
    }
    if (!files.length) return new Set();

    const out = new Set();
    (await loadFromFiles(files)).forEach((r) => {
      if (r.src === "alum" && r.name) out.add(r.name);
    });
    return out;
  } catch (e) { return new Set(); }
}

/* ── 명함첩만 뽑아 오기 ──
   달력에서 「그날 만난 사람」 의 명함을 보여 주려고 씁니다.
   허락해 두신 00.주소록 폴더에서 개인명함첩_*.xlsx 만 읽습니다.
   폴더를 아직 안 고르셨거나 허락이 풀렸으면 조용히 빈 목록을 돌려줍니다
   — 달력은 그대로 잘 돌아가야 하니까요.

   2,500장을 화면 열 때마다 다시 읽으면 느리므로 한 번 읽은 것은 담아 둡니다.
   담아 두는 곳은 이 탭의 기억(변수)뿐입니다 — 새로고침하면 사라지고,
   어디로도 나가지 않습니다. */
let cardCache = null;

export async function cards(force) {
  if (cardCache && !force) return cardCache;
  try {
    if (typeof window.showDirectoryPicker !== "function") return (cardCache = []);
    const h = await getHandle();
    if (!h) return (cardCache = []);
    const st = await h.queryPermission({ mode: "read" }).catch(() => "prompt");
    if (st !== "granted") return (cardCache = []);

    const files = [];
    for await (const e of h.values()) {
      if (e.kind !== "file") continue;
      const n = e.name;
      if (!/\.xlsx?$/i.test(n) || /^~\$/.test(n)) continue;
      if (!/명함/.test(n)) continue;                    // 명함첩만
      files.push(await e.getFile());
    }
    if (!files.length) return (cardCache = []);

    /* 파일이 여럿이면 가장 새것 하나만 — 리멤버는 내보낼 때마다 새 파일을
       만들어서, 옛 파일이 남아 있으면 한 사람이 두 번 잡힙니다. */
    files.sort((a, b) => (b.lastModified || 0) - (a.lastModified || 0));
    cardCache = (await loadFromFiles([files[0]])).filter((r) => r.src === "card");
    return cardCache;
  } catch (e) { return (cardCache = []); }
}

/* ── 명함 사진 ──
   00.주소록/명함사진/ 폴더에 넣어 두신 그림을 이름으로 찾아 씁니다.
     명함사진/이석준.jpg          → 이석준
     명함사진/서민호_국토연구원.png → 서민호   (밑줄 뒤는 무시합니다)
   리멤버 앱의 명함 스캔이나 행사 사진처럼 **이미 갖고 계신 그림**을 쓰는 자리입니다.
   인터넷에서 얼굴을 긁어 오지 않습니다 — 남의 얼굴을 본인 모르게 모으는 일이라
   하지 않습니다.

   그림은 브라우저 안에서만 풀립니다 (blob:). 어디로도 올라가지 않습니다. */
const FACE_KEY = "face";              // 얼굴 사진 폴더 손잡이 (IndexedDB)
/* 그림이 들어 있을 만한 폴더 이름 —
   홈피 폴더의 9.FACE 가 기본이고, 옛 이름도 함께 봅니다. */
const PHOTO_DIRS = ["9.FACE", "face", "FACE", "명함사진"];
let photoMap = null;                  // 열쇠 → 파일 손잡이
let photoMapP = null;                 // 읽는 중인 약속 — 같이 부른 쪽도 이것을 기다립니다
let photoGen = 0;                     // 폴더를 다시 읽어야 할 때 하나 올립니다 (읽던 옛것이 덮지 않게)
const photoUrls = new Map();          // 열쇠 → blob 주소 (한 번만 만듭니다)
/** 폴더를 다시 읽게 — 골라 둔 폴더가 바뀌었거나 그림을 넣고 뺐을 때 */
function resetPhotoMap() { photoMap = null; photoMapP = null; photoGen++; }
/* 시험 손잡이 — 진짜 폴더 대신 시늉 폴더를 (느리게) 주게 (tools/test/addr.mjs) */
let photoDirForTest = null;
export const __photo = { useDir(fn) { photoDirForTest = fn; resetPhotoMap(); photoUrls.clear(); } };


/** 얼굴 사진 폴더를 골라 둡니다 — 홈피 폴더의 face/ 를 고르시면 됩니다 */
export async function pickFaceFolder() {
  if (typeof window.showDirectoryPicker !== "function") return false;
  /* 읽고 쓰기로 고릅니다 — 붙여넣은 사진을 「이름.jpg」 로 이 폴더에
     되돌려 저장하기 위해서입니다. 쓰기를 허락 안 하셔도 읽기는 됩니다. */
  const dir = await window.showDirectoryPicker({ id: "skyish-face", mode: "readwrite" });
  try {
    const db = await openDb();
    await new Promise((ok, no) => {
      const t = db.transaction(STORE, "readwrite");
      t.objectStore(STORE).put(dir, FACE_KEY);
      t.oncomplete = ok; t.onerror = () => no(t.error);
    });
    db.close();
  } catch (e) {}
  resetPhotoMap();                    // 다시 읽습니다
  photoUrls.clear();
  return true;
}

/** 지난번에 골라 둔 얼굴 사진 폴더의 상태 — { handle, name, state: "none"|"granted"|"prompt"|"denied" } */
export async function faceFolderState() {
  const h = await faceHandle();
  if (!h || typeof h.queryPermission !== "function") return { handle: null, name: "", state: "none" };
  let st = "prompt";
  try { st = await h.queryPermission({ mode: "read" }); } catch (e) { st = "prompt"; }
  return { handle: h, name: h.name || "얼굴 사진 폴더", state: st };
}

/** 브라우저를 새로 켜면 폴더 읽기 허락이 「prompt」 로 돌아갑니다 — 그러면 사진이 모두 X 로 보였습니다.
 *  사람이 누른 자리에서 허락을 다시 받고, 담아 둔 사진 목록을 새로 읽습니다. */
export async function resumeFaceFolder() {
  const h = await faceHandle();
  if (!h || typeof h.requestPermission !== "function") return false;
  let st = "denied";
  try { st = await h.requestPermission({ mode: "readwrite" }); } catch (e) { st = "denied"; }
  if (st !== "granted") { try { st = await h.requestPermission({ mode: "read" }); } catch (e) { st = "denied"; } }
  if (st !== "granted") return false;
  resetPhotoMap();                    // 비어 있던 목록을 버리고 다시 읽습니다
  photoUrls.clear();
  return true;
}

async function faceHandle() {
  try {
    const db = await openDb();
    const v = await new Promise((ok, no) => {
      const r = db.transaction(STORE, "readonly").objectStore(STORE).get(FACE_KEY);
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
    });
    db.close();
    return v || null;
  } catch (e) { return null; }
}

/** 이 폴더 안에 9.FACE 같은 그림 폴더가 있으면 그것을, 없으면 자기 자신을 */
async function intoPhotoDir(dir) {
  if (!dir) return null;
  try {
    for await (const e of dir.values()) {
      if (e.kind === "directory" && PHOTO_DIRS.indexOf(e.name) >= 0) return e;
    }
  } catch (e) {}
  return dir;
}

/** 그림이 든 폴더를 찾습니다 —
    ① 따로 골라 두신 폴더 (9.FACE 를 곧바로 고르셨어도, 홈피 폴더를
       고르셨어도 됩니다 — 안에 9.FACE 가 있으면 그리로 들어갑니다)
    ② 없으면 00.주소록 안의 명함사진/ */
async function photoDir() {
  const f = await faceHandle();
  if (f) {
    const st = await f.queryPermission({ mode: "read" }).catch(() => "prompt");
    if (st === "granted") return await intoPhotoDir(f);
    /* 골라 둔 9.FACE 가 있는데 허락만 다시 물어야 하는 상태 — 이때 00.주소록/명함사진 으로
       내려가면 그 작은 폴더가 「전부」 가 되어, 뒤에서 베끼기가 9.FACE 사본 수백 장을 지웠습니다.
       지난번 사본(mirroredMap)으로 보이게 null 을 돌려줍니다. */
    return null;
  }
  const h = await getHandle();
  if (!h) return null;
  const st = await h.queryPermission({ mode: "read" }).catch(() => "prompt");
  if (st !== "granted") return null;
  for await (const e of h.values()) {
    if (e.kind === "directory" && PHOTO_DIRS.indexOf(e.name) >= 0) return e;
  }
  return null;
}

/* ── 표 정렬 ──────────────────────────────────────────────
   칸 이름을 누르면 그 칸으로 줄을 세웁니다. 한 번 더 누르면 거꾸로.
   한글은 사전 차례(localeCompare "ko"), 빈 칸은 늘 맨 뒤로 보냅니다
   — 빈 칸이 위에 몰리면 아무것도 안 보이는 것처럼 느껴집니다. */
export const SORT_KEYS = {
  name:    (r) => r.name,
  company: (r) => r.company,
  title:   (r) => r.title,
  major:   (r) => r.majorName || r.univDept,
  tel:     (r) => r.mobile || r.phone,
  src:     (r) => srcLabel(r),
  photo:   null,          // 사진은 따로 — 있는 사람이 먼저
};

/**
 * @param rows  줄 목록
 * @param key   SORT_KEYS 의 이름 ("" 이면 원래 차례 그대로)
 * @param dir   1 오름차순 · -1 내림차순
 * @param has   (name) => boolean — 사진이 있는지 (photo 로 세울 때만 씁니다)
 */
export function sortRows(rows, key, dir, has) {
  const L = Array.isArray(rows) ? rows.slice() : [];
  if (!key || (key !== "photo" && !SORT_KEYS[key])) return L;
  const d = dir < 0 ? -1 : 1;
  /* 경기연구원 줄을 직함으로 세울 때는 가나다가 아니라 자리 차례로
     — 「부원장부터 임원을 먼저, 크게 부서별로, 선임연구위원>연구위원>선임연구원>연구원」 */
  if (key === "title" && L.some((r) => r && r.kind === "gri")) {
    const deptIx = griDeptOrder(L);
    return L.map((r, i) => [r, i]).sort((A, B) => {
      const a = A[0], b = B[0], ga = a && a.kind === "gri", gb = b && b.kind === "gri";
      if (ga !== gb) return ga ? -1 : 1;                     // 경기연구원 줄을 앞에 모읍니다
      if (ga) { const c = griSortKey(a, deptIx).localeCompare(griSortKey(b, deptIx), "ko", { numeric: true }); return (c ? c * d : 0) || A[1] - B[1]; }
      const x = String(a && a.title || "").trim(), y = String(b && b.title || "").trim();
      if (!x && !y) return A[1] - B[1];
      if (!x) return 1;
      if (!y) return -1;
      const c = x.localeCompare(y, "ko", { numeric: true });
      return (c ? c * d : 0) || A[1] - B[1];
    }).map(([r]) => r);
  }
  if (key === "photo") {
    const yes = (r) => (has && has(r && r.name, r)) ? 1 : 0;
    return L.map((r, i) => [r, i]).sort((A, B) => {
      const g = yes(B[0]) - yes(A[0]);          // 있는 사람이 먼저
      return (g ? g * d : 0) || A[1] - B[1];    // 같으면 원래 차례
    }).map(([r]) => r);
  }
  const get = SORT_KEYS[key];
  const v = (r) => String(get(r) == null ? "" : get(r)).trim();
  return L.map((r, i) => [r, i]).sort((A, B) => {
    const a = v(A[0]), b = v(B[0]);
    if (!a && !b) return A[1] - B[1];
    if (!a) return 1;                            // 빈 칸은 늘 맨 뒤
    if (!b) return -1;
    const c = a.localeCompare(b, "ko", { numeric: true });
    return (c ? c * d : 0) || A[1] - B[1];
  }).map(([r]) => r);
}

/* ── 경기연구원 자리 차례 ──
   「직함 소팅시에는 기본적으로 부원장부터 임원의 경우 먼저 쓰고, 크게크게 부서별로
    나눠지게 기본세팅 … 선임연구위원>연구위원>선임연구원>연구원」 */
export const GRI_RANKS = [
  [/(원장|이사장|^소장$)/,          0, "임원"],      // 원장·부원장·이사장·센터 소장
  [/(실장|센터장|단장|부장|팀장)$/,   1, "부서장"],
  [/^선임연구위원/,                  2, "선임연구위원"],
  [/^연구위원/,                      3, "연구위원"],
  [/^선임연구원/,                    4, "선임연구원"],
  [/^연구원/,                        5, "연구원"],
  [/^선임(매니저|투자분석위원)/,      6, "선임매니저"],
  [/투자분석위원/,                   7, "투자분석위원"],
  [/(매니저|투자분석원)/,            8, "매니저"],
];
/** 직함 → 자리 순위 (작을수록 위). 「GRI 균형발전지원센터장 · 도시주택연구실 선임연구위원」 은 앞 자리로 봅니다 */
export function griRank(title) {
  const t = String(title || "").replace(/^GRI\s*/i, "").split("·")[0].trim();
  if (!t) return 9;
  const hit = GRI_RANKS.find(([re]) => re.test(t));
  return hit ? hit[1] : 9;
}
/** 부서가 처음 나온 차례 — 명단(조직도) 순서를 그대로 부서 차례로 씁니다 */
export function griDeptOrder(rows) {
  const ix = new Map();
  (rows || []).forEach((r) => {
    if (!r || r.kind !== "gri") return;
    const k = String(r.orgDept || "").trim();
    if (!ix.has(k)) ix.set(k, ix.size);
  });
  return ix;
}
/** 줄 세우기 열쇠 — 임원(0) 은 부서에 상관없이 맨 앞, 그다음은 부서 차례, 부서 안에서는 순위 */
export function griSortKey(r, deptIx) {
  const rank = griRank(r && r.title);
  const dept = String(r && r.orgDept || "").trim();
  const di = deptIx && deptIx.has(dept) ? deptIx.get(dept) : 999;
  return (rank === 0 ? "0|000" : "1|" + String(di).padStart(3, "0")) + "|" + rank + "|" + String(r && r.name || "");
}

/** 그림 종류 → 확장자 */
export function extOf(type) {
  const t = String(type || "").toLowerCase();
  if (t === "image/jpeg" || t === "image/jpg") return ".jpg";
  if (t === "image/webp") return ".webp";
  if (t === "image/gif") return ".gif";
  if (t === "image/avif") return ".avif";
  return ".png";
}

/** 사람 이름 → 파일 이름. 파일에 못 쓰는 글자만 걷어냅니다. */
export function safeFileName(name) {
  return String(name || "")
    .replace(/[\\/:*?"<>|]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "")
    .slice(0, 60);
}

/** 폴더 하나를 훑어 「이름 → 파일」 표를 만듭니다.
 *  · 파일 이름이 곧 사람 이름입니다 — 「이석준.jpg」
 *  · 밑줄·괄호 뒤는 메모로 봅니다 — 「서민호_국토연구원.png」 → 서민호
 *  · 하위 폴더도 한 겹 봅니다 (기관별로 나눠 두셔도 됩니다)
 *  · 같은 이름이 여럿이면 먼저 나온 것을 씁니다
 *  손잡이(FileSystemDirectoryHandle)든, values() 를 가진 무엇이든 됩니다 —
 *  그래서 시험할 수 있습니다 (tools/test/addr.mjs).
 */
export async function collectPhotos(dir) {
  const m = new Map();
  if (!dir) return m;
  const eat = async (d) => {
    for await (const e of d.values()) {
      if (e.kind !== "file" || !IMG_EXT.test(e.name)) continue;
      /* 파일 이름이 「이름_소속.jpg」 이면 소속까지 열쇠로 씁니다 —
         이름만 보면 동명이인이 같은 얼굴을 답니다.
         담긴 폴더(d)도 함께 적어 둡니다 — 지우려면 그 폴더가 있어야 합니다. */
      const who = splitFileName(e.name);
      const k = personKey(who.name, who.org);
      if (k && !m.has(k)) m.set(k, { fh: e, dir: d, name: e.name });
    }
  };
  try {
    await eat(dir);
    for await (const e of dir.values()) {
      if (e.kind === "directory") { try { await eat(e); } catch (x) {} }
    }
  } catch (e) { /* 못 읽는 폴더가 섞여도 나머지는 씁니다 */ }
  return m;
}

async function loadPhotoMap() {
  if (photoMap) return photoMap;
  /* 읽는 동안 또 부르면 같은 약속을 돌려줍니다.
     전에는 빈 Map 을 자리표로 먼저 넣어 두어서, 표를 그리며 얼굴을 채우는 쪽(fillFaces)과
     「누가 사진이 있는지」 를 모으는 쪽(refreshPhotoNames)이 나란히 부르면 뒤엣것이 **빈 목록**을
     받았습니다 — 그래서 사진 칸으로 줄을 세워도 O 와 X 가 섞였습니다 (줄 세우기는 빈 목록을,
     O·X 는 진짜 그림을 보았으니까요). */
  const gen = photoGen;
  if (!photoMapP) photoMapP = (async () => {
    let m = new Map();
    let dir = null;
    try { dir = photoDirForTest ? await photoDirForTest() : await photoDir(); } catch (e) {}
    if (dir) {
      try { m = await collectPhotos(dir); } catch (e) { /* 폴더가 없어도 그냥 갑니다 */ }
      /* 폴더를 읽을 수 있을 때 그 그림들을 브라우저 안에 베껴 둡니다 —
         다음에 폴더 허락이 「prompt」 로 돌아가 있어도 얼굴이 그대로 보이게. 조용히, 뒤에서.
         (읽는 사이 폴더가 바뀌었으면 베끼지 않습니다 — 두 폴더의 사본이 섞이지 않게) */
      if (gen === photoGen) mirrorFolder(m).catch(() => {});
    } else {
      /* 폴더를 못 열면(허락을 다시 물어야 하면) 지난번에 베껴 둔 것으로 보입니다 */
      try { m = await mirroredMap(); } catch (e) {}
    }
    if (gen === photoGen) { photoMap = m; photoMapP = null; }   // 읽는 사이 폴더가 바뀌었으면(reset) 옛것으로 덮지 않습니다
    return m;
  })();
  const m = await photoMapP;
  /* 기다리는 사이 폴더가 바뀌었으면(reset) — 만든 쪽이든 같이 기다린 쪽이든 —
     옛 목록을 돌려주지 않고 새것을 다시 읽어 옵니다 */
  return gen === photoGen ? m : loadPhotoMap();
}

/* ── 폴더 그림의 브라우저 안 사본 ──
   「Face 폴더를 너무 자주 지정하게 되어 있어. 한 번 지정하면 계속 인식되게 해줘」
   브라우저를 새로 켜면 폴더 읽기 허락이 「prompt」 로 돌아가는데, 창은 사람이 누른
   자리에서만 뜰 수 있어 매번 「이어서 열기」 를 눌러야 했습니다. 그래서 폴더를 읽을 수
   있을 때마다 그림을 PHOTO_STORE 에 「folder:열쇠」 로 베껴 두고, 못 열 때는 그것으로
   그립니다. 폴더는 새 그림을 넣으셨을 때 「이어서 열기」 로 한 번 더 읽으면 됩니다.
   사본은 이 브라우저 안에만 있습니다 — 어디로도 올라가지 않습니다. */
const MIRROR = "folder:";
const mirrorKey = (k) => MIRROR + k;
const isMirrorKey = (k) => String(k).indexOf(MIRROR) === 0;

async function mirrorFolder(m) {
  if (!m || !m.size) return 0;
  let db;
  try { db = await openDb(); } catch (e) { return 0; }
  const have = await new Promise((ok) => {
    try {
      const r = db.transaction(PHOTO_STORE, "readonly").objectStore(PHOTO_STORE).getAll();
      const rk = db.transaction(PHOTO_STORE, "readonly").objectStore(PHOTO_STORE).getAllKeys();
      let vals = null, keys = null;
      const done = () => { if (vals && keys) ok(new Map(keys.map((k, i) => [String(k), vals[i]]))); };
      r.onsuccess = () => { vals = r.result || []; done(); };
      rk.onsuccess = () => { keys = rk.result || []; done(); };
      r.onerror = rk.onerror = () => ok(new Map());
    } catch (e) { ok(new Map()); }
  });
  let n = 0;
  for (const [k, it] of m) {
    if (!it || !it.fh || typeof it.fh.getFile !== "function") continue;
    let f;
    try { f = await it.fh.getFile(); } catch (e) { continue; }
    const old = have.get(mirrorKey(k));
    if (old && old.size === f.size && old.mtime === (f.lastModified || 0)) continue;
    const rec = { blob: f, name: it.name || f.name, size: f.size, mtime: f.lastModified || 0 };
    try {
      await new Promise((ok, no) => {
        const t = db.transaction(PHOTO_STORE, "readwrite");
        t.objectStore(PHOTO_STORE).put(rec, mirrorKey(k));
        t.oncomplete = ok; t.onerror = () => no(t.error);
      });
      n++;
    } catch (e) {}
  }
  /* 폴더에서 없어진 그림은 사본도 지웁니다 */
  for (const k of have.keys()) {
    if (!isMirrorKey(k) || m.has(k.slice(MIRROR.length))) continue;
    try {
      await new Promise((ok) => {
        const t = db.transaction(PHOTO_STORE, "readwrite");
        t.objectStore(PHOTO_STORE).delete(k);
        t.oncomplete = ok; t.onerror = ok;
      });
    } catch (e) {}
  }
  try { db.close(); } catch (e) {}
  return n;
}

/** 베껴 둔 폴더 그림 — collectPhotos 와 같은 꼴의 표 ({blob, name, mirrored:true}) */
async function mirroredMap() {
  const out = new Map();
  let db;
  try { db = await openDb(); } catch (e) { return out; }
  try {
    const rows = await new Promise((ok, no) => {
      const st = db.transaction(PHOTO_STORE, "readonly").objectStore(PHOTO_STORE);
      const rk = st.getAllKeys(), rv = st.getAll();
      let keys = null, vals = null;
      const done = () => { if (keys && vals) ok(keys.map((k, i) => [String(k), vals[i]])); };
      rk.onsuccess = () => { keys = rk.result || []; done(); };
      rv.onsuccess = () => { vals = rv.result || []; done(); };
      rk.onerror = rv.onerror = () => no(rk.error || rv.error);
    });
    for (const [k, v] of rows) {
      if (!isMirrorKey(k) || !v || !v.blob) continue;
      out.set(k.slice(MIRROR.length), { blob: v.blob, name: v.name || "", mirrored: true });
    }
  } catch (e) {}
  try { db.close(); } catch (e) {}
  return out;
}

/** 폴더 그림이든 그 사본이든 — 파일(Blob) 하나로 */
const fileOf = async (it) => (it && it.blob) ? it.blob : await it.fh.getFile();

/** 지금 폴더를 읽을 수 있으면, 그 그림을 브라우저 안에 곧바로 베껴 둡니다 (끝까지 기다립니다).
 *  폴더를 고르거나 「이어서 열기」 를 누른 자리에서 부릅니다 — 그래야 바로 새로고침해도 사본이 남습니다. */
export async function mirrorNow() {
  try {
    let dir = null;
    try { dir = await photoDir(); } catch (e) {}
    if (!dir) return 0;
    const m = await collectPhotos(dir);
    photoGen++;                          // 읽던 옛 약속이 이것을 덮지 않게
    photoMap = m; photoMapP = null;
    return await mirrorFolder(m);
  } catch (e) { return 0; }
}

export const __mirror = { mirrorFolder, mirroredMap, isMirrorKey, mirrorNow };

/* ── 붙여넣은 사진 ──
   Ctrl+V 로 넣으신 그림은 이 브라우저의 IndexedDB 에 담깁니다.
   폴더 권한이 필요 없고, 다음에 와도 그대로 있습니다.
   어디로도 올라가지 않습니다 — skyish.kr 에도, GitHub 에도. */
let storedKeyCache = null;               // 담아 둔 열쇠 — 바뀔 때만 다시 읽습니다

/* 주소록에 이름이 둘 이상 있는 분들.
   이런 분들은 소속까지 맞아야 사진이 붙습니다. 이름이 하나뿐이면 느슨하게 봅니다
   (9.FACE 에는 「김고은_부연구위원.jpg」 처럼 밑줄 뒤가 직함인 파일이 많습니다). */
let twinNames = new Set();
export function setTwins(rows) {
  const c = new Map();
  (rows || []).forEach((r) => {
    const n = photoKey(r && r.name);
    if (n) c.set(n, (c.get(n) || 0) + 1);
  });
  twinNames = new Set([...c].filter(([, v]) => v > 1).map(([k]) => k));
  return twinNames;
}
export const isTwin = (name) => twinNames.has(photoKey(name));

export async function savePhoto(name, blob, org) {
  const k = personKey(name, org);
  if (!k || !blob) return false;
  try {
    const db = await openDb();
    await new Promise((ok, no) => {
      const t = db.transaction(PHOTO_STORE, "readwrite");
      t.objectStore(PHOTO_STORE).put(blob, k);
      t.oncomplete = ok; t.onerror = () => no(t.error);
    });
    db.close();
    storedKeyCache = null;
    const old = photoUrls.get(k);
    if (old) URL.revokeObjectURL(old);
    photoUrls.delete(k);                 // 다음에 물으면 새로 만듭니다
    return true;
  } catch (e) { return false; }
}

/** 붙여넣은 사진을 9.FACE 폴더에 「이름_소속.jpg」 로 되돌려 저장합니다.
 *  폴더를 안 고르셨거나 쓰기를 안 허락하셨으면 조용히 넘어갑니다
 *  (브라우저 안 사본은 이미 저장돼 있어 화면에는 그대로 보입니다).
 *  @param opts.resume  골라 둔 폴더의 허락이 「prompt」 로 돌아갔으면(브라우저를 새로 켠 뒤) 다시 묻습니다
 *  @param opts.pick    폴더를 아직 안 골라 두셨으면 고르는 창을 엽니다
 *                      — 둘 다 사람이 누른 자리(붙여넣기·단추)에서만 됩니다
 *  @returns 저장한 파일 이름, 못 했으면 빈 글자
 */
export async function saveToFaceFolder(name, blob, org, opts) {
  const o = opts || {};
  try {
    let dir = await photoDir();
    if (!dir && (o.resume || o.pick)) {
      const h = await faceHandle();
      let ok = false;
      if (h) ok = await resumeFaceFolder();              // 허락만 다시 받으면 되는 상태
      else if (o.pick) ok = await pickFaceFolder();       // 아직 안 골라 둔 상태 — 고르기를 그만두면 AbortError → 빈 글자
      if (!ok) return "";
      dir = await photoDir();
    }
    if (!dir || typeof dir.getFileHandle !== "function") return "";
    let st = await dir.queryPermission({ mode: "readwrite" }).catch(() => "prompt");
    if (st !== "granted") {
      /* 붙여넣기는 사람이 누른 자리라 여기서 물어볼 수 있습니다 */
      st = await dir.requestPermission({ mode: "readwrite" }).catch(() => "denied");
    }
    if (st !== "granted") return "";
    /* 「이름_소속.jpg」 — 소속을 붙여야 동명이인이 서로 덮어쓰지 않습니다.
       이름 짓는 규칙은 addr-pack.js 에 한 벌만 두었습니다 (되읽기와 짝이 맞아야 합니다). */
    const fname = faceFileStem(name, org, safeFileName) + extOf(blob && blob.type);
    const fh = await dir.getFileHandle(fname, { create: true });
    const w = await fh.createWritable();
    await w.write(blob);
    await w.close();
    resetPhotoMap();                 // 폴더를 다시 읽습니다
    return fname;
  } catch (e) { return ""; }
}

/** 9.FACE 폴더에 있는 그림 파일을 지웁니다.
 *  **되돌릴 수 없습니다** — 부르는 쪽에서 반드시 사람에게 물은 뒤에 부르십시오.
 *  전에는 브라우저 안 사본만 지워, 「사진 지우기」 를 눌러도 폴더에서 다시 읽혀
 *  얼굴이 그대로 돌아왔습니다.
 *  @returns 지운 파일 이름, 못 지웠으면 빈 글자
 */
export async function deleteFolderEntry(it) {
  if (!it || !it.dir || typeof it.dir.removeEntry !== "function" || !it.name) return "";
  try {
    /* 쓰기를 허락받아야 지울 수 있습니다. 사람이 누른 자리에서 부르므로
       여기서 물어봐도 됩니다. */
    let st = "granted";
    if (typeof it.dir.queryPermission === "function") {
      st = await it.dir.queryPermission({ mode: "readwrite" }).catch(() => "prompt");
    }
    if (st !== "granted" && typeof it.dir.requestPermission === "function") {
      st = await it.dir.requestPermission({ mode: "readwrite" }).catch(() => "denied");
    }
    if (st !== "granted") return "";
    await it.dir.removeEntry(it.name);
    return it.name;
  } catch (e) { return ""; }
}

export async function removeFolderPhoto(k) {
  if (!k) return "";
  try {
    const gone = await deleteFolderEntry((await loadPhotoMap()).get(k));
    if (!gone) return "";
    try {                                  // 브라우저 안 사본도 함께 지웁니다
      const db = await openDb();
      await new Promise((ok) => { const t = db.transaction(PHOTO_STORE, "readwrite"); t.objectStore(PHOTO_STORE).delete(mirrorKey(k)); t.oncomplete = ok; t.onerror = ok; });
      db.close();
    } catch (e) {}
    resetPhotoMap();                       // 폴더를 다시 읽습니다
    const old = photoUrls.get(k);
    if (old) URL.revokeObjectURL(old);
    photoUrls.delete(k);
    return gone;
  } catch (e) { return ""; }
}

/** 붙여넣은 사진을 지웁니다 (폴더에 있는 그림은 removeFolderPhoto 로) */
export async function dropPhoto(name, org) {
  const k = personKey(name, org);
  if (!k) return;
  try {
    const db = await openDb();
    await new Promise((ok, no) => {
      const t = db.transaction(PHOTO_STORE, "readwrite");
      t.objectStore(PHOTO_STORE).delete(k);
      t.oncomplete = ok; t.onerror = () => no(t.error);
    });
    db.close();
    storedKeyCache = null;
  } catch (e) {}
  const old = photoUrls.get(k);
  if (old) URL.revokeObjectURL(old);
  photoUrls.delete(k);
}

async function storedPhoto(k) {
  try {
    const db = await openDb();
    const v = await new Promise((ok, no) => {
      const r = db.transaction(PHOTO_STORE, "readonly").objectStore(PHOTO_STORE).get(k);
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
    });
    db.close();
    return v || null;
  } catch (e) { return null; }
}

/** 이 사람의 사진 주소 — 없으면 빈 글자.
    ① 붙여넣어 두신 것  ② 없으면 폴더에 있는 그림 */
export async function photo(name, org) {
  const k = findKey(await photoNames(), name, org, isTwin(name));
  if (!k) return "";
  if (photoUrls.has(k)) return photoUrls.get(k);
  try {
    const b = await storedPhoto(k);
    if (b) {
      const url = URL.createObjectURL(b);
      photoUrls.set(k, url);
      return url;
    }
    const m = await loadPhotoMap();
    const it = m.get(k);
    if (!it) { photoUrls.set(k, ""); return ""; }
    const url = URL.createObjectURL(await fileOf(it));
    photoUrls.set(k, url);
    return url;
  } catch (e) { photoUrls.set(k, ""); return ""; }
}

/** 붙여넣어 담아 둔 사진들의 이름 열쇠 */
async function storedNames() {
  if (storedKeyCache) return storedKeyCache;
  try {
    const db = await openDb();
    const v = await new Promise((ok, no) => {
      const r = db.transaction(PHOTO_STORE, "readonly").objectStore(PHOTO_STORE).getAllKeys();
      r.onsuccess = () => ok(r.result || []); r.onerror = () => no(r.error);
    });
    db.close();
    storedKeyCache = v.map(String).filter((k) => !isMirrorKey(k));   // 폴더 사본은 붙여넣은 사진이 아닙니다
    return storedKeyCache;
  } catch (e) { return []; }
}

/** 사진이 있는 사람의 이름 열쇠 모두 —
 *  ① 9.FACE 폴더에 있는 것  ② 붙여넣어 담아 둔 것
 *  화면에 그려진 줄만 보고는 3,859명을 줄 세울 수 없어서,
 *  미리 한 번에 모아 둡니다. */
export async function photoNames() {
  const out = new Set();
  try { (await loadPhotoMap()).forEach((_, k) => out.add(k)); } catch (e) {}
  try { (await storedNames()).forEach((k) => out.add(String(k))); } catch (e) {}
  /* 열어 보니 못 읽은 그림(photo() 가 빈 주소를 담아 둔 열쇠)은 「있는 사람」 에서 뺍니다 —
     안 그러면 줄 세우기는 O 쪽에 두고 칸에는 X 가 찍혀 섞여 보입니다 */
  photoUrls.forEach((u, k) => { if (!u) out.delete(k); });
  return out;
}

/** 담아 둔 사진을 모두 꺼냅니다 — [{key, blob}] */
async function allStoredPhotos() {
  const keys = await storedNames();
  const out = [];
  for (const k of keys) {
    const b = await storedPhoto(String(k));
    if (b) out.push({ key: String(k), blob: b });
  }
  return out;
}

const asDataUrl = (blob) => new Promise((ok) => {
  try {
    const fr = new FileReader();
    fr.onload = () => ok(String(fr.result || ""));
    fr.onerror = () => ok("");
    fr.readAsDataURL(blob);
  } catch (e) { ok(""); }
});

/* ── 폰용 파일 하나 ──
   「핸드폰에서 볼수있는 앱에서는 주소록이 잘 연결이 안되. 쉽게 연결되게 해줘」
   폰에서 엑셀 여덟 개와 사진 폴더를 따로 고르는 대신, 컴퓨터가 다 읽어 합친 것을
   파일 하나(00.주소록/주소록_폰용.json)로 만들어 둡니다. 폰은 그 하나만 한 번 고릅니다.
   내 구글 드라이브에만 있습니다 — skyish.kr 에도, GitHub 에도 올라가지 않습니다. */
export const PHONE_FILE = "주소록_폰용.json";

/** 폰·태블릿인가 — 크롬 안드로이드도 이제 폴더 고르기가 되어, 그것만으로는 못 가립니다 */
export const isPhone = (nav) => {
  const n = nav || (typeof navigator !== "undefined" ? navigator : {});
  return /Android|iPhone|iPad|iPod/i.test(n.userAgent || "") ||
    (/Macintosh/i.test(n.userAgent || "") && (n.maxTouchPoints || 0) > 1);   // 아이패드
};

/** 얼굴을 작게 — 폰 표에는 큰 그림이 필요 없습니다. 못 줄이면 그대로 돌려줍니다. */
async function shrinkFace(blob, max = 320) {
  try {
    const im = await createImageBitmap(blob);
    const k = Math.min(1, max / Math.max(im.width, im.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(im.width * k));
    c.height = Math.max(1, Math.round(im.height * k));
    const g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(im, 0, 0, c.width, c.height);
    if (im.close) im.close();
    const out = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.82));
    return out && out.size < blob.size ? out : blob;
  } catch (e) { return blob; }
}

/** 사람 줄 + 얼굴 + 채워 넣은 내용 → 파일 하나 */
export async function buildPhonePack(rows, onStep) {
  const { blob, n } = await buildPhotoPack(onStep, true);
  const rest = (await blob.text()).slice(1);
  const list = (rows || []).map((r) => { const x = { ...r }; delete x.__extra; return x; });
  return { n, people: list.length,
    blob: new Blob(['{"kind":"skyish-주소록","at":' + Date.now() + ',"rows":' +
      JSON.stringify(list) + "," + rest], { type: "application/json" }) };
}

/** 폰용 파일의 글 → 사람 줄. 그 파일이 아니면 null */
export function readPhoneRows(text) {
  let j = null;
  try { j = JSON.parse(String(text || "")); } catch (e) { return null; }
  if (!j || j.kind !== "skyish-주소록" || !Array.isArray(j.rows)) return null;
  const rows = j.rows.filter((r) => r && typeof r === "object" && typeof r.name === "string");
  return rows.length ? rows : null;
}

/** 얼굴 사진을 한 파일로 묶습니다 — 폰으로 옮기실 때 씁니다.
 *  폴더에 있는 것과 이 브라우저에 담아 둔 것을 모두 담습니다.
 *  파일은 내 컴퓨터에 내려받아질 뿐, 어디로도 올라가지 않습니다.
 *  @returns {blob, n} — 담은 장수
 */
export async function buildPhotoPack(onStep, small) {
  const items = [];
  const seen = new Set();
  const add = async (key, blob) => {
    const k = photoKey(key);
    if (!k || seen.has(k) || !blob) return;
    const data = await asDataUrl(small ? await shrinkFace(blob) : blob);
    if (!/^data:image\//.test(data)) return;
    seen.add(k);
    items.push({ key: k, data });
    if (typeof onStep === "function") onStep(items.length);
  };
  /* 담아 둔 것을 먼저 — 붙여넣어 다듬으신 쪽이 더 새것입니다 */
  for (const p of await allStoredPhotos()) await add(p.key, p.blob);
  try {
    const m = await loadPhotoMap();
    for (const [k, it] of m) {
      try { await add(k, await fileOf(it)); } catch (e) {}
    }
  } catch (e) {}
  /* 나중에 채워 넣으신 내용도 함께 담습니다 — 폰에서도 그대로 보이게 */
  const extras = await allExtras();
  const blob = new Blob([packText(items, extras)], { type: "application/json" });
  /* 지움 목록도 꾸러미에 함께 갑니다(폰에서도 같은 줄이 안 보이게).
     다만 「채워 넣은 내용」 을 셀 때는 빼야 숫자가 맞습니다. */
  return { blob, n: items.length, nExtra: extras.size - (extras.has(DEL_KEY) ? 1 : 0) };
}

/** 고르신 파일들을 이 브라우저에 담습니다 —
 *  꾸러미(.json) 든 그림이든 받습니다.
 *
 *  @param known 주소록에 있는 사람 열쇠들. 넘기면 **아는 이름만** 담습니다 —
 *               폰 사진첩의 「IMG_4821.JPG」 를 그대로 받으면 「img|4821」 같은
 *               열쇠가 생겨, 담았다고 알리고도 얼굴은 한 장도 안 붙습니다.
 *  @returns {n, people, skipped} — 담은 장수 · 얼굴이 붙은 사람 수 · 못 담은 파일
 */
export async function importPhotos(files, onStep, known) {
  const list = [...(files || [])];
  const skipped = [];
  const hit = new Set();
  let n = 0;
  const step = () => { if (typeof onStep === "function") onStep(n); };
  const tooBig = (f) => (f.size || 0) > 12 * 1024 * 1024;

  for (const f of list) {
    const nm = f.webkitRelativePath || f.name || "";
    try {
      /* ── 꾸러미 ── */
      if (/\.json$/i.test(nm) || /json/i.test(f.type || "")) {
        const txt = await f.text();
        const got = readPack(txt);
        const ex = readExtras(txt);
        if (!got.length && !ex.length) { skipped.push(nm + " — 꾸러미가 아닙니다"); continue; }
        /* 덧쓴 내용을 **먼저** 담습니다 — 사진에서 터져도 이것은 남게 */
        for (const e of ex) {
          try { await saveExtra(e.key, "", e.data); } catch (err) { skipped.push(nm + " / " + e.key); }
        }
        /* 사진은 한 장씩 감쌉니다 — 한 장이 터져도 나머지 수백 장이 들어가게 */
        for (const g of got) {
          try {
            const b = await (await fetch(g.data)).blob();
            if (await savePhoto(g.key, b)) { n++; hit.add(g.key); step(); }
            else skipped.push(nm + " / " + g.key + " — 담지 못했습니다 (저장 공간?)");
          } catch (err) { skipped.push(nm + " / " + g.key); }
        }
        continue;
      }

      /* ── 그림 한 장 ── */
      if (!IMG_EXT.test(nm) && !/^image\//.test(f.type || "")) {
        skipped.push(nm + " — 그림이 아닙니다"); continue;
      }
      if (/heic|heif/i.test(f.type || "") || /\.hei[cf]$/i.test(nm)) {
        /* 아이폰 기본 꼴입니다. 이 폰에서는 보이지만 다른 기기에서는 빈칸이 됩니다 */
        skipped.push(nm + " — HEIC 는 다른 기기에서 안 보입니다 (JPG 로 바꿔 주세요)"); continue;
      }
      if (tooBig(f)) { skipped.push(nm + " — 12MB 를 넘습니다"); continue; }

      /* 파일 이름이 곧 사람 이름입니다 — 「이름_소속.jpg」 규칙 그대로 */
      const who = splitFileName(nm);
      if (!who.name) { skipped.push(nm + " — 이름을 못 읽었습니다"); continue; }
      /* 주소록에 없는 이름은 담지 않습니다.
         담아 봐야 아무에게도 안 붙고, 지울 길도 없이 저장소에 쌓입니다. */
      const key = known
        ? findKey(known, who.name, who.org, false) && personKey(who.name, who.org)
        : personKey(who.name, who.org);
      if (!key) { skipped.push(nm + " — 주소록에 없는 이름입니다"); continue; }
      if (await savePhoto(who.name, f, who.org)) { n++; hit.add(key); step(); }
      else skipped.push(nm + " — 담지 못했습니다");
    } catch (e) { skipped.push(nm + " — " + ((e && e.message) || "읽지 못했습니다")); }
  }
  return { n, people: hit.size, skipped };
}

/* ── 그날 일정 ──────────────────────────────────────────
   「리멤버 명함집에서 들어오는 정보들은 언제 명함을 등록했는지 나와있어..
     그날의 스케쥴을 칼렌다에서 불러와서 그 밑에 적어주면
     언제 무슨 모임에서 만났는지 알수있어」

   명함 등록일로 그날 게시판 일정을 찾아 옵니다. 보내는 것은 날짜 하나뿐입니다.
   그날 아무것도 없으면 아무것도 안 보입니다 — 옛 명함은 대개 그렇습니다. */

const dayCache = new Map();              // 날짜 → 그날 글들
const gMonth = new Map();                // 「2026-09」 → 그달 구글 일정 (한 번만 받습니다)

/** 그날의 구글 일정 — 이어져 있을 때만. 못 받아도 조용히 넘어갑니다.
 *  구글에는 날짜 범위만 묻습니다 — 명함 자료는 한 글자도 나가지 않습니다. */
async function dayGoogle(ymd) {
  try {
    const GC = await import("./gcal.js?v=202610040700");
    if (!GC.ready() || !GC.connected()) return [];
    const key = ymd.slice(0, 7);
    if (!gMonth.has(key)) {
      const [y, m] = key.split("-");
      gMonth.set(key, await GC.month(+y, +m - 1).catch(() => []));
    }
    return (gMonth.get(key) || []).filter((e) => e.date === ymd);
  } catch (e) { return []; }
}

/** 그날의 일정·일기를 찾아 옵니다 (게시판에 적어 두신 것).
 *  @returns [{id, title, category, place, people, event, time}]
 */
export async function daySchedule(ymd) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(ymd || ""))) return [];
  if (dayCache.has(ymd)) return dayCache.get(ymd);
  let out = [];
  try {
    const r = await sb.from("notes")
      .select("id,title,category,event_date,event_time,place,people,event,tag")
      .eq("event_date", ymd)
      .limit(20);
    if (!r.error) out = r.data || [];
  } catch (e) { /* 못 받아도 명함은 그대로 보입니다 */ }
  /* 구글 달력에 있는 것도 함께 — 모임은 대개 이쪽에 있습니다 */
  try {
    (await dayGoogle(ymd)).forEach((e) => {
      out.push({ g: 1, title: e.title, place: e.place, event_time: e.time,
                 people: "", event: "", cal: e.cal, gid: e.gid, calId: e.calId });
    });
  } catch (e) {}
  dayCache.set(ymd, out);
  return out;
}

/* ── 만난 자리 — 이 사람 이름이 적힌 글 모두 ──
   「자문회의 개최건의, 회의록이나 세미나 개최개요 등 내가 만난 사람들의 이름이 있는 것들은
     해당 주소록 명함 속 맨 아래쪽에 만난 자리에 추가해서 넣어줘」
   게시판(Schedule·회의록·일기 …)의 「만난 사람」·제목·본문·행사명에서 이름을 찾습니다.
   개최건의·회의록 PDF 는 그 글에 붙어 있으므로, 붙임 이름을 함께 보여 줍니다.
   서버에 보내는 것은 이름 하나뿐입니다. */
const metCache = new Map();

/** 이름이 적힌 글들 — [{id, title, category, event_date, place, event, tag, people, files}] 새것부터 */
export async function metNotes(name) {
  const n = String(name || "").trim();
  if (n.length < 2 || /[%_,.()]/.test(n)) return [];
  if (metCache.has(n)) return metCache.get(n);
  let out = [];
  try {
    const like = "%" + n + "%";
    const r = await sb.from("notes")
      .select("id,title,category,event_date,place,people,event,tag,files")
      .or("people.ilike." + like + ",title.ilike." + like + ",event.ilike." + like + ",body.ilike." + like)
      .order("event_date", { ascending: false, nullsFirst: false })
      .limit(40);
    if (!r.error) out = r.data || [];
  } catch (e) { /* 못 받아도 명함은 그대로 보입니다 */ }
  metCache.set(n, out);
  return out;
}

/** 붙임 가운데 「어디서 만났는지」 를 말해 주는 것들 — 개최건의·개최개요·회의록·프로그램 */
export function metFiles(files) {
  return (Array.isArray(files) ? files : [])
    .map((f) => String((f && f.name) || ""))
    .filter((nm) => /(개최\s*건의|개최\s*개요|회의록|프로그램|초청|안내|식순)/.test(nm) && !/회의록내용/.test(nm));
}

/** 그 일정에 이 사람 이름이 적혀 있는가 — 「만난 사람」 칸을 봅니다 */
export function metThere(row, name) {
  const n = photoKey(name);
  if (!n) return false;
  return photoKey([row && row.people, row && row.title, row && row.event].join(" "))
    .indexOf(n) >= 0;
}

/* ── 나중에 채워 넣은 내용 ──────────────────────────────
   「주소록은 나중에 명함받으면 상세내용을 더 추가할수있도록 해줘」 */

let extraCache = null;

/** 덧쓴 내용 모두 — Map(열쇠 → {…칸, memo, at}) */
export async function allExtras() {
  if (extraCache) return extraCache;
  const m = new Map();
  try {
    const db = await openDb();
    const [keys, vals] = await new Promise((ok, no) => {
      const st = db.transaction(EXTRA_STORE, "readonly").objectStore(EXTRA_STORE);
      const a = st.getAllKeys(), b = st.getAll();
      let ka = null, va = null;
      a.onsuccess = () => { ka = a.result || []; if (va) ok([ka, va]); };
      b.onsuccess = () => { va = b.result || []; if (ka) ok([ka, va]); };
      a.onerror = b.onerror = () => no(a.error || b.error);
    });
    db.close();
    keys.forEach((k, i) => m.set(String(k), vals[i] || {}));
  } catch (e) {}
  extraCache = m;
  return m;
}

/** 이 사람에게 덧쓴 내용 */
export async function getExtra(name, org) {
  return (await allExtras()).get(personKey(name, org)) || null;
}

/** 덧쓰기 — 다 비우면 덧쓴 것을 없앱니다 */
export async function saveExtra(name, org, data) {
  const k = personKey(name, org);
  if (!k) return false;
  const clean = {};
  Object.keys(data || {}).forEach((f) => {
    const v = String(data[f] == null ? "" : data[f]).trim();
    if (v) clean[f] = v;
  });
  try {
    const db = await openDb();
    await new Promise((ok, no) => {
      const t = db.transaction(EXTRA_STORE, "readwrite");
      const st = t.objectStore(EXTRA_STORE);
      if (Object.keys(clean).length) st.put({ ...clean, at: Date.now() }, k);
      else st.delete(k);
      t.oncomplete = ok; t.onerror = () => no(t.error);
    });
    db.close();
    extraCache = null;
    return true;
  } catch (e) { return false; }
}

/* ── 지운 줄 담아 두기 ──
   자료방 판(version)을 올리면 다른 창이 열어 둔 사이에 멈춰 버립니다
   (전에 「이어서 열기」 가 사라진 일이 그것이었습니다).
   그래서 새 칸을 만들지 않고 덧쓰기 칸에 함께 담습니다.
   열쇠에 빈칸이 들어 있어 personKey(빈칸을 지웁니다) 와는 절대 겹치지 않습니다. */
const DEL_KEY = "__지움 목록__";

/** 지운 줄의 열쇠들 */
export async function hiddenKeys() {
  const got = (await allExtras()).get(DEL_KEY);
  return new Set(Array.isArray(got && got.keys) ? got.keys : []);
}

async function putHidden(keys) {
  try {
    const db = await openDb();
    await new Promise((ok, no) => {
      const t = db.transaction(EXTRA_STORE, "readwrite");
      const st = t.objectStore(EXTRA_STORE);
      if (keys.size) st.put({ keys: [...keys], at: Date.now() }, DEL_KEY);
      else st.delete(DEL_KEY);
      t.oncomplete = ok; t.onerror = () => no(t.error);
    });
    db.close();
    extraCache = null;
    return true;
  } catch (e) { return false; }
}

/** 이 줄을 안 보이게 합니다 */
export async function hideRow(r) {
  const k = rowKey(r);
  if (!k || k === "|||||") return false;
  const keys = await hiddenKeys();
  keys.add(k);
  return putHidden(keys);
}

/** 지운 것을 모두 되돌립니다 */
export async function unhideAll() {
  return putHidden(new Set());
}

/** 엑셀에서 읽은 줄 위에 덧쓴 것을 얹습니다 — 덧쓴 쪽이 이깁니다 */
export function applyExtras(rows, map) {
  if (!map || !map.size) return rows || [];
  return (rows || []).map((r) => {
    const e = map.get(personKey(r.name, r.company));
    if (!e) return r;
    const out = { ...r };
    Object.keys(e).forEach((f) => { if (f !== "at" && e[f]) out[f] = e[f]; });
    out.__extra = true;                        // 손댄 줄임을 표시해 둡니다
    return out;
  });
}

/** 이 사람에게 붙는 사진의 열쇠 — 없으면 빈 글자 */
export async function photoKeyOf(name, org) {
  return findKey(await photoNames(), name, org, isTwin(name));
}

/** 이름은 같은데 붙지 못한 사진들 — 「이 분 것인가요?」 를 물을 때 씁니다 */
export async function loosePhotoKeys(name) {
  return candidateKeys(await photoNames(), name);
}

/** 그 열쇠의 사진 주소 (누구의 것인지 따지지 않고) */
export async function photoByKey(k) {
  if (!k) return "";
  if (photoUrls.has(k)) return photoUrls.get(k);
  try {
    const b = await storedPhoto(k);
    if (b) { const u = URL.createObjectURL(b); photoUrls.set(k, u); return u; }
    const it = (await loadPhotoMap()).get(k);
    if (!it) return "";
    const u = URL.createObjectURL(await fileOf(it));
    photoUrls.set(k, u);
    return u;
  } catch (e) { return ""; }
}

/** 그 열쇠가 9.FACE 폴더에서 온 것인가 — 그러면 여기서는 못 지웁니다.
    @returns 폴더 안 파일 이름, 아니면 빈 글자 */
export async function fromFolder(k) {
  if (!k) return "";
  try {
    if (await storedPhoto(k)) return "";            // 브라우저 안 사본이 먼저입니다
    const it = (await loadPhotoMap()).get(k);
    return it ? (it.name || "그림 파일") : "";
  } catch (e) { return ""; }
}

/** 그 열쇠의 그림이 9.FACE 폴더에 파일로 있는가 — 브라우저 안 사본이 있어도 봅니다
    (붙여넣은 뒤 「사진 저장하기」 를 보일지 말지, 지울 때 폴더 파일도 함께 지울지 정하는 데 씁니다).
    @returns 폴더 안 파일 이름, 없으면 빈 글자 */
export async function folderFile(k) {
  if (!k) return "";
  try {
    const it = (await loadPhotoMap()).get(k);
    return it ? (it.name || "그림 파일") : "";
  } catch (e) { return ""; }
}

/** 사진이 몇 장 준비돼 있는지 — 안내에 씁니다 */
export async function photoCount() {
  return (await loadPhotoMap()).size;
}

/** 표를 그린 뒤, 사진이 있는 분의 이름 칸에 얼굴을 얹습니다.
    없는 분은 그대로 둡니다 — 자리를 비워 두면 줄이 들쭉날쭉해집니다. */
async function fillFaces(tbody) {
  if (!tbody) return;
  const cells = [...tbody.querySelectorAll("td.aface[data-n]")];
  if (!cells.length) return;
  for (const td of cells) {
    const name = td.dataset.n;
    const org = td.dataset.o || "";        // 동명이인을 가르는 열쇠
    const u = await photo(name, org);
    /* 얼굴 — 있으면 이름 앞에 동그랗게 */
    const had = td.querySelector(".afaceimg");
    if (u && !had) {
      /* 이름 바로 오른쪽에 붙입니다 — 소속 줄(.asub) 은 아래에 그대로 옵니다 */
      const nameEl = td.querySelector("b");
      const html = '<img class="afaceimg" src="' + u + '" alt="" loading="lazy">';
      if (nameEl) nameEl.insertAdjacentHTML("afterend", html);
      else td.insertAdjacentHTML("afterbegin", html);
    } else if (!u && had) { had.remove(); }
    /* 맨 끝 칸에 O · X */
    const tr = td.parentElement;
    const mark = tr && tr.querySelector("td.ahas");
    if (mark) {
      mark.textContent = u ? "O" : "X";
      mark.className = "ahas " + (u ? "yes" : "no");
    }
    /* 되짚기(onFace)는 걷어 냈습니다.
       전에는 여기서 havePhoto 에 「새로 지은 열쇠」 를 넣었는데, 실제로 붙은 열쇠와
       달라 유령 열쇠가 생겼습니다 (얼굴이 깜빡이고, 사진 칸으로 줄 세우면
       paint() 가 끝없이 돌았습니다). havePhoto 는 photoNames() 하나만 채웁니다. */
  }
}


/* ══════════════════════════════════════════════════════════ */
export async function initAddr(mountId = "addrapp", sectionId = "addrsec") {
  const mount = document.getElementById(mountId);
  if (!mount) return;
  const section = document.getElementById(sectionId);

  const user = await currentUser();
  const me = user ? await myProfile().catch(() => null) : null;
  const mail = ((user && user.email) || "").toLowerCase();
  const isAdmin = !!(me && me.is_admin) || OWNERS.indexOf(mail) >= 0;

  // 관리자가 아니면 이 자리는 아예 없는 것처럼 둡니다
  if (!isAdmin) { if (section) section.remove(); else mount.remove(); return false; }

  /* 폰은 폴더 고르기가 되더라도 「파일 하나 + 담아 두기」 로 갑니다.
     크롬 안드로이드에 폴더 고르기가 생긴 뒤로 폰이 컴퓨터 길로 빠져,
     읽은 것을 담아 두지 않고 열 때마다 폴더를 다시 물었습니다. */
  const PHONE = isPhone();
  const CAN_DIR = typeof window.showDirectoryPicker === "function";
  const FSA = CAN_DIR && !PHONE;

  mount.innerHTML =
    '<div class="abar">' +
      '<button type="button" class="nbtn nbtn--go" id="abOpen">' +
        (PHONE ? "📇 주소록 불러오기" : "📁 주소록 폴더 열기") + "</button>" +
      /* 얼굴 사진은 따로 골라 둡니다 — 홈피 폴더의 face/ 를 고르시면 됩니다.
         한 번 고르면 기억합니다. 그림은 브라우저 안에서만 풀립니다. */
      (FSA ? '<button type="button" class="nbtn" id="abFace" ' +
        'title="홈피 폴더의 9.FACE 를 고르세요 — 파일 이름이 사람 이름인 그림을 얼굴로 씁니다">' +
        '🙂 얼굴 사진 폴더</button>' : "") +
      /* 「🙂 얼굴 사진 가져오기」(꾸러미·그림 파일을 브라우저에 담기)는 2026-09-17 뺐습니다 —
         얼굴은 「🙂 얼굴 사진 폴더」(9.FACE) 하나로 봅니다. 담는 함수(importPhotos)는 남겨 두었습니다. */
      /* 가진 얼굴과 채워 넣은 내용을 한 파일로 내려받기(백업). */
      (FSA ? '<button type="button" class="nbtn" id="abPhone" ' +
        'title="읽어 둔 주소록과 얼굴 사진을 폰에서 한 번에 열 파일 하나로 만들어 00.주소록 에 넣어 둡니다">' +
        "📱 폰용 파일 만들기</button>" : "") +
      (PHONE ? "" : '<button type="button" class="nbtn" id="abPack" ' +
        'title="가진 얼굴 사진과 채워 넣은 내용을 한 파일로 내려받습니다 (백업)">' +
        '⤓ 사진 꾸러미</button>') +
      '<button type="button" class="nbtn" id="abAgain" hidden></button>' +
      /* 폰에서는 갈래(accept)를 적지 않습니다 — 적으면 구글 드라이브의 파일이 흐려져 안 골라질 때가 있습니다 */
      (FSA ? "" : PHONE ? '<input type="file" id="abFiles" multiple hidden>' :
        '<label class="nbtn afiles">📄 엑셀 고르기' +
          '<input type="file" id="abFiles" accept=".xlsx,.xls,.json" multiple hidden></label>') +
      /* is-info — 「다 읽었습니다」 같은 설명. 폰에서는 감춰 찾는 칸이 곧바로 올라옵니다
         (「핸드폰 어플인데 위의 데이터 설명은 필요없어. 바로 검색창이 올라오게」).
         잘못됐다는 알림은 is-info 없이 나오므로 폰에서도 보입니다. */
      '<span class="ahint is-info" id="abHint">' +
        "고른 자료는 이 화면에만 그려집니다. 어디로도 올라가지 않습니다." +
      "</span>" +
      /* 얼굴 사진 옮기는 길 — 자료가 들어와도 지우지 않습니다.
         전에는 「아직 안 읽었습니다」 안내(abNot) 안에만 적어 두어,
         이미 주소록이 열려 있는 분(=정작 읽어야 할 분)은 볼 수가 없었습니다. */
      '<p class="ahint ahint--how" id="abHow">' +
        "얼굴 사진은 <b>🙂 얼굴 사진 폴더</b> 로 홈피 폴더의 <b>9.FACE</b> 를 한 번 고르면 표에 나옵니다 " +
        "(파일 이름이 「이름_소속.jpg」). 다른 컴퓨터에서도 같은 구글 드라이브 폴더를 고르면 됩니다. " +
        "그림은 브라우저 안에서만 풀리고 어디로도 올라가지 않습니다." +
      "</p>" +
      /* 자료가 아직 없을 때 「사라진 게 아니라 아직 안 읽은 것」 임을 알려 줍니다 */
      '<p class="anot" id="abNot">명함첩 · 동문 명부 · 연구실 주소록은 <b>내 컴퓨터에만</b> 있습니다.<br>' +
        "브라우저는 페이지를 열 때마다 폴더를 새로 읽어야 해서, " +
        "위 단추를 한 번 누르시면 <b>명함 · 경기연구원 · 동경대 · SCSC · 서울대건축</b> 갈래와 " +
        "찾는 칸이 그대로 돌아옵니다.</p>" +
    "</div>" +
    '<div id="abBody"></div>';

  const hint = document.getElementById("abHint");
  const body = document.getElementById("abBody");
  const say  = (t, info) => { hint.textContent = t; hint.classList.toggle("is-info", !!info); };

  let rows = [], cur = "all", major = "", shownCount = PAGE;
  let histIndex = null;                   // 리멤버 명함 이력 (이름 → stack) — 00.주소록/리멤버_명함이력.json
  let sortKey = "", sortDir = 1;          // 어느 칸으로, 어느 쪽으로
  let havePhoto = new Set();              // 사진이 있는 사람 (O/X 와 줄 세우기에)
  /* 표를 다시 그리는 손잡이.
     paint() 는 ui() 안에 있어 바깥에서 부를 수 없습니다. 전에는 여기서
     draw() 를 불렀는데 그런 함수가 없어, 얼굴 사진 폴더를 고르고 나면
     「폴더를 열지 못했습니다 — draw is not defined」 가 떴습니다
     (사진은 다음에 표를 그릴 때에야 붙었습니다). */
  let repaint = () => {};
  /* 폴더와 저장소에서 한 번에 모아 둡니다 — 그려진 줄만 봐서는
     3,859명을 사진으로 줄 세울 수 없습니다. */
  async function refreshPhotoNames(quiet) {
    try {
      havePhoto = await photoNames();
      if (!quiet && document.getElementById("abTbl")) repaint();
    } catch (e) {}
  }

  /* ── 화면 그리기 ── */
  function ui() {
    /* 누가 동명이인인지 먼저 셉니다 — 사진 짝짓기가 여기에 기댑니다 */
    setTwins(rows);
    const not = document.getElementById("abNot");
    if (not) not.remove();          // 자료가 들어왔으니 안내는 치웁니다

    // 찾는 칸을 갈래 단추보다 위에 둡니다 — 먼저 찾고, 그다음 좁히는 차례라서.
    body.innerHTML =
      '<div class="nbar abbar">' +
        '<label class="nsearch nsearch--big"><span class="sr-only">찾기</span>' +
          '<input type="search" id="abQ" ' +
            'placeholder="이름 · 소속 · 직함 · 전공 · 전화 · 이메일로 찾기" autocomplete="off"></label>' +
        '<button type="button" class="nbtn nbtn--go" id="abGo">🔍 검색</button>' +
        '<select id="abMajor" class="nbtn asel"></select>' +
        '<button type="button" class="nbtn" id="abXls">⤓ 보이는 것만 엑셀로</button>' +
      "</div>" +
      '<nav class="ntabs" id="abTabs"></nav>' +
      '<p class="ncount" id="abCount"></p>' +
      '<p class="aundo" id="abUndo" hidden></p>' +
      '<div class="nimp__scroll"><table class="nimp__tbl" id="abTbl">' +
        '<thead><tr>' +
          /* 맨 앞은 일련번호 — 줄 세우는 칸이 아닙니다 */
          '<th class="ano">#</th>' +
          [["name", "이름"], ["company", "소속"], ["title", "직함"],
           ["major", "전공 · 학부"], ["tel", "연락처"], ["src", "출처"],
           ["photo", "사진"]]
            .map(([k, label]) =>
              `<th class="asort" data-s="${k}" title="눌러서 줄 세우기">` +
              `${label}<i></i></th>`).join("") +
          /* 맨 끝은 지우기 — 줄 세우는 칸이 아닙니다 */
          '<th class="adel" title="더 이상 안 볼 줄 지우기"></th>' +
        "</tr></thead>" +
        "<tbody></tbody></table></div>" +
      '<p class="nempty" id="abEmpty" hidden></p>' +
      '<div class="amore" id="abMore" hidden></div>' +
      '<div class="ndet" id="abDet"></div>';

    const q = document.getElementById("abQ");
    const sel = document.getElementById("abMajor");
    const tabs = document.getElementById("abTabs");
    const tbody = document.querySelector("#abTbl tbody");
    const countEl = document.getElementById("abCount");
    const emptyEl = document.getElementById("abEmpty");
    const moreEl = document.getElementById("abMore");

    // 전공 고르개 — 동문 자료에 실제로 있는 코드만 넣습니다
    const have = {};
    rows.forEach((r) => { if (r.major) have[r.major] = (have[r.major] || 0) + 1; });
    sel.innerHTML = '<option value="">전공 전체</option>' +
      Object.keys(have).sort((a, b) => have[b] - have[a]).map((k) =>
        `<option value="${esc(k)}">${esc(MAJORS[k] || k)} (${have[k]})</option>`).join("");

    const match = (r) => {
      const s = q.value.trim().toLowerCase();
      if (major && r.major !== major) return false;
      if (!s) return true;
      /* 옛 명함의 소속·직함으로도 찾힙니다 — 「경기도」 로 찾으면 지금은 동두천시인 분도 */
      return [r.name, r.company, r.title, r.orgDept, r.univDept,
              r.majorName, r.major, r.email, r.mobile, r.phone, r.city, r.tag,
              r.nameKanji, r.lab, SRC_NAME[r.src]]
        .concat((r.hist || []).map((h) => h.company + " " + h.orgDept + " " + h.title))
        .join(" ").toLowerCase().includes(s);
    };
    const inGroup = (r) => inKind(r, cur);
    /* 경기연구원 갈래는 아무 칸도 안 골랐을 때 자리 차례(임원 → 부서별 → 직급)가 기본입니다 */
    const shown = () => sortRows(
      rows.filter(inGroup).filter(match), sortKey || (cur === "gri" ? "title" : ""), sortDir,
      (n, r) => !!findKey(havePhoto, n, r && r.company, isTwin(n)));

    function paint() {
      const l = shown();
      // 갈래 단추 — 지금 찾기말이 걸린 상태의 개수를 함께 셉니다
      tabs.innerHTML = GROUPS.map(([k, label]) => {
        const n = rows.filter((r) => inKind(r, k))
                      .filter(match).length;
        return `<button type="button" data-k="${k}"${k === cur ? ' class="on"' : ""}>` +
               `${esc(label)}<span class="n">${n}</span></button>`;
      }).join("");
      tabs.querySelectorAll("button").forEach((b) =>
        b.addEventListener("click", () => { cur = b.dataset.k; shownCount = PAGE; paint(); }));

      countEl.textContent = `${GROUP_NAME[cur]} ${l.length}명` +
        (rows.length !== l.length ? ` · 모두 ${rows.length}명` : "");

      emptyEl.hidden = !!l.length;
      if (!l.length) { emptyEl.textContent = "찾으시는 분이 없습니다."; tbody.innerHTML = ""; }

      const part = l.slice(0, shownCount);
      tbody.innerHTML = part.map((r, i) =>
        `<tr data-i="${rows.indexOf(r)}">` +
          `<td class="ano">${i + 1}</td>` +
          `<td class="aface" data-n="${esc(r.name)}" data-o="${esc(r.company)}">` +
            `<b>${esc(r.name)}</b>` +
            /* 옛 명함과 소속·직함이 다른 분 — 이 줄이 최신입니다 */
            `${r.hist ? '<span class="anew" title="옛 명함과 소속·직함이 다릅니다 — 이것이 최신 명함입니다">최신정보</span>' : ""}` +
            `${r.nameKanji ? `<div class="asub">${esc(r.nameKanji)}</div>` : ""}</td>` +
          `<td>${esc(r.company)}${r.orgDept ? `<div class="asub">${esc(r.orgDept)}</div>` : ""}` +
            `${r.hist && norm(r.hist[0].company) !== norm(r.company) ? `<div class="asub aprev">이전 · ${esc(r.hist[0].company)}</div>` : ""}</td>` +
          `<td>${esc(r.title)}</td>` +
          `<td>${r.majorName ? `<b>${esc(r.majorName)}</b>` : ""}` +
            `${r.univDept ? `<div class="asub">${esc(r.univDept)}</div>` : ""}</td>` +
          `<td>${esc(r.mobile || r.phone)}` +
            `${r.email ? `<div class="asub">${esc(r.email)}</div>` : ""}</td>` +
          `<td>${chips(r)}</td>` +
          /* 사진이 있는지 — 그린 뒤에 fillFaces 가 채웁니다 */
          (() => {
            const yes = !!findKey(havePhoto, r.name, r.company, isTwin(r.name));
            return '<td class="ahas ' + (yes ? "yes" : "no") + '" data-n="' +
                   esc(r.name) + '">' + (yes ? "O" : "X") + "</td>";
          })() +
          /* 옛 직장 명함처럼 더 이상 안 볼 줄을 지웁니다 —
             엑셀은 그대로 두고 이 브라우저에서만 감춥니다. 되돌릴 수 있습니다. */
          '<td class="adel"><button type="button" class="adel__x" ' +
            'data-del="' + esc(rowKey(r)) + '" title="이 줄 지우기">✕</button></td>' +
        "</tr>").join("");

      /* 사진이 있는지 알아 두었다가 「사진」 칸으로 줄 세울 때 씁니다.
         알아낸 뒤에는 그 칸으로 세워 둔 상태면 다시 그립니다. */
      fillFaces(tbody);

      moreEl.hidden = l.length <= shownCount;
      moreEl.innerHTML = moreEl.hidden ? "" :
        `<button type="button" class="nbtn" id="abMoreBtn">더 보기 · ${l.length - shownCount}명 남음</button>`;
      const mb = document.getElementById("abMoreBtn");
      if (mb) mb.addEventListener("click", () => { shownCount += PAGE; paint(); });
      if (typeof drawUndo === "function") drawUndo();
    }

    /* 어느 칸으로 세워 두었는지 화살표로 보입니다.
       안 고른 칸에는 ↕ 를 흐리게 두어 「누를 수 있다」 를 알립니다. */
    function markSort() {
      document.querySelectorAll("#abTbl th.asort").forEach((x) => {
        const on = x.dataset.s === sortKey;
        x.classList.toggle("on", on);
        x.querySelector("i").textContent = on ? (sortDir === 1 ? "▲" : "▼") : "↕";
      });
    }
    markSort();

    /* 칸 이름을 누르면 그 칸으로 줄을 세웁니다. 같은 칸을 또 누르면 거꾸로. */
    document.querySelectorAll("#abTbl th.asort").forEach((th) =>
      th.addEventListener("click", () => {
        /* 한 번 누르면 그 칸으로, 또 누르면 거꾸로 — 그것뿐입니다.
           (전에는 세 번째에 원래 차례로 돌아가서, 눌러도 안 바뀌는 것처럼
            보였습니다.) */
        const k = th.dataset.s;
        if (sortKey !== k) { sortKey = k; sortDir = 1; }
        else { sortDir = -sortDir; }
        markSort();
        shownCount = PAGE;
        /* 사진 칸은 「누가 사진이 있는지」 목록(havePhoto)으로 세웁니다 — 아직 못 모았거나, 그 사이
           붙여넣으신 사진·열어 보니 못 읽은 그림이 있을 수 있어 목록을 새로 모은 뒤 그립니다
           (refreshPhotoNames 가 그립니다). 폴더 자체는 다시 훑지 않습니다 — 새 파일을 넣으셨으면 「이어서 열기」. */
        if (k === "photo") { say("사진이 있는 분을 앞에 세우는 중…"); refreshPhotoNames(); return; }
        paint();
      }));

    // 줄 하나하나에 듣는 이를 붙이면 무겁습니다 — 표 하나에만 걸고 되짚습니다
    tbody.addEventListener("click", async (e) => {
      /* 지우기 ✕ — 줄을 여는 것보다 먼저 봅니다 */
      const x = e.target.closest("[data-del]");
      if (x) {
        e.stopPropagation();
        const tr = x.closest("tr");
        const r = tr ? rows[+tr.dataset.i] : null;
        if (!r) return;
        if (!confirm(r.name + (r.company ? " (" + r.company + ")" : "") +
                     " 를 주소록에서 지울까요?" + NL +
                     "엑셀 원본은 그대로 두고 이 화면에서만 감춥니다 — 되돌릴 수 있습니다.")) return;
        x.disabled = true;
        if (await hideRow(r)) {
          rows = rows.filter((y) => y !== r);
          shownCount = Math.max(PAGE, shownCount - 1);
          paint();
        } else {
          x.disabled = false;
          say("지우지 못했습니다 — 새로고침한 뒤 다시 해 보세요.");
        }
        return;
      }
      const tr = e.target.closest("tr");
      if (tr) detail(rows[+tr.dataset.i]);
    });

    /* 지운 분이 있으면 되돌릴 수 있게 알려 둡니다 — 한 번 누르면 끝인 문은 안 만듭니다 */
    async function drawUndo() {
      const box = document.getElementById("abUndo");
      if (!box) return;
      const keys = await hiddenKeys();
      box.hidden = !keys.size;
      if (!keys.size) return;
      box.innerHTML = "지운 분 " + keys.size + "명 " +
        '<button type="button" class="alink" id="abUndoGo">되돌리기</button>';
      document.getElementById("abUndoGo").addEventListener("click", async () => {
        if (!confirm("지운 " + keys.size + "명을 모두 되살릴까요?")) return;
        await unhideAll();
        say("되살렸습니다 — 엑셀을 다시 읽습니다.");
        location.reload();
      });
    }
    drawUndo();

    repaint = paint;                 // 바깥(사진 가져오기·폴더 고르기)에서도 다시 그리게
    const run = () => { shownCount = PAGE; paint(); };
    q.addEventListener("input", run);
    q.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); run(); } });
    document.getElementById("abGo").addEventListener("click", () => { run(); q.focus(); });
    sel.addEventListener("change", () => { major = sel.value; shownCount = PAGE; paint(); });
    document.getElementById("abXls").addEventListener("click", () => download(shown()));
    paint();
    openWho();
  }

  /* ── 다른 화면에서 「이 분 명함」 으로 왔을 때 ──
     contact.html?p=addr&who=이름&org=소속 — 발표 개요(talk.html)의 「함께한 분」 이름을 누르면 옵니다.
     이름으로 찾아 두고, 한 분으로 좁혀지면(동명이인은 소속으로) 그 명함을 바로 엽니다. 한 번만. */
  let whoDone = false;
  function openWho() {
    if (whoDone) return;
    const sp = new URLSearchParams(location.search);
    const who = (sp.get("who") || "").trim();
    if (!who) return;
    whoDone = true;
    const key = (v) => String(v || "").replace(/\s+/g, "").toLowerCase();
    const hits = rows.filter((r) => key(r.name) === key(who));
    const q = document.getElementById("abQ");
    if (q) { q.value = who; q.dispatchEvent(new Event("input")); }
    const org = (sp.get("org") || "").trim();
    let pick = hits.length === 1 ? hits[0] : null;
    if (!pick && hits.length > 1 && org) {
      const k = key(org);
      pick = hits.find((r) => [r.company, r.orgDept].some((v) => v && (key(v).indexOf(k) >= 0 || k.indexOf(key(v)) >= 0))) || null;
    }
    if (pick) detail(pick);
    else if (!hits.length) say(who + " — 주소록에 같은 이름의 명함이 없습니다.", true);
    else say(who + " — 같은 이름이 " + hits.length + "분 있습니다. 아래에서 골라 주세요.", true);
  }

  /* ── 한 사람 자세히 ── */
  function detail(r) {
    if (!r) return;
    const box = document.getElementById("abDet");
    const line = (k, v) => (v ? `<div class="arow"><b>${esc(k)}</b><span>${esc(v)}</span></div>` : "");
    box.innerHTML =
      '<div class="ndet__box">' +
        '<button type="button" class="ndet__x" id="abX">✕</button>' +
        chips(r) +
        `<h3>${esc(r.name)}${r.nameKanji ? ` <small>${esc(r.nameKanji)}</small>` : ""}` +
          `${r.hist ? '<span class="anew" title="옛 명함과 소속·직함이 다릅니다 — 이것이 최신 명함입니다">최신정보</span>' : ""}</h3>` +
        /* 왼쪽은 적힌 것, 오른쪽은 얼굴 */
        '<div class="adet2">' +
          '<div class="alist">' +
            line("소속", r.company) + line("부서", r.orgDept) + line("직함", r.title) +
            line("전공", r.majorName) + line("학부", r.univDept) +
            line("학위", [r.degree, r.degreeYear].filter(Boolean).join(" ")) +
            line("연구실", r.lab) +
            line("휴대폰", r.mobile) + line("회사 전화", r.phone) +
            line("이메일", r.email) + line("주소", r.addr) +
            line("지역", r.city) + line("꼬리표", r.tag) + line("명함 등록", r.at) +
            line("메모", r.memo) +
            /* 옛 명함 — 소속·부서·직함이 지금과 다른 것만. 엑셀에는 없고 리멤버 이력에서 옵니다 */
            (r.hist ? '<div class="aday ahist"><b class="aday__h">이전 명함 — ' + r.hist.length + "건</b>" +
              r.hist.map((h) => '<span class="ahist__i' + (h.newer ? " newer" : "") + '">' + esc(histLine(h)) +
                (h.newer ? '<small title="대표 명함보다 나중에 받은 명함입니다">더 새 명함</small>' : "") + "</span>").join("") +
              "</div>" : "") +
            /* 명함 스캔 — 00.주소록/리멤버_명함 에 받아 둔 그림. 없으면 아무것도 안 그립니다 */
            '<div class="aday acards" id="abCards" hidden></div>' +
            /* 명함 등록일의 일정 — 「언제 무슨 모임에서 만났는지」.
               그날 적어 두신 것이 없으면 아무것도 안 그립니다. */
            '<div class="aday" id="abDay" hidden></div>' +
            /* 만난 자리 — 이 사람 이름이 적힌 글 모두 (개최건의·회의록·개최개요가 붙은 글) */
            '<div class="aday amet" id="abMet" hidden></div>' +
          "</div>" +
          /* 사진 — 붙여넣기(Ctrl+V) · 끌어놓기 · 눌러서 고르기 */
          '<div class="aphoto" id="abPhoto" tabindex="0" ' +
            'title="사진을 붙여넣거나(Ctrl+V) 끌어다 놓으세요. 눌러서 고를 수도 있습니다">' +
            '<div class="aphoto__box" id="abPhotoBox">' +
              '<span class="aphoto__hint">얼굴 사진<br><b>Ctrl+V</b> 로 붙여넣기<br>' +
              '<small>끌어다 놓거나 눌러서 고르기</small></span>' +
            "</div>" +
            '<div class="aphoto__act" id="abPhotoAct"></div>' +
            '<input type="file" id="abPhotoFile" accept="image/*" hidden>' +
          "</div>" +
        "</div>" +
        '<div class="ndet__foot">' +
          /* 나중에 명함을 받으면 여기서 더 채워 넣습니다.
             엑셀은 리멤버가 주는 대로라 고칠 수 없어, 고친 것만 따로 담아
             엑셀 위에 덧씌웁니다. 엑셀을 새로 읽어도 남습니다. */
          '<button type="button" class="nbtn nbtn--go" id="abEdit">✎ 명함 내용 더하기</button>' +
          '<button type="button" class="nbtn" id="abClose">닫기</button>' +
        "</div>" +
      "</div>";
    box.classList.add("on");
    const shut = () => box.classList.remove("on");
    document.getElementById("abX").addEventListener("click", shut);
    document.getElementById("abClose").addEventListener("click", shut);
    box.onclick = (e) => { if (e.target === box) shut(); };
    /* 여기서 터지면 칸은 보이는데 아무것도 안 걸립니다 —
       조용히 죽지 말고 무엇이 잘못됐는지 알려 줍니다. */
    try { wirePhoto(r, box); }
    catch (e) { say("사진 칸을 붙이지 못했습니다 — " + (e && e.message)); }
    fillDay(r).catch(() => {});          // 그날 일정은 천천히 채웁니다
    fillMet(r).catch(() => {});          // 만난 자리도
    fillCards(r).catch(() => {});        // 명함 스캔도
    const edit = document.getElementById("abEdit");
    if (edit) edit.addEventListener("click", () => editForm(r, box));
  }

  /* 명함 등록일의 일정을 찾아 명함 아래에 적습니다.
     그날 적어 두신 것이 없으면 그냥 비워 둡니다 — 옛 명함은 대개 그렇습니다.
     앞으로 만난 날 바로 찍어 두시면 등록일과 행사일이 맞아떨어집니다. */
  async function fillDay(r) {
    const box = document.getElementById("abDay");
    if (!box) return;
    const day = atDate(r.at);
    if (!day) return;
    const list = await daySchedule(day);
    if (!list.length || document.getElementById("abDay") !== box) return;
    /* 이 사람 이름이 적힌 일정을 앞에 둡니다 */
    const sorted = list.slice().sort((a, b) =>
      (metThere(b, r.name) ? 1 : 0) - (metThere(a, r.name) ? 1 : 0));
    box.hidden = false;
    box.innerHTML =
      '<b class="aday__h">그날 일정 — ' + esc(day.replace(/-/g, ".")) + "</b>" +
      sorted.map((x) => {
        const cat = x.category === "diary" ? "diary" : "schedule";
        const bits = [x.event, x.place, x.cal].filter(Boolean).join(" · ");
        /* 내 글이면 그 글로, 구글에서 온 것이면 그날 새 일정 창으로 */
        const href = x.g
          ? "blog.html?cat=schedule&new=" + esc(day) + "&gt=" + encodeURIComponent(x.title || "") +
            (x.event_time ? "&gtm=" + encodeURIComponent(x.event_time) : "") +
            (x.place ? "&gp=" + encodeURIComponent(x.place) : "")
          : "blog.html?cat=" + cat + "&id=" + esc(x.id);
        return '<a class="aday__i" href="' + href + '">' +
          (metThere(x, r.name) ? '<i class="aday__me" title="이 분이 적혀 있습니다">●</i>' : "") +
          "<span>" + (x.event_time ? esc(x.event_time) + " " : "") + esc(x.title) +
          (bits ? '<small>' + esc(bits) + "</small>" : "") + "</span>" +
          (x.g ? '<em class="aday__g" title="구글 달력">G</em>' : "") + "</a>";
      }).join("");
  }

  /* 이 사람 이름이 적힌 글을 모두 찾아 「만난 자리」 로 명함 맨 아래에 적습니다. */
  async function fillMet(r) {
    const box = document.getElementById("abMet");
    if (!box) return;
    const list = await metNotes(r.name);
    if (!list.length || document.getElementById("abMet") !== box) return;
    const CAT = { schedule: "일정", minutes: "회의록", diary: "일기", people: "사람들", daily: "일상", contacts: "연락망", etc: "ETC" };
    box.hidden = false;
    box.innerHTML =
      '<b class="aday__h">만난 자리 — ' + list.length + "건</b>" +
      list.map((x) => {
        const cat = x.category || "schedule";
        const day = String(x.event_date || "").slice(0, 10).replace(/-/g, ".");
        const bits = [x.tag ? "[" + x.tag + "]" : "", x.event, x.place].filter(Boolean).join(" · ");
        const docs = metFiles(x.files);
        return '<a class="aday__i" href="blog.html?cat=' + esc(cat) + "&id=" + esc(x.id) + '">' +
          '<i class="aday__me" title="' + esc(CAT[cat] || cat) + '">●</i>' +
          "<span>" + (day ? esc(day) + " " : "") + esc(x.title || "(제목 없음)") +
          (bits ? "<small>" + esc(bits) + "</small>" : "") +
          (docs.length ? '<small class="amet__docs">📎 ' + esc(docs.join(" · ")) + "</small>" : "") +
          "</span>" +
          '<em class="aday__g" title="어느 게시판">' + esc(CAT[cat] || cat) + "</em></a>";
      }).join("");
  }

  /* 명함 스캔 — 대표 명함을 크게, 옛 명함은 작게. 리멤버_명함 폴더에 그림이 있을 때만. */
  async function fillCards(r) {
    const box = document.getElementById("abCards");
    if (!box || !r.cardId) return;
    const ids = [r.cardId].concat((r.hist || []).map((h) => h.id)).filter(Boolean);
    const urls = await Promise.all(ids.map((id) => cardImage(id)));
    if (document.getElementById("abCards") !== box) return;
    const items = ids.map((id, i) => ({ id, url: urls[i], h: i ? r.hist[i - 1] : null })).filter((x) => x.url);
    if (!items.length) return;
    box.hidden = false;
    box.innerHTML = '<b class="aday__h">명함</b><div class="acards__row">' +
      items.map((x) => '<figure class="acard' + (x.h ? " old" : "") + '"><a href="' + x.url + '" target="_blank" rel="noopener">' +
        '<img src="' + x.url + '" alt="' + esc(r.name) + ' 명함" loading="lazy"></a>' +
        "<figcaption>" + (x.h ? esc(histLine(x.h)) : "지금 명함" + (r.at ? " · " + esc(r.at) : "")) + "</figcaption></figure>").join("") +
      "</div>";
  }

  /* ── 명함 내용 더하기 ──
     엑셀에서 온 값을 미리 채워 두고, 고치신 것만 따로 담습니다.
     비우면 그 칸은 엑셀 값으로 되돌아갑니다. */
  const EDIT_FIELDS = [
    ["company", "소속"], ["orgDept", "부서"], ["title", "직함"],
    ["mobile", "휴대폰"], ["phone", "회사 전화"], ["email", "이메일"],
    ["addr", "주소"], ["city", "지역"], ["tag", "꼬리표"],
  ];
  async function editForm(r, box) {
    const cur = (await getExtra(r.name, r.company)) || {};
    const val = (f) => (cur[f] != null ? cur[f] : (r[f] || ""));
    const wrap = box.querySelector(".alist");
    if (!wrap) return;
    wrap.innerHTML =
      '<p class="aedit__note">명함에서 보신 대로 고치시면 됩니다. ' +
        "여기서 고친 것은 <b>이 브라우저 안에만</b> 담기고, 엑셀을 새로 읽어도 남습니다. " +
        "비우면 엑셀 값으로 되돌아갑니다.</p>" +
      EDIT_FIELDS.map(([f, label]) =>
        '<label class="aedit"><b>' + esc(label) + "</b>" +
        '<input type="text" data-f="' + f + '" maxlength="200" value="' + esc(val(f)) + '"></label>').join("") +
      '<label class="aedit aedit--memo"><b>메모</b>' +
        '<textarea data-f="memo" rows="3" maxlength="1000" ' +
          'placeholder="만난 자리 · 하시는 일 · 다음에 기억할 것">' + esc(val("memo")) + "</textarea></label>" +
      '<div class="aedit__foot">' +
        '<button type="button" class="nbtn nbtn--go" id="abEditSave">저장</button>' +
        '<button type="button" class="nbtn" id="abEditCancel">취소</button>' +
      "</div>";
    const back = () => detail(rows.find((x) => x === r) || r);
    document.getElementById("abEditCancel").addEventListener("click", back);
    document.getElementById("abEditSave").addEventListener("click", async () => {
      const data = {};
      wrap.querySelectorAll("[data-f]").forEach((el) => { data[el.dataset.f] = el.value; });
      /* 엑셀 값과 똑같으면 담지 않습니다 — 덧쓴 것만 남겨 둡니다.
         (소속은 사람 열쇠라 바꾸면 다른 사람이 됩니다 — 그대로 담습니다.) */
      const keep = {};
      Object.keys(data).forEach((f) => {
        const v = String(data[f] || "").trim();
        if (v && v !== String(r[f] || "").trim()) keep[f] = v;
        else if (!v && r[f]) keep[f] = "";        // 일부러 비우신 것
      });
      if (!await saveExtra(r.name, r.company, keep)) { say("담지 못했습니다."); return; }
      /* 화면의 줄에도 곧바로 얹습니다 */
      Object.keys(keep).forEach((f) => { if (keep[f]) r[f] = keep[f]; });
      r.__extra = true;
      repaint();
      back();
      say(r.name + " 님의 내용을 담았습니다 — 이 브라우저 안에만 있습니다.");
    });
  }

  /* ── 얼굴 사진 붙이기 ──
     붙여넣은 그림은 이 브라우저 안(IndexedDB)에만 담깁니다.
     skyish.kr 에도 GitHub 에도 한 장도 올라가지 않습니다. */
  /* @param panel  자세히 보기 창(#abDet) — detail() 안의 지역 변수라
                    여기로 넘겨받아야 합니다. 전에는 그냥 box 라고 썼다가
                    「없는 이름」 이라 곧바로 터졌고, 그래서 붙여넣기·끌어놓기·
                    고르기가 하나도 안 걸렸습니다 (칸은 보이는데 안 먹던 까닭). */
  function wirePhoto(r, panel) {
    const wrap = document.getElementById("abPhoto");
    const boxEl = document.getElementById("abPhotoBox");
    const act = document.getElementById("abPhotoAct");
    const fileEl = document.getElementById("abPhotoFile");
    if (!wrap || !boxEl) return;

    const show = async () => {
      /* 어느 열쇠로 붙은 사진인가 —
         「이름」 만으로 담긴 옛 사진이면 동명이인이 나눠 쓰고 있는 것입니다.
         (NT로봇 김경환 님의 얼굴이 경기도청 김경환 님께 붙었던 일) */
      const key = await photoKeyOf(r.name, r.company);
      const shared = isSharedKey(key);
      /* 폴더에 파일로 있는가 — 붙여넣어 브라우저 안에만 있는 사진이면 「저장하기」 를 보입니다 */
      const inFolder = key ? await folderFile(key) : "";
      const u = await photo(r.name, r.company);
      if (u) {
        boxEl.innerHTML = '<img src="' + u + '" alt="' + esc(r.name) + '">';
        const twins = rows.filter((x) => photoKey(x.name) === photoKey(r.name)).length;
        act.innerHTML =
          (shared && twins > 1
            ? '<p class="aphoto__warn">이름만 보고 붙은 사진입니다 — ' +
              "같은 이름 " + twins + "분이 나눠 쓰고 있습니다.</p>" +
              '<button type="button" class="nbtn" id="abPhotoMine">이 분 것으로</button>'
            : "") +
          /* 폴더에서 온 그림이면 그 파일도 함께 지웁니다 — 안 그러면 지워도
             폴더에서 다시 읽혀 얼굴이 그대로 돌아옵니다. 되돌릴 수 없으니
             누르시면 무엇을 지우는지 밝히고 여쭙습니다. */
          (inFolder
            ? '<p class="aphoto__warn">9.FACE 폴더의 「' + esc(inFolder) + '」 입니다 — ' +
              "지우면 그 파일도 함께 지워집니다.</p>"
            /* 브라우저 안에만 있는 사진 — 한 번 눌러 9.FACE 폴더에 「이름_소속.jpg」 로 남깁니다.
               (전에는 폴더 허락이 풀려 있으면 저장이 조용히 안 되고, 「명함 내용 더하기 → 저장」 을
               눌러도 사진과는 상관이 없어 헷갈렸습니다.) */
            : '<button type="button" class="nbtn nbtn--go" id="abPhotoSave" ' +
              'title="9.FACE 폴더에 「이름_소속.jpg」 로 저장합니다 (폴더를 아직 안 고르셨으면 고르는 창이 뜹니다)">' +
              "💾 사진 저장하기</button>") +
          '<button type="button" class="nbtn" id="abPhotoDel">' +
          (shared && twins > 1 ? "이 분 아님 (지우기)" : "사진 지우기") + "</button>";
        const sv = document.getElementById("abPhotoSave");
        if (sv) sv.addEventListener("click", async (e) => {
          e.stopPropagation();
          sv.disabled = true;
          try {
            const blob = await (await fetch(u)).blob();
            const saved = await saveToFaceFolder(r.name, blob, r.company, { resume: true, pick: true });
            if (saved) {
              await refreshPhotoNames(true);
              await show();
              paintFacesNow();
              say(r.name + " 님의 사진을 9.FACE 폴더에 「" + saved + "」 로 저장했습니다.");
              return;
            }
            if (typeof window.showDirectoryPicker !== "function") {
              /* 폴더에 곧바로 못 쓰는 브라우저(파이어폭스·사파리) — 내려받기 폴더로 */
              const fname = faceFileStem(r.name, r.company, safeFileName) + extOf(blob.type);
              const a = document.createElement("a");
              a.href = URL.createObjectURL(blob); a.download = fname;
              document.body.appendChild(a); a.click(); a.remove();
              setTimeout(() => URL.revokeObjectURL(a.href), 4000);
              say("이 브라우저는 폴더에 곧바로 쓰지 못해 「" + fname + "」 로 내려받았습니다 — 9.FACE 폴더로 옮겨 주세요.");
            } else {
              say("저장하지 못했습니다 — 9.FACE 폴더를 고르고 쓰기를 허락해 주세요.");
            }
          } catch (err) { say("저장하지 못했습니다 — " + (err && err.message)); }
          sv.disabled = false;
        });
        /* 「이 분 것으로」 — 소속을 붙인 열쇠로 옮겨 담고, 함께 쓰던 것은 치웁니다.
           그러면 같은 이름의 다른 분에게서는 사진이 사라집니다. */
        const mine = document.getElementById("abPhotoMine");
        if (mine) mine.addEventListener("click", async (e) => {
          e.stopPropagation();
          try {
            const blob = await (await fetch(u)).blob();
            await savePhoto(r.name, blob, r.company);
            await dropPhoto(r.name, "");
            await show();
            await refreshPhotoNames();
            paintFacesNow();
            say(r.name + " 님(" + (r.company || "소속 없음") + ") 의 사진으로 지정했습니다.");
          } catch (err) { say("옮기지 못했습니다 — " + (err && err.message)); }
        });
        const del = document.getElementById("abPhotoDel");
        if (del) del.addEventListener("click", async (e) => {
          e.stopPropagation();
          if (inFolder && !confirm(
              "9.FACE 폴더의 「" + inFolder + "」 파일을 지웁니다." + NL +
              "되돌릴 수 없습니다. 지울까요?")) return;
          await dropPhoto(r.name, shared ? "" : r.company);   // 브라우저 안 사본
          if (inFolder) {
            const gone = await removeFolderPhoto(key);
            if (!gone) {
              say("폴더의 파일은 지우지 못했습니다 — 「🙂 얼굴 사진 폴더」 로 " +
                  "9.FACE 를 다시 골라 쓰기를 허락해 주세요.");
            }
          }
          await show();
          await refreshPhotoNames();
          paintFacesNow();
        });
      } else {
        boxEl.innerHTML =
          '<span class="aphoto__hint">얼굴 사진<br><b>Ctrl+V</b> 로 붙여넣기<br>' +
          '<small>끌어다 놓거나 눌러서 고르기</small></span>';
        act.innerHTML = "";
        /* 이름은 같은데 소속이 안 맞아 못 붙은 사진이 있으면 물어봅니다 —
           동명이인이라 함부로 붙이지 않고, 주인이 골라 주시게. */
        const loose = await loosePhotoKeys(r.name);
        if (loose.length) {
          act.innerHTML =
            '<p class="aphoto__warn">같은 이름의 사진이 ' + loose.length + "장 있는데 " +
            "소속이 달라 안 붙였습니다.</p>" +
            loose.map((k, i) =>
              '<button type="button" class="nbtn" data-loose="' + esc(k) + '">' +
              "이 분 것 " + (loose.length > 1 ? "(" + (i + 1) + ")" : "") + "</button>").join("");
          act.querySelectorAll("[data-loose]").forEach((b) =>
            b.addEventListener("click", async (ev) => {
              ev.stopPropagation();
              const k = b.dataset.loose;
              try {
                const url = await photoByKey(k);
                if (!url) { say("그 사진을 열지 못했습니다."); return; }
                const blob = await (await fetch(url)).blob();
                await savePhoto(r.name, blob, r.company);
                await show();
                await refreshPhotoNames();
                paintFacesNow();
                say(r.name + " 님(" + (r.company || "소속 없음") + ") 의 사진으로 지정했습니다.");
              } catch (err) { say("옮기지 못했습니다 — " + (err && err.message)); }
            }));
        }
      }
    };

    const take = async (blob) => {
      if (!blob || !/^image\//.test(blob.type || "")) return;
      if (blob.size > 8 * 1024 * 1024) { say("사진이 8MB를 넘습니다."); return; }
      await savePhoto(r.name, blob, r.company);
      await show();
      await refreshPhotoNames();
      paintFacesNow();
      /* 폴더에도 되돌려 저장합니다 — 브라우저를 비워도 남게.
         저장하면 폴더 목록을 다시 읽게 되므로, 「누가 사진이 있는지」 도 그 뒤에 한 번 더 모읍니다 */
      const saved = await saveToFaceFolder(r.name, blob, r.company, { resume: true });
      if (saved) { refreshPhotoNames(true); await show(); }     // 저장됐으면 「저장하기」 단추를 거둡니다
      say(saved
        ? `${r.name} 님의 사진을 넣었습니다. 9.FACE 폴더에 「${saved}」 로도 저장했습니다.`
        : `${r.name} 님의 사진을 넣었습니다. ` +
          "사진 아래 「💾 사진 저장하기」 를 누르면 9.FACE 폴더에 파일로 남습니다.");
    };

    /* 클립보드에서 그림을 꺼냅니다.
       두 자리를 다 봐야 합니다 —
         · files  : 파일 탐색기에서 그림 파일을 복사한 경우 여기에만 옵니다
         · items  : 웹에서 「이미지 복사」 한 경우 여기에 옵니다
       전에는 items 만 봐서, 탐색기에서 복사한 그림이 안 들어갔습니다. */
    const grabImage = (dt) => {
      if (!dt) return null;
      const f = [...(dt.files || [])].find((x) => /^image\//i.test(x.type || ""));
      if (f) return f;
      const it = [...(dt.items || [])]
        .find((x) => x.kind === "file" && /^image\//i.test(x.type || ""));
      return it ? it.getAsFile() : null;
    };

    /* 붙여넣기 — 창이 열려 있는 동안만 듣습니다 */
    const onPaste = (e) => {
      if (!panel.classList.contains("on")) return;
      const dt = e.clipboardData;
      const img = grabImage(dt);
      if (!img) {
        /* 그림이 아니면 조용히 넘기되, 무엇이 왔는지는 알려 드립니다 —
           「눌렀는데 아무 일도 안 일어난다」 가 가장 답답하니까요. */
        const kinds = [...((dt && dt.items) || [])].map((x) => x.type).filter(Boolean);
        if (kinds.length) {
          say("붙여넣은 것에 그림이 없습니다 (" + kinds.join(", ") + "). " +
              "그림을 복사하시거나, 칸을 눌러 파일을 고르세요.");
        }
        return;
      }
      e.preventDefault();
      take(img);
    };
    document.addEventListener("paste", onPaste);
    /* 창을 닫으면 듣기를 거둡니다 — 쌓이면 한 번 붙여넣기가 여러 번 돕니다 */
    const off = new MutationObserver(() => {
      if (!panel.classList.contains("on")) {
        document.removeEventListener("paste", onPaste);
        off.disconnect();
      }
    });
    off.observe(panel, { attributes: true, attributeFilter: ["class"] });

    ["dragenter", "dragover"].forEach((ev) =>
      wrap.addEventListener(ev, (e) => { e.preventDefault(); wrap.classList.add("over"); }));
    ["dragleave", "drop"].forEach((ev) =>
      wrap.addEventListener(ev, () => wrap.classList.remove("over")));
    wrap.addEventListener("drop", (e) => {
      e.preventDefault();
      const f = grabImage(e.dataTransfer);
      if (f) take(f);
      else say("끌어다 놓으신 것이 그림이 아닙니다.");
    });
    wrap.addEventListener("click", (e) => {
      if (e.target.closest("#abPhotoDel")) return;
      fileEl.click();
    });
    fileEl.addEventListener("change", (e) => {
      const f = e.target.files[0]; e.target.value = "";
      if (f) take(f);
    });
    show();
  }

  /* 표에 이미 그려진 얼굴을 새로 고칩니다 (사진을 넣거나 지운 뒤) */
  function paintFacesNow() {
    const tb = document.querySelector("#abTbl tbody");
    if (!tb) return;
    tb.querySelectorAll("img.afaceimg").forEach((im) => im.remove());
    fillFaces(tb);
  }

  /* ── 보이는 것만 엑셀로 ── */
  function download(list) {
    const q = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
    const head = ["이름", "소속", "부서", "직함", "전공", "학부", "연구실", "학위", "학위연도",
                  "휴대폰", "회사 전화", "이메일", "주소", "지역", "출처"];
    const lines = [head.map(q).join(",")].concat(list.map((r) => [
      r.name, r.company, r.orgDept, r.title, r.majorName, r.univDept, r.lab, r.degree, r.degreeYear,
      r.mobile, r.phone, r.email, r.addr, r.city, srcLabel(r),
    ].map(q).join(",")));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + lines.join("\r\n")],
      { type: "text/csv;charset=utf-8" }));
    a.download = "주소록_" + list.length + "명.csv";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  /* ── 파일 읽어 들이기 ── */
  const lean = (list) => list.map((r) => { const x = { ...r }; delete x.__extra; return x; });
  async function keepHere() {
    /* 폰이 자리가 모자라다고 멋대로 비우지 않게 부탁해 둡니다 */
    try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) {}
    return putCache(lean(rows));
  }

  /* 폰용 파일 하나 — 사람을 먼저 펴고, 얼굴은 뒤이어 담습니다 */
  async function usePhoneFile(file, list) {
    rows = list;
    histIndex = null;
    const kept = await keepHere();
    ui();
    const done = rows.length.toLocaleString("ko-KR") + "명을 불러왔습니다. ";
    const tail = kept ? "다음부터는 저절로 열립니다." : "";
    const bad = "이 폰에 담아 두지 못해 다음에 다시 불러오셔야 합니다 (저장 공간·비공개 창을 확인해 주세요).";
    say(done + (kept ? "얼굴 사진을 담는 중…" : bad));
    try {
      await importPhotos([file], (k) => { if (k % 25 === 0) say(done + "얼굴 사진 " + k + "장 담는 중…"); });
    } catch (e) { /* 얼굴이 없어도 주소록은 씁니다 */ }
    rows = applyExtras(lean(rows), await allExtras());
    ui();
    await refreshPhotoNames();
    if (kept) say(done + tail, true); else say(done + bad);
    phoneTidy();
  }

  /* 폰에 주소록이 담겨 있으면 큰 단추를 「새로 불러오기」 로 낮춥니다 */
  function phoneTidy() {
    const b = document.getElementById("abOpen");
    if (!PHONE || !b) return;
    b.textContent = "🔄 새로 불러오기";
    b.classList.remove("nbtn--go");
  }

  async function useFiles(files) {
    for (const f of files || []) {
      if (!/\.json$/i.test(f.name) && !/json/i.test(f.type || "")) continue;
      if (/명함이력/.test(f.name)) continue;
      const list = readPhoneRows(await f.text().catch(() => ""));
      if (list) { await usePhoneFile(f, list); return; }
    }
    let loaded = [];                       // 합치기 전 — 명부마다 몇 명 읽었는지는 이것으로 셉니다
    /* 리멤버 명함 이력(json)은 엑셀과 따로 — 줄을 다 만든 뒤에 얹습니다 */
    const jf = (files || []).find((f) => /명함이력.*\.json$/i.test(f.name));
    const xs = (files || []).filter((f) => f !== jf);
    try {
      /* 나중에 명함 받아 채워 넣으신 것을 엑셀 위에 얹습니다 —
         엑셀을 새로 읽어도 손수 고친 것은 그대로 남습니다. */
      /* linkKanji — 연구실 명부의 한자 이름에 총동문회 명부의 한글 이름을 답니다 */
      loaded = dedupePeople(linkKanji(await loadFromFiles(xs, say)));
      rows = dropHidden(applyExtras(mergeSame(loaded), await allExtras()), await hiddenKeys());
      histIndex = null;                    // 이번에 고른 것에만 — 지난번 이력을 끌고 오지 않습니다
      if (jf) {
        try { histIndex = remHistory(JSON.parse(await jf.text())); }
        catch (e) { say("리멤버 명함 이력(" + jf.name + ")을 읽지 못했습니다 — " + e.message); }
      }
      if (histIndex) attachHistory(rows, histIndex);
      forgetCardDir();                     // 명함 스캔 폴더도 새로 봅니다
    } catch (e) {
      say("읽지 못했습니다 — " + e.message);
      return;
    }
    if (!rows.length) {
      say(PHONE ? "주소록 파일이 아닙니다. 구글 드라이브의 00.주소록 안에서 「" + PHONE_FILE + "」 을 골라 주세요."
        : "엑셀을 찾지 못했습니다. 「개인명함첩…」 「…주소록…」 이름의 파일이 든 폴더를 골라 주세요.");
      return;
    }
    const nh = rows.filter((r) => r.hist).length;
    say(readSummary(loaded) + "을 읽었습니다. " +
        (nh ? "옛 명함과 소속·직함이 다른 분 " + nh.toLocaleString("ko-KR") + "명에 「최신정보」 를 달았습니다. " : "") +
        "겹친 것은 새 쪽으로 하나만 남겼습니다. 이 화면에만 있습니다.", true);
    ui();
    refreshPhotoNames();          // 누가 사진이 있는지 미리 모읍니다 (조용히)
    /* 폴더를 못 여는 곳(폰)에서는 담아 둡니다 — 다음부터 고르지 않아도 폅니다.
       컴퓨터는 폴더에서 늘 새로 읽으므로 담지 않습니다. */
    /* 담아 둘 때는 덧쓴 표시를 뺍니다 — 다시 열 때 새로 얹습니다 */
    if (!FSA) { if (await keepHere()) phoneTidy(); }
  }

  async function fromDir(dir) {
    const files = [];
    for await (const [, h] of dir.entries()) {
      if (h.kind !== "file") continue;
      if (/명함이력.*\.json$/i.test(h.name)) { files.push(await h.getFile()); continue; }   // 리멤버 명함 이력
      if (!/\.(xlsx?|csv|txt)$/i.test(h.name) || /^~\$/.test(h.name)) continue;
      if (/\.(csv|txt)$/i.test(h.name) && !/(경기연구원|GRI|직원|조직도)/i.test(h.name)) continue;   // 글 파일은 경기연구원 명단만
      files.push(await h.getFile());
    }
    await useFiles(newestOfEachKind(files));
  }

  /* 같은 종류의 엑셀이 여럿 있으면 가장 새것 하나만 씁니다.
     리멤버는 내보낼 때마다 새 파일을 만들어서, 옛 파일이 남아 있으면
     한 사람이 두 번 나옵니다 (「현병천」 이 두 줄로 보이던 까닭). */
  function newestOfEachKind(files) {
    const best = new Map();
    (files || []).forEach((f) => {
      const kind = /\.json$/i.test(f.name) ? "hist:" + f.name       // 리멤버 명함 이력 — 엑셀과 겨루지 않습니다
        : /명함/.test(f.name) ? "card"
        : /(경기연구원|GRI|직원|조직도)/i.test(f.name) ? "gri"
        /* 돌도끼는 파일이 둘이라도 모두 읽습니다 — 같은 사람은 dedupePeople 이 새 파일 쪽으로 합칩니다 */
        : /(DOlDOKI|돌도끼)/i.test(f.name) ? "scsc:" + f.name
        : /건축계획연구실/.test(f.name) ? "snuplan"
        : /의장연구실/.test(f.name) ? "snudesign"
        : /(西村|中島|OBOG)/i.test(f.name) ? "lab"
        : /(총동문회|동문|동경대)/.test(f.name) ? "alum" : f.name;
      const cur = best.get(kind);
      if (!cur || (f.lastModified || 0) > (cur.lastModified || 0)) best.set(kind, f);
    });
    return [...best.values()];
  }

  document.getElementById("abOpen").addEventListener("click", async () => {
    if (!FSA) { document.getElementById("abFiles").click(); return; }
    let dir;
    try {
      dir = await window.showDirectoryPicker({ id: "skyish-addr", mode: "read" });
    } catch (e) {
      if (e.name !== "AbortError") say("폴더를 열지 못했습니다 — " + e.message);
      return;
    }
    await putHandle(dir);
    await fromDir(dir);
  });

  /* 얼굴 사진 폴더 — 홈피 폴더의 face/ 를 한 번 골라 두시면 기억합니다 */
  const faceBtn = document.getElementById("abFace");
  const faceBtnNormal = () => {
    if (!faceBtn) return;
    delete faceBtn.dataset.resume;
    faceBtn.textContent = "🙂 얼굴 사진 폴더";
    faceBtn.classList.remove("nbtn--go");
  };
  if (faceBtn) faceBtn.addEventListener("click", async () => {
    try {
      /* 지난번 폴더의 허락만 다시 받으면 되는 경우 — 폴더 고르기 창을 띄우지 않습니다 */
      if (faceBtn.dataset.resume) {
        if (await resumeFaceFolder()) {
          faceBtnNormal();
          await facesFromFolder();
          return;
        }
        /* 허락을 못 받았으면 아래로 — 폴더를 새로 고르게 합니다 */
      }
      if (!(await pickFaceFolder())) return;
      faceBtnNormal();
      await facesFromFolder();
    } catch (e) {
      if (e.name !== "AbortError") say("폴더를 열지 못했습니다 — " + e.message);
    }
  });
  /* 폴더를 고르거나 허락을 다시 받은 직후 —
     ① 먼저 폴더 목록을 읽어 표에 얼굴을 그립니다 (수백 장이라도 목록만 읽으니 금방)
     ② 그 다음에 그림을 브라우저 안에 베껴 둡니다 — 새로고침해도, 허락이 풀려도 그대로 보이게.
     전에는 ②를 다 끝낸 뒤에야 ①을 해서, 구글 드라이브의 9.FACE(500장 넘음)를 고르면
     한동안 아무 일도 없는 것처럼 보였습니다. */
  async function facesFromFolder() {
    say("얼굴 사진 폴더를 읽는 중…");
    const n = await photoCount();
    await refreshPhotoNames();               // 표를 다시 그려 얼굴을 얹습니다
    if (!n) { say("그 폴더에서 그림을 찾지 못했습니다. 파일 이름을 「이름_소속.jpg」 로 지어 주세요."); return; }
    say(`얼굴 사진 ${n}장 — 표에 얼굴을 얹었습니다. 브라우저 안에 사본을 담는 중…`);
    await mirrorNow();
    say(`얼굴 사진 ${n}장을 담아 두었습니다 — 이제 새로고침해도, 폴더를 다시 안 골라도 그대로 보입니다.`);
  }

  /* 사진 꾸러미 내보내기 — 가진 얼굴과 채워 넣은 내용을 한 파일로 (백업). */
  const packBtn = document.getElementById("abPack");
  if (packBtn) packBtn.addEventListener("click", async () => {
    const was = packBtn.textContent;
    packBtn.disabled = true;
    packBtn.textContent = "묶는 중…";
    try {
      const { blob, n, nExtra } = await buildPhotoPack((k) => {
        packBtn.textContent = "묶는 중… " + k + "장";
      });
      if (!n && !nExtra) {
        say("묶을 것이 없습니다. 얼굴 사진을 넣으시거나 「✎ 명함 내용 더하기」 로 채워 주세요.");
        return;
      }
      const d = new Date();
      const p = (x) => String(x).padStart(2, "0");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = packFileName("" + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()));
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      const mb = Math.round(blob.size / 1048576 * 10) / 10;
      say("얼굴 사진 " + n + "장" + (nExtra ? " · 채워 넣은 내용 " + nExtra + "건" : "") +
          "을 한 파일로 묶었습니다 (" + mb + "MB) — 백업으로 두세요.");
    } catch (e) {
      say("묶지 못했습니다 — " + (e && e.message ? e.message : e));
    } finally {
      packBtn.disabled = false;
      packBtn.textContent = was;
    }
  });

  /* 폰용 파일 만들기 — 지금 펴 둔 주소록과 얼굴을 파일 하나로 */
  const phoneBtn = document.getElementById("abPhone");
  if (phoneBtn) phoneBtn.addEventListener("click", async () => {
    if (!rows.length) { say("먼저 「📁 주소록 폴더 열기」 로 주소록을 펴 주세요."); return; }
    const was = phoneBtn.textContent;
    phoneBtn.disabled = true;
    try {
      /* 쓰기 허락은 누른 바로 그때만 물을 수 있어, 묶기 전에 먼저 받습니다 */
      const h = await getHandle();
      let can = false;
      try { can = !!h && (await h.requestPermission({ mode: "readwrite" })) === "granted"; } catch (e) {}
      phoneBtn.textContent = "만드는 중…";
      const { blob, n, people } = await buildPhonePack(rows, (k) => {
        if (k % 20 === 0) phoneBtn.textContent = "만드는 중… 얼굴 " + k + "장";
      });
      let where = "";
      if (can) {
        try {
          const w = await (await h.getFileHandle(PHONE_FILE, { create: true })).createWritable();
          await w.write(blob); await w.close();
          where = "「" + h.name + "」 폴더에 넣어 두었습니다. ";
        } catch (e) {}
      }
      if (!where) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = PHONE_FILE;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        where = "내려받았습니다. 구글 드라이브의 00.주소록 에 넣어 주세요. ";
      }
      say(people.toLocaleString("ko-KR") + "명 · 얼굴 " + n + "장을 담은 「" + PHONE_FILE + "」 을 " + where +
          "폰에서는 「📇 주소록 불러오기」 로 이 파일 하나만 고르시면 됩니다.");
    } catch (e) {
      say("만들지 못했습니다 — " + ((e && e.message) || e));
    } finally {
      phoneBtn.disabled = false;
      phoneBtn.textContent = was;
    }
  });

  const filesEl = document.getElementById("abFiles");
  if (filesEl) filesEl.addEventListener("change", (e) => {
    const f = [...e.target.files]; e.target.value = "";
    if (f.length) useFiles(f);
  });

  /* 폴더를 못 여는 곳(폰) — 담아 둔 주소록이 있으면 바로 폅니다.
     없으면 무엇을 하면 되는지 폰에 맞춰 알려 줍니다. */
  if (!FSA) {
    const c = await getCache();
    const has = !!(c && Array.isArray(c.rows) && c.rows.length);
    if (has) {
      rows = dropHidden(applyExtras(mergeSame(c.rows), await allExtras()),
                        await hiddenKeys());
      say(`담아 둔 ${readSummary(rows)} — 이 폰 브라우저에만 있습니다. ` +
          "새 자료는 「새로 불러오기」.", true);
      ui();
      refreshPhotoNames();
      phoneTidy();
    } else {
      const not = document.getElementById("abNot");
      if (not) not.innerHTML =
        "<b>처음 한 번만</b> 해 두시면 다음부터는 저절로 열립니다.<br>" +
        "① 위 <b>📇 주소록 불러오기</b> 를 누르고<br>" +
        "② 구글 드라이브 → 내 드라이브 → HP_hompage작성 → <b>00.주소록</b> 에서<br>" +
        "③ <b>" + PHONE_FILE + "</b> 하나만 고르시면 됩니다.";
    }
    /* 전에 이 폰에서 골라 두신 폴더가 있고 아직 담긴 것이 없으면, 그것으로 한 번에 폅니다 */
    if (PHONE && CAN_DIR && !has) {
      const h = await getHandle().catch(() => null);
      const btn = document.getElementById("abAgain");
      if (h && btn && typeof h.requestPermission === "function") {
        btn.hidden = false;
        btn.textContent = "📂 " + h.name + " 이어서 열기";
        btn.addEventListener("click", async () => {
          try {
            if ((await h.requestPermission({ mode: "read" })) !== "granted") {
              say("폴더 읽기를 허락받지 못했습니다 — 「📇 주소록 불러오기」 를 써 주세요."); return;
            }
            say("「" + h.name + "」 을 여는 중…");
            await fromDir(h);
            if (rows.length) btn.hidden = true;
          } catch (e) { say("폴더를 읽지 못했습니다 — 「📇 주소록 불러오기」 를 써 주세요."); }
        });
      }
    }
    return true;
  }

  /* 지난번에 고른 폴더를 되살립니다.
       권한이 이미 있으면(granted)  → 누르지 않아도 바로 읽어 그립니다
       권한을 다시 물어야 하면(prompt) → 창은 사람이 누른 순간에만 뜰 수 있어
                                       「이어서 열기」 단추를 내놓습니다 */
  if (FSA) {
    /* 여기서 멈추면 「이어서 열기」 단추가 영영 안 나옵니다 —
       자료방이 답을 안 하더라도 화면은 끝까지 그려져야 합니다. */
    let h = null;
    try { h = await getHandle(); }
    catch (e) { say("지난번 폴더를 되살리지 못했습니다 — " + ((e && e.message) || "")); }
    if (h && typeof h.queryPermission !== "function") {
      /* 성치 않은 손잡이 — 여기서 터지면 화면이 통째로 죽습니다 */
      say("지난번 폴더를 되살리지 못했습니다 — 폴더를 다시 골라 주세요.");
      h = null;
    }
    if (h) {
      const btn = document.getElementById("abAgain");
      let st = "prompt";
      try { st = await h.queryPermission({ mode: "read" }); } catch (e) { st = "prompt"; }
      if (st === "granted") {
        btn.hidden = false;
        btn.textContent = "🔄 " + h.name + " 다시 읽기";
        btn.addEventListener("click", () => fromDir(h));
        say("「" + h.name + "」 을 여는 중…");
        // 권한이 이미 있으니 곧바로 폅니다 — 새로고침할 때마다 안 누르셔도 됩니다
        try { await fromDir(h); }
        catch (e) { say("폴더를 읽지 못했습니다 — 「" + btn.textContent + "」 을 눌러 주세요."); }
      } else if (st === "prompt") {
        btn.hidden = false;
        btn.textContent = "📂 " + h.name + " 이어서 열기";
        btn.addEventListener("click", async () => {
          const g = await h.requestPermission({ mode: "read" });
          if (g === "granted") await fromDir(h);
          else say("권한을 받지 못했습니다. 폴더를 다시 골라 주세요.");
        });
      }
    }
  }

  /* 얼굴 사진 폴더도 마찬가지 — 허락이 「prompt」 로 돌아가 있으면 단추를 「이어서 열기」 로 바꿔 알립니다.
     전에는 이때 아무 말 없이 사진이 모두 X 로 보여, 사진이 사라진 줄 알게 했습니다. */
  if (faceBtn) {
    try {
      const fs = await faceFolderState();
      if (fs.state === "prompt") {
        faceBtn.dataset.resume = "1";
        faceBtn.textContent = "🙂 " + fs.name + " 이어서 열기";
        /* 베껴 둔 사본이 있으면 얼굴은 이미 보입니다 — 새 그림을 넣으셨을 때만 누르시면 됩니다.
           사본이 하나도 없을 때만 눌러 달라고 합니다. */
        const nMirror = (await mirroredMap()).size;
        if (nMirror) {
          faceBtn.title = "얼굴 사진 " + nMirror + "장은 담아 둔 것으로 보입니다. 폴더에 새 사진을 넣으셨으면 눌러서 다시 읽습니다.";
        } else {
          faceBtn.classList.add("nbtn--go");
          say("얼굴 사진은 폴더(" + fs.name + ") 읽기를 다시 허락해야 보입니다 — 「🙂 " + fs.name + " 이어서 열기」 를 눌러 주세요.");
        }
      }
    } catch (e) { /* 폴더 상태를 못 봐도 화면은 그려집니다 */ }
  }

  return true;
}
