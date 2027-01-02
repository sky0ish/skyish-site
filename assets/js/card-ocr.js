/* 이미지 속 글자를 읽어 장소 칸을 채웁니다 (Ctrl+V)
   · 주소 이미지        → 주소
   · 가게 정보 캡처     → 이름 · 주소 · 이곳의 특징(종류 · 가격 · 영업시간 · 전화)
   글자 읽기는 이 브라우저 안에서만 하고, 이미지는 어디에도 보내거나 저장하지 않습니다.
   처음 쓸 때만 글자 인식 파일(약 10MB)을 받습니다 — tesseract.js (무료, 키 없음) */
const SRC = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
const SRI = "sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F";

let lib = null;
const load = () => lib || (lib = new Promise((ok, no) => {
  const t = document.createElement("script");
  t.src = SRC; t.integrity = SRI; t.crossOrigin = "anonymous";
  t.onload = () => ok(window.Tesseract);
  t.onerror = () => { lib = null; t.remove(); no(new Error("글자 인식 파일을 받지 못했습니다. 인터넷 연결을 확인해주세요.")); };
  document.head.appendChild(t);
}));

let maker = null;
const reader = () => maker || (maker = load().then(async (T) => {
  const w = await T.createWorker(["jpn", "kor", "eng"], 1);
  await w.setParameters({ tessedit_pageseg_mode: "6", preserve_interword_spaces: "1" });
  return w;
}).catch((e) => { maker = null; throw e; }));

/** 작은 글씨는 키우고, 어두운 바탕은 뒤집고, 둘레에 여백을 둡니다 */
async function tidy(file) {
  const im = await createImageBitmap(file);
  const s = im.height < 90 ? Math.min(4, 90 / im.height) : Math.max(.2, Math.min(im.width < 700 ? 3 : 2, 2400 / im.width));
  const w = Math.max(1, Math.round(im.width * s)), h = Math.max(1, Math.round(im.height * s)), P = 20;
  const c = document.createElement("canvas"); c.width = w + P * 2; c.height = h + P * 2;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.imageSmoothingQuality = "high";
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(im, P, P, w, h);
  const d = g.getImageData(P, P, w, h), a = d.data, hist = new Uint32Array(256);
  for (let i = 0; i < a.length; i += 4) {
    const v = Math.round(a[i] * .3 + a[i + 1] * .59 + a[i + 2] * .11);
    a[i] = a[i + 1] = a[i + 2] = v; hist[v]++;
  }
  let n = 0, mid = 0; while (mid < 255 && (n += hist[mid]) < w * h / 2) mid++;
  if (mid < 128) for (let i = 0; i < a.length; i += 4) a[i] = a[i + 1] = a[i + 2] = 255 - a[i];
  const edge = mid < 128 ? 255 - mid : mid;                       // 바탕색으로 여백을 채웁니다
  g.fillStyle = `rgb(${edge},${edge},${edge})`; g.fillRect(0, 0, c.width, c.height);
  g.putImageData(d, P, P);
  return c;
}

/** 글자 화면인가 — 한 가지 바탕색이 넓게 깔려 있으면 글자 화면, 아니면 풍경·음식 사진으로 봅니다 */
async function looksText(file) {
  const im = await createImageBitmap(file), c = document.createElement("canvas");
  c.width = Math.min(200, im.width); c.height = Math.max(1, Math.min(400, Math.round(im.height * c.width / im.width)));
  const g = c.getContext("2d"); g.imageSmoothingEnabled = false; g.drawImage(im, 0, 0, c.width, c.height);
  const a = g.getImageData(0, 0, c.width, c.height).data, n = new Map();
  for (let i = 0; i < a.length; i += 4) { const k = (a[i] >> 3) << 10 | (a[i + 1] >> 3) << 5 | a[i + 2] >> 3; n.set(k, (n.get(k) || 0) + 1); }
  return Math.max(...n.values()) / (a.length / 4) > .3;
}

