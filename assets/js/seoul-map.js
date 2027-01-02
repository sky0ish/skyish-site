// ─── MAP — 서울 지도 ─────────────────────────────────────────
// u-tokyo.kr 의 도쿄 지도를 서울판으로 옮긴 것입니다.
// 화면은 map.html, 장소 자료는 Supabase 의 map_places 표에 쌓입니다.
//
// 지도는 세 갈래로 나뉩니다 — 핫플 · 도시건축 · 부동산.
// 주소 뒤에 ?g=hot / ?g=urban / ?g=estate 를 붙여 갈래를 고릅니다.
// 화면 구성은 셋이 같고, 올린 장소만 갈래별로 따로 쌓입니다.
import { sb, currentUser, myProfile } from "../../auth/auth.js";
import { shrinkImage, extOf, CACHE_SEC } from "./imgshrink.js?v=202610280800";

export const GROUPS = {
  hot:    { name: "핫플",     en: "Hot Places",     first: "hot",
            lead: "요즘 사람들이 모이는 곳 — 맛집 · 카페 · 거리 · 새로 생긴 공간을 모았습니다." },
  urban:  { name: "도시건축", en: "Urban & Architecture", first: "arch",
            lead: "눈여겨본 건축물과 도시공간 — 설계와 배치, 주변과의 관계를 기록합니다." },
  estate: { name: "부동산",   en: "Real Estate",    first: "apt",
            lead: "아파트 · 주거단지 · 개발지 — 위치와 여건을 지도 위에 정리합니다." },
  trip:   { name: "여행",     en: "Travel",         first: "hot",
            lead: "다녀온 곳과 다시 가고 싶은 곳 — 출장과 여행에서 만난 장소들입니다." },
  food:   { name: "맛집",     en: "Good Food",      first: "food",
            lead: "다시 갈 만한 곳만 남깁니다 — 밥집 · 카페 · 술집." },
  /* 종합 — 여러 갈래를 한 지도에 얹어 봅니다.
     grps 가 있는 갈래는 그 목록을 한꺼번에 읽고, 갈래마다 켜고 끌 수 있습니다. */
  all:    { name: "종합",     en: "All",            first: "hot",
            grps: ["hot", "food", "estate", "trip"],
            lead: "핫플 · 맛집 · 부동산 · 여행을 한 지도에서 함께 봅니다." },
  etc:    { name: "기타",     en: "Etc",            first: "hot",
            lead: "어느 갈래에도 넣기 어려운 곳들을 모아둡니다." },
};

/** 종합 화면에서 갈래마다 쓰는 빛깔 */
export const GRP_COLOR = {
  hot: "#e6398b", food: "#e8590c", estate: "#2a5fa8",
  trip: "#4f9d92", urban: "#8a6bb0", etc: "#7d7768",
};

/** 첫 화면이 담을 자리 — 서울 중구에서 양재까지.
    여기서부터 전국 어디로든 옮겨 보실 수 있습니다. */
export const HOME_BOUNDS = [[37.4620, 126.9080], [37.5950, 127.1050]];
export const GROUP_KEYS = Object.keys(GROUPS);

/** 지금 보고 있는 갈래 (주소에 없거나 모르는 값이면 핫플) */
export function currentGroup() {
  const g = new URLSearchParams(location.search).get("g");
  return GROUPS[g] ? g : "hot";
}

/** 배너 제목·안내글·탭 제목을 지금 갈래에 맞춥니다 */
function applyGroupChrome(key) {
  const g = GROUPS[key];
  const en   = document.querySelector(".banner .en");
  const h1   = document.querySelector(".banner h1");
  const lead = document.getElementById("mapLead");
  if (en)   en.textContent   = g.en;
  if (h1)   h1.textContent   = "서울 " + g.name;
  if (lead) lead.textContent = g.lead;
  document.title = `MAP · ${g.name} — Jee-Hyun NAM`;
  document.body.dataset.mapGroup = key;

  /* 갈래 사이를 오갈 수 있게 지도 위에 작은 단추줄을 둡니다 */
  const row = document.getElementById("mapGroups");
  if (row) {
    row.innerHTML = GROUP_KEYS.map(k =>
      `<a href="map.html?g=${k}"${k === key ? ' class="on" aria-current="page"' : ""}>${GROUPS[k].name}</a>`
    ).join("");
  }
}

/* 분류 — 세 번째 값이 있으면 그 분류의 아래 갈래입니다.
   맛집과 카페는 같은 위계입니다 — 맛집 아래 한식·일식·중식·기타,
   카페 아래 디저트가게·전통찻집·이색카페. */
export const CATS = [
  ["food",  "맛집"],
  ["kfood", "한식",   "food"],
  ["jfood", "일식",   "food"],
  ["cfood", "중식",   "food"],
  ["efood", "기타",   "food"],
  ["cafe",  "카페"],
  ["dessert", "디저트가게", "cafe"],
  ["tea",     "전통찻집",   "cafe"],
  ["ucafe",   "이색카페",   "cafe"],
  ["apt",     "APT"],
  ["myhome",  "My Home",    "apt"],
  ["remodel", "Remodeling", "apt"],
  ["intr",    "Interior",   "apt"],
  ["arch",  "건축물"],
  ["farch", "유명건축",   "arch"],
  ["udev",  "도시개발",   "arch"],
  ["urgn",  "도시재생",   "arch"],
  ["tod",   "역세권개발", "arch"],
  ["harch", "역사건축",   "arch"],
  ["hot",   "핫플"],
  /* 핫플 아래 — 서울 맛집지도(KMZ)와 같은 결의 여덟 갈래.
     맛집(food) 그룹의 한식(kfood)과는 다른 축이라 h 를 앞에 붙입니다. */
  ["hkor",  "한식",     "hot"],
  ["hwest", "양식",     "hot"],
  ["hasia", "태국&기타", "hot"],
  ["hchn",  "중식",     "hot"],
  ["hjpn",  "일식",     "hot"],
  ["hcafe", "까페",     "hot"],
  ["hbar",  "BAR",     "hot"],
  ["hshop", "쇼핑",     "hot"],
];
/** 그 분류의 아래 갈래들 */
export const kidsOf = (k) => CATS.filter(([, , p]) => p === k).map(([c]) => c);
export const CAT_NAME = Object.fromEntries(CATS);

/* ── 직접 만든 레이어 ────────────────────────────────────────
   「레이어 선택」 아래 칸에 제목을 적어 더한 레이어입니다.
   따로 표를 두지 않고, 장소의 org 칸에 「L:제목」 으로 적어 둡니다.
   category 에는 그 게시판의 기본 분류가 그대로 남아 있어,
   레이어를 지워도 장소는 사라지지 않고 원래 분류로 돌아갑니다.
   장소가 아직 없는 빈 레이어는 만든 브라우저에만 적어 둡니다. */
export const CUSTOM = {};                    // 열쇠 → { name, grp, color }
const EMBED_VER = "202701021400";            // embed-maps.json 을 새로 구우면 함께 올립니다
const LY_MARK = "L:";
/* 맛집지도(심긴 지도)의 장소는 파일에 박혀 있어 그대로는 못 옮깁니다.
   옮기는 순간 map_places 에 한 줄로 옮겨 적고, 원본은 감춥니다.
     org     「E:층열쇠」 = 맛집지도 층에 든 장소
     post_id  어느 원본에서 왔는지 (원본의 이름표) — 그 줄을 지우면 원본이 되살아납니다 */
/* 레이어 자체를 적어 두는 표식 줄 (장소가 아니라 지도·목록에는 안 나옵니다)
     org 「N:제목」  더한 레이어 — 장소가 없어도 모두에게 보이게
     org 「X:열쇠」  관리자가 지운 레이어 — 줄을 없애면 되살아납니다
     org 「O:목록」  관리자가 끌어서 정한 레이어 차례 · 위아래 관계 · 바꾼 이름 (게시판마다 한 줄)
     org 「M:[[합친 것들],받은 것]」  합친 레이어 — 장소는 그대로 두고 한데 모아 보여만 줍니다. 줄을 없애면 도로 나뉩니다 */
