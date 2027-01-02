// ─── 사진 속 주소 읽기 ───────────────────────────────────────
// 가게 안내·구글 지도를 캡처한 사진을 넣으면 그 안의 주소를 글자로 꺼냅니다.
// 무료 글자 읽기 도구 Tesseract 를 이 브라우저 안에서 돌리므로 사진은 밖으로 나가지 않고
// 열쇠도 필요 없습니다. 처음 한 번만 읽기 자료(10MB 안팎)를 받고, 그다음부터는 빠릅니다.

const LIB = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.esm.min.js";

/* ── 읽은 글자에서 주소 고르기 ── */
const CJK = "[\\u3005\\u3040-\\u30ff\\u4e00-\\u9fff]";
const PREF = "(?:東京都|北海道|京都府|大阪府|(?:青森|岩手|宮城|秋田|山形|福島|茨城|栃木|群馬|埼玉|千葉|神奈川|新潟|富山|石川|福井|山梨|長野|岐阜|静岡|愛知|三重|滋賀|兵庫|奈良|和歌山|鳥取|島根|岡山|広島|山口|徳島|香川|愛媛|高知|福岡|佐賀|長崎|熊本|大分|宮崎|鹿児島|沖縄)県)";
const NUM = "[0-9]+(?:(?:丁目|番地?|[-.])[0-9]+){0,3}(?:番地?|号)?";
const JA_FULL = new RegExp(`${PREF}[^\\s>|、。,:()\\[\\]0-9]{2,20}${NUM}`);
const JA_CITY = new RegExp(`(?:〒?[0-9]{3}-[0-9]{4})\\s*([\\u3005\\u3040-\\u30ff\\u4e00-\\u9fff]{1,6}[市区郡][^\\s>|、。,:()0-9]{1,16}${NUM})`);

/** 일본 주소 — 글자 사이가 벌어져 읽히므로 (東京 都 中 央 区) 먼저 붙입니다 */
export function pickJa(text) {
  const t = String(text || "").normalize("NFKC").replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[ \t]*\n[ \t]*/g, "\n")
    .replace(new RegExp(`(${CJK})[ \\t]+(?=${CJK}|[0-9])`, "g"), "$1")
    .replace(new RegExp(`([0-9])[ \\t]+(?=丁目|番|号|-)`, "g"), "$1")
    .replace(/([0-9]-)[ \t]+(?=[0-9])/g, "$1");
  // 주소가 두 줄로 나뉜 때도 있어, 붙여서 한 번 더 봅니다
  for (const s of [t, t.replace(new RegExp(`(${CJK})\\n(?=${CJK}|[0-9])`, "g"), "$1")]) {
    const m = s.match(JA_FULL);
    if (m) return m[0].replace(/([0-9])\.(?=[0-9])/g, "$1-");
    const c = s.match(JA_CITY);
    if (c) return c[1].replace(/([0-9])\.(?=[0-9])/g, "$1-");
  }
  return "";
}

const SIDO = "(?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충청북|충청남|충북|충남|전라북|전라남|전북|전남|경상북|경상남|경북|경남|제주)(?:특별자치시|특별자치도|특별시|광역시|시|도)?";
const KO_HEAD = new RegExp(`(${SIDO})[ \\t]*((?:[가-힣]{1,5}[시군구][ \\t,]+){0,2})`, "g");
const KO_TAIL = /([가-힣][가-힣0-9]{0,12}(?:대로|로|길)(?:[ \t]*[0-9]+(?:번)?[가-하]?길)?[ \t]*(?:지하[ \t]*)?[0-9]+(?:-[0-9]+)?|[가-힣][가-힣0-9]{0,7}(?:동|리|가)[ \t]+(?:산[ \t]*)?[0-9]+(?:-[0-9]+)?)(?![0-9]|[ \t]*(?:시|분|월|일|년|명|원|km|m\b))/;