/* ── 읽은 줄에서 이름 · 주소 · 정보를 골라냅니다 ── */
const PREF = "東京都|北海道|京都府|大阪府|[一-龥]{2,3}県";
const SIDO = "서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충청|충북|충남|전라|전북|전남|경상|경북|경남|제주";
/* 영문 주소 — 나라 이름으로 끝나거나, 번지와 길 이름이 있거나, 국내 주소의 영문 표기(…-ro, …-gu) */
const LAND = "Japan|Korea|China|Taiwan|Hong Kong|Singapore|Thailand|Vietnam|Malaysia|Indonesia|Philippines|India|Australia|New Zealand|Canada|United States|USA|United Kingdom|UK|Ireland|France|Germany|Italy|Spain|Portugal|Netherlands|Belgium|Switzerland|Austria|Denmark|Sweden|Norway|Finland|Poland|Czechia|Hungary|Greece|Türkiye|Turkey|United Arab Emirates|Mexico|Brazil";
const EN = `^(?=.*\\d).*,\\s*(?:(?:South|Republic of)\\s)?(?:${LAND})\\.?$|\\d+[\\w-]*,?\\s(?:[\\wÀ-ž.'-]+\\s){1,4}(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Boulevard|Dr|Drive|Ln|Lane|Square|Sq|Plaza|Way)\\b.*,|^(?=.*\\d).*[A-Za-z\\d]-(?:daero|ro|gil|gu|si)\\b.*,`;
const ADDR = new RegExp(`${EN}|(?:일본\\s*|日本\\s*)?(?<![\\d-])[〒T7]\\s?\\d{3}-\\d{4}(?![\\d-])|${PREF}|(?:${SIDO})[가-힣]*\\s+[가-힣]+(?:시|군|구|읍|면|동|로|길)|[가-힣]{2,}(?:시|군|구)\\s+[가-힣\\d]+(?:로|길|동|읍|면|리)|^[가-힣\\d]+(?:로|길)\\s?\\d+|[\\d-]+\\s*(?:Chome|[A-Z][a-z]+,).*(?:City|Tokyo|Osaka|Kyoto|Japan)|^[一-龥]{1,4}[市区].{0,20}\\d`);
const LBL = { name: /^(?:店舗名|店名|名称|상호명?|매장명|가게\s?이름|업체명)/, addr: /^(?:住\s*所|所在地|도로명\s?주소|지번\s?주소|주\s*소|Address)/i,
  kind: /^(?:ジャンル|業種|업종|카테고리|분류)/, open: /^(?:営業時間|영업\s?시간|Hours)/i };