const NEW_MARK = "N:", HID_MARK = "X:", LAY_MARK = "O:", MRG_MARK = "M:", NONE = "_none";
const isSign = (p) => /^[NXOM]:/.test(p.org || "");
const EM_MARK = "E:";
const embedId = (L2, n) => {
  const p = L2.places[n], base = [L2.key, p.n, p.lat, p.lng].join("|");
  const hex = ["a", "b", "c", "d"].map((x) => lyHash(x + base + x).toString(16).padStart(8, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
};
const LS_LAYERS = "skyish-map-layers";
const LY_COLORS = ["#00897b", "#c2185b", "#5e35b1", "#f4511e", "#3949ab", "#7cb342",
                   "#d81b60", "#00acc1", "#6d4c41", "#fb8c00", "#8e24aa", "#546e7a"];
const lyHash = (t) => { let h = 5381; for (const c of t) h = (h * 33 + c.codePointAt(0)) >>> 0; return h; };
const lyKey = (grp, name) => "u" + lyHash(grp + "|" + name).toString(36);
const lsRead = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
const lsWrite = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

/* ── 카카오 장소 검색 ────────────────────────────────────────
   상호를 적으면 네이버지도처럼 도로명 주소까지 나오게 합니다.
   열쇠는 assets/js/map-key.js 에 있고, 비어 있거나 막히면 null 을 돌려
   예전처럼 OpenStreetMap 으로 찾습니다. 처음 찾을 때 한 번만 불러옵니다. */
let kakaoWait = null;
function kakaoReady() {
  return kakaoWait || (kakaoWait = (async () => {
    try {
      const { KAKAO_JS_KEY: key } = await import("./map-key.js?v=" + Math.floor(Date.now() / 6e5));
      if (!key) return null;
      await new Promise((ok, no) => {
        const t = document.createElement("script");
        t.src = "https://dapi.kakao.com/v2/maps/sdk.js?autoload=false&libraries=services&appkey=" + encodeURIComponent(key.trim());
        t.onload = ok; t.onerror = no;
        setTimeout(no, 8000);
        document.head.appendChild(t);
      });
      await new Promise((ok, no) => { window.kakao.maps.load(ok); setTimeout(no, 8000); });
      return window.kakao.maps.services;
    } catch (e) {
      console.warn("카카오 장소 검색을 열지 못했습니다 — 키와 등록 도메인(https://skyish.kr)을 확인해주세요.", e);
      return null;
    }
  })());
}
/** 카카오에 물어봅니다 — 못 찾거나 답이 없으면 빈 목록 */
async function kakaoAsk(run) {
  const S = await kakaoReady();
  if (!S) return [];
  return new Promise((ok) => {
    setTimeout(() => ok([]), 6000);
    try { run(S, (data, status) => ok(status === S.Status.OK ? data : [])); } catch (e) { ok([]); }
  });
}
/** 상호 · 장소 이름으로 */
async function kakaoPlaces(q) {
  const list = await kakaoAsk((S, cb) => new S.Places().keywordSearch(q, cb, { size: 10 }));
  return list.map((d) => ({
    lat: d.y, lon: d.x, name: d.place_name,
    display_name: d.road_address_name || d.address_name,
    _kakao: true, _kind: String(d.category_name || "").split(">").pop().trim(), _tel: d.phone || "",
  })).filter((x) => x.display_name);
}
/** 주소로 */
async function kakaoAddr(q) {
  const list = await kakaoAsk((S, cb) => new S.Geocoder().addressSearch(q, cb));
  return list.map((d) => ({
    lat: d.y, lon: d.x, name: (d.road_address && d.road_address.building_name) || d.address_name,
    display_name: (d.road_address && d.road_address.address_name) || d.address_name,
    _kakao: true, _kind: "", _tel: "",
  }));
}

/** 철도역 자료 — 서울과 그 언저리 440곳 (OpenStreetMap 에서 받아 정리) */
const RAIL_URL = "assets/data/seoul-rail.json";

/** 분류별 지도 표시 모양과 안내 문구 */
export const CAT_INFO = {
  food: { shape: "star", mark: "빨간 별",
    desc: "다시 찾고 싶은 <b>서울의 맛집</b>입니다. 표시를 누르면 주소와 그곳의 특징, 얽힌 기억이 열립니다." },
  kfood: { shape: "star", mark: "빨간 별",
    desc: "<b>한식</b> — 밥집·고깃집·국숫집처럼 다시 갈 만한 곳입니다." },
  jfood: { shape: "star", mark: "초록 별",
    desc: "<b>일식</b> — 초밥·라멘·이자카야 같은 곳입니다." },
  cfood: { shape: "star", mark: "주황 별",
    desc: "<b>중식</b> — 중국집과 중화요리 집입니다." },
  efood: { shape: "star", mark: "보라 별",
    desc: "<b>그 밖의 맛집</b> — 양식·아시아·분식처럼 위에 없는 곳입니다." },
  cafe: { shape: "star", mark: "노란 별",
    desc: "일하기 좋은 곳, 이야기 나누기 좋은 곳 — <b>카페</b>를 모았습니다." },
  dessert: { shape: "star", mark: "살구빛 별",
    desc: "<b>디저트가게</b> — 케이크·빵·달콤한 것이 맛있는 집입니다." },
  tea: { shape: "star", mark: "녹빛 별",
    desc: "<b>전통찻집</b> — 차 한 잔이 좋은 조용한 집입니다." },
  ucafe: { shape: "star", mark: "자줏빛 별",
    desc: "<b>이색카페</b> — 공간·주제가 남다른 곳입니다." },
  apt:  { shape: "dot",  mark: "파란 동그라미",
    desc: "눈여겨본 <b>아파트·주거단지</b>입니다. 배치와 외관, 주변 환경을 함께 적어두면 좋습니다." },
  myhome:  { shape: "dot", mark: "하늘색 동그라미",
    desc: "<b>살았거나 살고 싶은 집</b> — 직접 살아 본 곳, 눈여겨보는 곳입니다." },
  remodel: { shape: "dot", mark: "청보라 동그라미",
    desc: "<b>리모델링</b> — 고쳐 쓴 집·건물. 전후와 손댄 곳을 적어 둡니다." },
  intr:    { shape: "dot", mark: "분홍 동그라미",
    desc: "<b>인테리어</b> — 마감·가구·조명처럼 안쪽을 눈여겨본 곳입니다." },
  arch: { shape: "dot",  mark: "주황 동그라미",
    desc: "<b>가 볼 만한 건축물</b>입니다. 설계자와 특징을 함께 적어주시면 좋습니다." },
  farch: { shape: "dot", mark: "짙은 주황 동그라미",
    desc: "<b>이름난 건축물</b> — 설계자와 지어진 해, 눈여겨본 대목을 적어 둡니다." },
  udev:  { shape: "dot", mark: "남색 동그라미",
    desc: "<b>도시개발</b> — 택지·신도시·복합개발처럼 새로 짓는 곳입니다." },
  urgn:  { shape: "dot", mark: "초록 동그라미",
    desc: "<b>도시재생</b> — 있던 것을 고쳐 쓰는 곳입니다." },
  tod:   { shape: "dot", mark: "청록 동그라미",
    desc: "<b>역세권개발</b> — 역을 낀 복합개발·고밀개발입니다." },
  harch: { shape: "dot", mark: "고동색 동그라미",
    desc: "<b>역사건축</b> — 근대건축·문화재처럼 오래된 것입니다." },
  /* 빛깔은 맛집지도(KMZ) 레이어와 같게, 모양은 「별」 —
     같은 검은 한식이라도 별이면 내가 올린 것임을 한눈에 압니다. */
  hkor:  { shape: "star", mark: "밤빛 별",  desc: "<b>한식</b> 핫플 — 내가 올린 곳입니다." },
  hwest: { shape: "star", mark: "물빛 별",  desc: "<b>양식</b> 핫플 — 내가 올린 곳입니다." },
  hasia: { shape: "star", mark: "붉은 별",  desc: "<b>태국·아시아·그 밖</b> 핫플 — 내가 올린 곳입니다." },
  hchn:  { shape: "star", mark: "주황 별",  desc: "<b>중식</b> 핫플 — 내가 올린 곳입니다." },
  hjpn:  { shape: "star", mark: "초록 별",  desc: "<b>일식</b> 핫플 — 내가 올린 곳입니다." },
  hcafe: { shape: "star", mark: "노란 별",  desc: "<b>까페</b> 핫플 — 내가 올린 곳입니다." },
  hbar:  { shape: "star", mark: "쪽빛 별",  desc: "<b>BAR</b> 핫플 — 내가 올린 곳입니다." },
  hshop: { shape: "star", mark: "보라 별",  desc: "<b>쇼핑</b> 핫플 — 내가 올린 곳입니다." },
  hot:  { shape: "dot",  mark: "핫핑크 동그라미",
    desc: "요즘 사람들이 모이는 <b>핫플레이스</b> — 거리, 상권, 새로 생긴 공간을 기록합니다." },
};

/** 바탕지도 — 열쇠(API key) 없이 쓸 수 있는 것들 */
export const BASEMAPS = [
  { k: "osm", n: "기본", sub: "OpenStreetMap",
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    att: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' },
  /* CARTO 는 2026년부터 열쇠 없이 쓰면 타일에 「API KEY REQUIRED」 를 찍어 보냅니다.
     막힌 것이 아니라 글자가 박혀 오는 것이라 더 나쁩니다 — Esri 로 갈아탔습니다.
     Esri 는 {s} 를 쓰지 않고 칸 순서가 {z}/{y}/{x} 입니다. */
  { k: "street", n: "부드러운 컬러", sub: "Esri Street", native: 18,
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
    sd: false, att: 'Tiles &copy; Esri' },
  { k: "positron", n: "밝은 회색", sub: "Esri Light Gray", native: 16,
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    sd: false, att: 'Tiles &copy; Esri' },
  { k: "dark", n: "어두운", sub: "Esri Dark Gray", native: 16,
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    sd: false, att: 'Tiles &copy; Esri' },
  { k: "topo", n: "지형", sub: "OpenTopoMap",
    url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", native: 17,
    att: '&copy; <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)' },
  { k: "sat", n: "위성사진", sub: "Esri World Imagery", native: 19,
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    sd: false, att: 'Tiles &copy; Esri' },
];

/** OpenStreetMap 이 알려주는 장소 종류를 우리말 한 마디로 */
const KIND = {
  cafe:"카페", coffee_shop:"카페", restaurant:"음식점", fast_food:"간이음식점", bar:"바",
  pub:"펍", bakery:"빵집", confectionery:"과자점", ice_cream:"아이스크림", food_court:"푸드코트",
  museum:"박물관", gallery:"미술관", artwork:"예술작품", theatre:"극장", cinema:"영화관",
  library:"도서관", university:"대학", college:"단과대", school:"학교", research_institute:"연구소",
  park:"공원", garden:"정원", viewpoint:"전망대", attraction:"명소", memorial:"기념물",
  monument:"기념비", castle:"성", ruins:"유적", temple:"절", shrine:"신사", place_of_worship:"사찰·교회",
  station:"역", subway:"지하철역", bus_stop:"버스정류장", hotel:"호텔", hostel:"게스트하우스",
  department_store:"백화점", supermarket:"마트", convenience:"편의점", books:"서점",
  clothes:"옷가게", bank:"은행", hospital:"병원", pharmacy:"약국", sports_centre:"체육관",
  stadium:"경기장", zoo:"동물원", aquarium:"수족관", bridge:"다리", tower:"타워",
  apartments:"아파트", house:"주택", commercial:"상업건물", public:"공공건물",
};
const CUISINE = {
  ramen:"라멘", sushi:"스시", japanese:"일식", korean:"한식", chinese:"중식", italian:"이탈리안",
  french:"프렌치", curry:"카레", udon:"우동", soba:"소바", yakiniku:"야키니쿠", izakaya:"이자카야",
  tonkatsu:"돈카츠", coffee_shop:"커피", burger:"버거", pizza:"피자", thai:"태국식", indian:"인도식",
};

/** 장소 종류를 한 단어로 (주소는 따로 있으니 동네 이름은 넣지 않는다) */
function kindOf(h) {
  const t = (h.type || "").toLowerCase();
  const c = (h.class || "").toLowerCase();
  if (KIND[t]) return KIND[t];
  if (KIND[c]) return KIND[c];
  const ex = h.extratags || {};
  for (const x of (ex.cuisine || "").split(";")) {
    const k = CUISINE[x.trim().toLowerCase()];
    if (k) return k;
  }
  return "";
}

/** 위키백과에서 「무엇을 하는 곳인지」 한 문장을 찾아온다 */
async function describeFromWiki(name) {
  if (!name) return "";
  const get = (host, path) => fetch(`https://${host}/api/rest_v1/page/summary/${encodeURIComponent(path)}`)
                                .then(r => r.ok ? r.json() : null).catch(() => null);
  const find = async (host) => {
    try {
      const sr = await fetch(`https://${host}/w/api.php?origin=*&format=json&action=query&list=search`
                           + `&srlimit=1&srsearch=${encodeURIComponent(name)}`)
                       .then(r => r.json());
      const hit = sr && sr.query && sr.query.search && sr.query.search[0];
      return hit ? hit.title : null;
    } catch (e) { return null; }
  };
  for (const host of ["ko.wikipedia.org", "en.wikipedia.org"]) {
    const title = await find(host);
    if (!title) continue;
    const sum = await get(host, title);
    const tx = sum && (sum.extract || "");
    if (!tx) continue;
    // 첫 문장만, 괄호 안 설명은 덜어낸다
    let one = tx.split(/(?<=[.。])\s/)[0] || tx;
    one = one.replace(/\([^)]*\)/g, "").replace(/（[^）]*）/g, "").replace(/\s{2,}/g, " ").trim();
    if (one.length > 90) one = one.slice(0, 88).trim() + "…";
    if (one.length >= 8) return one;
  }
  return "";
}

const esc = s => String(s == null ? "" : s)
  .replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const SHELL = `
  <div class="mapwrap">
    <div class="maprow">
      <div class="mapbox"><div id="cmap"></div></div>
      <aside class="mapside">
        <div class="layers" id="mlayers">
          <span class="lytitle lygrp" id="lyGrpTtl" hidden>갈래 선택</span>
          <span class="lyboxes" id="lyGrps" hidden></span>
          <span class="lytitle">레이어 선택<span class="lylegend"><i class="a"></i>상위 <i class="b"></i>하위 <i class="c"></i>그 아래</span></span>
          <span class="lyboxes" id="lyBoxes"></span>
          <form class="lyadd" id="lyAdd" hidden>
            <input type="text" id="lyAddName" maxlength="20" autocomplete="off"
                   placeholder="새 레이어 제목" aria-label="새 레이어 제목">
            <button type="submit" title="레이어 추가">＋ 추가</button>
          </form>
          <details class="lytrash" id="lyTrash" hidden></details>
          <button type="button" class="lyall" id="lyAll">전체 켜기 / 끄기</button>
          <label class="ly lyfav" id="lyFavBox" hidden><input type="checkbox" id="lyFav"><span class="lydot"><i style="background:#e8a33d"></i></span>My Favorite 만</label>
          <button type="button" class="lyall" id="lyFit">◎ 올린 곳 전체 보기</button>
          <button type="button" class="lyall lygpkg" id="lyGpkg" hidden>⤓ GPKG 로 받기</button>
          <span class="lytitle lybase">내 파일</span>
          <label class="lyall lyfile" id="lyFileBtn">＋ KML · KMZ · SHP 불러오기
            <input type="file" id="lyFile" accept=".kml,.kmz,.geojson,.json,.zip,.shp" multiple hidden></label>
          <span class="lyboxes" id="lyFiles"></span>
          <span class="lytitle lybase">맛집지도</span>
          <span class="lyboxes" id="lyFood"></span>
          <span class="lytitle lybase">바탕지도 선택</span>
          <select class="lysel" id="lyBase"></select>
        </div>
        <div class="plist" id="plist"></div>
      </aside>
    </div>
    <div class="maptip">
      <span>지도를 <b>끌어서 이동</b>, <b>마우스 휠 또는 + / −</b> 로 확대·축소.
        지도 위 <b>표시를 누르면</b> 그 장소 안내가 크게 열립니다.</span>
      <a class="down" id="mapDown" href="#addplace">▼ 아래에서 내가 아는 곳을 올려보세요</a>
    </div>
  </div>

  <div class="addplace" id="addplace">
    <div class="apttl" id="apTtl">＋ 이 분류에 장소 추가</div>
    <div class="apcats" id="apCats"></div>
    <div class="apfields aprow">
      <div class="apcell">
        <input type="text" id="apName" maxlength="60" autocomplete="off"
               placeholder="장소 이름 * (예: 익선동 골목 커피집) — 상호를 적으면 아래에 주소 후보가 뜹니다">
        <div class="apsug" id="apSug"></div>
      </div>
      <input type="text" id="apAddr" maxlength="160" placeholder="주소 * (예: 서울 종로구 사직로 161)">
      <button type="button" class="appin" id="apFind">🔎 주소로 찾기</button>
      <button type="button" class="appin" id="apPin">📍 지도에서 찍기</button>
    </div>
    <div class="apfields">
      <input type="text" id="apNote" maxlength="200"
             placeholder="이곳의 특징 — 주소를 고르면 자동으로 채워집니다 (고치셔도 됩니다)">
    </div>
    <div class="apfields">
      <textarea id="apMemo" maxlength="600" rows="1"
        placeholder="추천 이유와 얽힌 기억&#10;예시) 답사 갔다 들른 집 / 설계가 인상 깊었던 곳 / 자주 가던 자리 / 처음 서울 왔을 때 밥 먹은 집  (안 적으셔도 됩니다)"></textarea>
    </div>
    <div class="apfields">
      <label class="apdrop" id="apDrop">
        <b>사진</b>
        <span id="apImgMsg">여기에 <b>붙여넣기(Ctrl+V)</b> 하거나, 사진을 <b>끌어다 놓으세요</b>. 눌러서 고르셔도 됩니다.</span>
        <input type="file" id="apImg" accept="image/*" hidden>
        <img id="apPrev" alt="" style="display:none;">
      </label>
      <button class="apbtn" id="apGo">지도에 올리기</button>
      <button type="button" class="appin" id="apCancel" hidden>취소</button>
    </div>
    <div class="apmsg" id="apMsg">주소를 적으면 위치를 찾아 지도 위에 표시로 올려드립니다.</div>
  </div>

  <div class="movebar" id="moveBar">
    <b id="moveName"></b>
    <span>표시를 끌어서 옮긴 뒤 저장하세요.</span>
    <button type="button" class="mvok" id="moveOk">이 자리로 저장</button>
    <button type="button" class="mvno" id="moveNo">취소</button>
  </div>

  <div class="pmodal" id="pmodal">
    <div class="pbox">
      <button class="px" id="pClose">✕</button>
      <div class="pcatrow">
        <span class="pcat" id="pCat"></span>
        <select class="pcatsel" id="pCatSel" style="display:none;" title="분류 바꾸기"></select>
      </div>
      <h3 id="pName"></h3>
      <div class="paddr" id="pAddr"></div>
      <div class="pjp" id="pJp"></div>
      <img class="pimg" id="pImg" alt="" style="display:none;">
      <div class="pblock" id="pNoteBox" style="display:none;">
        <div class="plab">이곳의 특징</div>
        <div class="pnote" id="pNote"></div>
      </div>
      <div class="pblock" id="pMemoBox" style="display:none;">
        <div class="plab">추천사유 및 추억</div>
        <div class="pnote" id="pMemo"></div>
      </div>

      <!-- 내용 고치기 — 올린 본인과 운영자에게만 보입니다 -->
      <div class="pedit" id="pEdit" style="display:none;">
        <label class="plab" for="eName">이름</label>
        <input type="text" id="eName" maxlength="60">
        <label class="plab" for="eNote">이곳의 특징</label>
        <input type="text" id="eNote" maxlength="200" placeholder="어떤 곳인지 한 줄로">
        <label class="plab" for="eMemo">추천사유 및 추억</label>
        <textarea id="eMemo" maxlength="600" rows="3" placeholder="왜 좋았는지, 어떤 기억이 있는지"></textarea>
        <div class="peditfoot">
          <button class="pbtn" id="eCancel" type="button">그만두기</button>
          <button class="pbtn save" id="eSave" type="button">저장하기</button>
        </div>
        <div class="pemsg" id="eMsg"></div>
      </div>

      <ul class="mways" id="pWays"></ul>
      <div class="pfoot" id="pFoot">
        <a class="pbtn" id="pMap" href="#" target="_blank" rel="noopener">구글 지도에서 보기</a>
        <a class="pbtn line" id="pDir" href="#" target="_blank" rel="noopener">길찾기 →</a>
        <a class="pbtn line" id="pPost" href="#" style="display:none;">관련 글 보기</a>
        <button class="pbtn fav" id="pFav" style="display:none;">☆ My Favorite</button>
        <button class="pbtn edit" id="pEditBtn" style="display:none;">✎ 내용 고치기</button>
        <button class="pbtn move" id="pMove" style="display:none;">📍 위치 옮기기</button>
        <button class="pbtn del" id="pDel" style="display:none;">이 장소 지우기</button>
      </div>
      <div class="pwho" id="pWho"></div>
    </div>
  </div>`;

/**
 * MAP 화면을 그린다.
 * @param {string} mountId 지도를 넣을 칸의 id
 */
export async function initMap(mountId = "mapapp") {
  const mount = document.getElementById(mountId);
  if (!mount) return;
  mount.innerHTML = SHELL;

  const GRP = currentGroup();               // hot · urban · estate
  applyGroupChrome(GRP);

  // 주소에 분류가 없으면 그 갈래에 가장 어울리는 분류로 시작합니다
  let cur = new URLSearchParams(location.search).get("cat");
  if (!CAT_NAME[cur]) cur = GROUPS[GRP].first;

  const map = L.map("cmap", { scrollWheelZoom: true, zoomControl: true, minZoom: 5 })
               .setView([37.5665, 126.9780], 11);
  // ── 바탕지도 고르기 ──
  let baseLayer = null;
  function setBase(k) {
    const b = BASEMAPS.find(x => x.k === k) || BASEMAPS[0];
    if (baseLayer) map.removeLayer(baseLayer);
    /* 바탕마다 타일이 실제로 있는 확대 한계(native)가 다릅니다.
       밝은 회색(Esri Light Gray)은 16까지뿐이라, 그 너머로 확대하면
       Esri 가 「Map data not yet available」 판을 보냅니다 — 열쇠 문제가 아닙니다.
       maxNativeZoom 을 정해 주면 한계 너머에서는 있는 타일을 늘려 보여 줍니다. */
    baseLayer = L.tileLayer(b.url, {
      maxZoom: 19,
      maxNativeZoom: b.native || b.maxZoom || 19,
      subdomains: b.sd === false ? [] : ["a", "b", "c"],
      attribution: b.att,
    }).addTo(map);
    baseLayer.bringToBack();
    try { localStorage.setItem("skyish-basemap", b.k); } catch (e) {}
  }
  const baseSel = document.getElementById("lyBase");
  baseSel.innerHTML = BASEMAPS.map(b => `<option value="${b.k}">${b.n}</option>`).join("");
  let saved = "osm";
  try { saved = localStorage.getItem("skyish-basemap") || "osm"; } catch (e) {}
  if (saved === "voyager") saved = "street";   // CARTO 시절 이름을 이어 받습니다
  baseSel.value = BASEMAPS.some(b => b.k === saved) ? saved : "osm";
  baseSel.addEventListener("change", () => setBase(baseSel.value));
  setBase(baseSel.value);

  // ── 로그인 상태 ──
  const user = await currentUser();
  const me = user ? await myProfile() : null;
  // 이 홈페이지는 승인 여부를 profiles.analysis_access 로 관리합니다
  const canAdd = !!(me && (me.analysis_access || me.is_admin));
  const isAdmin = !!(me && me.is_admin);
  document.getElementById("addplace").classList.toggle("on", canAdd);
  const down = document.getElementById("mapDown");
  down.classList.toggle("on", canAdd);
  down.addEventListener("click", (e) => {
    e.preventDefault();
    document.getElementById("addplace").scrollIntoView({ behavior: "smooth", block: "start" });
    document.getElementById("apName").focus({ preventScroll: true });
  });

  let places = [];                          // 지도에 그려진 장소들
  let loadError = "";                       // 불러오기가 실패했을 때 알려줄 말
  let markers = [];                         // 그 장소들의 지도 표시
  const shown = new Set(CATS.map(([k]) => k));   // 지도에 보이는 분류 (처음엔 모두)
  const MULTI = !!GROUPS[GRP].grps;              // 종합처럼 여러 갈래를 겹쳐 보는가
  const shownGrp = new Set(GROUPS[GRP].grps || [GRP]);   // 종합에서 켜진 갈래
  let firstFit = true;                           // 첫 그리기에만 자리를 맞춥니다
  let fitTries = 0;
  let layer = L.layerGroup().addTo(map);
  let putRows = [];                              // 지도 층(E:)에 넣었다고 표에 적힌 줄들
  let embedRows = [];                            // 맛집지도 층에 든, 표에 적힌 장소들
  let movedOut = new Set();                      // 옮겨 가서 감춘 원본들
  let foodAll = [];                              // 이 화면의 맛집지도 층 전부 (지운 것 포함)
  let foodLayers = [];                           // 맛집지도(심긴 지도)의 층들

  // ── 레이어 체크박스 ──
  //    회원이 올린 분류 다섯 + 기본으로 깔리는 철도역(초록)
  /* ── 종합 갈래 : 어느 갈래를 겹쳐 볼지 고릅니다 ── */
  if (MULTI) {
    document.getElementById("lyGrpTtl").hidden = false;
    const gb = document.getElementById("lyGrps");
    gb.hidden = false;
    gb.innerHTML = GROUPS[GRP].grps.map((g) =>
      `<label class="ly"><input type="checkbox" data-g="${g}" checked>` +
      `<span class="lydot"><i style="background:${GRP_COLOR[g] || "#888"}"></i></span>` +
      `${esc(GROUPS[g].name)}</label>`).join("") +
      '<button type="button" class="lyall" id="lyGrpAll">갈래 전체 켜기 / 끄기</button>';

    gb.querySelectorAll("input[data-g]").forEach((c) =>
      c.addEventListener("change", () => {
        c.checked ? shownGrp.add(c.dataset.g) : shownGrp.delete(c.dataset.g);
        c.closest(".ly").classList.toggle("off", !c.checked);
        draw();
      }));
    document.getElementById("lyGrpAll").addEventListener("click", () => {
      const anyOff = GROUPS[GRP].grps.some((g) => !shownGrp.has(g));
      gb.querySelectorAll("input[data-g]").forEach((c) => {
        c.checked = anyOff;
        c.checked ? shownGrp.add(c.dataset.g) : shownGrp.delete(c.dataset.g);
        c.closest(".ly").classList.toggle("off", !c.checked);
      });
      draw();
    });
  }

  const boxes = document.getElementById("lyBoxes");
  /* 화면마다 제 분류만 폅니다 — 전체 나무는 종합에서만.
     맛집 화면에는 맛집·카페 두 뿌리가 같은 위계로 나란히 섭니다. */
  const GRP_LEG = {
    food:   ["food", "kfood", "jfood", "cfood", "efood", "cafe", "dessert", "tea", "ucafe"],
    estate: ["apt", "myhome", "remodel", "intr"],
    urban:  ["arch", "farch", "udev", "urgn", "tod", "harch"],
    hot: ["hot", "hkor", "hwest", "hasia", "hchn", "hjpn", "hcafe", "hbar", "hshop"],
    trip: ["hot"], etc: ["hot"],
  };
  /** 직접 만든 레이어를 분류 나무에 끼웁니다 (이미 있으면 그대로) */
  const lyStyle = document.head.appendChild(document.createElement("style"));
  function addCustom(grp, name) {
    const k = lyKey(grp, name);
    if (CUSTOM[k]) return k;
    const color = LY_COLORS[lyHash(name) % LY_COLORS.length];
    CUSTOM[k] = { name, grp, color };
    CATS.push([k, esc(name)]);
    CAT_NAME[k] = name;
    CAT_INFO[k] = { shape: "star", mark: "별", desc: "" };
    (GRP_LEG[grp] = GRP_LEG[grp] || ["hot"]).push(k);
    shown.add(k);
    lyStyle.textContent += `.lydot.c-${k} i,.ly.c-${k} .lydot i,.cmark.c-${k} i,.apcat.c-${k} .apdot i{background:${color};}`;
    return k;
  }
  function dropCustom(k) {
    const c = CUSTOM[k];
    if (!c) return;
    delete CUSTOM[k]; delete CAT_NAME[k]; delete CAT_INFO[k];
    CATS.splice(CATS.findIndex(([x]) => x === k), 1);
    GRP_LEG[c.grp] = GRP_LEG[c.grp].filter((x) => x !== k);
    shown.delete(k);
    lsWrite(LS_LAYERS, lsRead(LS_LAYERS, []).filter((x) => !(x.grp === c.grp && x.name === c.name)));
  }
  /** 장소에 적힌 레이어 이름을 분류로 바꿔 읽습니다 */
  function readLayer(p) {
    if (String(p.org || "").startsWith(LY_MARK)) {
      p.category = addCustom(p.grp, p.org.slice(LY_MARK.length));
    }
    return p;
  }
  const BASE = Object.fromEntries(CATS);
  const BASE_NAME = (k) => (CUSTOM[k] ? CUSTOM[k].name : BASE[k] || k);
  const isEmbed = (to) => String(to).startsWith(EM_MARK);
  const embedOf = (to) => foodLayers.find((L2) => EM_MARK + L2.key === to);
  /** 이 장소가 지금 들어 있는 레이어 */
  const homeOf = (p) => (p.embed ? EM_MARK + p.embed : p.category);
  /** 그 분류가 속한 게시판 */
  const grpOf = (to, was) => (CUSTOM[to] ? CUSTOM[to].grp
    : (GRP_LEG[was] || []).indexOf(to) >= 0 ? was
    : Object.keys(GRP_LEG).find((g) => GRP_LEG[g].indexOf(to) >= 0) || was);
  const mayEdit = (p) => !!p && !p.builtin && ((user && p.created_by === user.id) || isAdmin);

  /** 레이어 옮기기 — 기본 분류 · 직접 만든 레이어 · 맛집지도 층 어디로든 */
  async function setCat(p, to) {
    const c = CUSTOM[to];
    const d = isEmbed(to) ? { org: to } : c ? { org: LY_MARK + c.name } : { category: to, org: "ALL" };
    if (isEmbed(p.org || "") && !isEmbed(to)) d.grp = grpOf(to, MULTI ? p.grp : GRP);   // 지금 보는 게시판으로 들입니다
    const r = await sb.from("map_places").update(d).eq("id", p.id);
    if (!r.error && c && c.grp !== (d.grp || p.grp)) { addCustom(d.grp || p.grp, c.name); drawBoxes(); }
    return r;
  }

  /** 좌표로 주소를 찾습니다 — 늦으면 좌표를 그대로 적습니다 */
  async function addrOf(lat, lng) {
    const plain = `위도 ${lat.toFixed(5)}, 경도 ${lng.toFixed(5)}`;
    try {
      const stop = new AbortController();
      const t = setTimeout(() => stop.abort(), 3000);
      const h = await fetch("https://nominatim.openstreetmap.org/reverse?format=json&zoom=18&accept-language=ko" +
        `&lat=${lat}&lon=${lng}`, { signal: stop.signal }).then((r) => r.json());
      clearTimeout(t);
      return (h && h.display_name) || plain;
    } catch (e) { return plain; }
  }

  /** 맛집지도에 박힌 장소를 표로 옮겨 적으면서 새 레이어에 넣습니다 */
  async function moveOut(L2, n, to) {
    const p = L2.places[n], c = CUSTOM[to];
    const t = embedOf(to);
    const grp = t ? (t.grp || "hot") : grpOf(to, MULTI ? L2.grp || "hot" : GRP);
    return sb.from("map_places").insert({
      grp, category: t || c ? GROUPS[grp].first : to,
      org: t ? to : c ? LY_MARK + c.name : "ALL",
      post_id: embedId(L2, n),
      name: p.n, address: await addrOf(p.lat, p.lng), note: p.d || null,
      lat: p.lat, lng: p.lng,
      owner_name: "", owner_admin: isAdmin, created_by: user.id,
    });
  }

  /* ── 끌어다 놓기 ──
     왼쪽 목록의 한 줄을 오른쪽 레이어 줄이나 목록 안 머리줄에 놓으면 그리로 옮깁니다.
     drag : { p } 표에 있는 장소 · { L2, n } 맛집지도에 박힌 장소 */
  let drag = null, movingNow = false;
  async function moveTo(src, to) {
    if (!src || !to || to === NONE || movingNow) return;
    if ((src.p ? homeOf(src.p) : rootOf(EM_MARK + src.L2.key)) === to) return;
    movingNow = true;
    document.getElementById("mlayers").classList.add("busy");
    let error = null;
    try { ({ error } = src.p ? await setCat(src.p, to) : await moveOut(src.L2, src.n, to)); }
    catch (e) { error = e; }
    movingNow = false;
    document.getElementById("mlayers").classList.remove("busy");
    if (error) {
      const m = error.message || String(error);
      alert("옮기기 실패: " + (/violates check/.test(m)
        ? "이 분류가 아직 DB에 안 열렸습니다 — auth/map_cats.sql 을 한 번 더 실행해주세요."
        : /row-level|policy/i.test(m) ? "옮길 권한이 없습니다." : m));
      return;
    }
    /* 꺼 둔 레이어로 옮겼으면 켜서 보여 줍니다 */
    const t = embedOf(to);
    if (t) { setOn(to, true); lsWrite(LS_FOOD, [...foodOn]); }
    else if (!shown.has(to)) { shown.add(to); drawBoxes(); }
    draw();
  }
  /* lit : 불을 켤 줄들 — 목록에서는 머리줄과 그 아래 장소가 한 덩어리로 켜집니다 */
  function dropZone(el, to, lit = [el]) {
    const glow = (on) => lit.forEach((x) => x.classList.toggle("over", on));
    el.addEventListener("dragover", (e) => {
      if (!drag) return;
      e.preventDefault(); e.dataTransfer.dropEffect = "move"; glow(true);
    });
    el.addEventListener("dragleave", (e) => { if (!el.contains(e.relatedTarget)) glow(false); });
    el.addEventListener("drop", (e) => {
      if (!drag) return;
      e.preventDefault(); glow(false);
      const src = drag; drag = null;
      moveTo(src, to);
    });
  }
  /* ── 지운 레이어 ──
     기본 레이어는 「게시판|분류」, 맛집지도 층은 「E:층열쇠」 로 적습니다.
     안의 장소는 건드리지 않습니다 — 읽을 때만 게시판의 첫 분류로 모아 보여 줍니다. */
  const HID = new Set();
  /* ── 합친 레이어 ── (이 게시판에서만)  merges : { id, srcs, dst } */
  let merges = [];
  /** 합쳐져 들어간 끝자리 — 합친 적이 없으면 자기 자신 */
  function rootOf(id) {
    for (let i = 0; i < 20; i++) {
      const m = merges.find((x) => x.srcs.indexOf(id) >= 0);
      if (!m || (!isEmbed(m.dst) && !CAT_NAME[m.dst])) return id;
      id = m.dst;
    }
    return id;
  }
  const hidId = (grp, k) => (isEmbed(k) ? k : grp + "|" + k);
  const firstOf = (grp) => (GRP_LEG[grp] || ["hot"])[0];
  const legOf = (grp) => (GRP_LEG[grp] || ["hot"]).filter((k) => !HID.has(hidId(grp, k)) && rootOf(k) === k);
  /* 지운 레이어의 장소가 모이는 곳 — 게시판 첫 분류, 그것마저 지웠으면 「분류 없음」 */
  /* 지도 파일 묶음을 지우면 그 파일에서 온 하위 레이어도 함께 사라집니다 */
  const goneEmbed = (id) => {
    const L2 = foodAll.find((x) => EM_MARK + x.key === id);
    return HID.has(id) || !!(L2 && L2.parent && HID.has(EM_MARK + L2.parent));
  };
  const landing = (grp, k) => (k === firstOf(grp) || HID.has(hidId(grp, firstOf(grp))) ? NONE : firstOf(grp));
  CAT_NAME[NONE] = "분류 없음"; CAT_INFO[NONE] = { shape: "dot", mark: "회색 점", desc: "" }; shown.add(NONE);
  lyStyle.textContent += `.lydot.c-${NONE} i,.cmark.c-${NONE} i{background:#9a958a;}`;
  /** 그 장소를 어느 레이어에 보일지 정합니다 — p.embed(지도 층) 또는 p.category(분류) */
  function homeRow(p) {
    delete p.embed;
    const own = p.org || "";
    if (!isEmbed(own)) readLayer(p);
    /* 다른 게시판의 같은 이름 분류로 적힌 장소(핫플에 든 맛집 「일식」)는 이 게시판 것으로 읽습니다 */
    const leg = GRP_LEG[p.grp] || ["hot"];
    if (leg.indexOf(p.category) < 0) {
      p.category = leg.find((k) => BASE_NAME(k) === BASE_NAME(p.category)) || p.category;
    }
    let id = rootOf(isEmbed(own) ? own : p.category);
    if (isEmbed(id)) {
      if (!goneEmbed(id)) { p.embed = id.slice(EM_MARK.length); return p; }
      id = p.category;                       // 그 지도 층을 지웠다면 제 분류로 돌려 보여 줍니다
    }
    if (HID.has(hidId(p.grp, id))) {
      id = landing(p.grp, id);
      if (id !== NONE) id = isEmbed(rootOf(id)) ? NONE : rootOf(id);
    }
    p.category = id;
    return p;
  }
  const signRow = (grp, org, name) => sb.from("map_places").insert({
    grp, category: firstOf(grp), org, name: "[레이어] " + name, address: "레이어 표식 (장소 아님)",
    lat: 37.5665, lng: 126.978, owner_name: "", owner_admin: isAdmin, created_by: user.id,
  });
  /** 표식 줄을 없앱니다 — 권한이 없으면 오류 없이 남으므로 다시 세어 봅니다 */
  async function unsign(grp, org) {
    const r = await sb.from("map_places").delete().eq("grp", grp).eq("org", org);
    if (r.error) return r.error;
    const left = await sb.from("map_places").select("id").eq("grp", grp).eq("org", org);
    return left.error || (left.data.length ? { message: "지울 권한이 없습니다." } : null);
  }

  /* 다른 게시판에서 만든 레이어와 지운 레이어는 고르는 칸에 늘어놓지 않습니다 */
  const catsFor = (p) => CATS.filter(([k]) => (!CUSTOM[k] || CUSTOM[k].grp === p.grp) && !HID.has(hidId(p.grp, k)) && rootOf(k) === k);

  /* 레이어 나무 — [열쇠, 깊이, 판, (바꾼 이름)] 을 위에서 아래로 늘어놓은 것.
       열쇠  분류 · 직접 만든 레이어 · "rail" · "E:층열쇠"
       깊이  0 이 맨 바깥, 바로 위의 더 얕은 줄이 그 어미입니다
       판    "u" 레이어 선택 · "f" 맛집지도 */
  let layout = [], layoutId = null;
  try {
    const r = await sb.from("map_places").select("id,grp,org").or("org.like.L:%,org.like.N:%,org.like.X:%,org.like.O:%,org.like.M:%");
    (r.data || []).forEach((x) => {
      const t = x.org.slice(2);
      if (x.org.startsWith(LAY_MARK)) {
        if (x.grp === GRP) { try { layout = JSON.parse(t); layoutId = x.id; } catch (e) {} }
      } else if (x.org.startsWith(MRG_MARK)) {
        if (x.grp === GRP) { try { const [srcs, dst] = JSON.parse(t); merges.push({ id: x.id, srcs, dst }); } catch (e) {} }
      } else if (x.org.startsWith(HID_MARK)) HID.add(t); else addCustom(x.grp, t);
    });
    /* 예전에 이 브라우저에만 적어 둔 빈 레이어를 표로 옮겨 모두에게 보이게 합니다 */
    if (r.error) lsRead(LS_LAYERS, []).forEach((x) => { if (GROUPS[x.grp] && x.name) addCustom(x.grp, x.name); });
    else if (canAdd) {
      for (const x of lsRead(LS_LAYERS, [])) {
        if (!GROUPS[x.grp] || !x.name) continue;
        const known = CUSTOM[lyKey(x.grp, x.name)];
        addCustom(x.grp, x.name);
        const put = known ? {} : await signRow(x.grp, NEW_MARK + x.name, x.name);
        if (!put.error) lsWrite(LS_LAYERS, lsRead(LS_LAYERS, []).filter((y) => !(y.grp === x.grp && y.name === x.name)));
      }
    }
  } catch (e) { /* 못 읽어도 기본 레이어는 그대로 씁니다 */ }

  const foodBox = document.getElementById("lyFood");
  const EMBED_TTL = { hot: "맛집·여행지도", urban: "답사·건축지도", trip: "여행지도" };
  const LS_FOOD = "skyish-map-embed";
  const foodTitle = MULTI ? "심긴 지도" : EMBED_TTL[GRP];
  const foodOn = new Set(lsRead(LS_FOOD, []));
  const foodMade = {};                       // 층 열쇠 → { g: 지도 층, marks: [표시] }

  let railBox = null, railOn = false;
  const MAX_DEPTH = 6;
  /* 바꾼 이름은 화면에만 씁니다 — 장소에 적힌 레이어 이름(L:제목)은 그대로입니다 */
  function applyNames() {
    const nick = Object.fromEntries(layout.filter((n) => n[3]).map((n) => [n[0], n[3]]));
    CATS.forEach((c) => {
      const name = nick[c[0]] || BASE_NAME(c[0]);
      c[1] = esc(name); CAT_NAME[c[0]] = name;
    });
    foodAll.forEach((L2) => {
      if (L2.name0 === undefined) L2.name0 = L2.name;
      L2.name = nick[EM_MARK + L2.key] || L2.name0;
    });
    railName = nick.rail || "철도역";
  }
  let railName = "철도역";
  /* hush : 여러 줄을 한꺼번에 켜고 끄는 동안은 마지막에 한 번만 맞춥니다 */
  let hush = false;
  const hasRail = GRP === "hot" || MULTI;
  const mayShape = isAdmin && !MULTI;        // 차례를 바꾸고 기본 레이어를 지울 수 있는 화면
  const embedBy = (id) => foodLayers.find((L2) => EM_MARK + L2.key === id);
  const inBoard = (k) => (MULTI ? Object.keys(GRP_LEG) : [GRP]).some((g) => (GRP_LEG[g] || ["hot"]).indexOf(k) >= 0);

  /** 아직 나무에 없는 레이어를 제자리에 끼웁니다 (처음이면 기본 차례가 됩니다) */
  function growLayout() {
    const have = new Set(layout.map(([id]) => id));
    const add = (id, d, sec) => {
      if (have.has(id)) return;
      have.add(id);
      const rail = CUSTOM[id] ? layout.findIndex((n) => n[0] === "rail" && n[1] === 0 && n[2] === "u") : -1;
      if (rail >= 0) layout.splice(rail, 0, [id, d, sec]); else layout.push([id, d, sec]);
    };
    const mum = Object.fromEntries(CATS.map(([k, , p]) => [k, p]));
    const deep = (k) => (mum[k] && inBoard(mum[k]) ? deep(mum[k]) + 1 : 0);
    CATS.forEach(([k]) => { if (inBoard(k)) add(k, Math.min(deep(k), MAX_DEPTH), "u"); });
    if (hasRail) add("rail", 0, "u");
    /* 파일 하나가 어미, 그 안의 폴더가 아이입니다 — 어미를 옮겨 두었으면 그 밑으로 따라갑니다 */
    foodAll.forEach((L2) => {
      const id = EM_MARK + L2.key, mumId = L2.parent && EM_MARK + L2.parent;
      if (have.has(id)) return;
      const mumAt = mumId && layout.find((n) => n[0] === mumId);
      if (!mumAt) { add(id, 0, "f"); return; }
      have.add(id);
      const tail = branch(mumId);
      layout.splice(layout.indexOf(tail[tail.length - 1]) + 1, 0, [id, Math.min(mumAt[1] + 1, MAX_DEPTH), mumAt[2]]);
    });
  }
  /* 예전에는 세 칸까지만 들어가, 묶음을 깊이 넣으면 그 안의 폴더가 모두 묶음과 나란해졌습니다.
     바로 뒤에 제 폴더가 빠짐없이 나란히 놓인 묶음만 골라 다시 안으로 넣습니다. */
  function mendPacks() {
    foodAll.forEach((mum) => {
      const kids = foodAll.filter((x) => x.parent === mum.key).map((x) => EM_MARK + x.key);
      const at = layout.findIndex((n) => n[0] === EM_MARK + mum.key);
      if (!kids.length || at < 0 || !layout[at][1]) return;
      const next = layout.slice(at + 1, at + 1 + kids.length);
      if (next.length === kids.length && next.every((n) => kids.indexOf(n[0]) >= 0 && n[1] === layout[at][1] && n[2] === layout[at][2])) {
        next.forEach((n) => { n[1]++; });
      }
    });
  }
  const alive = (id) => rootOf(id) === id && (id === "rail" ? hasRail && (MULTI || !HID.has(hidId(GRP, "rail")))
    : isEmbed(id) ? !!embedBy(id)
    : MULTI ? Object.keys(GRP_LEG).some((g) => legOf(g).indexOf(id) >= 0)
    : inBoard(id) && !HID.has(hidId(GRP, id)));
  /* 하위 레이어 접기 — 지도 파일 묶음은 처음에 접혀 있고, 나머지는 펼쳐 둡니다 */
  const LS_FOLD = "skyish-map-fold";
  const fold = lsRead(LS_FOLD, {});
  const isPack = (id) => isEmbed(id) && foodAll.some((L2) => L2.parent && EM_MARK + L2.parent === id);
  const isShut = (id) => (id in fold ? fold[id] : isPack(id));
  function setFold(id, shut) { fold[id] = shut; lsWrite(LS_FOLD, fold); }
  /** 그 판에 보일 줄들 — 지운 어미 밑의 아이는 한 칸 올려 보여 줍니다 */
  function rowsOf(sec) {
    const up = [], out = [];
    layout.filter((n) => n[2] === sec).forEach(([id, d]) => {
      while (up.length && up[up.length - 1].d >= d) up.pop();
      const live = alive(id);
      const seen = up.filter((u) => u.live);
      if (live) {
        if (seen.length) seen[seen.length - 1].row.kids++;
        out.push({ id, d: seen.length, kids: 0, tucked: seen.some((u) => isShut(u.row.id)) });
      }
      up.push({ d, live, row: live ? out[out.length - 1] : null });
    });
    return out;
  }
  /** 그 줄과 그 아래 딸린 줄들 (나무에 적힌 그대로) */
  function branch(id) {
    const at = layout.find((n) => n[0] === id);
    if (!at) return [];
    const list = layout.filter((n) => n[2] === at[2]);
    const i = list.indexOf(at);
    let j = i + 1;
    while (j < list.length && list[j][1] > at[1]) j++;
    return list.slice(i, j);
  }
  const nameOf = (id) => (id === "rail" ? railName : isEmbed(id) ? embedBy(id).name : CAT_NAME[id]);
  const isOn = (id) => (id === "rail" ? railOn : isEmbed(id) ? foodOn.has(id.slice(2)) : shown.has(id));
  const rowEl = (id) => [...document.querySelectorAll("#mlayers .ly[data-id]")].find((x) => x.dataset.id === id);
  function setOn(id, on) {
    if (id === "rail") { if (railOn !== on) { railOn = on; setRail(on); } }
    else if (isEmbed(id)) { if (on) foodOn.add(id.slice(2)); else foodOn.delete(id.slice(2)); }
    else if (on) shown.add(id); else shown.delete(id);
    const row = rowEl(id);
    if (row) { row.querySelector("input").checked = on; row.classList.toggle("off", !on); }
    syncPins();
  }

  function rowOf({ id, d, kids }) {
    const L2 = isEmbed(id) && embedBy(id), on = isOn(id);
    const dot = L2 ? `<span class="lydot"><i style="background:${esc(L2.color)}"></i></span>`
      : id === "rail" ? '<span class="lydot rail c-rail"><i></i></span>'
      : `<span class="lydot ${(CAT_INFO[id] || {}).shape || "dot"}"><i></i></span>`;
    const data = L2 ? `data-food="${esc(L2.key)}"` : id === "rail" ? 'data-rail="1"' : `data-c="${id}"`;
    const del = CUSTOM[id] ? canAdd : L2 ? isAdmin : mayShape;
    return `<label class="ly${L2 ? "" : " c-" + id} lv${Math.min(d, 3)}${on ? "" : " off"}" data-id="${esc(id)}" data-d="${d}"${mayShape ? ' draggable="true" title="끌어서 차례를 바꾸거나 다른 레이어 아래로 넣을 수 있습니다"' : ""}>` +
      '<span class="lyg"></span>'.repeat(d) +
      (kids ? `<button type="button" class="lyfold" title="하위 레이어 ${kids}개 펼치기 / 접기" aria-expanded="${!isShut(id)}">${isShut(id) ? "▸" : "▾"}</button>` : '<span class="lyfold"></span>') +
      `<input type="checkbox" ${data}${on ? " checked" : ""}>${dot}<span class="lynm">${esc(nameOf(id))}</span>` +
      (L2 ? `<em class="lyn">${sumOf(L2)}</em>` : "") +
      (mayShape ? '<button type="button" class="lyren" title="이름 바꾸기">✎</button>' : "") +
      (del ? '<button type="button" class="lyx" title="이 레이어 지우기">✕</button>' : "") + "</label>";
  }

  /** 오른쪽 레이어 판을 그립니다 — 레이어 선택과 맛집지도를 한 나무로 다룹니다 */
  function drawBoxes() {
    foodLayers = foodAll.filter((L2) => !goneEmbed(EM_MARK + L2.key) && rootOf(EM_MARK + L2.key) === EM_MARK + L2.key);
    growLayout();
    mendPacks();
    applyNames();
    boxes.innerHTML = rowsOf("u").filter((n) => !n.tucked).map(rowOf).join("");
    if (foodAll.length) {
      const low = rowsOf("f");
      foodBox.style.display = foodBox.previousElementSibling.style.display = low.length ? "" : "none";
      foodBox.innerHTML = low.filter((n) => !n.tucked).map(rowOf).join("") +
        `<button type="button" class="lyall lyfoodall" id="lyFoodAll">${esc(foodTitle)} 전체 켜기 / 끄기</button>`;
      document.getElementById("lyFoodAll").addEventListener("click", () => flipAll("f"));
    }
    syncPins();
    railBox = boxes.parentElement.querySelector("input[data-rail]");

    document.querySelectorAll("#mlayers .ly[data-id]").forEach((row) => {
      const id = row.dataset.id;
      if (id !== "rail") dropZone(row, id);              // 장소를 놓는 자리 (철도역은 분류가 아닙니다)
      if (mayShape) layerDrag(row, id);
      row.querySelector("input").addEventListener("change", (e) => flip(id, e.target.checked));
      const f = row.querySelector(".lyfold");
      if (f && f.tagName === "BUTTON") f.addEventListener("click", (e) => {
        e.preventDefault(); e.stopPropagation();
        setFold(id, !isShut(id));
        drawBoxes();
      });
      const r = row.querySelector(".lyren");
      if (r) r.addEventListener("click", async (e) => {
        e.preventDefault(); e.stopPropagation();
        const name = (prompt("레이어 이름을 바꿉니다. 비워 두면 처음 이름으로 돌아갑니다.", nameOf(id)) ?? nameOf(id)).replace(/\s+/g, " ").trim().slice(0, 30);
        if (name === nameOf(id)) return;
        const was = layout.map((n) => n.slice());
        setNick(id, name);
        refresh();
        const bad = await saveLayout();
        if (bad) { layout = was; refresh(); alert("이름을 저장하지 못했습니다: " + bad.message); }
      });
      const x = row.querySelector(".lyx");
      if (x) x.addEventListener("click", (e) => {
        e.preventDefault(); e.stopPropagation();
        if (CUSTOM[id]) delCustom(id, x);
        else hideLayer(isEmbed(id) ? embedBy(id).grp || "hot" : GRP, id, nameOf(id), x);
      });
    });
    drawTrash();
  }

  /** 한 줄을 켜고 끕니다 — 아래 딸린 레이어도 끝까지 따라갑니다 */
  async function flip(id, on) {
    const ids = branch(id).map(([x]) => x);
    if (id === "food") ids.push(...branch("cafe").map(([x]) => x));   // 맛집은 카페 나무도 제 아래로 칩니다
    hush = true; ids.filter(alive).forEach((x) => setOn(x, on)); hush = false; syncPins();
    lsWrite(LS_FOOD, [...foodOn]);
    await draw();
    if (on && isEmbed(id)) flyTo(ids.filter((x) => isEmbed(x) && alive(x)).map(embedBy));
  }
  function flipAll(sec) {
    const ids = rowsOf(sec).map((n) => n.id).filter((id) => id !== "rail");
    const on = ids.some((id) => !isOn(id));              // 하나라도 꺼져 있으면 전체 켜기
    hush = true; ids.forEach((id) => setOn(id, on)); hush = false; syncPins();
    lsWrite(LS_FOOD, [...foodOn]);
    draw();
  }

  /* ── 레이어 끌어 옮기기 (관리자) ──
     줄의 위쪽에 놓으면 그 앞, 아래쪽이면 그 뒤, 가운데면 그 아래(하위 레이어)로 들어갑니다. */
  let dragId = null;
  /* 끄는 채로 판의 위·아래 끝에 가져가면 목록이 저절로 넘어갑니다 */
  const panel = document.getElementById("mlayers");
  panel.addEventListener("dragover", (e) => {
    if (!dragId && !drag) return;
    const r = panel.getBoundingClientRect();
    if (e.clientY < r.top + 30) panel.scrollTop -= 9;
    else if (e.clientY > r.bottom - 30) panel.scrollTop += 9;
  });
  function layerDrag(row, id) {
    const spot = (e) => {
      const r = row.getBoundingClientRect(), y = (e.clientY - r.top) / r.height;
      return y < .28 ? "top" : y > .72 ? "bot" : "in";
    };
    const wipe = () => row.classList.remove("ins-top", "ins-bot", "ins-in");
    const ok = () => dragId && !branch(dragId).some(([x]) => x === id);
    row.addEventListener("dragstart", (e) => {
      dragId = id;
      row.classList.add("dragging");
      e.dataTransfer.effectAllowed = "move";
      try { e.dataTransfer.setData("text/plain", nameOf(id)); } catch (err) {}
    });
    row.addEventListener("dragend", () => {
      dragId = null;
      document.querySelectorAll("#mlayers .ly").forEach((x) => x.classList.remove("dragging", "ins-top", "ins-bot", "ins-in"));
    });
    row.addEventListener("dragover", (e) => {
      if (!ok()) return;
      e.preventDefault(); e.dataTransfer.dropEffect = "move";
      wipe(); row.classList.add("ins-" + spot(e));
    });
    row.addEventListener("dragleave", (e) => { if (!row.contains(e.relatedTarget)) wipe(); });
    row.addEventListener("drop", (e) => {
      if (!ok()) return;
      e.preventDefault();
      const from = dragId; dragId = null;
      wipe();
      const how = spot(e);
      if (how === "in") askJoin(from, id); else placeLayer(from, id, how);
    });
  }
  /* 레이어를 다른 레이어 위에 놓으면 묻습니다 — 하위로 넣을지, 하나로 합칠지.
     받는 레이어의 이름도 여기서 바꿀 수 있습니다. */
  function askJoin(from, to) {
    const box = document.createElement("dialog");
    box.className = "lyjoin";
    const kids = branch(from).slice(1).filter(([x]) => alive(x)).length;
    const mixable = from !== "rail" && to !== "rail";
    box.innerHTML = `<form method="dialog">
      <h3>「${esc(nameOf(from))}」 → 「${esc(nameOf(to))}」</h3>
      <label>상위 레이어 이름 <small>합치면 합친 레이어의 이름이 됩니다</small>
        <input type="text" maxlength="30" autocomplete="off"></label>
      <div class="lyjbtns">
        <button type="button" data-do="in"><b>하위 레이어로 넣기</b><small>따로 켜고 끌 수 있습니다</small></button>
        ${mixable ? `<button type="button" data-do="mix"><b>하나로 합치기</b><small>${kids ? `하위 레이어 ${kids}개까지 ` : ""}한 레이어가 됩니다</small></button>` : ""}
      </div>
      <button class="lyjno">취소</button></form>`;
    document.body.appendChild(box);
    const inp = box.querySelector("input");
    inp.value = nameOf(to);
    const go = (what) => {
      const name = inp.value.replace(/\s+/g, " ").trim();
      if (!name) { inp.focus(); return; }
      box.close();
      if (what === "mix") mergeLayer(from, to, name); else placeLayer(from, to, "in", name);
    };
    box.querySelectorAll("[data-do]").forEach((b) => b.addEventListener("click", () => go(b.dataset.do)));
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") e.preventDefault(); });   // 둘 중 하나를 꼭 고르게 합니다
    box.addEventListener("close", () => box.remove());
    box.showModal();
    inp.select();
  }
  /** 바꾼 이름을 나무에 적습니다 — 본디 이름과 같으면 지웁니다 */
  function setNick(id, name) {
    const n = layout.find((x) => x[0] === id);
    const L2 = isEmbed(id) && foodAll.find((x) => EM_MARK + x.key === id);
    const plain = id === "rail" ? "철도역" : L2 ? L2.name0 : BASE_NAME(id);
    if (!n) return;
    n.length = 3;
    if (name && name !== plain) n.push(name);
  }

  /** 합치기 — 장소 기록은 건드리지 않고 「어디로 합쳤다」 만 적어 둡니다 */
  async function mergeLayer(from, to, name) {
    const srcs = branch(from).map(([x]) => x).filter((x) => x !== "rail" && alive(x));
    const org = MRG_MARK + JSON.stringify([srcs, to]);
    const put = await signRow(GRP, org, "합침").select("id");
    if (put.error) { alert("합치지 못했습니다: " + put.error.message); return; }
    merges.push({ id: ((put.data || [])[0] || {}).id, srcs, dst: to });
    setNick(to, name);
    setOn(to, true);
    lsWrite(LS_FOOD, [...foodOn]);
    refresh();
    const bad = await saveLayout();
    if (bad) alert("합쳤지만 이름은 저장하지 못했습니다: " + bad.message);
  }
  async function splitLayer(m) {
    const r = await sb.from("map_places").delete().eq("id", m.id).select("id");
    if (r.error || !(r.data || []).length) {
      alert("도로 나누지 못했습니다: " + (r.error ? r.error.message : "권한이 없거나 이미 나뉘었습니다. 새로고침해 주세요."));
      return false;
    }
    merges = merges.filter((x) => x !== m);
    return true;
  }
  async function placeLayer(from, to, how, name) {
    const was = layout.map((n) => n.slice());
    const part = branch(from);
    layout = layout.filter((n) => part.indexOf(n) < 0);
    const host = layout.find((n) => n[0] === to);
    const tail = branch(to);
    /* 아이가 딸린 줄의 아래쪽에 놓으면 첫째 아이 자리입니다 (눈에 보이는 그 자리) */
    const first = how === "bot" && !isShut(to) && tail.slice(1).some(([x]) => alive(x));
    const depth = Math.min(host[1] + (how === "in" || first ? 1 : 0), MAX_DEPTH);
    const at = how === "top" ? layout.indexOf(host)
      : first ? layout.indexOf(host) + 1
      : layout.indexOf(tail[tail.length - 1]) + 1;
    const gap = depth - part[0][1];
    layout.splice(at, 0, ...part.map(([x, d, , nick]) => [x, Math.min(d + gap, MAX_DEPTH), host[2], ...(nick ? [nick] : [])]));
    if (name) setNick(to, name);
    if (how === "in") setFold(to, false);              // 넣은 곳이 접혀 있으면 펼쳐 보여 줍니다
    refresh();
    const bad = await saveLayout();
    if (bad) {
      layout = was;
      refresh();
      alert("레이어 차례를 저장하지 못했습니다: " + bad.message);
    }
  }
  async function saveLayout() {
    const keep = layout.filter(([id]) => id === "rail" || isEmbed(id) || CAT_NAME[id]);
    const org = LAY_MARK + JSON.stringify(keep);
    if (layoutId) {
      const r = await sb.from("map_places").update({ org }).eq("id", layoutId).select("id");
      if (r.error) return r.error;
      if (r.data.length) return null;                   // 줄이 없어졌으면 아래에서 새로 적습니다
    }
    const r = await signRow(GRP, org, "차례");
    if (r.error) return r.error;
    const got = await sb.from("map_places").select("id").eq("grp", GRP).eq("org", org);
    layoutId = got.data && got.data.length ? got.data[0].id : null;
    return null;
  }

  function refresh() {
    if (!editing && legOf(regGrp).indexOf(regCat) < 0) regCat = legOf(regGrp)[0];
    drawBoxes(); tabHtml(); return draw();
  }

  /** 직접 만든 레이어 지우기 */
  async function delCustom(k, b) {
    const c = CUSTOM[k];
    if (!confirm(`「${c.name}」 레이어를 지울까요?\n안에 든 장소는 지워지지 않고 원래 분류로 돌아갑니다.`)) return;
    b.disabled = true;
    const org = LY_MARK + c.name;
    const { error } = await sb.from("map_places").update({ org: "ALL" }).eq("grp", c.grp).eq("org", org);
    /* 남이 올린 장소는 권한이 없어 조용히 남습니다 — 남았는지 다시 봅니다 */
    const left = error ? null : await sb.from("map_places").select("id").eq("grp", c.grp).eq("org", org);
    const bad = error || left.error
      || (left.data.length ? { message: "다른 회원이 올린 장소가 들어 있습니다." } : null)
      || await unsign(c.grp, NEW_MARK + c.name);
    if (bad) { b.disabled = false; alert("레이어를 지우지 못했습니다: " + bad.message); draw(); return; }
    for (const m of merges.filter((x) => x.dst === k)) await splitLayer(m);   // 합쳐 들어와 있던 것은 도로 나뉩니다
    dropCustom(k);
    refresh();
  }

  /** 기본 레이어 · 맛집지도 층 지우기 (관리자) — 모두의 화면에서 사라지고, 되살릴 수 있습니다 */
  async function hideLayer(grp, k, name, b) {
    if (!confirm(`「${name}」 레이어를 지울까요?\n방문자 화면에서도 사라집니다. ` + (isEmbed(k)
      ? (isPack(k) ? "이 지도 파일의 하위 레이어와 " : "") + "안에 든 장소도 함께 안 보이게 되며," : k === "rail" ? "역 표시만 없어지며," : `안에 든 장소는 「${CAT_NAME[landing(grp, k)]}」 아래로 모이며,`) +
      "\n「지운 레이어」 에서 언제든 되살릴 수 있습니다.")) return;
    b.disabled = true;
    const { error } = await signRow(grp, HID_MARK + hidId(grp, k), name);
    if (error) { b.disabled = false; alert("레이어를 지우지 못했습니다: " + error.message); return; }
    if (k === "rail") setOn("rail", false);
    HID.add(hidId(grp, k));
    refresh();
  }
  async function showLayer(grp, k) {
    const bad = await unsign(grp, HID_MARK + hidId(grp, k));
    if (bad) { alert("되살리지 못했습니다: " + bad.message); return; }
    HID.delete(hidId(grp, k));
    if (!isEmbed(k) && k !== "rail") shown.add(k);
    refresh();
  }

  /** 지운 레이어 목록 — 관리자에게만, 지운 것이 있을 때만 */
  function drawTrash() {
    const box = document.getElementById("lyTrash");
    const gone = !isAdmin ? [] : (MULTI ? [] : (GRP_LEG[GRP] || []).concat("rail").filter((k) => HID.has(hidId(GRP, k)))
      .map((k) => ({ grp: GRP, k, name: k === "rail" ? "철도역" : CAT_NAME[k] })))
      .concat(foodAll.filter((L2) => HID.has(EM_MARK + L2.key))
        .map((L2) => ({ grp: L2.grp || "hot", k: EM_MARK + L2.key, name: "지도 · " + fullName(L2) })));
    const mixed = isAdmin ? merges.filter((m) => m.srcs.length && (isEmbed(m.dst) || CAT_NAME[m.dst])) : [];
    const nm = (id) => { const L2 = isEmbed(id) && foodAll.find((x) => EM_MARK + x.key === id); return L2 ? fullName(L2) : CAT_NAME[id] || "지도 층"; };
    box.hidden = !gone.length && !mixed.length;
    box.innerHTML = box.hidden ? "" :
      `<summary>${[gone.length ? "지운 레이어 " + gone.length : "", mixed.length ? "합친 레이어 " + mixed.length : ""].filter(Boolean).join(" · ")}</summary>` +
      gone.map((x, i) => `<div><span>${esc(x.name)}</span><button type="button" data-i="${i}">되살리기</button></div>`).join("") +
      mixed.map((m, i) => `<div><span>${esc(nm(m.srcs[0]))}${m.srcs.length > 1 ? " 외 " + (m.srcs.length - 1) : ""} → ${esc(nm(m.dst))}</span>` +
        `<button type="button" data-m="${i}">도로 나누기</button></div>`).join("");
    box.querySelectorAll("button").forEach((b) => b.addEventListener("click", async () => {
      b.disabled = true;
      try {
        if (b.dataset.m) { if (await splitLayer(mixed[+b.dataset.m])) refresh(); }
        else { const x = gone[+b.dataset.i]; await showLayer(x.grp, x.k); }
      } finally { b.disabled = false; }
    }));
  }
  drawBoxes();

  /* ── 제목을 적어 레이어 더하기 ──
     종합은 여러 게시판을 겹쳐 보는 화면이라, 어느 게시판 것인지 정할 수 없어 접어 둡니다. */
  const addForm = document.getElementById("lyAdd");
  addForm.hidden = !canAdd || MULTI;
  addForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const inp = document.getElementById("lyAddName");
    const name = inp.value.replace(/\s+/g, " ").trim();
    if (!name) { inp.focus(); return; }
    const same = (GRP_LEG[GRP] || ["hot"]).find((k) => CAT_NAME[k] === name);
    if (same && HID.has(hidId(GRP, same)) && isAdmin) {      // 지운 기본 레이어와 같은 이름이면 그것을 되살립니다
      await showLayer(GRP, same); inp.value = ""; return;
    }
    if (same) { alert(`「${name}」 레이어는 이미 있습니다.`); return; }
    const go = addForm.querySelector("button");
    if (go.disabled) return;
    go.disabled = true;
    const put = await signRow(GRP, NEW_MARK + name, name);
    go.disabled = false;
    if (put.error) { alert("레이어를 추가하지 못했습니다: " + put.error.message); return; }
    const k = addCustom(GRP, name);
    inp.value = "";
    regGrp = GRP; regCat = k;                 // 아래 등록 칸도 새 레이어로 맞춰 둡니다
    drawBoxes(); tabHtml(); drawList();
    const row = boxes.querySelector(`input[data-c="${k}"]`);
    if (row) row.closest(".ly").scrollIntoView({ block: "nearest" });
  });

  /* 종합 갈래에서만 — My Favorite 만 골라 봅니다 */
  let favOnly = false;
  if (MULTI) {
    document.getElementById("lyFavBox").hidden = false;
    document.getElementById("lyFav").addEventListener("change", (e) => {
      favOnly = e.target.checked;
      e.target.closest(".ly").classList.toggle("off", !favOnly);
      draw();
    });
  }

  /* 올린 곳을 모두 담아 보여 줍니다 (전국으로 퍼져 있어도) */
  document.getElementById("lyFit").addEventListener("click", () => {
    const pts = places.filter((p) => p.lat && p.lng).map((p) => [p.lat, p.lng]);
    if (!pts.length) { map.fitBounds(HOME_BOUNDS); return; }
    if (pts.length === 1) map.setView(pts[0], 15);
    else map.fitBounds(pts, { padding: [50, 50] });
  });

  /* ── GPKG 로 받기 — 종합 갈래에서만 ──
     켜 둔 갈래마다 레이어를 따로 만들어 파일 하나로 묶습니다.
     QGIS 에서 열면 갈래별로 나뉘어 들어옵니다. */
  const gpkgBtn = document.getElementById("lyGpkg");
  if (MULTI) {
    gpkgBtn.hidden = false;
    gpkgBtn.addEventListener("click", async () => {
      const on = [...shownGrp];
      if (!on.length) { alert("켜 둔 갈래가 없습니다."); return; }
      const picked = places.filter((p) => on.indexOf(p.grp) >= 0 && p.lat && p.lng);
      if (!picked.length) { alert("담을 장소가 없습니다."); return; }

      const was = gpkgBtn.textContent;
      gpkgBtn.disabled = true;
      gpkgBtn.textContent = "만드는 중…";
      try {
        const G = await import("./gpkg.js?v=202609010300");
        const FIELDS = ["name", "category", "address", "note", "memory", "created_at"];
        const layers = on.map((g) => ({
          name: GROUPS[g].name,
          desc: GROUPS[g].lead || "",
          fields: FIELDS,
          rows: picked.filter((p) => p.grp === g)
            .map((p) => (p.embed ? { ...p, category: embedOf(EM_MARK + p.embed).name }
              : CUSTOM[p.category] ? { ...p, category: CUSTOM[p.category].name } : p)),
        })).filter((L) => L.rows.length);

        const bytes = await G.buildGpkg(layers);
        const t = new Date();
        G.saveGpkg(bytes, "지도_" + t.getFullYear() +
          String(t.getMonth() + 1).padStart(2, "0") +
          String(t.getDate()).padStart(2, "0") + ".gpkg");
        alert(layers.map((L) => L.name + " " + L.rows.length + "곳").join(" · ") +
              String.fromCharCode(10) + "레이어 " + layers.length + "개로 담았습니다.");
      } catch (e) {
        alert("GPKG 를 만들지 못했습니다 — " + (e && e.message ? e.message : e));
      } finally {
        gpkgBtn.disabled = false;
        gpkgBtn.textContent = was;
      }
    });
  }

  document.getElementById("lyAll").addEventListener("click", () => {
    flipAll("u");
  });

  /* ── 내 파일 얹기 (KML · KMZ · GeoJSON · SHP) ────────────────
     올리면 사이트에 심깁니다(map_files 표) — 새로고침해도, 다른 기기에서도
     계속 보입니다. 갈래 화면에서 올리면 그 갈래에, 종합에서 올리면 종합에 붙습니다. */
  const fileBox = document.getElementById("lyFiles");
  const myFiles = [];   // { id(심긴 것), name, layer, on, n, color }
  const FCOLORS = ["#2a5fa8", "#d63a2f", "#0f9d58", "#8a6bb0", "#e65100", "#2b8f8f"];

  function drawFileList() {
    fileBox.innerHTML = myFiles.map((f, i) =>
      `<label class="ly${f.on ? "" : " off"}"><input type="checkbox" data-f="${i}"${f.on ? " checked" : ""}>` +
      `<span class="lydot"><i style="background:${f.color}"></i></span>` +
      `${esc(f.name)}<em class="lyn">${f.n}</em>` +
      `<button type="button" class="lyx" data-x="${i}" title="빼기">✕</button></label>`).join("");

    fileBox.querySelectorAll("input[data-f]").forEach((c) =>
      c.addEventListener("change", () => {
        const f = myFiles[+c.dataset.f];
        f.on = c.checked;
        c.closest(".ly").classList.toggle("off", !c.checked);
        if (f.on) f.layer.addTo(map); else map.removeLayer(f.layer);
      }));
    fileBox.querySelectorAll("button[data-x]").forEach((b) =>
      b.addEventListener("click", async (e) => {
        e.preventDefault();
        const i = +b.dataset.x;
        const f = myFiles[i];
        if (f.id) {                                  // 심긴 것 — 사이트에서도 뽑습니다
          if (!confirm("「" + f.name + "」 을 사이트에서 아주 뺄까요?")) return;
          const { error } = await sb.from("map_files").delete().eq("id", f.id);
          if (error) { alert("빼지 못했습니다: " + error.message); return; }
        }
        map.removeLayer(f.layer);
        myFiles.splice(i, 1);
        drawFileList();
      }));
  }

  /** 불러온 도형 한 층을 지도 층으로 */
  function fileLayer(MF, name, geojson, color) {
    return L.geoJSON(geojson, {
      style: { color, weight: 2, opacity: .9, fillColor: color, fillOpacity: .18 },
      pointToLayer: (ft, ll) => L.circleMarker(ll,
        { radius: 5, color, weight: 2, fillColor: color, fillOpacity: .75 }),
      onEachFeature: (ft, ly) => {
        const t = MF.labelOf(ft.properties);
        ly.bindPopup('<div class="fpop"><b>' + esc(t || name) + "</b>" +
          MF.propTable(ft.properties) + "</div>");
      },
    });
  }

  /* 심어 둔 파일들을 폅니다 — 갈래 화면은 제 것만, 종합은 전부 */
  (async () => {
    let q = sb.from("map_files").select("*").order("created_at");
    if (!MULTI) q = q.eq("grp", GRP);
    const r = await q;
    if (r.error || !r.data || !r.data.length) return;   // 표가 없어도 조용히
    const MF = await import("./map-files.js?v=202609010300");
    r.data.forEach((row) => {
      const color = row.color || FCOLORS[myFiles.length % FCOLORS.length];
      const layer = fileLayer(MF, row.name, row.geojson, color);
      layer.addTo(map);
      myFiles.push({ id: row.id, name: row.name, layer, on: true,
                     n: row.count || (row.geojson.features || []).length, color });
    });
    drawFileList();
  })();

  async function addFiles(list) {
    const MF = await import("./map-files.js?v=202609010300");
    for (const file of [...list]) {
      const btn = document.getElementById("lyFileBtn");
      const was = btn.firstChild.nodeValue;
      btn.firstChild.nodeValue = file.name + " 읽는 중…";
      try {
        /* 파일 「속」의 갈래(KML 폴더·SHP 묶음)를 나눠 층마다 체크박스를 답니다 */
        const parts = await MF.toLayers(file);
        let lastLayer = null;
        for (const r of parts) {
          const color = FCOLORS[myFiles.length % FCOLORS.length];
          const layer = fileLayer(MF, r.name, r.geojson, color);
          layer.addTo(map);
          const entry = { name: r.name, layer, on: true, n: r.count, color };
          myFiles.push(entry);
          lastLayer = layer;

          /* 사이트에 심습니다 — 실패해도 이번 화면에는 그려 둡니다 */
          const big = JSON.stringify(r.geojson).length;
          if (big > 4_000_000) {
            alert(r.name + " — 4MB 를 넘어 사이트에는 못 심고 이번 화면에만 그립니다.");
          } else {
            const put = await sb.from("map_files").insert({
              name: r.name, src_name: file.name, grp: MULTI ? "all" : GRP,
              color, geojson: r.geojson, count: r.count,
            }).select("id").single();
            if (put.error) {
              const m = put.error.message || "";
              alert(r.name + " — 이번 화면에만 그립니다. " +
                (/does not exist|schema cache|relation/i.test(m)
                  ? "심는 표가 아직 없습니다: auth/map_files.sql 을 한 번 실행해주세요."
                  : /row-level|policy/i.test(m) ? "심기는 관리자만 됩니다." : m));
            } else entry.id = put.data.id;
          }
        }
        drawFileList();
        if (lastLayer) {
          try { map.fitBounds(lastLayer.getBounds(), { padding: [40, 40] }); } catch (e) {}
        }
      } catch (e) {
        alert(file.name + " — " + (e && e.message ? e.message : e));
      } finally {
        btn.firstChild.nodeValue = was;
      }
    }
  }

  document.getElementById("lyFile").addEventListener("change", (e) => {
    const f = e.target.files; e.target.value = "";
    if (f && f.length) addFiles(f);
  });

  /* ── 맛집지도 · 심긴 지도 ────────────────────────────────────
     1_MAP 의 KMZ 를 구운 embed-maps.json 을 층마다 켜고 끕니다.
     켠 층의 장소는 왼쪽 목록에 줄줄이 나오고, 누르면 그 자리로 갑니다.
     켜 둔 층은 이 브라우저가 기억해 다음에 열 때도 켜져 있습니다. */
  /** 켜진 레이어에 든 지도 장소만 지도에 올립니다 (합쳐진 층은 받은 레이어를 따라갑니다) */
  function syncPins() {
    if (hush) return;
    foodAll.forEach((L2) => {
      const id = EM_MARK + L2.key, r = rootOf(id);
      const on = (r === id || !HID.has(id)) && alive(r) && isOn(r);
      const made = foodMade[L2.key];
      if (on) foodMake(L2).g.addTo(map);
      else if (made) map.removeLayer(made.g);
    });
  }
  function foodMake(L2) {
    const r = rootOf(EM_MARK + L2.key), host = isEmbed(r) ? embedBy(r) || L2 : null;
    const title = host ? host.name : CAT_NAME[r];
    const was = foodMade[L2.key];
    if (was && was.look === r + title) return was;
    if (was) map.removeLayer(was.g);
    const g = L.layerGroup();
    const shell = host ? '<div class="cmark foodmark"><i style="background:' + esc(host.color) + '"></i>'
      : `<div class="cmark c-${r} ${(CAT_INFO[r] || {}).shape || "dot"}"><i></i>`;
    const marks = L2.places.map((p) => L.marker([p.lat, p.lng], {
      icon: L.divIcon({ className: "", iconSize: [0, 0], iconAnchor: [0, 0], html: shell + "<b>" + esc(p.n) + "</b></div>" }),
    }).bindPopup(
      '<div class="fpop"><b>' + esc(p.n) + "</b>" +
      '<span class="fpcat" style="color:' + esc(host ? host.color : (CUSTOM[r] || {}).color || "#6b6455") + '">' + esc(title) + "</span>" +
      (p.d ? "<p>" + esc(p.d) + "</p>" : "") +
      '<a href="https://map.naver.com/p/search/' + encodeURIComponent(p.n) +
      '" target="_blank" rel="noopener">네이버 지도에서 보기 →</a></div>').addTo(g));
    return (foodMade[L2.key] = { g, marks, look: r + title });
  }
  const restOf = (L2) => L2.places.map((p, n) => n).filter((n) => !movedOut.has(embedId(L2, n)));
  /** 그 층의 장소 수 — 남은 원본 + 옮겨 들어온 것 */
  /** 그 레이어에 보일 지도 장소 [층, 번호] — 합쳐 들어온 층의 것까지 */
  const pinsOf = (id) => foodAll.filter((L2) => rootOf(EM_MARK + L2.key) === id &&
      (EM_MARK + L2.key === id || !HID.has(EM_MARK + L2.key)))
    .flatMap((L2) => restOf(L2).map((n) => [L2, n]));
  const countOf = (L2) => pinsOf(EM_MARK + L2.key).length + embedRows.filter((p) => p.embed === L2.key).length;
  /** 묶음은 딸린 층까지 더한 수를 보여 줍니다 (지금 나무에서 그 아래에 있는 것만) */
  const sumOf = (L2) => (isPack(EM_MARK + L2.key)
    ? branch(EM_MARK + L2.key).map(([id]) => (isEmbed(id) && alive(id) ? embedBy(id) : null)).filter(Boolean)
      .reduce((n, x) => n + countOf(x), 0)
    : countOf(L2));
  /** 옮긴 것을 반영해 지도 표시와 개수를 맞춥니다 */
  function foodSync() {
    foodAll.forEach((L2) => {
      if (!foodMade[L2.key]) return;
      const { g, marks } = foodMade[L2.key];
      const rest = new Set(restOf(L2));
      marks.forEach((m, n) => { if (rest.has(n)) g.addLayer(m); else g.removeLayer(m); });
    });
    foodLayers.forEach((L2) => {
      const row = rowEl(EM_MARK + L2.key);
      if (row) row.querySelector(".lyn").textContent = sumOf(L2);
    });
  }

  async function foodInit() {
    const ttl = foodBox.previousElementSibling;
    const fold = () => { ttl.style.display = "none"; foodBox.style.display = "none"; };
    if (!foodTitle) { fold(); return; }
    ttl.textContent = foodTitle;
    let d;
    try {
      const r = await fetch("assets/data/embed-maps.json?v=" + EMBED_VER);
      if (!r.ok) throw new Error(r.status);
      d = await r.json();
    } catch (e) { foodBox.innerHTML = '<span class="lyerr">지도 자료를 받지 못했습니다</span>'; return; }

    const want = MULTI ? Object.keys(EMBED_TTL) : [GRP];
    foodAll = d.layers.filter((L2) => (L2.on || [L2.grp || "hot"]).some((g) => want.indexOf(g) >= 0));
    if (!foodAll.length) { fold(); return; }
    drawBoxes();
    draw();
  }

  /** 켠 층이 보이는 자리로 — 지도는 그 층이 한 곳도 안 보일 때만 옮깁니다 */
  function flyTo(list) {
    /* 지금 화면에 한 곳도 없으면(서울을 보다가 부산을 켠 때) 그리로 옮겨 갑니다 */
    const pts = list.flatMap((L2) => pinsOf(EM_MARK + L2.key).map(([x, n]) => x.places[n])
      .concat(embedRows.filter((p) => p.embed === L2.key)).map((p) => [p.lat, p.lng]));
    if (pts.length && !pts.some((ll) => map.getBounds().contains(ll))) {
      map.fitBounds(pts, { padding: [40, 40], maxZoom: 15 });
    }
    /* 왼쪽 목록도 방금 켠 층이 보이게 내려 줍니다 */
    const head = [...document.querySelectorAll("#plist .plembed")].find((h) => list.some((L2) => L2.key === h.dataset.k));
    const body = document.querySelector("#plist .plbody");
    if (head && body) body.scrollTop += head.getBoundingClientRect().top - body.getBoundingClientRect().top;
  }
  /* 멀리서 볼 때는 맛집·여행지도의 이름표를 접어 점만 보여 줍니다 — 수백 개가 겹치면 읽을 수 없습니다 */
  const nameTags = () => map.getContainer().classList.toggle("far", map.getZoom() < 11);
  map.on("zoomend", nameTags);
  nameTags();

  foodInit();

  /* ── 주제별 지도 ────────────────────────────────────────────
     1_MAP 의 KMZ(파리여행 · 서울 맛집 · 균형발전사업 …)를 주제마다 켜고 끕니다.
     지도 오른쪽 위 「주제별 지도」 단추로 엽니다 — assets/js/theme-maps.js
     파일이 사이트에 없으면(deploy_thememap.cmd 를 아직 안 돌렸으면) 조용히 넘어갑니다. */
  import("./theme-maps.js?v=202610181700")
    .then((m) => m.initThemeMaps(map, { sb, isAdmin }))
    .catch((e) => console.warn("주제별 지도를 열지 못했습니다", e));

  /* ── 철도역 레이어 ────────────────────────────────────────
     assets/data/seoul-rail.json 의 역들을 초록 점으로 깝니다.
     회원이 올린 장소와 섞이지 않도록 따로 둡니다.
     처음에는 꺼져 있고, 체크하면 그때 한 번만 자료를 받아 옵니다. */
  let railLayer = null, railLoading = false;
  async function setRail(on) {
    if (!on) { if (railLayer) map.removeLayer(railLayer); return; }
    if (railLayer) { railLayer.addTo(map); return; }
    if (railLoading) return;
    railLoading = true;
    if (railBox) railBox.disabled = true;
    try {
      const rows = await fetch(RAIL_URL).then(r => {
        if (!r.ok) throw new Error(r.status);
        return r.json();
      });
      railLayer = L.layerGroup();
      rows.forEach(s => {
        const lines = s.L || [];
        // 세모는 첫 호선 색으로, 이름 옆에는 호선 번호를 그 색 배지로 붙입니다
        const head = lines[0] ? lines[0][1] : "#2f9e44";
        const tags = lines.map(([lab, col]) =>
          `<em class="rl" style="background:${col}">${esc(lab)}</em>`).join("");
        L.marker([s.a, s.o], {
          zIndexOffset: -400,               // 회원이 올린 장소보다 아래에
          icon: L.divIcon({
            className: "", iconSize: [0, 0],
            html: `<div class="cmark railmark">` +
                  `<i style="border-bottom-color:${head}"></i>` +
                  `<b>${tags}${esc(s.n)}</b></div>`,
          }),
        }).bindTooltip(
          lines.length ? `${esc(s.n)} · ${lines.map(l => l[0]).join(" · ")}호선`
                       : esc(s.n)
        ).addTo(railLayer);
      });
      if (railOn) railLayer.addTo(map);          // 받는 사이에 껐으면 올리지 않습니다
    } catch (e) {
      setOn("rail", false);
      alert("철도역 자료를 불러오지 못했습니다. 잠시 뒤 다시 눌러주세요.");
    } finally {
      railLoading = false;
      if (railBox) railBox.disabled = false;
    }
  }

  /* 등록할 곳 — 화면과 별개로 고릅니다. 처음엔 지금 화면을 따릅니다.
     (tabHtml 밖에 두어야 눌러 고른 것이 다시 그릴 때 지워지지 않습니다) */
  let regGrp = ["hot", "urban", "estate", "food", "trip"].indexOf(GRP) >= 0 ? GRP : "hot";
  let editing = null;                 // 고치는 중인 장소 { p, grp, cat } — 없으면 새로 올리는 중
  let regCat = legOf(regGrp).indexOf(cur) >= 0 ? cur : legOf(regGrp)[0];

  function tabHtml() {
    const pick = document.getElementById("apCats");
    /* 등록 단추도 그 화면의 분류만 폅니다 — 열아홉 개가 다 나오면 정신없습니다.
       종합에서만 전체를 보여 줍니다. (레이어 판과 같은 규칙, LEG) */
    /* 등록은 두 단 — 어느 화면에 있든 아무 게시판으로나 올릴 수 있습니다.
         윗줄  [게시판]   핫플 · 도시건축 · 부동산 · 맛집 · 여행
         아랫줄 [서브메뉴] 그 게시판의 하부 갈래들 */
    const REG_GRPS = ["hot", "urban", "estate", "food", "trip"];
    pick.innerHTML =
      '<div class="apgrps">' + REG_GRPS.map((g) =>
        `<button type="button" class="apgrp${g === regGrp ? " on" : ""}" data-g="${g}">` +
        `${esc(GROUPS[g].name)}</button>`).join("") + "</div>" +
      '<div class="apsubs">' + legOf(regGrp).map((k) =>
        `<button type="button" class="apcat c-${k}${k === regCat ? " on" : ""}" data-c="${k}">` +
        `<span class="apdot ${(CAT_INFO[k] || {}).shape || "dot"}"><i></i></span>` +
        `${esc(CAT_NAME[k] || k)}</button>`).join("") + "</div>";

    pick.querySelectorAll(".apgrp").forEach((b) => b.addEventListener("click", () => {
      regGrp = b.dataset.g;
      regCat = legOf(regGrp)[0];
      tabHtml();
    }));
    pick.querySelectorAll(".apcat").forEach((b) => b.addEventListener("click", () => {
      regCat = b.dataset.c;
      tabHtml();
    }));
  }

  async function load() {
    const list = [...shown];
    const base = [];   // 기본 제공 장소 없음 — 모두 회원이 등록합니다
    let rows = [];
    loadError = "";
    if (list.length) {
      try {
        /* 종합 갈래는 grps 에 적힌 여러 갈래를 함께 읽습니다.
           그중 체크가 켜진 것만 봅니다. */
        let qy = sb.from("map_places").select("*")
                   .order("created_at", { ascending: false });
        qy = MULTI ? qy.in("grp", [...shownGrp]) : qy.eq("grp", GRP);
        // fav 칸이 아직 없는 DB 라면 이 조건에서 오류가 납니다 — 아래에서 알려 줍니다
        if (favOnly) qy = qy.eq("fav", true);
        const r = await qy;
        // supabase 는 조회 실패를 예외로 던지지 않고 error 로 돌려줍니다.
        // 이걸 안 보면 표가 없어도 "장소 0곳" 으로만 보여 원인을 알 수 없습니다.
        if (r.error) {
          const m = r.error.message || "";
          loadError = /fav/.test(m) && /column|schema cache/i.test(m)
            ? "My Favorite 칸이 아직 없습니다 — auth/map_fav.sql 을 한 번 실행해주세요."
            : /schema cache|does not exist|relation/i.test(m)
            ? "지도 자료칸이 아직 준비되지 않았습니다 — auth/map_setup.sql 을 한 번 실행해주세요."
            : "장소를 불러오지 못했습니다: " + m;
          rows = [];
        } else {
          // 레이어 이름까지 읽은 뒤에 켜진 것만 고릅니다
          rows = (r.data || [])
            .filter((p) => !isSign(p) && !isEmbed(p.org || "")).map(homeRow);
        }
      } catch (e) {
        loadError = "장소를 불러오지 못했습니다: " + (e && e.message ? e.message : e);
        rows = [];
      }
    }
    /* 맛집지도에서 옮겨 나온 것과 옮겨 들어간 것 — 못 읽으면 먼젓번 것을 그대로 씁니다 */
    try {
      const r = await sb.from("map_places").select("*").or("org.like.E:%,post_id.not.is.null")
                        .order("created_at", { ascending: false });
      if (!r.error) {
        movedOut = new Set(r.data.map((p) => p.post_id).filter(Boolean));
        putRows = r.data.filter((p) => isEmbed(p.org || ""));
      }
    } catch (e) {}
    /* 지도 층에 넣은 장소는 게시판을 가리지 않고 그 층을 따라다닙니다.
       층을 지워 분류로 돌아올 때만 제 게시판에서 보입니다. */
    const mineGrp = (p) => (MULTI ? shownGrp.has(p.grp) : p.grp === GRP);
    const all = rows.concat(putRows.map((p) => homeRow({ ...p }))
      .filter((p) => (p.embed || rootOf(p.org) !== p.org || mineGrp(p)) && (!favOnly || p.fav)));
    embedRows = all.filter((p) => p.embed);
    const on = new Set(foodLayers.filter((L2) => foodOn.has(L2.key)).map((L2) => L2.key));
    places = base.concat(all.filter((p) => (p.embed ? on.has(p.embed) : shown.has(p.category))));
  }

  /** 서울 중구~양재를 담아 보여 줍니다. 지도 크기가 아직이면 잠깐 기다립니다. */
  function fitHome() {
    map.invalidateSize();
    if (map.getSize().y < 60 && fitTries++ < 25) { setTimeout(fitHome, 160); return; }
    map.fitBounds(HOME_BOUNDS, { padding: [20, 20], maxZoom: 14 });
    firstFit = false;
  }

  let drawTurn = 0;
  function draw() {
    const turn = ++drawTurn;
    return load().then(() => {
      if (turn !== drawTurn) return;             // 그새 또 그리기 시작했으면 그쪽에 맡깁니다
      layer.clearLayers();
      foodSync();
      const pts = [];
      markers = [];
      places.forEach((p, i) => {
        pts.push([p.lat, p.lng]);
        const em = p.embed && embedOf(EM_MARK + p.embed);
        markers[i] = L.marker([p.lat, p.lng], {
          icon: L.divIcon({ className: "", iconSize: [0, 0],
            html: em ? `<div class="cmark foodmark" data-i="${i}"><i style="background:${esc(em.color)}"></i>`
                       + `<b>${esc(p.name)}</b></div>`
                : `<div class="cmark c-${p.category} ${(CAT_INFO[p.category] || {}).shape || "dot"}" data-i="${i}">`
                + `<i></i><b>${esc(p.name.split(" (")[0])}</b></div>` }),
        }).addTo(layer).on("click", () => open(i));
      });
      drawList();
      /* 처음 한 번만 서울 중구~양재를 담아 보여 드립니다.
         자료가 전국으로 퍼지면 자동으로 전부 맞추는 것이 오히려 불편합니다 —
         보시던 자리를 지키고, 전체를 보고 싶으실 땐 「전체 보기」를 누르시면 됩니다. */
      /* 지도 크기가 0 일 때 fitBounds 를 부르면 줌이 0(세계 전체)으로 떨어지고,
         그 줌에는 상세 타일이 없어 「Map data not yet available」 만 깔립니다.
         크기가 잡힐 때까지 기다렸다 맞춥니다. */
      if (firstFit) fitHome();
      setTimeout(() => map.invalidateSize(), 100);
    });
  }

  /** 오른쪽 목록 — 분류별로 묶어서 보여준다 */
  function rowHtml(p, i, dot) {
    const can = mayEdit(p), home = homeOf(p);
    return `<div class="plitem">
          <div class="plrow" data-i="${i}"${can ? ' draggable="true" title="끌어서 다른 목록이나 오른쪽 레이어에 놓으면 옮겨집니다"' : ""}>
            ${can ? `<button class="plmark" data-i="${i}" title="레이어 바꾸기">${dot}</button>` : dot}
            <button class="plname" data-i="${i}" title="${esc(p.name)}">${esc(p.name)}</button>
            ${can && canAdd ? `<button class="pledit" data-i="${i}" title="내용 고치기">✎</button>` : ""}
            ${can ? `<button class="pldel" data-i="${i}" title="이 장소 지우기">✕</button>` : ""}
          </div>
          ${can ? `<div class="plpick" data-i="${i}">` + catsFor(p).map(([ck, cv]) =>
            `<button class="plchip c-${ck}${ck === home ? " on" : ""}" data-i="${i}" data-c="${ck}">` +
            `<span class="lydot ${(CAT_INFO[ck] || {}).shape || "dot"} c-${ck}"><i></i></span>${cv}</button>`
          ).join("") + `</div>` : ""}
        </div>`;
  }
  /* 켜 둔 맛집지도 층 — 머리줄을 달고 그 아래 장소를 늘어놓습니다 */
  const fullName = (L2) => {
    const mum = L2.parent && foodAll.find((x) => x.key === L2.parent);
    return (mum ? mum.name.replace(/ \(.*\)$/, "") + " › " : "") + L2.name;
  };
  /** 파일에 박힌 지도 장소 줄들 */
  const pinHtml = (pins, dot) => pins.map(([L2, n]) => [L2, n, L2.places[n]]).map(([L2, n, p]) =>
    `<div class="plitem"><div class="plrow"` +
    (isAdmin ? ` draggable="true" title="끌어서 다른 목록이나 오른쪽 레이어에 놓으면 옮겨집니다"` : "") + `>${dot}` +
    `<button type="button" class="plfood" data-k="${esc(L2.key)}" data-n="${n}" title="${esc(p.n)}">` +
    `<b>${esc(p.n)}</b>${p.d ? `<small>${esc(p.d)}</small>` : ""}</button></div></div>`).join("");
  function embedHtml(L2) {
    const dot = `<span class="lydot"><i style="background:${esc(L2.color)}"></i></span>`;
    return `<div class="plcat plembed" data-k="${esc(L2.key)}">${dot}${esc(fullName(L2))}<em>${countOf(L2)}</em></div>` +
      places.map((p, i) => (p.embed === L2.key ? rowHtml(p, i, dot) : "")).join("") +
      pinHtml(pinsOf(EM_MARK + L2.key), dot);
  }
  const delAsk = (p) => (p.post_id
    ? `「${p.name}」 을 옮기기 전으로 되돌릴까요?\n맛집지도의 원래 레이어에 다시 나타납니다.`
    : `「${p.name}」 을 지도에서 지울까요?`);

  function drawList() {
    const box = document.getElementById("plist");
    const listed = places.filter(p => !p.builtin && !p.embed);
    const total = listed.length;
    const embeds = foodLayers.filter((L2) => foodOn.has(L2.key));
    /* 분류에 합쳐 들어온 지도 장소 */
    const catPins = Object.fromEntries(CATS.filter(([k]) => shown.has(k)).map(([k]) => [k, pinsOf(k)]));
    const pinned = Object.values(catPins).reduce((n, x) => n + x.length, 0);
    const oldBody = box.querySelector(".plbody");
    const keep = oldBody ? oldBody.scrollTop : 0;        // 다시 그려도 보던 자리를 지킵니다
    if (!total && !embeds.length && !pinned) {
      box.innerHTML = '<div class="pltitle">회원이 올린 장소 0곳</div>' +
        '<div class="plempty">' + (loadError
          ? esc(loadError)
          : "아직 없습니다.<br>아래에서 올려주세요.") + "</div>";
      return;
    }
    const canAny = places.some(p => !p.builtin && ((user && p.created_by === user.id) || isAdmin));
    let html = '<div class="pltitle">회원이 올린 장소 ' + total + '곳'
             + (embeds.length || pinned ? '<em>지도 ' +
                 embeds.reduce((n, L2) => n + countOf(L2), pinned) + '곳</em>' : '')
             + '</div><div class="plbody">'
             + (loadError ? '<div class="plempty">' + esc(loadError) + '</div>' : '');
    /* 왼쪽 목록도 오른쪽 레이어와 같은 차례로 늘어놓습니다 */
    const order = rowsOf("u").concat(rowsOf("f")).map((n) => n.id);
    CATS.forEach(([k]) => { if (order.indexOf(k) < 0) order.push(k); });
    order.push(NONE);
    for (const k of order) {
      if (isEmbed(k)) {
        if (foodOn.has(embedBy(k).key) && (countOf(embedBy(k)) || !isPack(k))) html += embedHtml(embedBy(k));
        continue;
      }
      const v = esc(CAT_NAME[k] || k);
      const rows = places.map((p, i) => ({ p, i }))
                         .filter(x => !x.p.builtin && !x.p.embed && x.p.category === k);
      const pins = catPins[k] || [];
      if (!rows.length && !pins.length) continue;
      html += `<div class="plcat c-${k}" data-c="${k}">
        <span class="lydot ${(CAT_INFO[k] || {}).shape || "dot"} c-${k}"><i></i></span>
        ${v}<em>${rows.length + pins.length}</em></div>`;
      const dot = `<span class="lydot ${(CAT_INFO[k] || {}).shape || "dot"} c-${k}"><i></i></span>`;
      html += rows.map(({ p, i }) => rowHtml(p, i, dot)).join("") + pinHtml(pins, dot);
    }
    box.innerHTML = html + '</div><button type="button" class="plmore" id="plMore">▼ 길게 보기</button>';
    box.querySelector(".plbody").scrollTop = keep;
    box.querySelectorAll(".plfood").forEach((b) => b.addEventListener("click", () => {
      const L2 = foodAll.find((x) => x.key === b.dataset.k);
      const p = L2.places[+b.dataset.n];
      box.querySelectorAll(".plfood.on").forEach((x) => x.classList.remove("on"));
      b.classList.add("on");
      map.setView([p.lat, p.lng], 16);
      foodMake(L2).marks[+b.dataset.n].openPopup();
    }));
    const more = document.getElementById("plMore");
    const row = document.querySelector(".maprow");
    const sync = () => { more.textContent = row.classList.contains("tall") ? "▲ 접기" : "▼ 길게 보기"; };
    sync();
    more.addEventListener("click", () => {
      row.classList.toggle("tall");
      sync();
      setTimeout(() => map.invalidateSize(), 150);
    });

    box.querySelectorAll(".plname").forEach(b => b.addEventListener("click", () => {
      const p = places[+b.dataset.i];
      map.setView([p.lat, p.lng], 16);
      open(+b.dataset.i);
    }));
    // 앞의 표시를 누르면 분류 고르는 칸이 바로 열립니다
    box.querySelectorAll(".plmark").forEach(b => b.addEventListener("click", (e) => {
      e.stopPropagation();
      const wrap = b.closest(".plitem");
      const open = wrap.classList.contains("picking");
      box.querySelectorAll(".plitem").forEach(x => x.classList.remove("picking"));
      if (!open) wrap.classList.add("picking");
    }));
    box.querySelectorAll(".plchip").forEach(b => b.addEventListener("click", (e) => {
      e.stopPropagation();
      b.closest(".plitem").classList.remove("picking");
      moveTo({ p: places[+b.dataset.i] }, b.dataset.c);
    }));

    // 줄을 끌어 오른쪽 레이어나 목록 안 머리줄에 놓습니다
    box.querySelectorAll('.plrow[draggable="true"]').forEach(row => {
      row.addEventListener("dragstart", (e) => {
        const f = row.querySelector(".plfood");
        drag = f ? { L2: foodAll.find((x) => x.key === f.dataset.k), n: +f.dataset.n }
                 : { p: places[+row.dataset.i] };
        row.classList.add("dragging");
        document.getElementById("mlayers").classList.add("target");
        try { e.dataTransfer.setData("text/plain", row.textContent.trim()); } catch (err) {}
        e.dataTransfer.effectAllowed = "move";
      });
      row.addEventListener("dragend", () => {
        row.classList.remove("dragging");
        document.getElementById("mlayers").classList.remove("target");
        document.querySelectorAll(".mapside .over").forEach(c => c.classList.remove("over"));
        drag = null;
      });
    });
    /* 머리줄뿐 아니라 그 아래 장소들 위에 놓아도 그 레이어로 들어갑니다 */
    box.querySelectorAll(".plcat").forEach(head => {
      const to = head.dataset.c || EM_MARK + head.dataset.k;
      const part = [head];
      for (let x = head.nextElementSibling; x && x.classList.contains("plitem"); x = x.nextElementSibling) part.push(x);
      part.forEach((x) => dropZone(x, to, part));
    });

    box.querySelectorAll(".pledit").forEach(b => b.addEventListener("click", (e) => {
      e.stopPropagation();
      startEdit(places[+b.dataset.i]);
    }));
    box.querySelectorAll(".pldel").forEach(b => b.addEventListener("click", async () => {
      const p = places[+b.dataset.i];
      if (!confirm(delAsk(p))) return;
      b.disabled = true;
      if (p.storage_path) await sb.storage.from("map").remove([p.storage_path]);
      const { error } = await sb.from("map_places").delete().eq("id", p.id);
      if (error) { alert("지우기 실패: " + error.message); b.disabled = false; return; }
      draw();
    }));
  }

  // ── 장소 안내 창 ──
  const modal = document.getElementById("pmodal");
  const close = () => modal.classList.remove("on");
  document.getElementById("pClose").addEventListener("click", close);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });

  function open(i) {
    const p = places[i];
    if (!p) return;
    document.getElementById("pCat").textContent =
      (p.embed ? (embedOf(EM_MARK + p.embed) || {}).name : CAT_NAME[p.category]) || "";
    document.getElementById("pName").textContent = p.name;
    document.getElementById("pAddr").textContent = p.address || "";
    document.getElementById("pJp").textContent = p.jp || "";
    const img = document.getElementById("pImg");
    if (p.image_url) { img.src = p.image_url; img.style.display = ""; } else img.style.display = "none";
    document.getElementById("pNote").textContent = p.note || "";
    document.getElementById("pNoteBox").style.display = p.note ? "" : "none";
    document.getElementById("pMemo").textContent = p.memory || "";
    document.getElementById("pMemoBox").style.display = p.memory ? "" : "none";
    document.getElementById("pWays").innerHTML =
      (p.ways || []).map(w => `<li>${w}</li>`).join("");
    // 이름으로 찾아야 구글 지도에 가게 정보·메뉴·사진·후기가 함께 나옵니다
    const gq = [p.name, (p.address || "").split(",").slice(0, 3).join(" ")]
                 .filter(Boolean).join(" ").trim();
    const gmap = gq
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(gq)}`
      : `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;
    document.getElementById("pMap").href = gmap;
    document.getElementById("pDir").href = gq
      ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(gq)}`
      : `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
    const post = document.getElementById("pPost");
    if (false) { /* 연결할 게시판이 없습니다 */ }
    else post.style.display = "none";
    const who = document.getElementById("pWho");
    const when = p.created_at ? String(p.created_at).slice(0, 10).replace(/-/g, ".") : "";
    who.innerHTML = p.builtin ? ""
      : p.owner_admin ? `<b>관리자</b>${when ? " · " + when : ""} 가 올린 장소입니다`
      : p.owner_name ? `<b>공유자(${esc(p.owner_name)})</b>${when ? " · " + when : ""} 가 올린 장소입니다`
      : (when ? when + " 에 올라온 장소입니다" : "");
    /* ── My Favorite ──
       올린 사람이나 관리자만 켜고 끕니다.
       종합 갈래에서 「My Favorite 만」 으로 골라 볼 수 있습니다. */
    const fav = document.getElementById("pFav");
    const canFav = !p.builtin && ((user && p.created_by === user.id) || isAdmin);
    fav.style.display = canFav ? "" : (p.fav ? "" : "none");
    fav.classList.toggle("on", !!p.fav);
    fav.textContent = (p.fav ? "★" : "☆") + " My Favorite";
    fav.disabled = !canFav;
    fav.onclick = async () => {
      if (!canFav) return;
      const next = !p.fav;
      fav.disabled = true;
      const { error } = await sb.from("map_places").update({ fav: next }).eq("id", p.id);
      fav.disabled = false;
      if (error) {
        alert(/column|schema cache/i.test(error.message || "")
          ? "My Favorite 칸이 아직 없습니다 — auth/map_fav.sql 을 한 번 돌려 주세요."
          : "바꾸지 못했습니다: " + error.message);
        return;
      }
      p.fav = next;
      fav.classList.toggle("on", next);
      fav.textContent = (next ? "★" : "☆") + " My Favorite";
      draw();
    };

    // 분류 바꾸기 — 바꾸면 지도 표시도 그 분류의 기호로 바뀝니다
    const sel = document.getElementById("pCatSel");
    const canCat = !p.builtin && ((user && p.created_by === user.id) || isAdmin);
    sel.style.display = canCat ? "" : "none";
    if (canCat) {
      const opt = (v, t) => `<option value="${esc(v)}"${v === homeOf(p) ? " selected" : ""}>${t}</option>`;
      sel.innerHTML = (homeOf(p) === NONE ? opt(NONE, CAT_NAME[NONE]) : "") +
        catsFor(p).map(([k, v]) => opt(k, v)).join("") +
        (foodLayers.length ? `<optgroup label="${esc(foodTitle)}">` +
          foodLayers.map((L2) => opt(EM_MARK + L2.key, esc(fullName(L2)))).join("") + "</optgroup>" : "");
      sel.onchange = () => { close(); moveTo({ p }, sel.value); };
    }
    const mv = document.getElementById("pMove");
    const canEdit = !p.builtin && ((user && p.created_by === user.id) || isAdmin);
    mv.style.display = canEdit ? "" : "none";
    mv.onclick = () => startMove(i);

    /* ── 내용 고치기 (이름 · 특징 · 추천사유) ── */
    const editWrap = document.getElementById("pEdit");
    const editBtn  = document.getElementById("pEditBtn");
    const eMsg     = document.getElementById("eMsg");
    editBtn.style.display = canEdit ? "" : "none";
    editWrap.style.display = "none";           // 열 때는 늘 접힌 채로
    eMsg.textContent = "";

    function showEdit(on) {
      editWrap.style.display = on ? "" : "none";
      // 고치는 동안에는 읽는 칸과 아래 단추줄을 감춥니다
      document.getElementById("pNoteBox").style.display = on ? "none" : (p.note ? "" : "none");
      document.getElementById("pMemoBox").style.display = on ? "none" : (p.memory ? "" : "none");
      document.getElementById("pFoot").style.display = on ? "none" : "";
      document.getElementById("pName").style.display = on ? "none" : "";
      if (on) {
        document.getElementById("eName").value = p.name || "";
        document.getElementById("eNote").value = p.note || "";
        document.getElementById("eMemo").value = p.memory || "";
        eMsg.textContent = "";
        document.getElementById("eName").focus();
      }
    }
    editBtn.onclick = () => showEdit(true);
    document.getElementById("eCancel").onclick = () => showEdit(false);

    document.getElementById("eSave").onclick = async (ev) => {
      const name = document.getElementById("eName").value.trim();
      const note = document.getElementById("eNote").value.trim();
      const memo = document.getElementById("eMemo").value.trim();
      if (!name) { eMsg.textContent = "이름은 비워둘 수 없습니다."; return; }
      ev.target.disabled = true;
      eMsg.textContent = "저장하는 중…";
      const { error } = await sb.from("map_places")
        .update({ name, note: note || null, memory: memo || null })
        .eq("id", p.id);
      ev.target.disabled = false;
      if (error) {
        const m = error.message || "";
        eMsg.textContent = /row-level security|policy/i.test(m)
          ? "고칠 권한이 없습니다. 본인이 올린 장소만 고칠 수 있습니다."
          : "저장하지 못했습니다: " + m;
        return;
      }
      // 화면에 바로 반영합니다 (다시 불러오지 않아도 되도록)
      p.name = name; p.note = note || null; p.memory = memo || null;
      document.getElementById("pName").textContent = p.name;
      document.getElementById("pNote").textContent = p.note || "";
      document.getElementById("pMemo").textContent = p.memory || "";
      showEdit(false);
      draw();                                   // 지도 표시의 이름표도 새로
    };
    const del = document.getElementById("pDel");
    const mine = !p.builtin && user && p.created_by === user.id;
    del.style.display = (mine || (isAdmin && !p.builtin)) ? "" : "none";
    del.onclick = async () => {
      if (!confirm(delAsk(p))) return;
      if (p.storage_path) await sb.storage.from("map").remove([p.storage_path]);
      const { error } = await sb.from("map_places").delete().eq("id", p.id);
      if (error) { alert("지우기 실패: " + error.message); return; }
      close(); draw();
    };
    modal.classList.add("on");
  }

  /** 한국 주소는 도로명·지번이 섞여 들어오므로, 여러 형태로 바꿔가며 찾아본다 */
  async function geocode(raw) {
    const one = async (q, extra = "") => {
      try {
        const u = "https://nominatim.openstreetmap.org/search?format=json&limit=1"
                + "&addressdetails=1&extratags=1&namedetails=1&accept-language=ko"
                + "&countrycodes=kr" + extra + "&q=" + encodeURIComponent(q);
        const j = await fetch(u, { headers: { Accept: "application/json" } }).then(r => r.json());
        return (j && j[0]) || null;
      } catch (e) { return null; }
    };
    const base = String(raw || "").trim();
    if (!base) return null;
    const ka = (await kakaoAddr(base))[0] || (await kakaoPlaces(base))[0];
    if (ka) return ka;
    const tries = [base];
    // 우편번호(06236 / 서울 06236)는 빼고
    const nozip = base.replace(/\b\d{5}\b/g, "").trim();
    if (nozip && nozip !== base) tries.push(nozip);
    // 괄호 안 참고사항 (예: "…로 12 (역삼동, 대륭빌딩)") 은 빼고
    const noparen = nozip.replace(/[([（][^)\]）]*[)\]）]/g, "").trim();
    if (noparen && noparen !== nozip) tries.push(noparen);
    // 층·호·동 표기 (3층, 201호, 101동) 는 빼고
    const nofloor = noparen.replace(/\s*\d+\s*(층|호|동)\b/g, "").trim();
    if (nofloor && nofloor !== noparen) tries.push(nofloor);
    // 건물번호를 뒤에서부터 덜어내며 (…대로 123-4 → …대로 123 → …대로)
    let cut = nofloor || noparen || nozip;
    for (let i = 0; i < 3; i++) {
      const m = cut.match(/^(.*?)[\s]*\d+(-\d+)?$/);
      if (!m || !m[1]) break;
      cut = m[1].trim();
      if (cut.length > 3) tries.push(cut);
    }
    // 서울이 안 적혀 있으면 붙여서도 한 번
    if (!/서울/.test(base)) tries.push("서울 " + base);

    for (const q of [...new Set(tries)].filter(Boolean)) {
      const hit = await one(q);
      if (hit) return hit;
    }
    // 그래도 없으면 자동완성 검색으로 한 번 더 — 서울 도심 쪽을 우선으로
    try {
      const u = "https://photon.komoot.io/api/?limit=1&lang=en&lat=37.5665&lon=126.9780"
              + "&location_bias_scale=0.6&q=" + encodeURIComponent(base);
      const j = await fetch(u, { headers: { Accept: "application/json" } }).then(r => r.json());
      const ft = (j.features || []).find(f => (f.properties || {}).countrycode === "KR")
              || (j.features || [])[0];
      if (ft && (ft.properties || {}).countrycode === "KR") {
        const c = ft.geometry.coordinates;
        return { lat: c[1], lon: c[0], display_name: base, extratags: {},
                 class: ft.properties.osm_key, type: ft.properties.osm_value, address: {} };
      }
    } catch (e) {}
    return null;
  }

  // ── 지도를 눌러 위치를 직접 찍기 ──
  //    주소 검색이 잘 안 될 때 지도를 확대해 원하는 자리를 찍으시면 됩니다.
  let pinMode = false, pin = null;
  {
    const btn = document.getElementById("apPin");
    const msgEl = () => document.getElementById("apMsg");
    const setMode = (on) => {
      pinMode = on;
      btn.classList.toggle("on", on);
      btn.textContent = on ? "📍 지도를 누르세요 (끄기)" : "📍 지도에서 찍기";
      document.getElementById("cmap").style.cursor = on ? "crosshair" : "";
      if (on) {
        msgEl().textContent = "지도를 확대해서 원하는 자리를 누르세요. 표시를 끌어 옮길 수도 있습니다.";
        document.querySelector(".mapbox").scrollIntoView({ behavior: "smooth", block: "center" });
      }
    };
    btn.addEventListener("click", () => setMode(!pinMode));

    // 적어 넣은 주소로 찾아 지도에 찍기
    document.getElementById("apFind").addEventListener("click", async () => {
      const addrEl = document.getElementById("apAddr");
      const q = addrEl.value.trim();
      if (!q) { msgEl().textContent = "먼저 주소를 적어주세요."; return; }
      const fb = document.getElementById("apFind");
      fb.disabled = true; msgEl().textContent = "주소로 위치를 찾는 중…";
      const hit = await geocode(q);
      fb.disabled = false;
      if (!hit) {
        msgEl().textContent = "그 주소를 찾지 못했습니다. ［📍 지도에서 찍기］ 로 직접 눌러주세요.";
        setMode(true);
        return;
      }
      const ll = { lat: parseFloat(hit.lat), lng: parseFloat(hit.lon) };
      picked = { lat: ll.lat, lon: ll.lng };
      map.setView([ll.lat, ll.lng], 17);
      if (pin) pin.setLatLng(ll);
      else {
        pin = L.marker(ll, { draggable: true, zIndexOffset: 900,
          icon: L.divIcon({ className: "", iconSize: [0, 0],
            html: '<div class="cmark pinmark"><i></i><b>여기</b></div>' }) }).addTo(map);
        pin.on("dragend", () => {
          const p = pin.getLatLng();
          picked = { lat: p.lat, lon: p.lng };
          reverse(p.lat, p.lng);
        });
      }
      const noteEl = document.getElementById("apNote");
      const kind = kindOf(hit);
      if (kind && !noteEl.value.trim()) noteEl.value = `(${kind})`;
      msgEl().textContent = "지도에 찍었습니다. 자리가 다르면 표시를 끌어 옮기거나 ［📍 지도에서 찍기］ 로 다시 눌러주세요.";
      document.querySelector(".mapbox").scrollIntoView({ behavior: "smooth", block: "center" });
    });

    async function reverse(lat, lng) {
      const addrEl = document.getElementById("apAddr");
      const noteEl = document.getElementById("apNote");
      addrEl.value = "위치를 확인하는 중…";
      try {
        const u = "https://nominatim.openstreetmap.org/reverse?format=json&zoom=18"
                + "&addressdetails=1&extratags=1&namedetails=1&accept-language=ko"
                + `&lat=${lat}&lon=${lng}`;
        const h = await fetch(u, { headers: { Accept: "application/json" } }).then(r => r.json());
        addrEl.value = (h && h.display_name) || `위도 ${lat.toFixed(5)}, 경도 ${lng.toFixed(5)}`;
        const kind = h ? kindOf(h) : "";
        if (kind && !noteEl.value.trim()) noteEl.value = `(${kind})`;
      } catch (e) {
        addrEl.value = `위도 ${lat.toFixed(5)}, 경도 ${lng.toFixed(5)}`;
      }
      msgEl().textContent = `위치를 찍었습니다. 이름과 추천사유를 적고 ［${document.getElementById("apGo").textContent}］ 단추를 눌러주세요.`;
    }

    window.__utkSetPin = (ll) => {
      picked = { lat: ll.lat, lon: ll.lng };
      if (pin) pin.setLatLng(ll);
      else {
        pin = L.marker(ll, { draggable: true, zIndexOffset: 900,
          icon: L.divIcon({ className: "", iconSize: [0, 0],
            html: '<div class="cmark pinmark"><i></i><b>여기</b></div>' }) }).addTo(map);
        pin.on("dragend", () => {
          const p = pin.getLatLng();
          picked = { lat: p.lat, lon: p.lng };
          reverse(p.lat, p.lng);
        });
      }
      reverse(ll.lat, ll.lng);
    };
    window.__utkClearPin = () => {
      if (pin) { map.removeLayer(pin); pin = null; }
      setMode(false);
    };
    map.on("click", (e) => { if (pinMode) window.__utkSetPin(e.latlng); });
  }

  // ── 상호명을 적으면 주소 후보를 보여준다 ──
  let picked = null;                     // 후보에서 고른 위치 (있으면 다시 찾지 않습니다)
  {
    const nameEl = document.getElementById("apName");
    const addrEl = document.getElementById("apAddr");
    const sug = document.getElementById("apSug");
    // 서울과 그 언저리 — 이 네모 안에서 먼저 찾습니다
    const SEOUL = "&viewbox=126.55,37.85,127.35,37.35&bounded=1";
    let timer = null, lastQ = "";

    const hide = () => { sug.classList.remove("on"); sug.innerHTML = ""; };
    addrEl.addEventListener("input", () => { picked = null; });      // 직접 고치면 다시 찾습니다
    document.addEventListener("click", (e) => { if (!sug.contains(e.target) && e.target !== nameEl) hide(); });

    /** OpenStreetMap 에 없는 이름은 위키백과에서 좌표(또는 영어 이름)를 얻어 다시 찾습니다 */
    async function viaWiki(q) {
      const api = (host, p) => fetch(`https://${host}/w/api.php?origin=*&format=json&` + p)
                                 .then(r => r.json()).catch(() => null);
      const sr = await api("ko.wikipedia.org",
        "action=query&list=search&srlimit=3&srsearch=" + encodeURIComponent(q));
      const hits = (sr && sr.query && sr.query.search) || [];
      if (!hits.length) return [];
      const titles = hits.map(h => h.title);
      const info = await api("ko.wikipedia.org",
        "action=query&prop=coordinates|langlinks&lllang=en&lllimit=1&titles="
        + encodeURIComponent(titles.join("|")));
      const pages = (info && info.query && info.query.pages) || {};
      const out = [];
      for (const key of Object.keys(pages)) {
        const p = pages[key];
        const en = p.langlinks && p.langlinks[0] && p.langlinks[0]["*"];
        const co = p.coordinates && p.coordinates[0];
        out.push({ ko: p.title, alt: en, lat: co && co.lat, lon: co && co.lon });
      }
      return out.filter(x => x.alt || (x.lat && x.lon));
    }

    /** Photon — 일부만 쳐도 찾아주는 자동완성 검색 */
    async function photon(q) {
      try {
        const u = "https://photon.komoot.io/api/?limit=8&lang=en"
                + "&lat=37.5665&lon=126.9780&location_bias_scale=0.6"
                + "&q=" + encodeURIComponent(q);
        const j = await fetch(u, { headers: { Accept: "application/json" } }).then(r => r.json());
        return (j.features || []).filter(ft => (ft.properties || {}).countrycode === "KR").map(ft => {
          const p = ft.properties || {};
          const c = (ft.geometry && ft.geometry.coordinates) || [];
          const line = [p.housenumber, p.street, p.district, p.city, p.state, p.country]
                         .filter(Boolean).join(", ");
          return {
            lat: c[1], lon: c[0],
            name: p.name || p.street || "",
            display_name: [p.name, line].filter(Boolean).join(", "),
            class: p.osm_key, type: p.osm_value,
            address: { suburb: p.district, city: p.city },
            namedetails: { name: p.name },
            extratags: {},
            _photon: true,
          };
        }).filter(x => x.lat && x.lon && x.display_name);
      } catch (e) { return []; }
    }

    async function nomi(q) {
      const u = "https://nominatim.openstreetmap.org/search?format=json&limit=6"
              + "&addressdetails=1&extratags=1&namedetails=1&accept-language=ko"
              + SEOUL + "&q=" + encodeURIComponent(q);
      try { return await fetch(u, { headers: { Accept: "application/json" } }).then(r => r.json()); }
      catch (e) { return []; }
    }

    async function look(q) {
      if (q.length < 2 || q === lastQ) return;
      lastQ = q;
      sug.innerHTML = '<div class="apsmsg">주소를 찾는 중…</div>';
      sug.classList.add("on");
      const late = () => q !== lastQ;        // 그새 더 적으셨으면 옛 답은 버립니다
      let list = await kakaoPlaces(q);       // 국내 상호는 여기서 거의 다 나옵니다
      if (!list.length) list = await kakaoAddr(q);
      if (late()) return;
      if (!list.length) list = await photon(q);            // 일부만 쳐도 찾아주는 검색
      if (!list.length) list = await nomi(q);  // 그래도 없으면 정밀 검색
      // 한글로 적으셨는데 못 찾으면 위키백과로 다른 이름·좌표를 찾아 다시 검색합니다
      if ((!list || !list.length) && /[가-힣]/.test(q)) {
        sug.innerHTML = '<div class="apsmsg">다른 이름으로 다시 찾는 중…</div>';
        const wk = await viaWiki(q);
        for (const w of wk) {
          if (w.alt) {
            const r = await nomi(w.alt);
            if (r && r.length) { list = r; break; }
          }
        }
        // 그래도 없으면 위키백과 좌표로 주소를 되찾습니다
        if ((!list || !list.length) && wk.length) {
          const w = wk.find(x => x.lat && x.lon);
          if (w) {
            try {
              const ru = "https://nominatim.openstreetmap.org/reverse?format=json&zoom=18"
                       + "&addressdetails=1&extratags=1&accept-language=ko"
                       + `&lat=${w.lat}&lon=${w.lon}`;
              const rv = await fetch(ru, { headers: { Accept: "application/json" } }).then(r => r.json());
              if (rv && rv.display_name) {
                rv.name = w.ko;
                list = [rv];
              }
            } catch (e) {}
          }
        }
      }
      if (late()) return;
      if (!list || !list.length) {
        sug.innerHTML = '<div class="apsmsg">찾지 못했습니다.<br>' +
          '<a href="https://map.naver.com/p/search/' + encodeURIComponent(q) + '" target="_blank" rel="noopener">' +
          '<b>네이버지도에서 「' + esc(q) + '」 찾기 →</b></a> 로 주소를 보고 옆 칸에 붙여넣으시거나, ' +
          '아래 <b>📍 지도에서 찍기</b> 로 자리를 직접 짚어주세요.</div>';
        return;
      }
      sug.innerHTML = list.map((h, i) => {
        const head = (h.name || h.display_name.split(",")[0]).trim();
        return `<button type="button" class="apsitem" data-i="${i}">` +
               `<b>${esc(head)}${h._kind ? `<em>${esc(h._kind)}</em>` : ""}</b>` +
               `<span>${esc(h.display_name)}${h._tel ? " · " + esc(h._tel) : ""}</span></button>`;
      }).join("");
      sug.querySelectorAll(".apsitem").forEach(b => b.addEventListener("click", async () => {
        const h = list[+b.dataset.i];
        addrEl.value = h.display_name;
        picked = { lat: parseFloat(h.lat), lon: parseFloat(h.lon) };
        /* 고른 자리를 지도에 짚어 보여 줍니다 */
        map.setView([picked.lat, picked.lon], 16);
        L.popup().setLatLng([picked.lat, picked.lon])
          .setContent("<b>" + esc(h.name || nameEl.value) + "</b><br>" + esc(h.display_name)).openOn(map);
        if (h._kakao) {
          nameEl.value = lastQ = h.name || nameEl.value;
          const nt = document.getElementById("apNote");
          if (!nt.value.trim() && h._kind) nt.value = `(${h._kind})`;
          hide();
          msgSafe(`주소와 위치를 넣었습니다. ［${document.getElementById("apGo").textContent}］ 단추를 누르시면 됩니다.`);
          return;
        }
        // 「이곳의 특징」을 채워드립니다 (고치셔도 됩니다)
        const noteEl = document.getElementById("apNote");
        let kind = kindOf(h);
        const already = noteEl.value.trim();
        let tags = h.extratags || {};
        if (h._photon) {                      // 자세한 정보를 한 번 더 확인
          try {
            const ru = "https://nominatim.openstreetmap.org/reverse?format=json&zoom=18"
                     + "&addressdetails=1&extratags=1&namedetails=1&accept-language=ko"
                     + `&lat=${h.lat}&lon=${h.lon}`;
            const rv = await fetch(ru, { headers: { Accept: "application/json" } }).then(r => r.json());
            if (rv && !rv.error) { tags = rv.extratags || {}; kind = kindOf(rv) || kind; }
          } catch (e) {}
        }
        const osmDesc = tags["description:ko"] || tags["description"] || "";
        if (!already) noteEl.value = osmDesc || (kind ? `(${kind})` : "");   // 우선 종류만이라도
        hide();
        msgSafe("주소를 넣었습니다. 어떤 곳인지 찾아보는 중…");
        if (!already && !osmDesc) {
          const nm = (h.namedetails && (h.namedetails["name:ko"] || h.namedetails.name))
                   || h.name || (h.display_name || "").split(",")[0];
          describeFromWiki(nm).then(d => {
            const now = noteEl.value.trim();
            if (d && (now === "" || now === kind || now === `(${kind})`)) {   // 손대지 않으셨을 때만
              noteEl.value = kind ? `(${kind}) ${d}` : d;
            }
            msgSafe("특징을 채웠습니다. 맞지 않으면 고쳐주세요. 추억은 원하실 때만 적으시면 됩니다.");
          });
        } else {
          msgSafe("주소를 넣었습니다. 추억은 원하실 때만 적으시면 됩니다.");
        }
      }));
    }
    const msgSafe = (t) => { const m = document.getElementById("apMsg"); if (m) m.textContent = t; };
    nameEl.addEventListener("input", () => {
      clearTimeout(timer);
      const q = nameEl.value.trim();
      if (q.length < 2) { lastQ = ""; hide(); return; }
      timer = setTimeout(() => look(q), 550);        // 타이핑이 멈추면 찾습니다
    });
  }

  // ── 사진 붙여넣기 · 끌어놓기 ──
  {
    const zone = document.getElementById("apDrop");
    const input = document.getElementById("apImg");
    const prev = document.getElementById("apPrev");
    const note = document.getElementById("apImgMsg");
    const setFile = (file) => {
      if (!file || !/^image\//.test(file.type)) return false;
      const dt = new DataTransfer();
      dt.items.add(file);
      input.files = dt.files;
      prev.src = URL.createObjectURL(file);
      prev.style.display = "";
      note.innerHTML = "사진 1장이 준비됐습니다. <b>다시 붙여넣으면 바뀝니다.</b>";
      return true;
    };
    input.addEventListener("change", () => setFile(input.files[0]));
    // 끌어놓기
    ["dragenter", "dragover"].forEach(ev => zone.addEventListener(ev, (e) => {
      e.preventDefault(); e.stopPropagation(); zone.classList.add("on");
    }));
    ["dragleave", "drop"].forEach(ev => zone.addEventListener(ev, (e) => {
      e.preventDefault(); e.stopPropagation(); zone.classList.remove("on");
    }));
    zone.addEventListener("drop", (e) => setFile((e.dataTransfer?.files || [])[0]));
    // 붙여넣기 (화면 어디서 눌러도 이 칸에 들어갑니다)
    window.addEventListener("paste", (e) => {
      const items = [...(e.clipboardData?.items || [])];
      const it = items.find(x => x.kind === "file" && /^image\//.test(x.type));
      if (!it) return;
      const f = it.getAsFile();
      if (f && setFile(f)) {
        e.preventDefault();
        zone.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });
  }

  // ── 올린 장소의 위치를 마우스로 옮기기 ──
  let moving = null;                       // { i, marker, from }
  function startMove(i) {
    const p = places[i], mk = markers[i];
    if (!p || !mk) return;
    close();
    moving = { i, marker: mk, from: mk.getLatLng() };
    mk.dragging && mk.dragging.enable();
    mk.setZIndexOffset(1000);
    const el = mk.getElement && mk.getElement();
    if (el) el.querySelector(".cmark")?.classList.add("moving");
    document.getElementById("moveName").textContent = p.name;
    document.getElementById("moveBar").classList.add("on");
    map.setView(mk.getLatLng(), Math.max(map.getZoom(), 16));
  }
  function endMove(keep) {
    if (!moving) return;
    const { marker, from } = moving;
    marker.dragging && marker.dragging.disable();
    const el = marker.getElement && marker.getElement();
    if (el) el.querySelector(".cmark")?.classList.remove("moving");
    document.getElementById("moveBar").classList.remove("on");
    if (!keep) marker.setLatLng(from);
    moving = null;
  }
  document.getElementById("moveNo").addEventListener("click", () => endMove(false));
  document.getElementById("moveOk").addEventListener("click", async () => {
    if (!moving) return;
    const { i, marker } = moving;
    const p = places[i];
    const ll = marker.getLatLng();
    const btn = document.getElementById("moveOk");
    btn.disabled = true; btn.textContent = "저장 중…";
    const { error } = await sb.from("map_places")
      .update({ lat: ll.lat, lng: ll.lng }).eq("id", p.id);
    btn.disabled = false; btn.textContent = "이 자리로 저장";
    if (error) { alert("위치 저장 실패: " + error.message); return; }
    endMove(true);
    draw();
  });

  // ── 장소 추가 (주소 → 위치 찾기) ──
  const msg = document.getElementById("apMsg");
  const el = (id) => document.getElementById(id);
  function clearForm() {
    picked = null;
    if (window.__utkClearPin) window.__utkClearPin();
    ["apName", "apAddr", "apNote", "apMemo", "apImg"].forEach((id) => { el(id).value = ""; });
    el("apPrev").style.display = "none";
    el("apImgMsg").innerHTML =
      "여기에 <b>붙여넣기(Ctrl+V)</b> 하거나, 사진을 <b>끌어다 놓으세요</b>. 눌러서 고르셔도 됩니다.";
    el("apSug").classList.remove("on");
  }

  /* ── 올린 장소 고치기 ──
     목록의 ✎ 나, 올린 직후 뜨는 「고치기」 를 누르면 이 칸에 그대로 불러옵니다.
     「수정 저장」 을 누르면 새로 올리지 않고 그 장소를 덮어씁니다. */
  function startEdit(p) {
    clearForm();
    regGrp = GRP_LEG[p.grp] ? p.grp : regGrp;
    regCat = p.embed || p.category === NONE ? null : p.category;
    editing = { p, grp: regGrp, cat: regCat };
    tabHtml();
    el("apName").value = p.name || "";
    el("apAddr").value = p.address || "";
    el("apNote").value = p.note || "";
    el("apMemo").value = p.memory || "";
    if (p.image_url) {
      el("apPrev").src = p.image_url;
      el("apPrev").style.display = "";
      el("apImgMsg").innerHTML = "지금 사진입니다. <b>다시 붙여넣으면 바뀝니다.</b>";
    }
    el("addplace").classList.add("editing");
    el("apTtl").textContent = `✎ 「${p.name}」 고치는 중`;
    el("apGo").textContent = "수정 저장";
    el("apCancel").hidden = false;
    msg.textContent = "고친 뒤 ［수정 저장］ 을 눌러주세요. 주소를 바꾸면 위치도 함께 옮겨집니다.";
    el("addplace").scrollIntoView({ behavior: "smooth", block: "center" });
  }
  function endEdit() {
    editing = null;
    clearForm();
    regGrp = GROUPS[GRP] && GRP_LEG[GRP] && !MULTI ? GRP : regGrp;
    if (legOf(regGrp).indexOf(regCat) < 0) regCat = legOf(regGrp)[0];
    tabHtml();
    el("addplace").classList.remove("editing");
    el("apTtl").textContent = "＋ 이 분류에 장소 추가";
    el("apGo").textContent = "지도에 올리기";
    el("apCancel").hidden = true;
  }
  el("apCancel").addEventListener("click", () => { endEdit(); msg.textContent = "고치기를 그만두었습니다. 저장된 내용은 그대로입니다."; });

  /** 저장이 끝난 뒤 — 바로 다시 고칠 수 있는 단추를 곁에 둡니다 */
  function doneMsg(text, row) {
    msg.textContent = text + " ";
    if (!row) return;
    const b = document.createElement("button");
    b.type = "button"; b.className = "apagain"; b.textContent = `✎ 「${row.name}」 고치기`;
    b.addEventListener("click", () => startEdit(homeRow({ ...row })));
    msg.appendChild(b);
  }

  /** 사진 올리기 — { image_url, storage_path } 또는 { error } */
  async function putPhoto(file) {
    msg.textContent = "사진을 올리는 중…";
    /* 긴 변 1600px 로 줄여 올립니다 — 줄여서 작아질 때만 (imgshrink.js) */
    let body = file;
    try { body = (await shrinkImage(file)) || file; } catch (e) { body = file; }
    const ext = body === file ? extOf(file, "jpg") : "jpg";
    const storage_path = `map/${GRP}/${cur}_${Math.random().toString(36).slice(2, 10)}.${ext}`;
    const up = await sb.storage.from("map").upload(storage_path, body,
      body === file ? { cacheControl: "3600" } : { cacheControl: CACHE_SEC, contentType: "image/jpeg" });
    if (up.error) return { error: up.error };
    return { storage_path, image_url: sb.storage.from("map").getPublicUrl(storage_path).data.publicUrl };
  }
  /** 고른 레이어를 표에 적을 모양으로 */
  const layerCols = () => ({
    grp: regGrp,
    category: CUSTOM[regCat] || !regCat ? GROUPS[regGrp].first : regCat,
    org: CUSTOM[regCat] ? LY_MARK + CUSTOM[regCat].name : "ALL",
  });

  async function savePlace() {
    const name = el("apName").value.trim(), addr = el("apAddr").value.trim();
    const note = el("apNote").value.trim(), memo = el("apMemo").value.trim();
    const file = el("apImg").files[0] || null;
    if (!name) { msg.textContent = "장소 이름을 적어주세요."; return; }
    if (!addr) { msg.textContent = "주소를 적어주세요."; return; }
    const ed = editing, old = ed && ed.p;
    const moved = ed && (regGrp !== ed.grp || regCat !== ed.cat);
    if (old && !file && !picked && !moved && name === (old.name || "") && addr === (old.address || "") &&
        note === (old.note || "") && memo === (old.memory || "")) {
      msg.textContent = "바뀐 내용이 없습니다.";
      return;
    }
    let hit = picked ? { lat: picked.lat, lon: picked.lon }
      : old && addr === (old.address || "") ? { lat: old.lat, lon: old.lng } : null;   // 주소가 그대로면 자리도 그대로
    if (!hit) {
      msg.textContent = "주소로 위치를 찾는 중…";
      hit = await geocode(addr);
    }
    if (!hit) {
      msg.textContent = "그 주소를 찾지 못했습니다. 위 ［📍 지도에서 찍기］ 로 위치를 직접 눌러주세요.";
      return;
    }
    const photo = file ? await putPhoto(file) : null;
    if (photo && photo.error) { msg.textContent = "사진 올리기 실패: " + photo.error.message; return; }

    msg.textContent = old ? "저장하는 중…" : "올리는 중…";
    const row = { name, address: addr, note: note || null, memory: memo || null,
                  lat: parseFloat(hit.lat), lng: parseFloat(hit.lon), ...(photo || {}) };
    const r = old
      ? await sb.from("map_places").update({ ...row, ...(moved ? layerCols() : {}) }).eq("id", old.id).select("*")
      : await sb.from("map_places").insert({
          image_url: null, storage_path: null, ...row, ...layerCols(),
          owner_name: (me && me.is_admin) ? "" : ((me && me.name) || ""),
          owner_admin: !!(me && me.is_admin),
          created_by: user.id,
        }).select("*");
    const saved = (r.data || [])[0];
    /* 고칠 권한이 없으면 오류 없이 0줄로 돌아옵니다 */
    if (r.error || (old && !saved)) {
      if (photo) await sb.storage.from("map").remove([photo.storage_path]);
      const m = r.error ? r.error.message || "" : "policy";
      msg.textContent =
        /schema cache|does not exist/i.test(m)
          ? "지도 기능이 아직 켜지지 않았습니다 — auth/map_setup.sql 을 한 번 실행해주세요."
        : /row-level security|policy/i.test(m)
          ? (old ? "고칠 권한이 없습니다. 본인이 올린 장소만 고칠 수 있습니다."
                 : "승인된 회원만 올릴 수 있습니다. 운영진 승인 후 다시 시도해주세요.")
        : (old ? "저장하지 못했습니다: " : "올리기 실패: ") + m;
      return;
    }
    if (old && photo && old.storage_path) await sb.storage.from("map").remove([old.storage_path]);   // 바뀐 옛 사진
    if ((!old || moved) && regCat && !shown.has(regCat)) setOn(regCat, true);   // 꺼둔 분류에 올렸으면 켜서 보여준다
    if (old) endEdit(); else clearForm();
    doneMsg(old ? `「${name}」 을 고쳐 저장했습니다.` : `「${name}」 을 지도에 올렸습니다.`, saved);
    draw();
  }
  el("apGo").addEventListener("click", async () => {
    const lock = [el("apGo"), el("apCancel")];
    lock.forEach((b) => { b.disabled = true; });
    try { await savePlace(); }
    catch (e) { msg.textContent = "저장하지 못했습니다: " + (e && e.message ? e.message : e); }
    lock.forEach((b) => { b.disabled = false; });
  });

  window.addEventListener("resize", () => setTimeout(() => map.invalidateSize(), 120));
  tabHtml();
  draw();
}