/** 국내 주소 후보들 — 앞의 것부터 지도에 물어봅니다.
 *  줄이 바뀌며 낱말이 잘리면(조 / 천읍) 가운데가 깨져 읽히므로, 그 부분을 뺀 것도 함께 돌려줍니다 */
export function pickKo(text) {
  const t = String(text || "").normalize("NFKC").replace(/[\u2010-\u2015\u2212]/g, "-");
  const out = [];
  for (const h of t.matchAll(KO_HEAD)) {
    const after = t.slice(h.index + h[0].length, h.index + h[0].length + 70);
    const r = after.match(KO_TAIL);
    if (!r) continue;
    const mid = after.slice(0, r.index);
    if ((mid.match(/\n/g) || []).length > 1) continue;
    const head = (h[1] + " " + h[2].replace(/,/g, " ")).replace(/\s+/g, " ").trim();
    const town = (mid.match(/(?:^|[\s,])([가-힣]{2,5}[읍면])(?=[\s,]|$)/) || [])[1];
    const gu = (mid.match(/(?:^|[\s,])([가-힣]{1,4}[군구])(?=[\s,]|$)/) || [])[1];
    /* 「천읍 신북로」 가 「시읍신북로」 처럼 붙어 읽히면 앞의 읍·면 부스러기를 떼어 봅니다 */
    const road = r[1].replace(/^[가-힣]{0,4}[읍면](?=[가-힣]{2,}(?:대로|로|길))/, "");
    const full = (x) => [head, gu, town, x].filter(Boolean).join(" ");
    out.push(full(road), [head, road].join(" "));
    if (road !== r[1]) out.push(full(r[1]));
  }
  return [...new Set(out)];
}

/** 한글로 적힌 일본 주소 — 「일본 도쿄도 주오구 긴자 1-18-6」 「도쿄도 주오구 긴자 1초메 18-6」
 *  한글과 섞이면 숫자를 잘못 읽기도 하므로, 일본어로 읽은 글(other)의 번지와 다르면 그쪽을 믿습니다 */
export function pickKoJa(text, other) {
  const t = String(text || "").normalize("NFKC").replace(/[\u2010-\u2015\u2212]/g, "-").replace(/[ \t]+/g, " ");
  const m = t.replace(/\n/g, " ").match(/(?:도쿄도?|오사카부?|교토부?|홋카이도|[가-힣]{2,4}현) (?:[가-힣]{1,7} ?){1,5}[0-9]+(?: ?(?:초메|번지|-) ?[0-9]+){1,3}/);
  if (!m) return "";
  const num = (m[0].match(/[0-9]+-[0-9]+-[0-9]+$/) || [])[0];
  const seen = [...new Set((String(other || "").match(/[0-9-]+/g) || []).filter((x) => /^[0-9]{1,2}-[0-9]{1,3}-[0-9]{1,3}$/.test(x)))];
  return "일본 " + (num && seen.length === 1 ? m[0].replace(num, seen[0]) : m[0]);
}