const MENU = /^(?:경로|저장|주변|공유|홈|소식|메뉴|리뷰|사진|길찾기|개요|정보|예약|출발|도착|전화|거리뷰|ルート|保存|付近|共有|概要|メニュー|クチコミ|写真|予約|店舗基本情報|基本情報|Directions|Save|Nearby|Share|Overview|Menu|Reviews|Photos|About)(?:\s|$)/i;
const TEL = /\+8[12]\s?\d{1,4}-\d{2,4}-\d{4}|(?<![\d-])0\d{1,3}-\d{2,4}-\d{4}/;
const OPEN = /영업|営業|라스트\s?오더|ラストオーダー|정기\s?휴무|定休日|\d{1,2}:\d{2}|\b(?:Open|Closed|Closes)\b/i;
const RATE = /^\D{0,3}[1-5]\.\d(?:\D|$)|\([\d,]+\)|방문자\s?리뷰|블로그\s?리뷰|별점/;
const URLS = /(?:https?:|www\.)|[\w-]+\.(?:com|net|org|jp|kr)\b/i;
const PRICE = /[¥￥\\₩]\s?[\d,]{3,}(?:\s*[~〜～-]\s*[¥￥\\₩]?\s?[\d,]{3,})?/;
const mid = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1] || 0;
const sq = (t) => t.replace(/\s+/g, " ").trim();
const junk = (t) => sq(t.replace(/^[^\p{L}\p{N}〒+(「『【]+/u, "").replace(/[|\s、。.,_]+$/, ""));

function parse(data) {
  const rows = (data.lines || []).map((l) => {
    const ws = (l.words || []).filter((w) => w.text.trim()), hs = ws.map((w) => w.bbox.y1 - w.bbox.y0);
    return { t: sq(l.text), sure: l.confidence, ws, h: mid(hs), y0: l.bbox.y0, y1: l.bbox.y1 };
  }).filter((r) => r.t && r.sure >= 20);
  const out = { name: "", addr: "", note: "", lines: rows.length, text: rows.map((r) => r.t).join(" ") };
  if (!rows.length) return out;
  const H = mid(rows.map((r) => r.h));
  const path = (t) => (t.match(/[>＞›»]/g) || []).length > 1;              // 「TOP > 東京都 > 中央区」 같은 길잡이 줄
  const isOther = (t) => path(t) || MENU.test(t) || TEL.test(t) || OPEN.test(t) || RATE.test(t) || URLS.test(t) || Object.values(LBL).some((q) => q.test(t));
  /* 「店名  ○○」 처럼 이름표가 붙은 값 (표) */
  const val = (q) => {
    const i = rows.findIndex((r) => q.test(r.t));
    if (i < 0) return "";
    const v = sq(rows[i].t.replace(q, "").replace(/^\s*[:：]/, ""));
    return v || (rows[i + 1] && !isOther(rows[i + 1].t) ? rows[i + 1].t : "");
  };

  // ── 주소 : 주소처럼 생긴 첫 줄 + 바로 밑에 붙어 이어지는 줄
  let at = rows.findIndex((r) => LBL.addr.test(r.t));
  if (at < 0 || !/\d/.test(rows[at].t + ((rows[at + 1] || {}).t || ""))) at = rows.findIndex((r) => ADDR.test(r.t) && !path(r.t) && !/리뷰|출구|영업|営業/.test(r.t) && !TEL.test(r.t));
  if (at >= 0) {
    let a = sq(rows[at].t.replace(LBL.addr, "").replace(/^\s*[:：]/, ""));
    const m = a.match(ADDR);
    if (m && m.index > 0 && m.index < 8) a = a.slice(m.index);               // 앞에 붙은 아이콘 부스러기
    for (let i = at + 1; i < rows.length && i <= at + 2; i++) {
      const r = rows[i], gap = r.y0 - rows[i - 1].y1;
      if (isOther(r.t) || (a && gap > H * (/^\D{0,6}\d{3}-?\d{4}$/.test(a) ? 1.6 : .55)) || r.sure < 50) break;
      a += " " + r.t;
    }
    out.addr = junk(a).replace(/^(일본|日本)?\s*[T7〒]\s?(?=\d{3}-\d{4}(?!\d))/, (x, j) => (j ? j + " " : "") + "〒")
      .replace(/([一-龥]) (?=\d+(?:丁目|-\d))/g, "$1").replace(/^서물/, "서울").replace(/\bll(?=[a-z])/g, "Il")
      .replace(/([都道府県市区町村].*\d)\.(?=\d)/g, "$1-")
      .replace(/\s*(?:지도\s?보기|지도|복사|地図を見る|大きな地図|地図)$/, "").slice(0, 160);
  }

  // ── 이름 : 이름표가 있으면 그 값, 없으면 주소 위쪽에서 가장 큰 글씨
  out.name = junk(val(LBL.name));
  let top = -1;
  if (!out.name) {
    const up = rows.slice(0, at >= 0 ? at : rows.length).map((r, i) => ({ r, i }))
      .filter(({ r }) => r.sure >= 50 && !isOther(r.t) && /[\p{L}]{2,}/u.test(r.t));
    up.sort((x, y) => (Math.abs(y.r.h - x.r.h) > H * .12 ? y.r.h - x.r.h : x.i - y.i));
    if (up[0] && (at >= 0 || rows.length > 2)) {
      top = up[0].i;
      const ws = up[0].r.ws.slice(), big = Math.max(...ws.filter((w) => w.confidence >= 60).map((w) => w.bbox.y1 - w.bbox.y0), 1);
      while (ws.length > 1) {                                      // 끝에 붙은 작은 글씨(업종)나 부스러기는 뗍니다
        const w = ws[ws.length - 1];
        const t = w.text.trim(), cjk = /^[가-힣一-龥々ぁ-んァ-ヶー()（）&\d]+$/.test(t) && /[가-힣一-龥ぁ-んァ-ヶ]/.test(t);
        if (w.confidence >= (cjk ? 25 : 75) && !/[ㄱ-ㅎㅏ-ㅣ=”“|]/.test(t) && w.bbox.y1 - w.bbox.y0 >= big * .6) break;
        ws.pop();
      }
      /* 낱말 사이 띄어쓰기는 원래 줄을 따릅니다 */
      let n = up[0].r.t, cut = up[0].r.ws.slice(ws.length).map((w) => w.text.trim());
      while (cut.length) { const c = cut.pop(); if (n.endsWith(c)) n = n.slice(0, -c.length).trim(); }
      const rest = up[0].r.t.slice(n.length).trim();
      if (/[一-龥ぁ-んァ-ヶー]$/.test(n) && /^店/.test(rest)) n += "店";          // 떼어낸 끝말이 상호의 「店」 이면 되돌립니다
      out.name = junk(n);
    }
  }
  out.name = junk(out.name.replace(/\s*[(（][^)）]*$/, "").replace(/\s*(?:[”“=|]|[ㄱ-ㅎㅏ-ㅣ]).*$/, "") || "").slice(0, 60);

  // ── 정보 : 종류 · 가격 · 영업시간 · 전화
  let kind = junk(val(LBL.kind));
  const rt = rows.findIndex((r, i) => i > top && RATE.test(r.t));
  if (!kind && rt >= 0) {
    const c = rows.slice(rt + 1, rt + 3).find((r) => !isOther(r.t) && !ADDR.test(r.t) && r.t.length <= 24 && r.sure >= 60);
    if (c && !/\d{3,}/.test(c.t)) kind = junk(c.t.split(/[·・ㆍ]/)[0]);
  }
  const price = (rows.map((r) => r.t.match(PRICE)).find(Boolean) || [""])[0].replace(/^\\/, "¥").replace(/([~〜～-])\s*\\/, "$1¥");
  let open = val(LBL.open) || (rows.find((r, i) => i !== at && OPEN.test(r.t) && !LBL.open.test(r.t) && !TEL.test(r.t)) || {}).t || "";
  const s0 = open.search(/영업|営業|라스트|ラスト|매일|정기|定休|오전|오후|\d{1,2}:\d{2}|[월화수목금토일月火水木金土日](?=[\s~〜・,(])|Open|Close/i);
  open = junk((s0 > 0 ? open.slice(s0) : open).replace(/^(?:영업\s*중|営業中|영업\s*종료|営業時間外|Open)\s*[·・ㆍ.\-]\s*/i, ""));
  const tel = (rows.map((r) => r.t.match(TEL)).find(Boolean) || [""])[0].replace(/^(\+8[12])\s?/, "$1 ");
  out.note = [kind, price, open, tel].filter(Boolean).join(" · ").slice(0, 200);
  /* 사진 속 무늬를 글자로 잘못 읽은 것은 버립니다 */
  if (!out.addr && !out.note && top >= 0 && (rows[top].sure < 80 || out.name.length < 3)) out.name = "";
  return out;
}

export async function readCard(file) {
  const { data } = await (await reader()).recognize(await tidy(file));
  const r = parse(data);
  /* 한두 줄짜리 이미지면 주소만 잘라 오신 것 — 못 알아봐도 읽은 그대로 주소로 봅니다 */
  if (!r.name && !r.note && !r.addr && r.lines <= 2 && (data.confidence || 0) >= 60) r.addr = junk(r.text).slice(0, 160);
  return r;
}

/** 사진으로 넣은 그림에 글자가 많으면 읽어 옵니다 — 풍경·음식 사진이면 null */
export async function readPhoto(file) {
  if (!(await looksText(file).catch(() => false))) return null;
  const r = await readCard(file);
  /* 주소는 언어를 나눠 한 번 더 꼼꼼히 읽습니다 — 줄이 바뀌며 잘린 주소도 바로잡습니다 */
  try {
    const { addressesInPhoto } = await import("./photo-addr.js?v=1");
    const list = await addressesInPhoto(file);
    if (list.length) { r.addr = list[0].slice(0, 160); r.addrs = list; }
  } catch (e) { console.warn("주소를 다시 읽지 못해 처음 읽은 것을 씁니다", e); }
  return r;
}

const imageOf = (dt) => {
  const it = [...((dt && dt.items) || [])].find((x) => x.kind === "file" && /^image\//.test(x.type));
  return it ? it.getAsFile() : null;
};

/**
 * 이름 · 주소 · 특징 칸과 「가게 정보 캡처」 단추에 붙여넣기를 답니다.
 * say(글) 는 안내 적기, photo(파일) 은 글자가 없는 그림일 때 사진으로 넘기기(없으면 안 함)
 */
export function wireCard({ name, addr, note, btn, say, photo }) {
  let busy = false;
  const all = [name, addr, note], now = () => all.map((x) => x.value).join("\u0001");
  const go = async (file, from) => {
    if (busy) return;
    busy = true; btn.disabled = true;
    const was = now();
    if (photo && from && from !== addr && !(await looksText(file).catch(() => true))) {
      photo(file, true); say("장소 사진으로 넣었습니다."); busy = false; btn.disabled = false;
      return;
    }
    say("이미지에서 글자를 읽는 중… (처음 한 번은 10초 넘게 걸릴 수 있습니다)");
    try {
      const r = await readCard(file);
      if (now() !== was) { say("읽는 사이 내용이 바뀌어 넣지 않았습니다. 다시 붙여넣어 주세요."); return; }
      const put = [];
      /* 단추로 넣으면 모두 새로 채우고, 칸에 바로 붙여넣으면 그 칸과 빈칸만 채웁니다 */
      for (const [box, v, label] of [[name, r.name, "이름"], [addr, r.addr, "주소"], [note, r.note, "특징"]]) {
        if (!v || (from && box !== from && box.value.trim())) continue;
        box.value = v; put.push(label);
        if (box === addr) addr.dispatchEvent(new Event("input", { bubbles: true }));
      }
      if (put.length) say(`이미지를 읽어 채웠습니다 (${put.join(" · ")}). 이름과 번지 숫자가 맞는지 확인해주세요.`);
      else if (photo && from && from !== addr) { photo(file, true); say("글자가 없는 그림이라 장소 사진으로 넣었습니다."); }
      else say("이미지에서 가게 정보를 읽지 못했습니다. 이름과 주소가 보이는 부분만 크게 잘라 다시 붙여넣어 주세요.");
    } catch (e) {
      say("이미지를 읽지 못했습니다: " + ((e && e.message) || e));
    } finally { busy = false; btn.disabled = false; }
  };
  const wire = (el, from) => {
    el.addEventListener("paste", (e) => {
      const f = imageOf(e.clipboardData);
      if (!f) return;
      e.stopPropagation();                                          // 장소 사진으로 바로 들어가지 않게
      if (from && (e.clipboardData.getData("text/plain") || "").trim()) return;   // 글자도 함께 복사됐으면 글자를 그대로
      e.preventDefault();
      go(f, from);
    });
    el.addEventListener("dragover", (e) => { if ([...e.dataTransfer.types].includes("Files")) e.preventDefault(); });
    el.addEventListener("drop", (e) => {
      const f = imageOf(e.dataTransfer);
      if (f) { e.preventDefault(); e.stopPropagation(); go(f, from); }
    });
  };
  all.forEach((x) => wire(x, x));
  wire(btn, null);
  btn.addEventListener("click", async () => {
    btn.focus();
    try {
      for (const it of await navigator.clipboard.read()) {
        const k = it.types.find((t) => t.startsWith("image/"));
        if (k) { go(await it.getType(k), null); return; }
      }
      say("복사해 둔 이미지가 없습니다. 가게 정보 화면을 캡처(윈도우키+Shift+S)한 뒤 이 단추를 다시 눌러주세요.");
    } catch (e) {
      say("가게 정보를 캡처해 두셨으면 지금 Ctrl+V 를 눌러주세요.");
    }
  });
}