/* ── 영문 주소 (일본 · 한국 · 그 밖의 나라) ── */
const IN_JP = /\b(?:Japan|Tokyo|Osaka|Kyoto|Kanagawa|Yokohama|Chiba|Saitama|Hokkaido|Sapporo|Fukuoka|Nagoya|Aichi|Kobe|Hyogo|Nara|Hiroshima|Okinawa|Sendai|Miyagi|Ibaraki|Shizuoka)\b/i;
const IN_KR = /\b(?:Korea|Seoul|Busan|Incheon|Daegu|Daejeon|Gwangju|Ulsan|Sejong|Jeju|Suwon|Gyeonggi|Gangwon|Chungcheong|Jeolla|Gyeongsang)\b(?!-)|-(?:si|do)\b/i;
const NO_JP = /\b[0-9]+ ?-?Chome\b|(?:^|[\s,])[0-9]{1,4}-[0-9]{1,4}(?:-[0-9]{1,4})?(?=[\s,]|$)/i;
const NO_KR = /[A-Za-z]-?(?:daero|ro|gil|dong|ga)\b/i;
const STREET = /\b(?:[0-9]+[A-Za-z]?(?:-[0-9]+)? )?(?:[A-Z][\w.'’-]* ){1,4}(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Boulevard|Ln|Lane|Dr|Drive|Way|Sq|Square|Pl|Place|Ct|Court|Pkwy|Parkway|Hwy|Highway|Broadway|Terrace|Row)\b\.?/;
const LAND = /\b[A-Z]{2} [0-9]{5}\b|\b[A-Z]{1,2}[0-9][0-9A-Z]? [0-9][A-Z]{2}\b|\b(?:United States|USA|United Kingdom|UK|Canada|Australia|New Zealand|Ireland|Singapore|Hong Kong)\b/;
export function pickEn(text) {
  const rows = String(text || "").normalize("NFKC").replace(/[\u2010-\u2015\u2212]/g, "-").split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const zipless = (w) => w.replace(/\+?[0-9]{1,4}-[0-9]{2,4}-[0-9]{4}/g, " ").replace(/(?:[〒T] ?)?[0-9]{3}-[0-9]{4}(?![0-9-])/g, " ");
  const whole = (w) => {
    const z = zipless(w);
    if (IN_JP.test(w) && /[,]/.test(w)) return NO_JP.test(z);
    if (IN_KR.test(w) && NO_KR.test(z)) return /[0-9]/.test(z);
    return /,/.test(w) && STREET.test(w) && LAND.test(w);
  };
  // 한 줄에 다 있으면 그 줄, 아니면 이어지는 두세 줄을 붙여서 봅니다
  for (let n = 1; n <= 3; n++) for (let i = 0; i + n <= rows.length; i++) {
    let w = rows.slice(i, i + n).join(" ");
    if (!whole(w)) continue;
    w = w.replace(/^.*?\b(?:Address|Location|Add)\s*[:.]\s*/i, "");
    const zip = w.search(/[〒T] ?[0-9]{3}-[0-9]{4}/);
    if (zip >= 0 && zip < 12) w = w.slice(zip).replace(/^[〒T] ?/, "〒");    // 앞의 아이콘 · 「일본」 부스러기
    else w = w.replace(/^[^0-9A-Za-z]+/, "").replace(/^(?:\S{1,2} )(?=[0-9]+(?:-[0-9]| ?Chome| [A-Z]))/, "");
    return w.replace(/[\s,.|]+$/, "");
  }
  return "";
}

/* ── 사진에서 글자 읽기 ── */
/** 글자가 작으면 잘못 읽으므로 키우고, 너무 큰 사진은 줄입니다 */
async function canvasOf(file) {
  const bm = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(3, 1800 / Math.max(bm.width, 1), 2600 / Math.max(bm.height, 1));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bm.width * k));
  c.height = Math.max(1, Math.round(bm.height * k));
  const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = "high";
  g.drawImage(bm, 0, 0, c.width, c.height);
  bm.close && bm.close();
  return c;
}
async function read(canvas, langs) {
  const mod = await import(LIB);
  const create = mod.createWorker || mod.default.createWorker;
  const w = await create(langs, 1, { errorHandler: () => {} });
  try { return (await w.recognize(canvas)).data.text || ""; }
  finally { w.terminate(); }
}

/** 사진 속 주소 후보 목록 (없으면 빈 목록) — 일본어 → 한국어 → 한글로 적힌 일본 주소 → 영어 */
export async function addressesInPhoto(file) {
  const c = await canvasOf(file);
  const jaText = await read(c, ["jpn", "eng"]);
  const ja = pickJa(jaText);
  if (ja) return [ja];
  const koText = await read(c, ["kor", "eng"]);
  const ko = pickKo(koText);
  if (ko.length) return ko;
  const other = pickKoJa(koText, jaText) || pickEn(koText) || pickEn(jaText);
  return other ? [other] : [];
}
