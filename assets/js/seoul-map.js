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

let PAGE = "map.html";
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
      `<a href="${PAGE}?g=${k}"${k === key ? ' class="on" aria-current="page"' : ""}>${GROUPS[k].name}</a>`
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
const EMBED_VER = "202701022100";            // embed-maps.json 을 새로 구우면 함께 올립니다
const LY_MARK = "L:";
/* 맛집지도(심긴 지도)의 장소는 파일에 박혀 있어 그대로는 못 옮깁니다.
   옮기는 순간 map_places 에 한 줄로 옮겨 적고, 원본은 감춥니다.
     org     「E:층열쇠」 = 맛집지도 층에 든 장소
     post_id  어느 원본에서 왔는지 (원본의 이름표) — 그 줄을 지우면 원본이 되살아납니다 */
/* 레이어 자체를 적어 두는 표식 줄 (장소가 아니라 지도·목록에는 안 나옵니다)
     org 「N:제목」  더한 레이어 — 장소가 없어도 모두에게 보이게
     org 「X:열쇠」  관리자가 지운 레이어 — 줄을 없애면 되살아납니다
     org 「X:Q:이름」 관리자가 하나씩 지운 지도 파일 속 장소 (post_id 가 그 장소) — 줄을 없애면 되살아납니다
     org 「X:P:옛 org」 지도 파일에서 옮겨 나온 뒤 지운 장소 — org 를 되돌리면 되살아납니다
     org 「O:목록」  관리자가 끌어서 정한 레이어 차례 · 위아래 관계 · 바꾼 이름 · 색 · 모양 (게시판마다 한 줄)
     org 「M:[[합친 것들],받은 것]」  합친 레이어 — 장소는 그대로 두고 한데 모아 보여만 줍니다. 줄을 없애면 도로 나뉩니다 */
const NEW_MARK = "N:", HID_MARK = "X:", LAY_MARK = "O:", MRG_MARK = "M:", NONE = "_none";
const isSign = (p) => /^[NXOM]:/.test(p.org || "");
const PIN_GONE = "X:Q:", ROW_GONE = "X:P:";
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

/* ── 카카오맵을 바탕에 깔기 ─────────────────────────────────
   카카오맵은 메르카토르가 아니라 중부원점(북위 38°·동경 127°) TM 평면에 그립니다.
   그래서 카카오를 고르면 Leaflet 의 좌표계를 그 평면으로 바꾸고, 카카오 지도를 맨 아래에 깝니다.
   카카오 단계 1~14 는 Leaflet 확대 19~6 과 같습니다 (단계 3 = 1m 가 1점 = 확대 17). */
const TM = (() => {
  const A = 6378137, F = 1 / 298.257222101, E2 = F * (2 - F), EP = E2 / (1 - E2), R = Math.PI / 180;
  const arc = (p) => A * ((1 - E2 / 4 - 3 * E2 ** 2 / 64 - 5 * E2 ** 3 / 256) * p
    - (3 * E2 / 8 + 3 * E2 ** 2 / 32 + 45 * E2 ** 3 / 1024) * Math.sin(2 * p)
    + (15 * E2 ** 2 / 256 + 45 * E2 ** 3 / 1024) * Math.sin(4 * p) - (35 * E2 ** 3 / 3072) * Math.sin(6 * p));
  const M0 = arc(38 * R);
  const go = (lat, lng) => {
    const p = lat * R, c = Math.cos(p), l = (lng - 127) * R;
    /* 아주 먼 나라는 식이 맞지 않으므로 반듯하게 펴 둡니다 — 화면 밖에만 있으면 됩니다 */
    if (Math.abs(lng - 127) > 20) return [A * l, arc(p) - M0];
    const s = Math.sin(p), t = Math.tan(p) ** 2, N = A / Math.sqrt(1 - E2 * s * s), C = EP * c * c, a = l * c;
    return [N * (a + (1 - t + C) * a ** 3 / 6 + (5 - 18 * t + t * t + 72 * C - 58 * EP) * a ** 5 / 120),
      arc(p) - M0 + N * Math.tan(p) * (a * a / 2 + (5 - t + 9 * C + 4 * C * C) * a ** 4 / 24
        + (61 - 58 * t + t * t + 600 * C - 330 * EP) * a ** 6 / 720)];
  };
  return {
    project: (ll) => { const [x, y] = go(ll.lat, ll.lng); return L.point(x, y); },
    unproject: (pt) => {
      let lat = 38, lng = 127;
      for (let i = 0; i < 8; i++) {
        const [x, y] = go(lat, lng);
        lat = Math.max(-85, Math.min(85, lat + (pt.y - y) / A / R));
        lng += (pt.x - x) / (A * Math.cos(lat * R)) / R;
      }
      return L.latLng(lat, lng);
    },
  };
})();
const CRS_KAKAO = L.extend({}, L.CRS.Earth, {
  code: "KAKAO", projection: TM, transformation: new L.Transformation(1, 0, -1, 0), infinite: true,
  scale: (z) => 2 ** (z - 17), zoom: (s) => Math.log2(s) + 17,
});
const inKorea = (c) => c.lat > 32.8 && c.lat < 38.9 && c.lng > 124.3 && c.lng < 132.1;
/** 카카오 지도를 Leaflet 층처럼 — 끌면 따라오고, 확대하는 동안은 늘였다가 끝나면 새로 그립니다 */
const KakaoLayer = L.Layer.extend({
  initialize(type) { this.type = type; },
  onAdd(map) {
    const K = window.kakao.maps, h = this.holder = L.DomUtil.create("div", "kkmap");
    this.box = L.DomUtil.create("div", "", h);
    map.getContainer().prepend(h);
    const c = map.getCenter();
    this.lv = this.level(map.getZoom());
    this.at = c;
    this.k = new K.Map(this.box, { center: new K.LatLng(c.lat, c.lng), level: this.lv, mapTypeId: K.MapTypeId[this.type],
      draggable: false, scrollwheel: false, disableDoubleClick: true, disableDoubleClickZoom: true, keyboardShortcuts: false });
    this.sync();
  },
  onRemove() { this.holder.remove(); this.k = null; },
  getEvents() {
    return { move: this.sync, zoom: this.sync, moveend: this.sync, zoomend: this.sync, viewreset: this.sync,
      zoomanim: (e) => this.stretch(e.center, e.zoom, true),
      resize: () => { this.k.relayout(); this.at = null; this.sync(); } };
  },
  level: (z) => Math.max(1, Math.min(14, 20 - Math.round(z))),
  stretch(c, z, anim) {
    const m = this._map, kz = 20 - this.lv, s = 2 ** (z - kz);
    const d = m.project(c, kz).subtract(m.project(this.at || c, kz)).multiplyBy(s);
    this.box.style.transition = anim ? "transform .25s cubic-bezier(0,0,.25,1)" : "none";
    this.box.style.transform = `translate(${-d.x}px,${-d.y}px) scale(${s})`;
  },
  sync() {
    const m = this._map;
    if (!m || !this.k || m._animatingZoom) return;
    const z = m.getZoom(), c = m.getCenter();
    if (z % 1) { this.stretch(c, z, false); return; }
    const lv = this.level(z);
    if (lv !== this.lv) { this.lv = lv; this.k.setLevel(lv); this.at = null; }
    if (!this.at || !this.at.equals(c, 1e-9)) { this.at = c; this.k.setCenter(new window.kakao.maps.LatLng(c.lat, c.lng)); }
    this.box.style.transition = "none"; this.box.style.transform = "";
  },
});

/* ── 구글 지도 바탕 ──  구글의 공식 타일(Map Tiles API)만 씁니다.
   map-key.js 의 GOOGLE_MAPS_KEY 가 비어 있으면 고르는 칸에 나오지 않습니다. */
const GTILE = "https://tile.googleapis.com/v1/";
let googleKeyWait = null;
const googleKey = () => googleKeyWait || (googleKeyWait =
  import("./map-key.js?v=" + Math.floor(Date.now() / 6e5)).then(m => String(m.GOOGLE_MAPS_KEY || "").trim()).catch(() => ""));
const googleSes = {};
/** 타일을 받을 표(session)를 얻습니다. 안 되면 null → 기본 지도로 보여 줍니다 */
async function googleReady(type) {
  const had = googleSes[type];
  if (had && had.until > Date.now() + 6e5) return had;
  const key = await googleKey();
  if (!key) return null;
  try {
    const body = { mapType: type, language: "ko", region: "KR" };
    if (type === "satellite") body.layerTypes = ["layerRoadmap"];      // 위성사진 위에 길·지명
    const r = await fetch(GTILE + "createSession?key=" + encodeURIComponent(key), {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json();
    if (!r.ok || !j.session) throw new Error((j.error && j.error.message) || "HTTP " + r.status);
    return (googleSes[type] = { key, session: j.session, until: Number(j.expiry) * 1000 || Date.now() + 864e5 });
  } catch (e) {
    console.warn("구글 지도를 열지 못했습니다 — 키, Map Tiles API 사용 설정, 등록한 사이트(https://skyish.kr)를 확인해주세요.", e);
    return null;
  }
}
/** 구글 타일 + 구글 표시와 저작권(보는 자리마다 다름) */
const GoogleLayer = L.TileLayer.extend({
  initialize(ses) {
    this.ses = ses;
    L.TileLayer.prototype.initialize.call(this, GTILE + "2dtiles/{z}/{x}/{y}?session="
      + encodeURIComponent(ses.session) + "&key=" + encodeURIComponent(ses.key), { maxZoom: 19 });
  },
  onAdd(map) {
    L.TileLayer.prototype.onAdd.call(this, map);
    this.mark = L.control({ position: "bottomleft" });
    this.mark.onAdd = () => { const d = L.DomUtil.create("div", "ggmark"); d.textContent = "Google Maps"; return d; };
    this.mark.addTo(map);
    map.on("moveend", this.credit, this);
    this.credit();
  },
  onRemove(map) {
    map.off("moveend", this.credit, this);
    clearTimeout(this.wait);
    this.mark.remove();
    if (this.said) map.attributionControl.removeAttribution(this.said);
    this.said = "";
    L.TileLayer.prototype.onRemove.call(this, map);
  },
  credit() {
    clearTimeout(this.wait);
    this.wait = setTimeout(async () => {
      const m = this._map; if (!m) return;
      const b = m.getBounds(), q = new URLSearchParams({ session: this.ses.session, key: this.ses.key, zoom: Math.round(m.getZoom()),
        north: Math.min(85, b.getNorth()), south: Math.max(-85, b.getSouth()), east: Math.min(180, b.getEast()), west: Math.max(-180, b.getWest()) });
      const j = await fetch("https://tile.googleapis.com/tile/v1/viewport?" + q).then(r => r.ok ? r.json() : null).catch(() => null);
      if (!j || !j.copyright || this._map !== m) return;
      if (this.said) m.attributionControl.removeAttribution(this.said);
      this.said = String(j.copyright).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
      m.attributionControl.addAttribution(this.said);
    }, 400);
  },
});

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
  /* 카카오는 타일 주소가 아니라 카카오 프로그램으로 그립니다 (아래 kakaoLayer) — 국내만 나옵니다 */
  { k: "kakao", n: "카카오맵", sub: "국내", kakao: "ROADMAP" },
  { k: "kakaosat", n: "카카오맵 위성", sub: "국내", kakao: "HYBRID" },
  { k: "google", n: "구글지도", sub: "Google", google: "roadmap" },
  { k: "googlesat", n: "구글지도 위성", sub: "Google", google: "satellite" },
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
      <div class="mapbox"><div id="cmap"></div>
        <button type="button" class="mebtn" id="meBtn" title="내 위치 보기" aria-label="내 위치 보기">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4"/></svg>
        </button>
        <button type="button" class="mebtn boxbtn" id="boxBtn" title="사각형으로 골라 한꺼번에 옮기기" aria-label="사각형으로 골라 한꺼번에 옮기기" hidden>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><rect x="3.5" y="5" width="17" height="14" stroke-dasharray="3.2 2.6"/><circle cx="9" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="15" cy="10" r="1.7" fill="currentColor" stroke="none"/></svg>
        </button>
        <div class="boxpan" id="boxPan" hidden></div>
        <div class="nearbar" id="nearBar" hidden></div>
        <div class="memsg" id="meMsg" role="status" hidden></div></div>
      <aside class="mapside">
        <div class="layers" id="mlayers">
          <button type="button" class="lyall lynone" id="lyNone">☐ 모두 선택 해제</button>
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
        <div class="grip gripmap" id="gripMap" role="separator" aria-orientation="vertical" tabindex="0" aria-label="지도와 장소 목록 사이 너비" title="좌우로 끌어 너비 조정 · 두 번 누르면 처음대로"></div>
        <div class="grip griply" id="gripLy" role="separator" aria-orientation="vertical" tabindex="0" aria-label="장소 목록과 레이어 사이 너비" title="좌우로 끌어 너비 조정 · 두 번 누르면 처음대로"></div>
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
    <button type="button" class="cardbtn" id="apCard">📋 가게 정보 캡처 붙여넣기 <small>구글·네이버지도 화면을 캡처한 뒤 누르면 이름 · 주소 · 특징을 채웁니다</small></button>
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
    <div class="nearrow" id="nearRow">
      <b>🧭 주변찾기</b>
      <span class="nrbtns"><button type="button" data-r="1">1km</button><button type="button" data-r="3">3km</button><button type="button" data-r="5">5km</button><button type="button" data-r="car">🚗 차로 10분</button></span>
      <span class="nrhub"><small>기준</small><button type="button" id="nrMe">◎ 내 위치</button><span id="nrSpots"></span><button type="button" id="nrKeep" title="지금 기준 위치에 이름을 붙여 이 기기에 저장합니다">＋ 위치 등록</button></span>
      <button type="button" class="nrfind" id="nrFind">🔍 검색</button>
      <span class="nrsay" id="nrSay"></span>
    </div>
    <div class="nearbox" id="nearBox" hidden></div>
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
      <div class="pemsg" id="pShot" role="status" style="font-size:14px;line-height:1.6" hidden></div>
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
        <button type="button" class="cardbtn" id="eCard">📋 가게 정보 캡처 붙여넣기 <small>이름 · 주소 · 특징을 채웁니다</small></button>
        <label class="plab" for="eName">이름</label>
        <input type="text" id="eName" maxlength="60">
        <label class="plab" for="eAddr">주소</label>
        <input type="text" id="eAddr" maxlength="160" placeholder="주소를 적거나, 주소 이미지를 Ctrl+V">
        <button type="button" class="cardbtn" id="eShot" style="margin-top:8px" hidden>🖼 올려 둔 사진에서 주소 읽기</button>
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
        <a class="pbtn naver" id="pNaver" href="#" target="_blank" rel="noopener">네이버 지도에서 보기</a>
        <a class="pbtn line" id="pDir" href="#" target="_blank" rel="noopener">길찾기 →</a>
        <a class="pbtn line" id="pPost" href="#" style="display:none;">관련 글 보기</a>
        <button class="pbtn fav" id="pFav" style="display:none;">☆ My Favorite</button>
        <button class="pbtn edit" id="pEditBtn" style="display:none;">✎ 내용 고치기</button>
        <button class="pbtn move" id="pMove" style="display:none;">📍 위치 옮기기</button>
        <button class="pbtn del" id="pDel" style="display:none;">이 장소 지우기</button>
      </div>
      <div class="pemsg" id="pMsg"></div>
      <div class="pwho" id="pWho"></div>
    </div>
  </div>`;

/**
 * MAP 화면을 그린다.
 * @param {string} mountId 지도를 넣을 칸의 id
 */
export async function initMap(mountId = "mapapp", opt = {}) {
  /* opt.page : 갈래 단추가 갈 주소 · opt.app : 어플 화면(foodmap/)인가 */
  if (opt.page) PAGE = opt.page;
  const mount = document.getElementById(mountId);
  if (!mount) return;
  mount.innerHTML = SHELL;

  const GRP = currentGroup();               // hot · urban · estate
  applyGroupChrome(GRP);

  // 주소에 분류가 없으면 그 갈래에 가장 어울리는 분류로 시작합니다
  let cur = new URLSearchParams(location.search).get("cat");
  if (!CAT_NAME[cur]) cur = GROUPS[GRP].first;

  const map = L.map("cmap", { scrollWheelZoom: true, zoomControl: true, minZoom: 5, maxZoom: 19 })
               .setView([37.5665, 126.9780], 11);
  // ── 바탕지도 고르기 ──
  const LS_BASE = opt.app ? "skyish-basemap-app" : "skyish-basemap";
  const baseOf = (k) => BASEMAPS.find((x) => x.k === k);
  let baseLayer = null, baseWant = "", baseLive = "", kakaoDead = false, swapping = false;
  function putBase(b) {
    swapping = true;
    if (baseLayer) map.removeLayer(baseLayer);
    const crs = b.kakao ? CRS_KAKAO : L.CRS.EPSG3857;
    if (map.options.crs !== crs) {             // 보던 자리는 그대로 두고 평면만 바꿉니다
      const c = map.getCenter(), z = map.getZoom();
      map.options.crs = crs;
      map.setView(c, z, { reset: true, animate: false });
    }
    /* 바탕마다 타일이 실제로 있는 확대 한계(native)가 다릅니다.
       밝은 회색(Esri Light Gray)은 16까지뿐이라, 그 너머로 확대하면
       Esri 가 「Map data not yet available」 판을 보냅니다 — 열쇠 문제가 아닙니다.
       maxNativeZoom 을 정해 주면 한계 너머에서는 있는 타일을 늘려 보여 줍니다. */
    baseLayer = b.google ? new GoogleLayer(googleSes[b.google]) : b.kakao ? new KakaoLayer(b.kakao) : L.tileLayer(b.url, {
      maxZoom: 19,
      maxNativeZoom: b.native || b.maxZoom || 19,
      subdomains: b.sd === false ? [] : ["a", "b", "c"],
      attribution: b.att,
    });
    baseLayer.addTo(map);
    if (baseLayer.bringToBack) baseLayer.bringToBack();
    map.getContainer().classList.toggle("onkakao", !!b.kakao);
    baseLive = b.k;
    swapping = false;
  }
  /** 카카오맵은 국내만 나오므로, 해외로 옮겨 가면 기본 지도로 갈았다가 돌아오면 되돌립니다 */
  async function fitBase() {
    if (swapping) return;
    let b = baseOf(baseWant);
    if (b.kakao) {
      if (!kakaoDead && !(window.kakao && window.kakao.maps && window.kakao.maps.Map)) {
        kakaoDead = !(await kakaoReady());
        if (baseWant !== b.k) return;            // 기다리는 사이 다른 지도를 골랐습니다
      }
      if (kakaoDead || !inKorea(map.getCenter()) || map.getZoom() < 6) b = baseOf("osm");
    }
    if (b.google) {
      const ok = await googleReady(b.google);
      if (baseWant !== b.k) return;
      if (!ok) b = baseOf("osm");
    }
    if (b.k !== baseLive) putBase(b);
  }
  function setBase(k) {
    baseWant = (baseOf(k) || baseOf("osm")).k;
    return fitBase();
  }
  const baseSel = document.getElementById("lyBase");
  /* 구글은 열쇠를 넣은 뒤에만 고를 수 있습니다 */
  googleKey().then((key) => { if (!key) baseSel.querySelectorAll('[value^="google"]').forEach(o => o.remove()); });
  baseSel.innerHTML = BASEMAPS.map(b => `<option value="${b.k}">${b.n}</option>`).join("");
  let saved = "";
  try { saved = localStorage.getItem(LS_BASE) || ""; } catch (e) {}
  if (saved === "voyager") saved = "street";   // CARTO 시절 이름을 이어 받습니다
  baseSel.value = baseOf(saved) ? saved : opt.app ? "kakao" : "osm";
  baseSel.addEventListener("change", () => {
    try { localStorage.setItem(LS_BASE, baseSel.value); } catch (e) {}
    setBase(baseSel.value);
  });
  setBase(baseSel.value);
  map.on("moveend", fitBase);

  let hereNow = null;                            // 지금 위치를 한 번 물어봅니다 (주변찾기에서 씁니다)
  // ── 내 위치 ──  위치는 이 기기 화면에만 쓰고 어디에도 보내거나 저장하지 않습니다
  {
    const btn = document.getElementById("meBtn"), say = document.getElementById("meMsg");
    hereNow = () => new Promise((ok, no) => {
      if (!navigator.geolocation) { no(new Error("이 브라우저는 현재 위치를 알려주지 않습니다.")); return; }
      navigator.geolocation.getCurrentPosition((g) => { got(g); ok({ ...me }); },
        (e) => no(new Error(e.code === 1 ? "위치 사용이 막혀 있습니다. 브라우저(휴대폰) 설정에서 위치를 허용해주세요." : "지금 위치를 찾지 못했습니다. 잠시 뒤 다시 눌러주세요.")),
        { enableHighAccuracy: true, maximumAge: 30000, timeout: 15000 });
    });
    let watch = null, me = null, dot = null, ring = null, follow = false, hushT = 0;
    const tell = (t) => {
      say.textContent = t; say.hidden = !t;
      clearTimeout(hushT);
      if (t) hushT = setTimeout(() => { say.hidden = true; }, 6000);
    };
    const go = () => map.setView([me.lat, me.lng], Math.max(map.getZoom(), 16));
    const got = (g) => {
      const first = !me;
      me = { lat: g.coords.latitude, lng: g.coords.longitude };
      if (!dot) {
        ring = L.circle(me, { radius: 1, color: "#2b7de9", weight: 1, fillOpacity: .12, interactive: false }).addTo(map);
        dot = L.marker(me, { interactive: false, keyboard: false, zIndexOffset: 1500,
          icon: L.divIcon({ className: "", iconSize: [0, 0], html: '<div class="medot"></div>' }) }).addTo(map);
      }
      dot.setLatLng(me); ring.setLatLng(me).setRadius(g.coords.accuracy || 1);
      if (first) tell("");
      if (follow) (first ? go() : map.panTo(me));
    };
    const fail = (e) => {
      if (me && e.code !== 1) return;            // 잠깐 끊긴 것은 마지막 자리를 그대로 둡니다
      stop(); follow = false; btn.classList.remove("on");
      tell(e.code === 1 ? "위치 사용이 막혀 있습니다. 휴대폰 설정에서 이 어플(브라우저)의 위치를 허용해주세요."
        : "지금 위치를 찾지 못했습니다. 잠시 뒤 다시 눌러주세요.");
    };
    const start = () => {
      if (watch === null) watch = navigator.geolocation.watchPosition(got, fail, { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 });
    };
    const stop = () => { if (watch !== null) navigator.geolocation.clearWatch(watch); watch = null; };
    let wanted = false;
    const on = () => {
      if (!navigator.geolocation) { tell("이 브라우저는 현재 위치를 알려주지 않습니다."); return; }
      wanted = follow = true; btn.classList.add("on");
      if (me) go(); else tell("현재 위치를 찾는 중…");
      start();
    };
    btn.addEventListener("click", on);
    map.on("dragstart", () => { follow = false; btn.classList.remove("on"); });
    /* 화면을 안 볼 때는 위치를 재지 않습니다 (배터리) */
    document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); else if (wanted) start(); });
    /* 어플에서는 예전에 허용해 두셨으면 열자마자 점을 찍습니다 */
    if (opt.app && navigator.permissions) navigator.permissions.query({ name: "geolocation" })
      .then((s) => { if (s.state === "granted") { wanted = true; start(); } }).catch(() => {});
  }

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
  let gonePins = [];                             // 하나씩 지운 지도 장소들
  let outRows = {};                              // 지도 파일에서 표로 옮겨 적은 줄들 (원본 열쇠 → 줄)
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
  async function moveOut(L2, n, to, quick) {
    const p = L2.places[n], c = CUSTOM[to];
    const t = embedOf(to);
    const grp = t ? (t.grp || "hot") : grpOf(to, MULTI ? L2.grp || "hot" : GRP);
    return sb.from("map_places").insert({
      grp, category: t || c ? GROUPS[grp].first : to,
      org: t ? to : c ? LY_MARK + c.name : "ALL",
      post_id: embedId(L2, n),
      name: p.n, address: p.a || await pinAddr(p, quick), note: p.d || null,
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

  /* 레이어 나무 — [열쇠, 깊이, 판, (바꾼 이름), (바꾼 색), (바꾼 모양)] 을 위에서 아래로 늘어놓은 것.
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
  const isHex = (c) => /^#[0-9a-f]{6}$/i.test(c || "");
  const tintStyle = document.head.appendChild(document.createElement("style"));
  let tints = {};
  /* 고를 수 있는 모양 — 생김새는 seoul-map.css 의 .sh-… 에 있습니다 */
  const SHAPES = { dot: "동그라미", ring: "빈 동그라미", dbl: "이중 동그라미", sq: "사각형", sqo: "빈 사각형", tri: "삼각형", trid: "역삼각형",
                   dia: "마름모", star: "별", hex: "육각형", plus: "십자", heart: "하트" };
  let shapes = {};
  const shOf = (id) => (shapes[id] ? " sh sh-" + shapes[id] : "");
  /** 지금 그 레이어의 색 */
  function colorOf(id) {
    if (isEmbed(id)) return (foodAll.find((L2) => EM_MARK + L2.key === id) || {}).color || "#6b6455";
    if (tints[id]) return tints[id];
    if (CUSTOM[id]) return CUSTOM[id].color;
    /* 기본 분류의 색은 스타일시트에 있습니다 — 잠깐 하나 만들어 읽어 옵니다 */
    const t = document.createElement("span");
    t.className = "lydot c-" + id; t.hidden = true; t.innerHTML = "<i></i>";
    document.body.appendChild(t);
    const m = getComputedStyle(t.firstChild).backgroundColor.match(/\d+/g);
    t.remove();
    return m && m.length === 3 ? "#" + m.map((x) => (+x).toString(16).padStart(2, "0")).join("") : "#6b6455";
  }
  function applyNames() {
    const tint = Object.fromEntries(layout.filter((n) => isHex(n[4])).map((n) => [n[0], n[4]]));
    const nick = Object.fromEntries(layout.filter((n) => n[3]).map((n) => [n[0], n[3]]));
    CATS.forEach((c) => {
      const name = nick[c[0]] || BASE_NAME(c[0]);
      c[1] = esc(name); CAT_NAME[c[0]] = name;
    });
    foodAll.forEach((L2) => {
      if (L2.name0 === undefined) L2.name0 = L2.name;
      L2.name = nick[EM_MARK + L2.key] || L2.name0;
      if (L2.color0 === undefined) L2.color0 = L2.color;
      L2.color = tint[EM_MARK + L2.key] || L2.color0;
    });
    /* 분류와 직접 만든 레이어의 색은 지도 표시까지 한꺼번에 덮어씁니다 */
    tintStyle.textContent = CATS.filter(([k]) => tint[k]).map(([k]) =>
      `.lydot.c-${k} i,.ly.c-${k} .lydot i,.cmark.c-${k} i,.apcat.c-${k} .apdot i{background:${tint[k]} !important;}`).join("");
    tints = tint;
    shapes = Object.fromEntries(layout.filter((n) => SHAPES[n[5]]).map((n) => [n[0], n[5]]));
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
  /* 하위 레이어 접기 — 지도 파일 묶음은 꺼져 있으면 접어 두고, 그 묶음이나 안의 레이어를 켜면 폅니다 */
  const LS_FOLD = "skyish-map-fold2";
  const fold = lsRead(LS_FOLD, {});
  const isPack = (id) => isEmbed(id) && foodAll.some((L2) => L2.parent && EM_MARK + L2.parent === id);
  const isShut = (id) => (id in fold ? fold[id] : isPack(id) && !branch(id).some(([x]) => alive(x) && isOn(x)));
  function setFold(id, shut) { fold[id] = shut; lsWrite(LS_FOLD, fold); }
  /** 켠 레이어는 딸린 것까지 펼쳐 보여 줍니다 */
  function unfold(id) {
    const shut = branch(id).map(([x]) => x).filter((x) => alive(x) && fold[x]);
    shut.forEach((x) => { delete fold[x]; });
    if (shut.length) lsWrite(LS_FOLD, fold);
    drawBoxes();
  }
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
  /** 맨 위 레이어부터의 길 — 「수도권 핫플 › 한식」 (판에 없으면 빈 글) */
  function wayOf(id) {
    for (const sec of ["u", "f"]) {
      const tree = rowsOf(sec), i = tree.findIndex((t) => t.id === id);
      if (i < 0) continue;
      const out = [nameOf(id)];
      for (let k = i - 1, d = tree[i].d; k >= 0 && d > 0; k--) if (tree[k].d < d) { out.unshift(nameOf(tree[k].id)); d = tree[k].d; }
      return out.join(" › ");
    }
    return "";
  }
  /** 고르는 칸의 한 줄 — 수준만큼 들여 쓰고 레이어 판과 같은 표시(★ ● ◆ ○)를 답니다 */
  const layerOpt = (id, d, name) => `<option value="${esc(id)}"${d ? "" : ' style="font-weight:700"'}>` +
    "\u3000".repeat(d) + "★●◆○"[Math.min(d, 3)] + " " + esc(name || nameOf(id) || id) + "</option>";
  const isOn = (id) => (id === "rail" ? railOn : isEmbed(id) ? foodOn.has(id.slice(2)) : shown.has(id));
  const rowEl = (id) => [...document.querySelectorAll("#mlayers .ly[data-id]")].find((x) => x.dataset.id === id);
  function setOn(id, on) {
    if (id === "rail") { if (railOn !== on) { railOn = on; setRail(on); } }
    else if (isEmbed(id)) { if (on) foodOn.add(id.slice(2)); else foodOn.delete(id.slice(2)); }
    else if (on) { shown.add(id); shown.add(NONE); } else shown.delete(id);
    const row = rowEl(id);
    if (row) { row.querySelector("input").checked = on; row.classList.toggle("off", !on); }
    syncPins();
  }

  function rowOf({ id, d, kids }) {
    const L2 = isEmbed(id) && embedBy(id), on = isOn(id);
    const dot = L2 ? `<span class="lydot${shOf(id)}"><i style="background:${esc(L2.color)}"></i></span>`
      : id === "rail" ? '<span class="lydot rail c-rail"><i></i></span>'
      : `<span class="lydot ${(CAT_INFO[id] || {}).shape || "dot"}${shOf(id)}"><i></i></span>`;
    const data = L2 ? `data-food="${esc(L2.key)}"` : id === "rail" ? 'data-rail="1"' : `data-c="${id}"`;
    const del = CUSTOM[id] ? canAdd : L2 ? isAdmin : mayShape;
    return `<label class="ly${L2 ? "" : " c-" + id} lv${Math.min(d, 3)}${on ? "" : " off"}" data-id="${esc(id)}" data-d="${d}"${mayShape ? ' draggable="true" title="끌어서 차례를 바꾸거나 다른 레이어 아래로 넣을 수 있습니다"' : ""}>` +
      '<span class="lyg"></span>'.repeat(d) +
      (kids ? `<button type="button" class="lyfold" title="하위 레이어 ${kids}개 펼치기 / 접기" aria-expanded="${!isShut(id)}">${isShut(id) ? "▸" : "▾"}</button>` : '<span class="lyfold"></span>') +
      `<input type="checkbox" ${data}${on ? " checked" : ""}>${dot}<span class="lynm">${esc(nameOf(id))}</span>` +
      (L2 ? `<em class="lyn">${sumOf(L2)}</em>` : "") +
      (mayShape ? '<button type="button" class="lyren" title="이름 · 모양 · 색 바꾸기">✎</button>' : "") +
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
      /* 체크칸은 더 켜고 끄기, 이름은 「이 레이어만 보기」 (철도역은 목록이 없어 그대로 둡니다) */
      if (id !== "rail") row.querySelectorAll(".lynm, .lydot").forEach((x) => {
        x.title = "누르면 이 레이어만 봅니다 — 여러 개를 함께 보려면 체크칸을 쓰세요";
        x.addEventListener("click", (e) => { e.preventDefault(); solo(id); });
      });
      const f = row.querySelector(".lyfold");
      if (f && f.tagName === "BUTTON") f.addEventListener("click", (e) => {
        e.preventDefault(); e.stopPropagation();
        setFold(id, f.getAttribute("aria-expanded") === "true");
        drawBoxes();
      });
      const r = row.querySelector(".lyren");
      if (r) r.addEventListener("click", (e) => {
        e.preventDefault(); e.stopPropagation();
        askLook(id);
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
    if (on && branch(id).length > 1) unfold(id);
    await draw();
    if (on && isEmbed(id)) flyTo(ids.filter((x) => isEmbed(x) && alive(x)).map(embedBy));
  }
  /** 이름을 누르면 그 레이어(와 그 하위)만 남기고 모두 끕니다 */
  async function solo(id) {
    const ids = new Set(branch(id).map(([x]) => x).filter(alive));
    hush = true;
    layout.forEach(([x]) => { if (x !== "rail" && alive(x) && isOn(x) !== ids.has(x)) setOn(x, ids.has(x)); });
    hush = false;
    [...shown].forEach((k) => { if (!ids.has(k)) shown.delete(k); });      // 판에 없는 분류와 「분류 없음」 도 끕니다
    [...foodOn].forEach((k) => { if (!ids.has(EM_MARK + k)) foodOn.delete(k); });
    syncPins();
    lsWrite(LS_FOOD, [...foodOn]);
    if (branch(id).length > 1) unfold(id);
    map.closePopup();
    await draw();
    const body = document.querySelector("#plist .plbody");
    if (body) body.scrollTop = 0;
    /* 지금 화면에 한 곳도 없으면 그 장소들이 있는 데로 옮겨 갑니다 */
    const pts = places.map((p) => [p.lat, p.lng]).concat([...ids].flatMap((x) => pinsOf(x).map(([L2, n]) => [L2.places[n].lat, L2.places[n].lng])));
    if (pts.length && !pts.some((ll) => map.getBounds().contains(ll))) map.fitBounds(pts, { padding: [40, 40], maxZoom: 15 });
  }
  function flipAll(sec) {
    const ids = rowsOf(sec).map((n) => n.id).filter((id) => id !== "rail");
    const on = ids.some((id) => !isOn(id));              // 하나라도 꺼져 있으면 전체 켜기
    hush = true; ids.forEach((id) => setOn(id, on)); hush = false; syncPins();
    lsWrite(LS_FOOD, [...foodOn]);
    draw();
  }

  /* 맨 위 「모두 선택 해제」 — 레이어 선택 · 내 파일 · 맛집지도를 한꺼번에 끕니다 */
  document.getElementById("lyNone").addEventListener("click", () => {
    hush = true;
    layout.forEach(([id]) => { if (isOn(id)) setOn(id, false); });
    shown.clear(); foodOn.clear();          // 칸이 없는 「분류 없음」 도 함께 끄고, 분류를 하나라도 켜면 다시 나옵니다
    hush = false; syncPins();
    document.querySelectorAll("#lyFiles input:checked").forEach((c) => c.click());
    lsWrite(LS_FOOD, []);
    map.closePopup();
    draw();
  });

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
      return y < .2 ? "top" : y > .8 ? "bot" : "in";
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
  function writeLook(n, name, color, shape) {
    n.length = 3;
    const more = [name || "", color || "", shape || ""];
    while (more.length && !more[more.length - 1]) more.pop();
    n.push(...more);
  }
  /* 이름 · 색 · 모양을 함께 고치는 창 */
  const SWATCH = ["#d32f2f", "#e91e63", "#8e24aa", "#5e35b1", "#3949ab", "#1e88e5", "#00acc1", "#00897b",
                  "#43a047", "#7cb342", "#fdd835", "#fb8c00", "#f4511e", "#6d4c41", "#757575", "#212121"];
  function askLook(id) {
    const n = layout.find((x) => x[0] === id);
    if (!n) return;
    const paint = id !== "rail", now = paint ? colorOf(id).toLowerCase() : "";
    const box = document.createElement("dialog");
    box.className = "lyjoin lylook";
    box.innerHTML = `<form method="dialog">
      <h3>레이어 고치기</h3>
      <label>이름 <small>비워 두면 처음 이름으로 돌아갑니다</small>
        <input type="text" class="lyname" maxlength="30" autocomplete="off"></label>
      ${paint ? `<div class="lyclab">모양 <small>자동은 수준에 따라 ★ ● ◆ ○ 로 나옵니다</small></div>
      <div class="lysh" role="radiogroup" aria-label="레이어 모양"><button type="button" role="radio" class="auto" data-shape="">자동</button>${
        Object.entries(SHAPES).map(([k, t]) => `<button type="button" role="radio" data-shape="${k}" title="${t}" aria-label="${t}"><span class="lydot sh sh-${k}"><i></i></span></button>`).join("")}</div>
      <div class="lyclab">색 <small>모양과 색은 지도 위 표시에도 쓰입니다</small></div>
      <div class="lysw" role="radiogroup" aria-label="레이어 색">${SWATCH.map((c) =>
        `<button type="button" role="radio" aria-checked="${c === now}" aria-label="${c}" data-color="${c}" style="background:${c}"></button>`).join("")}</div>
      <div class="lycrow"><label>다른 색 <input type="color" value="${now}"></label>
        <button type="button" class="lycback">처음 색으로</button></div>` : ""}
      <label class="lymum">상위 레이어 <small>고르면 그 아래로 들어갑니다</small><select></select></label>
      <details class="lykids"><summary>이 레이어 아래로 넣을 레이어 고르기 <small>여러 개를 한 번에</small></summary><div></div></details>
      <div class="lyjbtns"><button type="submit" class="lysave"><b>저장</b></button></div>
      <button type="button" class="lyjno">취소</button></form>`;
    document.body.appendChild(box);
    const inp = box.querySelector(".lyname"), pal = box.querySelector("input[type=color]");
    inp.value = nameOf(id);
    let pick = n[4] || "";                               // "" 이면 처음 색
    let form = n[5] || "";                               // "" 이면 자동
    const showForm = () => box.querySelectorAll("[data-shape]").forEach((b) => b.setAttribute("aria-checked", b.dataset.shape === form));
    const show = (c) => {
      const sh = box.querySelector(".lysh");
      if (sh) sh.style.setProperty("--pick", c || plainColor());
      box.querySelectorAll("[data-color]").forEach((b) => b.setAttribute("aria-checked", b.dataset.color === c));
      if (c) pal.value = c;
    };
    /* 바꾼 색을 걷어 냈을 때의 처음 색 */
    function plainColor() {
      if (isEmbed(id)) return foodAll.find((L2) => EM_MARK + L2.key === id).color0;
      const keep = tintStyle.textContent, t = tints;
      tintStyle.textContent = ""; tints = {};
      const c = colorOf(id);
      tintStyle.textContent = keep; tints = t;
      return c;
    }
    if (paint) {
      box.querySelectorAll("[data-shape]").forEach((b) => b.addEventListener("click", () => { form = b.dataset.shape; showForm(); }));
      showForm(); show(now);
      box.querySelectorAll("[data-color]").forEach((b) => b.addEventListener("click", () => { pick = b.dataset.color; show(pick); }));
      pal.addEventListener("input", () => { pick = pal.value.toLowerCase(); show(pick); });
      box.querySelector(".lycback").addEventListener("click", (e) => { pick = ""; show(""); pal.value = plainColor(); });
    }
    /* 끌지 않고 옮기기 — 상위 레이어 고르기 · 아래로 넣을 레이어 여러 개 고르기 */
    const tree = ["u", "f"].flatMap((sec) => rowsOf(sec));
    const own = new Set(branch(id).map(([x]) => x));
    const way = (x) => {                                 // 가까운 어미부터 맨 위까지
      const i = tree.findIndex((t) => t.id === x), out = [];
      for (let k = i - 1, d = tree[i].d; k >= 0 && d > 0; k--) if (tree[k].d < d) { out.push(tree[k].id); d = tree[k].d; }
      return out;
    };
    const mine = way(id), mumWas = mine[0] || "", sel = box.querySelector(".lymum select");
    sel.innerHTML = '<option value="">없음 (맨 위)</option>' + tree.filter((t) => t.id !== "rail" && !own.has(t.id)).map((t) => layerOpt(t.id, t.d)).join("");
    sel.value = mumWas;
    /* 이름 앞머리가 같은 것(남해여행 ← 남해 맛집)을 먼저 보여 줍니다 */
    const head = nameOf(id).slice(0, 2);
    const near = (t) => (nameOf(t.id).slice(0, 2) === head ? 0 : 1);
    box.querySelector(".lykids div").innerHTML = tree.filter((t) => t.id !== "rail" && !own.has(t.id) && mine.indexOf(t.id) < 0 && !t.d)
      .sort((x, y) => near(x) - near(y)).map((t) => `<label><input type="checkbox" value="${esc(t.id)}">${esc(nameOf(t.id))}</label>`).join("") || "넣을 수 있는 레이어가 없습니다";
    if (id === "rail") box.querySelector(".lykids").remove();
    box.querySelector(".lyjno").addEventListener("click", () => box.close());
    box.addEventListener("close", () => box.remove());
    box.querySelector("form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = inp.value.replace(/\s+/g, " ").trim();
      const take = [...box.querySelectorAll(".lykids input:checked")].map((x) => x.value), mum = sel.value;
      box.close();
      const was = layout.map((x) => x.slice());
      writeLook(n, n[3], pick, form);
      setNick(id, name);
      if (mum !== mumWas) { if (mum) shift(id, mum, "in"); else shift(id, mine[mine.length - 1], "after"); }
      take.filter((x) => x !== mum && way(mum || id).indexOf(x) < 0).forEach((x) => shift(x, id, "in"));
      if (JSON.stringify(was) === JSON.stringify(layout)) return;
      await keepLayout(was);
    });
    box.showModal();
  }
  /** 바꾼 이름을 나무에 적습니다 — 본디 이름과 같으면 지웁니다 */
  function setNick(id, name) {
    const n = layout.find((x) => x[0] === id);
    const L2 = isEmbed(id) && foodAll.find((x) => EM_MARK + x.key === id);
    const plain = id === "rail" ? "철도역" : L2 ? L2.name0 : BASE_NAME(id);
    if (!n) return;
    writeLook(n, name && name !== plain ? name : "", n[4], n[5]);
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
  /** 나무에서 from 가지를 to 의 위(top) · 아래(bot) · 안(in) · 가지 전체의 뒤(after)로 옮깁니다 */
  function shift(from, to, how) {
    const part = branch(from);
    if (!part.length || part.some(([x]) => x === to)) return;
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
    layout.splice(at, 0, ...part.map(([x, d, , ...more]) => [x, Math.min(d + gap, MAX_DEPTH), host[2], ...more]));
    if (how === "in") setFold(to, false);              // 넣은 곳이 접혀 있으면 펼쳐 보여 줍니다
  }
  async function keepLayout(was) {
    refresh();
    const bad = await saveLayout();
    if (bad) {
      layout = was;
      refresh();
      alert("레이어 차례를 저장하지 못했습니다: " + bad.message);
    }
  }
  function placeLayer(from, to, how, name) {
    const was = layout.map((n) => n.slice());
    shift(from, to, how);
    if (name) setNick(to, name);
    return keepLayout(was);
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
    if (!editing && !regOk(regCat)) regCat = legOf(regGrp)[0];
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
    const pins = isAdmin ? gonePins : [];
    box.hidden = !gone.length && !mixed.length && !pins.length;
    box.innerHTML = box.hidden ? "" :
      `<summary>${[gone.length ? "지운 레이어 " + gone.length : "", mixed.length ? "합친 레이어 " + mixed.length : "", pins.length ? "지운 장소 " + pins.length : ""].filter(Boolean).join(" · ")}</summary>` +
      gone.map((x, i) => `<div><span>${esc(x.name)}</span><button type="button" data-i="${i}">되살리기</button></div>`).join("") +
      mixed.map((m, i) => `<div><span>${esc(nm(m.srcs[0]))}${m.srcs.length > 1 ? " 외 " + (m.srcs.length - 1) : ""} → ${esc(nm(m.dst))}</span>` +
        `<button type="button" data-m="${i}">도로 나누기</button></div>`).join("") +
      pins.map((p, i) => `<div><span>${esc(p.name)}</span><button type="button" data-p="${i}">되살리기</button></div>`).join("");
    box.querySelectorAll("button").forEach((b) => b.addEventListener("click", async () => {
      b.disabled = true;
      try {
        if (b.dataset.p) await pinBack(pins[+b.dataset.p]);
        else if (b.dataset.m) { if (await splitLayer(mixed[+b.dataset.m])) refresh(); }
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

  /* My Favorite 만 골라 봅니다 — 켜 둔 레이어 안에서, 켜 둔 것이 없으면 모든 레이어에서 */
  let favOnly = false, favAll = false;
  {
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
  map.getContainer().addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest(".fpdel");
    if (b) pinGone(foodAll.find((x) => x.key === b.dataset.k), +b.dataset.n);
    const s = e.target.closest && e.target.closest(".fpstar");
    if (s && !s.disabled) { s.disabled = true; favPin(foodAll.find((x) => x.key === s.dataset.k), +s.dataset.n).then(() => { s.disabled = false; }); }
    const f = e.target.closest && e.target.closest(".fpfix");
    if (f) { map.closePopup(); startEdit(pinRow(foodAll.find((x) => x.key === f.dataset.k), +f.dataset.n)); }
  }, true);                                  // 말풍선은 클릭을 밖으로 내보내지 않으므로 먼저 받습니다
  function foodMake(L2) {
    const r = rootOf(EM_MARK + L2.key), host = isEmbed(r) ? embedBy(r) || L2 : null;
    const title = host ? host.name : CAT_NAME[r], color = colorOf(r), look = r + title + color + shOf(r);
    const was = foodMade[L2.key];
    if (was && was.look === look) return was;
    if (was) map.removeLayer(was.g);
    const g = L.layerGroup();
    const shell = host ? '<div class="cmark foodmark' + shOf(r) + '"><i style="background:' + esc(host.color) + '"></i>'
      : `<div class="cmark c-${r} ${(CAT_INFO[r] || {}).shape || "dot"}${shOf(r)}"><i></i>`;
    const marks = L2.places.map((p, n) => L.marker([p.lat, p.lng], {
      icon: L.divIcon({ className: "", iconSize: [0, 0], iconAnchor: [0, 0], html: shell + "<b>" + esc(p.n) + "</b></div>" }),
    }).bindPopup(
      '<div class="fpop"><b>' + esc(p.n) + "</b>" +
      '<span class="fpcat" style="color:' + esc(color) + '">' + esc(title) + "</span>" +
      (p.a ? '<span class="fpaddr">' + esc(p.a) + "</span>" : "") +
      (p.d ? "<p>" + esc(p.d) + "</p>" : "") +
      '<a href="https://map.naver.com/p/search/' + encodeURIComponent(p.n) +
      '" target="_blank" rel="noopener">네이버 지도에서 보기 →</a>' +
      (isAdmin ? '<button type="button" class="fpdel" data-k="' + esc(L2.key) + '" data-n="' + n + '">이 장소 지우기</button>' +
        '<button type="button" class="fpstar" data-k="' + esc(L2.key) + '" data-n="' + n + '">☆ My Favorite</button>' +
        '<button type="button" class="fpfix" data-k="' + esc(L2.key) + '" data-n="' + n + '">✎ 내용 고치기</button>' : "") + "</div>")
      .on("popupopen", () => fillForm(pinRow(L2, n))).addTo(g));
    return (foodMade[L2.key] = { g, marks, look });
  }
  const restOf = (L2) => (favOnly ? [] : L2.places).map((p, n) => n).filter((n) => !movedOut.has(embedId(L2, n)));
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
    tabHtml();                               // 등록 칸에도 지도 파일 레이어를 폅니다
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

  const regOk = (k) => legOf(regGrp).indexOf(k) >= 0 || (regGrp === GRP && !!k && isEmbed(k) && !!embedBy(k));
  let packsOpen = false;
  /** 지금 게시판의 레이어 나무 — 고른 레이어까지의 길과, 길목마다의 하위 레이어를 줄줄이 폅니다 */
  function regRows() {
    const list = regGrp !== GRP || MULTI ? legOf(regGrp).map((id) => ({ id, d: 0 }))
      : ["u", "f"].flatMap((sec) => rowsOf(sec).filter((n) => n.id !== "rail").map((n) => ({ id: n.id, d: n.d, sec })));
    const kidsOf = (i) => {
      const out = [];
      for (let j = i + 1; j < list.length && list[j].d > list[i].d; j++) {
        const low = Math.min(...list.slice(i + 1, j + 1).map((n) => n.d));
        if (list[j].d === low) out.push(list[j]);
      }
      return out;
    };
    const at = list.findIndex((n) => n.id === regCat), path = [];
    for (let i = at, d = Infinity; i >= 0; i--) if (list[i].d < d) { path.unshift(i); d = list[i].d; if (!d) break; }
    const roots = list.filter((n) => !n.d);
    const isFile = (n) => n.sec === "f" && isEmbed(n.id);   // 직접 만든 레이어는 어디에 두었든 늘 보입니다
    const files = roots.filter(isFile);
    const inFile = at >= 0 && isFile(list[path[0]]);
    const has = new Set(list.filter((n, i) => list[i + 1] && list[i + 1].d > n.d).map((n) => n.id));
    return { rows: [{ ids: roots.filter((n) => !isFile(n)) }]
      .concat(files.length ? [{ files: files.length, ids: packsOpen || inFile ? files : [], open: packsOpen || inFile }] : [])
      .concat(path.map((i) => ({ mum: list[i].id, ids: kidsOf(i) })).filter((r) => r.ids.length)),
      path: path.map((i) => list[i].id), has };
  }
  function regHtml() {
    const { rows, path, has } = regRows();
    const chip = ({ id }) => {
      const L2 = isEmbed(id) && embedBy(id);
      const dot = L2 ? `<span class="lydot${shOf(id)}"><i style="background:${esc(L2.color)}"></i></span>`
        : `<span class="lydot c-${id} ${(CAT_INFO[id] || {}).shape || "dot"}${shOf(id)}"><i></i></span>`;
      return `<button type="button" class="apcat${L2 ? "" : " c-" + id}${id === regCat ? " on" : path.indexOf(id) >= 0 ? " way" : ""}" data-c="${esc(id)}"` +
        `${id === regCat ? ' aria-pressed="true"' : ""}>${dot}${esc(L2 ? L2.name : CAT_NAME[id] || id)}${has.has(id) ? '<em class="apmore">▾</em>' : ""}</button>`;
    };
    return rows.map((r) => `<div class="apsubs${r.mum ? " apkids" : ""}">` +
      (r.mum ? `<span class="apmum">└ ${esc(isEmbed(r.mum) ? embedBy(r.mum).name : CAT_NAME[r.mum])} 의 하위</span>` : "") +
      (r.files ? `<button type="button" class="apfiles" aria-expanded="${r.open}">${esc(foodTitle)} 레이어 ${r.files}개 ${r.open ? "▴" : "▾"}</button>` : "") +
      r.ids.map(chip).join("") + "</div>").join("");
  }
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
      regHtml();

    pick.querySelectorAll(".apgrp").forEach((b) => b.addEventListener("click", () => {
      regGrp = b.dataset.g;
      regCat = legOf(regGrp)[0];
      tabHtml();
    }));
    const pf = pick.querySelector(".apfiles");
    if (pf) pf.addEventListener("click", () => {
      packsOpen = pf.getAttribute("aria-expanded") !== "true";
      if (!packsOpen && isEmbed(regCat || "") && regRows().rows.some((r) => r.open)) regCat = legOf(regGrp)[0];   // 접으면 고른 것도 풉니다
      tabHtml();
    });
    pick.querySelectorAll(".apcat").forEach((b) => b.addEventListener("click", () => {
      regCat = b.dataset.c;
      tabHtml();
    }));
  }

  async function load() {
    const list = [...shown];
    favAll = favOnly && !rowsOf("u").concat(rowsOf("f")).some((n) => n.id !== "rail" && isOn(n.id));
    const base = [];   // 기본 제공 장소 없음 — 모두 회원이 등록합니다
    let rows = [];
    loadError = "";
    if (list.length || favAll) {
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
        outRows = Object.fromEntries(r.data.filter((p) => p.post_id).map((p) => [p.post_id, p]));
        gonePins = r.data.filter((p) => /^X:[QP]:/.test(p.org || ""));
        drawTrash();
      }
    } catch (e) {}
    /* 지도 층에 넣은 장소는 게시판을 가리지 않고 그 층을 따라다닙니다.
       층을 지워 분류로 돌아올 때만 제 게시판에서 보입니다. */
    const mineGrp = (p) => (MULTI ? shownGrp.has(p.grp) : p.grp === GRP);
    const all = rows.concat(putRows.map((p) => homeRow({ ...p }))
      .filter((p) => (p.embed || rootOf(p.org) !== p.org || mineGrp(p)) && (!favOnly || p.fav)));
    embedRows = all.filter((p) => p.embed);
    const on = new Set(foodLayers.filter((L2) => foodOn.has(L2.key)).map((L2) => L2.key));
    places = base.concat(all.filter((p) => favAll || (p.embed ? on.has(p.embed) : shown.has(p.category))));
  }

  /** 서울 중구~양재를 담아 보여 줍니다. 지도 크기가 아직이면 잠깐 기다립니다. */
  function fitHome() {
    map.invalidateSize();
    if (map.getSize().y < 60 && fitTries++ < 25) { setTimeout(fitHome, 160); return; }
    map.fitBounds(HOME_BOUNDS, { padding: [20, 20], maxZoom: 14 });
    firstFit = false;
  }

  let nearAgain = null, hubOff = null, mute = false;   // 주변찾기 — 다시 그리기 · 기준 풀기 · 눌러도 칸을 안 바꾸기
  let boxAgain = null;                           // 사각형으로 골라 둔 것이 있으면 다시 그린 뒤 맞춥니다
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
            html: em ? `<div class="cmark foodmark${p.fav ? " isfav" : ""}${shOf(homeOf(p))}" data-i="${i}"><i style="background:${esc(em.color)}"></i>`
                       + `<b>${esc(p.name)}</b></div>`
                : `<div class="cmark c-${p.category} ${(CAT_INFO[p.category] || {}).shape || "dot"}${p.fav ? " isfav" : ""}${shOf(p.category)}" data-i="${i}">`
                + `<i></i><b>${esc(p.name.split(" (")[0])}</b></div>` }),
        }).addTo(layer).on("click", () => open(i));
      });
      drawList();
      syncForm();
      if (boxAgain) boxAgain();
      if (nearAgain) nearAgain();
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

  /* ── My Favorite 별 ── */
  const starHtml = (on, can, at) => (!on && !can ? "" :
    `<button type="button" class="plstar${on ? " on" : ""}" ${at}${can ? "" : " disabled"} aria-pressed="${!!on}" title="My Favorite ${on ? "빼기" : "담기"}" aria-label="My Favorite">${on ? "★" : "☆"}</button>`);
  async function favTo(p, next) {
    const { error } = await sb.from("map_places").update({ fav: next }).eq("id", p.id);
    if (error) { favFail(error); return false; }
    await draw();
    return true;
  }
  /** 지도 파일 속 장소는 표에 옮겨 적으면서 별을 답니다 — 레이어와 자리는 그대로입니다 */
  async function favPin(L2, n) {
    const q = pinRow(L2, n);
    const { error } = await sb.from("map_places").insert({
      grp: q.grp, category: firstOf(q.grp), org: q.home, post_id: q.pin, fav: true,
      name: q.name, address: q.address || await pinAddr(q), note: q.note || null, lat: q.lat, lng: q.lng,
      owner_name: "", owner_admin: isAdmin, created_by: user.id,
    });
    if (error) { favFail(error); return false; }
    map.closePopup();
    await draw();
    return true;
  }
  const favFail = (e) => alert(/column|schema cache/i.test(e.message || "")
    ? "My Favorite 칸이 아직 없습니다 — auth/map_fav.sql 을 한 번 돌려 주세요." : "바꾸지 못했습니다: " + (e.message || e));

  /** 오른쪽 목록 — 분류별로 묶어서 보여준다 */
  function rowHtml(p, i, dot) {
    const can = mayEdit(p), home = homeOf(p);
    return `<div class="plitem">
          <div class="plrow" data-i="${i}"${can ? ' draggable="true" title="끌어서 다른 목록이나 오른쪽 레이어에 놓으면 옮겨집니다"' : ""}>
            ${can ? `<button class="plmark" data-i="${i}" title="레이어 바꾸기">${dot}</button>` : dot}
            <button class="plname" data-i="${i}" title="${esc(p.name)}">${esc(p.name)}</button>
            ${can && canAdd ? `<button class="pledit" data-i="${i}" title="내용 고치기">✎</button>` : ""}
            ${starHtml(p.fav, can, `data-i="${i}"`)}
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
  /* ── 지도 파일 속 장소를 하나씩 지우기 ── (관리자)
     파일은 그대로 두고 「지웠다」 는 표식만 남기므로 언제든 되살릴 수 있습니다 */
  const why = (e) => (/row-level|policy/i.test(e.message || "") ? "지울 권한이 없습니다." : e.message || String(e));
  async function pinGone(L2, n) {
    const p = L2.places[n], grp = GRP_LEG[L2.grp] ? L2.grp : "hot";
    if (!confirm(`「${p.n}」 을 지도에서 지울까요?\n레이어 목록 아래 「지운 장소」 에서 되살릴 수 있습니다.`)) return;
    const { error } = await sb.from("map_places").insert({
      grp, category: firstOf(grp), org: PIN_GONE + L2.key, post_id: embedId(L2, n), name: p.n, address: "지운 장소 표식",
      lat: p.lat, lng: p.lng, owner_name: "", owner_admin: isAdmin, created_by: user.id,
    });
    if (error) { alert("지우기 실패: " + why(error)); return; }
    map.closePopup();
    if (editing && editing.p.pin === embedId(L2, n)) endEdit();
    return draw();
  }
  async function pinBack(p) {
    const t = sb.from("map_places");
    const { error } = await (p.org.startsWith(ROW_GONE) ? t.update({ org: p.org.slice(ROW_GONE.length) }) : t.delete()).eq("id", p.id);
    if (error) { alert("되살리기 실패: " + why(error)); return; }
    return draw();
  }
  /** 표에 적힌 장소 지우기 — 지도 파일에서 옮겨 온 것은 원본이 도로 나타나지 않게 표식으로 바꿉니다 */
  async function rowGone(p) {
    const keep = p.post_id && isAdmin;
    if (!confirm(keep ? `「${p.name}」 을 지도에서 지울까요?\n레이어 목록 아래 「지운 장소」 에서 되살릴 수 있습니다.` : delAsk(p))) return false;
    if (!keep && p.storage_path) await sb.storage.from("map").remove([p.storage_path]);
    const t = sb.from("map_places");
    const { error } = await (keep ? t.update({ org: ROW_GONE + (p.org || "ALL") }) : t.delete()).eq("id", p.id);
    if (error) { alert("지우기 실패: " + why(error)); return false; }
    if (editing && editing.p.id === p.id) endEdit();
    return true;
  }
  /** 파일에 박힌 지도 장소 줄들 */
  const pinHtml = (pins, dot) => pins.map(([L2, n]) => [L2, n, L2.places[n]]).map(([L2, n, p]) =>
    `<div class="plitem"><div class="plrow"` +
    (isAdmin ? ` draggable="true" title="끌어서 다른 목록이나 오른쪽 레이어에 놓으면 옮겨집니다"` : "") + `>${dot}` +
    `<button type="button" class="plfood" data-k="${esc(L2.key)}" data-n="${n}" title="${esc(p.n)}">` +
    `<b>${esc(p.n)}</b>${p.d ? `<small>${esc(p.d)}</small>` : ""}</button>` +
    starHtml(false, isAdmin, `data-k="${esc(L2.key)}" data-n="${n}"`) +
    (isAdmin ? `<button type="button" class="pldel pinx" data-k="${esc(L2.key)}" data-n="${n}" title="이 장소 지우기" aria-label="${esc(p.n)} 지우기">✕</button>` : "") +
    `</div></div>`).join("");
  function embedHtml(L2, lv, d) {
    const dot = `<span class="lydot"><i style="background:${esc(L2.color)}"></i></span>`;
    return `<div class="plcat plembed ${lv}" data-k="${esc(L2.key)}" style="--d:${d}">${dot.replace('"lydot"', `"lydot${shOf(EM_MARK + L2.key)}"`)}${esc(L2.name)}<em>${countOf(L2)}</em></div>` +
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
    const embeds = foodLayers.filter((L2) => foodOn.has(L2.key) || (favAll && countOf(L2)));
    /* 분류에 합쳐 들어온 지도 장소 */
    const catPins = Object.fromEntries(CATS.filter(([k]) => shown.has(k)).map(([k]) => [k, pinsOf(k)]));
    const pinned = Object.values(catPins).reduce((n, x) => n + x.length, 0);
    const oldBody = box.querySelector(".plbody");
    const keep = oldBody ? oldBody.scrollTop : 0;        // 다시 그려도 보던 자리를 지킵니다
    if (!total && !pinned && !(favOnly ? places.length : embeds.length)) {
      box.innerHTML = '<div class="pltitle">회원이 올린 장소 0곳</div>' +
        '<div class="plempty">' + (loadError
          ? esc(loadError)
          : favOnly ? "담아 둔 My Favorite 이 없습니다.<br>목록이나 장소 안내에서 ☆ 를 누르면 담깁니다."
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
    const tree = rowsOf("u").concat(rowsOf("f"));
    const order = tree.map((n) => n.id);
    /* 머리줄의 표시도 오른쪽 판과 같은 수준 모양(★ ● ◆ ○)으로 맞춥니다 */
    const dOf = (id) => (tree.find((n) => n.id === id) || { d: 0 }).d;
    const lvOf = (id) => "lv" + Math.min(dOf(id), 3);
    const part = new Map();                              // 레이어 → { h: 머리줄과 장소, n: 곳 수 }
    CATS.forEach(([k]) => { if (order.indexOf(k) < 0) order.push(k); });
    order.push(NONE);
    for (const k of order) {
      if (isEmbed(k)) {
        if ((foodOn.has(embedBy(k).key) || favAll) && (countOf(embedBy(k)) || !(isPack(k) || favOnly))) part.set(k, { h: embedHtml(embedBy(k), lvOf(k), dOf(k)), n: countOf(embedBy(k)) });
        continue;
      }
      const v = esc(CAT_NAME[k] || k);
      const rows = places.map((p, i) => ({ p, i }))
                         .filter(x => !x.p.builtin && !x.p.embed && x.p.category === k);
      const pins = catPins[k] || [];
      if (!rows.length && !pins.length) continue;
      let h = `<div class="plcat c-${k} ${lvOf(k)}" data-c="${k}" style="--d:${dOf(k)}">
        <span class="lydot ${(CAT_INFO[k] || {}).shape || "dot"} c-${k}${shOf(k)}"><i></i></span>
        ${v}<em>${rows.length + pins.length}</em></div>`;
      const dot = `<span class="lydot ${(CAT_INFO[k] || {}).shape || "dot"} c-${k}"><i></i></span>`;
      h += rows.map(({ p, i }) => rowHtml(p, i, dot)).join("") + pinHtml(pins, dot);
      part.set(k, { h, n: rows.length + pins.length });
    }
    /* 제 장소는 없어도 아래 레이어가 켜져 있으면 어미 줄을 세워, 파일 › 그 안의 레이어 순서로 보이게 합니다 */
    const mumHtml = (k, d, n) => `<div class="plcat plmum ${isEmbed(k) ? "plembed" : "c-" + k} ${lvOf(k)}" ${isEmbed(k) ? `data-k="${esc(k.slice(EM_MARK.length))}"` : `data-c="${k}"`} style="--d:${d}">` +
      (isEmbed(k) ? `<span class="lydot${shOf(k)}"><i style="background:${esc(embedBy(k).color)}"></i></span>`
        : `<span class="lydot ${(CAT_INFO[k] || {}).shape || "dot"} c-${k}${shOf(k)}"><i></i></span>`) + `${esc(nameOf(k))}<em>${n}</em></div>`;
    tree.forEach(({ id, d }, i) => {
      if (part.has(id)) { html += part.get(id).h; return; }
      let n = 0, any = false;
      for (let j = i + 1; j < tree.length && tree[j].d > d; j++) if (part.has(tree[j].id)) { any = true; n += part.get(tree[j].id).n; }
      if (any && id !== "rail") html += mumHtml(id, d, n);
    });
    part.forEach((x, k) => { if (!tree.some((t) => t.id === k)) html += x.h; });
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
    box.querySelectorAll(".plstar").forEach((b) => b.addEventListener("click", async () => {
      b.disabled = true;
      if (b.dataset.k) await favPin(foodAll.find((x) => x.key === b.dataset.k), +b.dataset.n);
      else { const p = places[+b.dataset.i]; await favTo(p, !p.fav); }
      b.disabled = false;
    }));
    box.querySelectorAll(".pldel").forEach(b => b.addEventListener("click", async () => {
      b.disabled = true;
      if (b.dataset.k) await pinGone(foodAll.find((x) => x.key === b.dataset.k), +b.dataset.n);
      else if (await rowGone(places[+b.dataset.i])) draw();
      b.disabled = false;
    }));
  }

  // ── 장소 안내 창 ──
  const modal = document.getElementById("pmodal");
  const close = () => modal.classList.remove("on");
  document.getElementById("pClose").addEventListener("click", close);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });

  /** 주소에 번지가 없는 장소를 열면 올려 둔 사진에서 주소를 읽어, 한 번 눌러 바꿀 수 있게 보여 줍니다 (고칠 수 있는 분께만) */
  const shotSeen = new Map();
  let shotOn = 0;
  async function offerAddr(p, may) {
    const box = document.getElementById("pShot"), mine = ++shotOn;
    box.hidden = true; box.textContent = "";
    if (!may || !p.image_url || /\d/.test(p.address || "")) return;
    let addr = shotSeen.get(p.image_url);
    if (addr === undefined) {
      try {
        box.textContent = "사진에 적힌 주소를 읽는 중… (처음 한 번은 10초 넘게 걸릴 수 있습니다)"; box.hidden = false;
        const m = await import("./card-ocr.js?v=4");
        const file = await fetch(p.image_url).then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.blob(); });
        addr = ((await m.readPhoto(file)) || {}).addr || "";
        shotSeen.set(p.image_url, addr);
      } catch (e) { console.warn("사진 속 주소를 읽지 못했습니다", e); addr = ""; }
    }
    if (mine !== shotOn) return;
    box.hidden = !addr;
    if (!addr) return;
    box.textContent = "사진에 적힌 주소: " + addr + " ";
    const b = document.createElement("button");
    b.type = "button"; b.className = "apagain"; b.textContent = "이 주소로 바꾸기";
    b.onclick = async () => {
      const v = { eName: p.name, eAddr: addr, eNote: p.note, eMemo: p.memory };
      for (const k in v) document.getElementById(k).value = v[k] || "";
      b.disabled = true; b.textContent = "바꾸는 중…";
      await document.getElementById("eSave").onclick({ target: b });
      if (p.address !== addr) { b.disabled = false; b.textContent = "이 주소로 바꾸기"; box.append(" " + document.getElementById("eMsg").textContent); }
    };
    box.append(b);
  }

  function open(i) {
    const p = places[i];
    if (!p) return;
    fillForm(p);
    document.getElementById("pCat").textContent =
      wayOf(homeOf(p)) || (p.embed ? (embedOf(EM_MARK + p.embed) || {}).name : CAT_NAME[p.category]) || "";
    document.getElementById("pName").textContent = p.name;
    document.getElementById("pAddr").textContent = p.address || "";
    document.getElementById("pMsg").textContent = "";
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
    /* 네이버 지도 — 같은 이름의 다른 지점이 나오지 않게 시·군·구를 앞에 붙여 찾습니다 */
    const area = (String(p.address || "").match(/[가-힣]+(?:특별시|광역시|특별자치시|시|군|구)(?=\s|$)/g) || []).slice(-2).join(" ");
    document.getElementById("pNaver").href = "https://map.naver.com/p/search/" + encodeURIComponent((area + " " + p.name.replace(/[()\[\]]/g, " ")).replace(/\s+/g, " ").trim());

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
      const ok = await favTo(p, next);
      fav.disabled = false;
      if (!ok) return;
      p.fav = next;
      fav.classList.toggle("on", next);
      fav.textContent = (next ? "★" : "☆") + " My Favorite";
    };

    // 분류 바꾸기 — 바꾸면 지도 표시도 그 분류의 기호로 바뀝니다
    const sel = document.getElementById("pCatSel");
    const canCat = !p.builtin && ((user && p.created_by === user.id) || isAdmin);
    sel.style.display = canCat ? "" : "none";
    if (canCat) {
      /* 오른쪽 레이어 판과 같은 차례 · 같은 위계로 늘어놓고, 이 판에 없는 분류는 게시판별로 뒤에 붙입니다 */
      const may = new Set(catsFor(p).map(([k]) => k));
      const tree = ["u", "f"].flatMap((sec) => rowsOf(sec)).filter((t) => isEmbed(t.id) || may.has(t.id));
      const seen = new Set(tree.map((t) => t.id)), home = homeOf(p);
      const rest = (g) => (GRP_LEG[g] || []).filter((k) => may.has(k) && !seen.has(k) && seen.add(k));
      const away = ["hot", "urban", "estate", "food", "trip"].map((g) => [g, rest(g)]).filter(([, ks]) => ks.length);
      sel.innerHTML = (seen.has(home) ? "" : layerOpt(home, 0, isEmbed(home) ? (foodAll.find((x) => EM_MARK + x.key === home) || {}).name : CAT_NAME[home])) +
        tree.map((t) => layerOpt(t.id, t.d)).join("") +
        away.map(([g, ks]) => `<optgroup label="${esc(GROUPS[g].name)} 게시판">` + ks.map((k) => layerOpt(k, 1)).join("") + "</optgroup>").join("");
      sel.value = home;
      sel.onchange = () => { close(); moveTo({ p }, sel.value); };
    }
    const mv = document.getElementById("pMove");
    const canEdit = !p.builtin && ((user && p.created_by === user.id) || isAdmin);
    mv.style.display = canEdit ? "" : "none";
    mv.onclick = () => startMove(i);

    /* ── 내용 고치기 (이름 · 주소 · 특징 · 추천사유) ── */
    const editWrap = document.getElementById("pEdit");
    const editBtn  = document.getElementById("pEditBtn");
    const eMsg     = document.getElementById("eMsg");
    editBtn.style.display = canEdit ? "" : "none";
    eMsg.textContent = "";
    showEdit(false);                           // 열 때는 늘 접힌 채로 (고치다 닫아도 이름·단추가 숨은 채 남지 않게)

    function showEdit(on) {
      editWrap.style.display = on ? "" : "none";
      // 고치는 동안에는 읽는 칸과 아래 단추줄을 감춥니다
      document.getElementById("pNoteBox").style.display = on ? "none" : (p.note ? "" : "none");
      document.getElementById("pMemoBox").style.display = on ? "none" : (p.memory ? "" : "none");
      document.getElementById("pFoot").style.display = on ? "none" : "";
      document.getElementById("pName").style.display = on ? "none" : "";
      document.getElementById("pAddr").style.display = on ? "none" : "";
      if (on) {
        document.getElementById("eAddr").value = p.address || "";
        document.getElementById("eName").value = p.name || "";
        document.getElementById("eNote").value = p.note || "";
        document.getElementById("eMemo").value = p.memory || "";
        eMsg.textContent = "";
        document.getElementById("eName").focus();
        /* 주소에 번지가 없고 사진이 있으면, 사진에 적힌 주소를 읽어 둡니다 */
        if (p.image_url && !/\d/.test(p.address || "")) photoAddr(p.image_url, "eAddr", "eMsg");
      }
      const shot = document.getElementById("eShot");
      shot.hidden = !on || !p.image_url;
      shot.onclick = () => photoAddr(p.image_url, "eAddr", "eMsg");
    }
    editBtn.onclick = () => showEdit(true);
    document.getElementById("eCancel").onclick = () => showEdit(false);

    document.getElementById("eSave").onclick = async (ev) => {
      const name = document.getElementById("eName").value.trim();
      const note = document.getElementById("eNote").value.trim();
      const memo = document.getElementById("eMemo").value.trim();
      const addr = document.getElementById("eAddr").value.trim();
      if (!name) { eMsg.textContent = "이름은 비워둘 수 없습니다."; return; }
      if (!addr && p.address) { eMsg.textContent = "주소는 비워둘 수 없습니다."; return; }
      ev.target.disabled = true;
      /* 주소가 바뀌었으면 자리도 찾아 옮깁니다. 못 찾으면 주소만 바꾸고 자리는 그대로 둡니다 */
      const row = { name, note: note || null, memory: memo || null };
      let hit = null;
      const newAddr = addr !== (p.address || "");
      if (newAddr) {
        eMsg.textContent = "주소로 위치를 찾는 중…";
        row.address = addr;
        hit = await spotOf(addr, p).catch(() => null);
        if (hit) { row.lat = parseFloat(hit.lat); row.lng = parseFloat(hit.lon); }
      }
      eMsg.textContent = "저장하는 중…";
      const { error } = await sb.from("map_places").update(row).eq("id", p.id);
      ev.target.disabled = false;
      if (error) {
        const m = error.message || "";
        eMsg.textContent = /row-level security|policy/i.test(m)
          ? "고칠 권한이 없습니다. 본인이 올린 장소만 고칠 수 있습니다."
          : "저장하지 못했습니다: " + m;
        return;
      }
      // 화면에 바로 반영합니다 (다시 불러오지 않아도 되도록)
      Object.assign(p, row);
      showEdit(false);
      await draw();                             // 지도 표시의 이름표도 새로
      const n = places.findIndex((x) => x.id === p.id);
      if (n < 0) { close(); return; }
      if (!modal.classList.contains("on")) return;       // 그 사이 창을 닫으셨습니다
      open(n);
      if (hit) map.setView([row.lat, row.lng], Math.max(map.getZoom(), 15));
      document.getElementById("pMsg").textContent = !newAddr ? "저장했습니다."
        : hit ? "저장했습니다. 지도 위치도 새 주소로 옮겼습니다."
        : "주소는 저장했지만 지도에서 찾지 못해 위치는 그대로입니다. ［📍 위치 옮기기］ 로 옮겨주세요.";
    };
    const del = document.getElementById("pDel");
    const mine = !p.builtin && user && p.created_by === user.id;
    del.style.display = (mine || (isAdmin && !p.builtin)) ? "" : "none";
    del.onclick = async () => {
      if (await rowGone(p)) { close(); draw(); }
    };
    offerAddr(p, canEdit);
    modal.classList.add("on");
  }

  /** 사진(파일이나 올려 둔 그림 주소)에 적힌 주소를 읽어 주소칸에 넣습니다. 이름·특징 칸은 비어 있을 때만 채웁니다 */
  let shotTurn = 0, shotJob = null, shotPut = {};        // 읽는 중인 일 · 사진이 채운 값(다음 사진이 바꿔도 되는 칸)
  async function photoAddr(src, addrId, msgId, more) {
    const $ = (id) => document.getElementById(id), box = $(addrId), was = box.value, mine = ++shotTurn;
    const say = (t) => { $(msgId).textContent = t; };
    const asked = typeof src === "string";
    try {
      const m = await import("./card-ocr.js?v=4");
      if (asked) say("사진에서 주소를 읽는 중… (처음 한 번은 10초 넘게 걸릴 수 있습니다)");
      const file = asked ? await fetch(src).then((r) => { if (!r.ok) throw new Error("사진을 불러오지 못했습니다."); return r.blob(); }) : src;
      if (!asked) say("사진에 적힌 주소가 있는지 보는 중… (처음 한 번은 10초 넘게 걸릴 수 있습니다)");
      const r = await m.readPhoto(file);
      /* 국내 주소는 카카오가 아는 정식 주소로 적습니다 */
      for (const a of (r && r.addrs) || []) {
        if (mine !== shotTurn || !koAddr(a)) break;
        const k = (await kakaoAddr(koAddr(a)))[0];
        if (k) { r.addr = k.display_name; break; }
      }
      if (mine !== shotTurn) return;
      if (!r || !r.addr) { say(asked ? "사진에서 주소를 찾지 못했습니다. 주소를 직접 적어주세요." : "사진을 넣었습니다."); return; }
      if (box.value !== was) { say("사진에서 읽은 주소: " + r.addr + " (그 사이 주소칸을 고치셔서 넣지 않았습니다)"); return; }
      if (r.addr !== was.trim()) {
        box.value = r.addr;
        box.dispatchEvent(new Event("input", { bubbles: true }));
      }
      for (const [id, v] of more || []) {
        const now = $(id).value.trim();
        if (!now || now === shotPut[id]) $(id).value = shotPut[id] = r[v] || "";     // 앞 사진에서 읽은 값도 남지 않게
      }
      say("사진에서 주소를 읽어 넣었습니다. 번지 숫자가 맞는지 보고 저장해주세요." +
        (was.trim() && was.trim() !== r.addr ? " (전에 적혀 있던 주소: " + was.trim() + ")" : ""));
    } catch (e) {
      if (mine === shotTurn) say("사진에서 주소를 읽지 못했습니다: " + ((e && e.message) || e));
    }
  }

  /** 한국 주소는 도로명·지번이 섞여 들어오므로, 여러 형태로 바꿔가며 찾아본다 */
  /** 일본 주소의 자리 — 국토지리원에서 번지까지 찾고, 없으면 OpenStreetMap 에서 (일본 주소가 아니면 undefined) */
  async function japanSpot(raw) {
    const t = String(raw || "").normalize("NFKC").replace(/[\u2010-\u2015\u2212]/g, "-").trim();
    let zip = (t.match(/〒\s*(\d{3})-?(\d{4})/) || t.match(/(?:^|[\s,])(\d{3})-(\d{4})(?=[\s,]|$)/) || []).slice(1).join("");
    const bare = t.replace(/〒\s*\d{3}-?\d{4}/g, " ").replace(/(^|[\s,])\d{3}-\d{4}(?=[\s,]|$)/g, "$1").replace(/^\s*(日本|일본|Japan)\s*[,、]?\s*/i, "").replace(/\s+/g, " ").trim();
    const ja = (bare.match(/^[^\dA-Za-z가-힣]*[都道府県市区町村][^\dA-Za-z가-힣]*\d+(?:\s*(?:丁目|番地|番|号|-)\s*\d+)*/) || [""])[0].replace(/\s+/g, "");
    if (!ja && !zip && !/^(일본|日本)|\bJapan\b|\bTokyo\b|\bOsaka\b|\bKyoto\b/i.test(t)) return undefined;
    const get = (u) => fetch(u, { headers: { Accept: "application/json" } }).then((r) => r.json()).catch(() => null);
    const tries = ja ? [ja] : [];
    /* 한글로 적은 일본 주소는 동네까지만 찾아지므로, 그 동네 우편번호를 알아내 번지까지 찾습니다 */
    if (!ja && !zip && /[가-힣]/.test(bare) && /\d/.test(bare)) {
      const w = await get("https://nominatim.openstreetmap.org/search?format=json&limit=1&addressdetails=1&accept-language=ko&countrycodes=jp&q=" + encodeURIComponent(bare.replace(/[,\s]*\d.*$/, "")));
      zip = (((w && w[0] && w[0].address && w[0].address.postcode) || "").match(/^(\d{3})-?(\d{4})$/) || []).slice(1).join("");
    }
    if (!ja && zip) {
      const z = (((await get("https://zipcloud.ibsnet.co.jp/api/search?zipcode=" + zip)) || {}).results || [])[0];
      const town = z ? (z.address1 || "") + (z.address2 || "") + (z.address3 || "") : "";
      const m = bare.match(/(\d+)\s*Chome\s*-?\s*(\d+)(?:\s*-\s*(\d+))?/i), n = m ? m.slice(1).filter(Boolean).join("-") : (bare.match(/\d+(?:-\d+){1,2}/) || [""])[0];
      if (town) tries.push(...(n ? [town + n] : []), town);
    }
    for (const q of tries) {
      const j = await get("https://msearch.gsi.go.jp/address-search/AddressSearch?q=" + encodeURIComponent(q));
      const c = j && j[0] && j[0].geometry && j[0].geometry.coordinates;
      if (c) return { lat: c[1], lon: c[0], display_name: raw, extratags: {}, class: "", type: "", address: {} };
    }
    const w = await get("https://nominatim.openstreetmap.org/search?format=json&limit=1&addressdetails=1&extratags=1&namedetails=1&accept-language=ko&countrycodes=jp&q=" + encodeURIComponent(ja || bare));
    return (w && w[0]) || null;
  }
  /** 장소 고치기에서 쓰는 주소 찾기 — 해외 장소는 국내에서 찾지 않습니다 */
  async function spotOf(addr, p) {
    const far = await latinSpot(addr);
    if (far !== undefined) return far;
    const korean = /[가-힣](시|도|군|구|읍|면|동|로|길)(\s|\d|$)/.test(addr) && !/^(일본|중국|대만|미국|태국|베트남)/.test(addr);
    if (korean || inKorea(p)) return geocode(addr);
    const jp = await japanSpot(addr);
    if (jp !== undefined) return jp;
    const w = await fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=ko&q=" + encodeURIComponent(addr),
      { headers: { Accept: "application/json" } }).then(r => r.json()).catch(() => []);
    return (w && w[0]) || null;
  }
  /** 영문 주소의 자리 — 국내는 카카오, 그 밖은 온 세계에서 찾습니다. 영문이 아니거나 일본이면 undefined (그쪽 찾기에 맡깁니다) */
  async function latinSpot(raw) {
    const t = String(raw || "").trim();
    if (!/\d/.test(t) || !/[A-Za-z]{3}/.test(t) || !t.includes(",") || /[가-힣\u3040-\u30ff\u4e00-\u9fff〒]/.test(t)) return undefined;
    if (/\b(?:Japan|Tokyo|Osaka|Kyoto)\b|\d\s*Chome/i.test(t)) return undefined;
    const kr = /\bKorea\b|[A-Za-z\d]-(?:daero|ro|gil|gu|si|do)\b/.test(t);
    if (kr) { const k = (await kakaoAddr(t))[0]; if (k) return k; }
    const part = t.split(",").map((x) => x.trim());
    for (let i = 0; i < Math.min(3, part.length - 1); i++) {             // 안 나오면 앞(건물·번지)부터 덜어 냅니다
      const j = await fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&addressdetails=1&extratags=1&namedetails=1&accept-language=ko"
        + (kr ? "&countrycodes=kr" : "") + "&q=" + encodeURIComponent(part.slice(i).join(", ")), { headers: { Accept: "application/json" } })
        .then((r) => r.json()).catch(() => null);
      if (j && j[0]) return j[0];
      await new Promise((ok) => setTimeout(ok, 1100));
    }
    return null;
  }
  /** 국내 주소의 군더더기를 걷어냅니다 — 구글 지도에서 복사하면 「제주시 특별자치도, 조천읍 신북로 491-9 2 층」처럼 옵니다 */
  const koAddr = (raw) => {
    const t = String(raw || "").normalize("NFKC")
      .replace(/^\s*(?:대한민국|한국)\s*,?\s*/, "").replace(/\s*,?\s*대한민국\s*$/, "")
      .replace(/(\s)(?:특별자치도|특별자치시|특별시|광역시)\s*,?\s+/g, "$1")
      .replace(/[,()]/g, " ").replace(/\s+/g, " ").trim();
    const m = t.match(/^(.*?[가-힣](?:대로|로|길|동|리|가)\s*(?:\d+(?:번)?[가-하]?길\s*)?(?:지하\s*|산\s*)?\d+(?:-\d+)?)(?!\d|번?길)/);
    return m && /^(?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충청|충북|충남|전라|전북|전남|경상|경북|경남|제주)|[가-힣][시군구]\s/.test(m[1]) ? m[1] : "";
  };
  async function geocode(raw) {
    const far = await latinSpot(raw);
    if (far !== undefined) return far;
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
    const jp = await japanSpot(base);
    if (jp !== undefined) return jp;
    const core = koAddr(base);
    const ka = (core && (await kakaoAddr(core))[0]) || (await kakaoAddr(base))[0] || (await kakaoPlaces(base))[0];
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
    const setFile = (file, quiet) => {
      if (!file || !/^image\//.test(file.type)) return false;
      const dt = new DataTransfer();
      dt.items.add(file);
      input.files = dt.files;
      prev.src = URL.createObjectURL(file);
      prev.style.display = "";
      note.innerHTML = "사진 1장이 준비됐습니다. <b>다시 붙여넣으면 바뀝니다.</b>";
      shotTurn++;
      shotJob = null;
      if (quiet !== true) {
        const job = photoAddr(file, "apAddr", "apMsg", [["apName", "name"], ["apNote", "note"]]).finally(() => { if (shotJob === job) shotJob = null; });
        shotJob = job;
      }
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
    /* 가게 정보 캡처나 주소 이미지를 붙여넣으면 글자로 읽어 칸을 채웁니다 */
    import("./card-ocr.js?v=4").then((m) => {
      const $ = (id) => document.getElementById(id), to = (id) => (t) => { $(id).textContent = t; };
      m.wireCard({ name: $("apName"), addr: $("apAddr"), note: $("apNote"), btn: $("apCard"), say: to("apMsg"), photo: setFile });
      m.wireCard({ name: $("eName"), addr: $("eAddr"), note: $("eNote"), btn: $("eCard"), say: to("eMsg") });
    }).catch(() => {});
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
  const addrHint = el("apAddr").placeholder;
  let loaded = formNow0();
  function formNow0() { return JSON.stringify(["", "", "", "", 0, ""]); }
  function clearForm() {
    shotTurn++; shotJob = null; shotPut = {};            // 읽던 사진이 있으면 그만둡니다
    picked = null;
    if (window.__utkClearPin) window.__utkClearPin();
    ["apName", "apAddr", "apNote", "apMemo", "apImg"].forEach((id) => { el(id).value = ""; });
    el("apPrev").style.display = "none";
    el("apImgMsg").innerHTML =
      "여기에 <b>붙여넣기(Ctrl+V)</b> 하거나, 사진을 <b>끌어다 놓으세요</b>. 눌러서 고르셔도 됩니다.";
    el("apSug").classList.remove("on");
    loaded = formNow();
    if (hubOff) hubOff();
  }
  /* 칸에 불러온 그대로인지 봅니다 — 적던 것이 있으면 덮어쓰지 않으려고 */
  const formNow = () => JSON.stringify([...["apName", "apAddr", "apNote", "apMemo"].map((id) => el(id).value.trim()),
    el("apImg").files.length, editing ? regGrp + "|" + regCat : ""]);
  const dirty = () => !!picked || formNow() !== loaded;

  /* ── 지도에서 누른 장소를 아래 칸에 불러오기 ── (고칠 수 있는 사람에게만)
     어플 화면에서는 칸이 지도를 가리므로 저절로 열지 않고 「내용 고치기」 단추로 엽니다. */
  function fillForm(p) {
    if (mute || opt.app || !canAdd || pinMode || moving || !(p.pin ? isAdmin : mayEdit(p))) return;
    if (editing && (p.pin ? editing.p.pin === p.pin : editing.p.id === p.id)) return;     // 이미 그 장소입니다
    if (!dirty()) { startEdit(p, true); return; }
    msg.textContent = "적던 내용이 있어 그대로 두었습니다. ";
    const b = document.createElement("button");
    b.type = "button"; b.className = "apagain"; b.textContent = `지우고 「${p.name}」 불러오기`;
    b.addEventListener("click", () => startEdit(p, true));
    msg.appendChild(b);
  }
  /** 지도 파일 속 장소를 표의 한 줄처럼 — 저장하면 그때 표에 옮겨 적고 원본은 감춥니다 */
  function pinRow(L2, n) {
    const p = L2.places[n], to = rootOf(EM_MARK + L2.key);
    return { pin: embedId(L2, n), home: EM_MARK + L2.key, grp: GRP_LEG[L2.grp] ? L2.grp : "hot", to,
      name: p.n, note: p.d || "", address: p.a || "", memory: "", lat: p.lat, lng: p.lng };
  }
  /* quick : 한꺼번에 많이 옮길 때 — 카카오가 모르는 해외 장소는 좌표만 적습니다 (공개 서버에 몰아 묻지 않으려고) */
  async function pinAddr(p, quick) {
    const list = await kakaoAsk((S, cb) => new S.Geocoder().coord2Address(p.lng, p.lat, cb)).catch(() => []);
    const k = list[0];
    return (k && ((k.road_address && k.road_address.address_name) || (k.address && k.address.address_name))) ||
      (quick ? `위도 ${p.lat.toFixed(5)}, 경도 ${p.lng.toFixed(5)}` : addrOf(p.lat, p.lng));
  }
  /** 다시 그린 뒤 — 다른 창에서 고쳤거나 자리를 옮겼으면 칸의 내용도 맞춥니다 */
  function syncForm() {
    /* 불러와 둔 지도 장소가 그새 표로 옮겨졌으면 그 줄로 갈아 끼웁니다 (두 번 적히지 않게) */
    const out = editing && editing.p.pin && outRows[editing.p.pin];
    if (out) {
      if (isSign(out)) { endEdit(); return; }
      const row = homeRow({ ...out });
      if (!dirty()) { startEdit(row, true); return; }
      editing.p = row;
    }
    const now = editing && editing.p.id && places.find((x) => x.id === editing.p.id);
    if (!now || now === editing.p) return;
    if (dirty()) { editing.p.lat = now.lat; editing.p.lng = now.lng; } else startEdit(now, true);
  }

  /* ── 올린 장소 고치기 ──
     목록의 ✎ 나, 올린 직후 뜨는 「고치기」 를 누르면 이 칸에 그대로 불러옵니다.
     「수정 저장」 을 누르면 새로 올리지 않고 그 장소를 덮어씁니다. */
  function startEdit(p, quiet) {
    clearForm();
    regGrp = GRP_LEG[p.grp] ? p.grp : regGrp;
    regCat = p.pin ? (regOk(p.to) ? p.to : null) : p.embed ? (regGrp === GRP ? EM_MARK + p.embed : null) : p.category === NONE ? null : p.category;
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
    el("apCancel").textContent = quiet ? "✕ 비우고 새 장소 쓰기" : "취소";
    msg.textContent = "고친 뒤 ［수정 저장］ 을 눌러주세요. 주소를 바꾸면 위치도 함께 옮겨집니다.";
    loaded = formNow();
    if (p.pin && !p.address) {                         // 지도 파일에는 주소가 없어 자리로 찾아 채웁니다
      el("apAddr").placeholder = "주소를 찾는 중…";
      const mine = editing;
      pinAddr(p).then((a) => {
        el("apAddr").placeholder = addrHint;
        if (editing !== mine || el("apAddr").value.trim()) return;
        const clean = !dirty();
        p.address = a; el("apAddr").value = a;
        if (clean) loaded = formNow(); else { const o = JSON.parse(loaded); o[1] = a; loaded = JSON.stringify(o); }
      });
    }
    /* 주소에 번지가 없고 사진이 있으면, 사진에 적힌 주소를 읽어 둡니다 */
    if (!quiet && p.image_url && !/\d/.test(p.address || "") && !p.pin) photoAddr(p.image_url, "apAddr", "apMsg");
    if (!quiet) el("addplace").scrollIntoView({ behavior: "smooth", block: "center" });
  }
  function endEdit() {
    editing = null;
    clearForm();
    regGrp = GROUPS[GRP] && GRP_LEG[GRP] && !MULTI ? GRP : regGrp;
    if (!regOk(regCat)) regCat = legOf(regGrp)[0];
    tabHtml();
    el("addplace").classList.remove("editing");
    el("apTtl").textContent = "＋ 이 분류에 장소 추가";
    el("apGo").textContent = "지도에 올리기";
    el("apCancel").hidden = true;
  }
  el("apCancel").addEventListener("click", () => { endEdit(); msg.textContent = "칸을 비웠습니다. 저장된 내용은 그대로입니다."; });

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
    category: CUSTOM[regCat] || !regCat || isEmbed(regCat) ? GROUPS[regGrp].first : regCat,
    org: CUSTOM[regCat] ? LY_MARK + CUSTOM[regCat].name : regCat && isEmbed(regCat) ? regCat : "ALL",
  });

  async function savePlace() {
    /* 사진만 넣고 바로 누르셨으면, 다 읽기를 기다렸다가 이어서 올립니다 */
    if (shotJob) {
      const turn = shotTurn;
      msg.textContent = "사진에서 가게 이름과 주소를 읽는 중… 다 읽으면 바로 올립니다.";
      await shotJob.catch(() => {});
      if (turn !== shotTurn) return;
    }
    const name = el("apName").value.trim(), addr = el("apAddr").value.trim();
    const note = el("apNote").value.trim(), memo = el("apMemo").value.trim();
    const file = el("apImg").files[0] || null;
    if (!name) { msg.textContent = file && addr ? "사진에서 가게 이름을 읽지 못했습니다. 이름만 적고 다시 눌러주세요." : "장소 이름을 적어주세요."; return; }
    if (!addr) { msg.textContent = editing && editing.p.pin && !editing.p.address ? "주소를 찾는 중입니다. 잠시 뒤 다시 눌러주세요." : "주소를 적어주세요."; return; }
    const ed = editing, old = ed && ed.p, pin1 = old && old.pin;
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
    /* 지도 파일 속 장소는 처음 고칠 때 표에 옮겨 적습니다 — 레이어를 안 바꿨으면 제자리 그대로 */
    const r = old && !pin1
      ? await sb.from("map_places").update({ ...row, ...(moved ? layerCols() : {}) }).eq("id", old.id).select("*")
      : await sb.from("map_places").insert({
          image_url: null, storage_path: null, ...row,
          ...(pin1 && !moved ? { grp: old.grp, category: firstOf(old.grp), org: old.home } : layerCols()),
          ...(pin1 ? { post_id: pin1 } : {}),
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
    if ((!old || moved) && regCat && regGrp === GRP && !isOn(regCat)) { setOn(regCat, true); lsWrite(LS_FOOD, [...foodOn]); }   // 꺼둔 분류에 올렸으면 켜서 보여준다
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

  /* ── 주변찾기 ──
     주소칸의 주소(또는 내 위치 · 등록해 둔 위치) 둘레에 저장해 둔 장소를 가까운 차례로 보여 줍니다.
     꺼 둔 레이어와 다른 게시판의 장소까지 찾습니다. */
  if (canAdd) {
    L.Popup.mergeOptions({ autoPanPaddingTopLeft: [12, 64] });      // 말풍선이 위쪽 안내 띠에 가리지 않게
    const box = el("nearBox"), bar = el("nearBar"), say = el("nrSay"), LS_SPOT = "skyish-map-spots";
    let hub = null, last = null, found = [], turn = 0;
    const g = L.layerGroup().addTo(map);
    const tell = (t) => { say.textContent = t; };
    const spots = () => lsRead(LS_SPOT, []);
    const hubText = () => tell(hub ? `기준: ${hub.name}${hub.addr ? " — " + hub.addr : ""}` : "");
    hubOff = () => { if (hub) { hub = null; hubText(); drawSpots(); } };
    /* 기준을 고른 뒤 주소칸이 달라지면(직접 적든, 상호 후보를 고르든, 지도에서 찍든) 그 주소가 새 기준입니다 */
    const formKey = () => el("apAddr").value.trim() + "|" + (picked ? picked.lat + "," + picked.lon : "");
    let hubKey = "";
    const fresh = () => { if (hub && formKey() !== hubKey) { hub = null; hubText(); drawSpots(); } };
    function setHub(h) { hub = h; hubKey = formKey(); hubText(); drawSpots(); if (last) run(last); }

    function drawSpots() {
      el("nrMe").classList.toggle("on", !!hub && hub.me === true);
      el("nrSpots").innerHTML = spots().map((s, i) => `<span class="nrspot${hub && hub.spot === s.name ? " on" : ""}"><button type="button" data-i="${i}" title="${esc(s.addr || "")}">${esc(s.name)}</button>` +
        `<button type="button" class="nrx" data-x="${i}" aria-label="${esc(s.name)} 지우기">✕</button></span>`).join("");
    }
    el("nrSpots").addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      const list = spots();
      if (b.dataset.x) {
        const s = list[+b.dataset.x];
        if (!confirm(`등록해 둔 위치 「${s.name}」 을 지울까요?`)) return;
        list.splice(+b.dataset.x, 1); lsWrite(LS_SPOT, list);
        if (hub && hub.spot === s.name) hub = null;
        hubText(); drawSpots();
      } else { const s = list[+b.dataset.i]; setHub({ ...s, spot: s.name }); }
    });
    el("nrMe").addEventListener("click", async () => {
      tell("현재 위치를 찾는 중…");
      try {
        const m = await hereNow();
        const addr = await pinAddr(m);
        /* 새 장소를 쓰는 중이고 주소칸이 비었으면 그 자리를 채워, 이곳을 바로 올릴 수도 있게 합니다 */
        if (!editing && !el("apAddr").value.trim()) { el("apAddr").value = addr; picked = { lat: m.lat, lon: m.lng }; }
        if (!last) map.setView([m.lat, m.lng], Math.max(map.getZoom(), 15));
        setHub({ name: "내 위치", addr, lat: m.lat, lng: m.lng, me: true });
      } catch (e) { tell(e.message); }
    });
    el("apAddr").addEventListener("input", () => hubOff());

    /** 어디를 둘레로 찾을지 */
    async function centre(toKeep) {
      fresh();
      /* 위치를 등록할 때는, 이미 등록된 위치를 눌러 둔 상태여도 주소칸에 적은 주소를 먼저 봅니다 */
      if (hub && !(toKeep && hub.spot && el("apAddr").value.trim())) return hub;
      const addr = el("apAddr").value.trim(), name = el("apName").value.trim();
      if (picked) return { name: addr || name || "찍은 자리", addr, lat: +picked.lat, lng: +picked.lon };
      if (editing && addr === (editing.p.address || "") && editing.p.lat) return { name: editing.p.name, addr, lat: editing.p.lat, lng: editing.p.lng, self: editing.p };
      if (!addr && !name) return null;
      const h = await geocode(addr || name);
      return h && { name: addr || name, addr: addr || h.display_name || "", lat: +h.lat, lng: +h.lon };
    }
    el("nrKeep").addEventListener("click", async () => {
      tell("위치를 확인하는 중…");
      const c = await centre(true);
      hubText();
      if (!c) { tell("주소를 적거나 ［◎ 내 위치］ 를 누른 뒤 등록해주세요."); return; }
      const name = (prompt(`이 위치를 무슨 이름으로 등록할까요?\n${c.addr || c.name}\n(이 기기에만 저장됩니다)`, "") || "").trim().slice(0, 12);
      if (!name) return;
      lsWrite(LS_SPOT, spots().filter((s) => s.name !== name).concat({ name, addr: c.addr || c.name, lat: c.lat, lng: c.lng }));
      setHub({ name, addr: c.addr, lat: c.lat, lng: c.lng, spot: name });
    });

    async function everything() {
      const r = await sb.from("map_places").select("*").order("created_at", { ascending: false });
      if (r.error) throw r.error;
      const out = r.data.filter((p) => !isSign(p) && p.lat && p.lng).map((x) => {
        const p = homeRow({ ...x }), home = homeOf(p);
        return { id: "r" + p.id, row: p, name: p.name, addr: p.address || "", note: p.note || p.memory || "", fav: p.fav, lat: p.lat, lng: p.lng,
          label: wayOf(home) || [(GROUPS[p.grp] || {}).name, CAT_NAME[p.category]].filter(Boolean).join(" › ") };
      });
      foodAll.forEach((L2) => {
        const k = EM_MARK + L2.key;
        if (goneEmbed(k)) return;
        L2.places.forEach((q, n) => {
          if (movedOut.has(embedId(L2, n))) return;
          out.push({ id: "p" + embedId(L2, n), L2, n, name: q.n, addr: q.a || "", note: q.d || "", lat: q.lat, lng: q.lng, label: wayOf(rootOf(k)) || fullName(L2) });
        });
      });
      return out;
    }
    /** 차로 걸리는 시간 — 무료 공개 길찾기 서버(OSRM). 한 번에 90곳씩, 1초 사이를 두고 묻습니다 */
    async function drive(c, list) {
      for (let i = 0; i < list.length; i += 90) {
        if (i) await new Promise((ok) => setTimeout(ok, 1100));
        const part = list.slice(i, i + 90), q = [c, ...part].map((x) => `${(+x.lng).toFixed(5)},${(+x.lat).toFixed(5)}`).join(";");
        const stop = new AbortController(), t = setTimeout(() => stop.abort(), 12000);
        const j = await fetch(`https://router.project-osrm.org/table/v1/driving/${q}?sources=0&annotations=duration,distance`, { signal: stop.signal }).then((r) => r.json());
        clearTimeout(t);
        if (j.code !== "Ok") throw new Error(j.code);
        part.forEach((x, n) => { x.sec = j.durations[0][n + 1]; x.road = j.distances ? j.distances[0][n + 1] : null; });
      }
      return list.filter((x) => x.sec !== null && x.sec <= 600).sort((a, b) => a.sec - b.sec);
    }
    const km = (m) => (m < 1000 ? Math.round(m / 10) * 10 + "m" : (m / 1000).toFixed(1) + "km");

    async function run(mode) {
      const my = ++turn;
      last = mode;
      el("nearRow").querySelectorAll("[data-r]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.r === mode));
      tell("찾는 중…");
      box.classList.add("wait");
      try {
        const c = await centre();
        if (my !== turn) return;
        if (!c) { shut(); tell("주소를 적거나 ［◎ 내 위치］ 를 누른 뒤 찾아주세요."); return; }
        const car = mode === "car", lim = car ? 15000 : +mode * 1000, at = L.latLng(c.lat, c.lng);
        let list = (await everything()).filter((x) => !(c.self && (x.row ? x.row.id === c.self.id : x.id === "p" + c.self.pin)));
        list.forEach((x) => { x.m = L.CRS.Earth.distance(at, L.latLng(x.lat, x.lng)); });
        list = list.filter((x) => x.m <= lim).sort((a, b) => a.m - b.m);
        if (car) {
          try { list = await drive(c, list.slice(0, 270)); }
          catch (e) { if (my === turn) { shut(); tell("차로 걸리는 시간을 지금 계산하지 못했습니다. 잠시 뒤 다시 누르거나 5km 로 찾아주세요."); } return; }
        }
        if (my !== turn) return;
        found = list;
        hubText();
        show(c, mode);
      } catch (e) { if (my === turn) { shut(); tell("찾지 못했습니다: " + (e.message || e)); } }
    }
    function shut() {
      last = null; found = []; nearAgain = null; g.clearLayers();
      map.getContainer().classList.remove("nearon"); bar.hidden = true;
      box.classList.remove("wait");
      box.hidden = true; box.innerHTML = "";
      el("nearRow").querySelectorAll("[data-r]").forEach((b) => b.setAttribute("aria-pressed", "false"));
    }
    const far = (x) => (x.sec !== undefined ? `차로 ${Math.max(1, Math.round(x.sec / 60))}분 · ${km(x.road || x.m)}` : km(x.m));
    function show(c, mode) {
      const car = mode === "car";
      box.classList.remove("wait");
      box.hidden = false;
      box.innerHTML = `<div class="nrhead"><b>「${esc(c.name)}」 에서 ${car ? "차로 10분 안" : mode + "km 안"} — ${found.length}곳${c.addr && c.addr !== c.name ? `<small>${esc(c.addr)}</small>` : ""}</b>` +
        (found.length ? '<button type="button" class="nrmap">지도에서 보기 ↑</button>' : "") + '<button type="button" class="nrno" aria-label="닫기">✕</button></div>' +
        (car ? '<p class="nrtip">길이 막히지 않을 때를 기준으로 한 어림 시간입니다. 막히는 시간에는 더 걸립니다.</p>' : "") +
        (found.length ? `<ol>${found.map((x, i) => `<li><button type="button" class="nrgo" data-i="${i}"><i>${i + 1}</i><span><b>${x.fav ? '<em class="nrfav">★</em> ' : ""}${esc(x.name)}</b>` +
          `<small>${esc([x.label, x.note].filter(Boolean).join(" · "))}</small></span><em>${far(x)}</em></button></li>`).join("")}</ol>`
          : `<p class="nrtip">저장해 둔 곳이 없습니다.${car || mode === "5" ? "" : " 더 넓게 찾아보세요."}</p>`);
      const at = [c.lat, c.lng];
      /* 결과가 있는 동안은 다른 표시를 감춰 찾은 곳만 보이게 합니다 */
      map.getContainer().classList.add("nearon");
      bar.hidden = false;
      bar.innerHTML = `<b>「${esc(c.name)}」 ${car ? "차로 10분" : mode + "km"} · ${found.length}곳</b><button type="button">✕ 닫기</button>`;
      map.closePopup(); close();
      nearAgain = () => {
        g.clearLayers();
        if (!car) L.circle(at, { radius: +mode * 1000, color: "#c8552b", weight: 2, dashArray: "6 6", fillOpacity: .05, interactive: false }).addTo(g);
        if (!c.me) L.marker(at, { interactive: false, zIndexOffset: 1400, icon: L.divIcon({ className: "", iconSize: [0, 0], html: '<div class="nearhub">기준</div>' }) }).addTo(g);
        found.forEach((x, i) => {
          x.pin = L.marker([x.lat, x.lng], { zIndexOffset: 1000 - Math.min(i, 400), icon: L.divIcon({ className: "", iconSize: [0, 0],
            html: `<div class="nearno"><i>${i + 1}</i><b>${x.fav ? "★ " : ""}${esc(x.name)}</b></div>` }) }).addTo(g).on("click", () => go(x));
        });
      };
      nearAgain();
      const pts = found.map((x) => [x.lat, x.lng]).concat([at]);
      map.fitBounds(car ? L.latLngBounds(pts) : L.latLng(at).toBounds(+mode * 2000), { padding: [30, 30], maxZoom: 16 });
    }
    /* 그 장소가 켜 둔 레이어라 지도에 표시가 있는가 — 있으면 그 표시의 안내를 그대로 엽니다 */
    const rowAt = (x) => (x.row ? places.findIndex((p) => p.id === x.row.id) : -1);
    const mkAt = (x) => { const m = x.L2 && foodMade[x.L2.key]; return m && map.hasLayer(m.g) && m.g.hasLayer(m.marks[x.n]) ? m.marks[x.n] : null; };
    function go(x) {
      map.setView([x.lat, x.lng], Math.max(map.getZoom(), 16));
      mute = true;                                       // 기준으로 적어 둔 주소가 바뀌지 않게 합니다
      try {
        const i = rowAt(x), mk = mkAt(x);
        if (i >= 0) { map.closePopup(); open(i); }
        else if (mk) { close(); mk.openPopup(); }
        else {
          close();
          L.popup({ offset: [0, -6] }).setLatLng([x.lat, x.lng]).setContent('<div class="fpop"><b>' + esc(x.name) + '</b><span class="fpcat">' + esc(x.label) + "</span>" +
            (x.addr ? '<span class="fpaddr">' + esc(x.addr) + "</span>" : "") + (x.note ? "<p>" + esc(x.note) + "</p>" : "") +
            '<a href="https://map.naver.com/p/search/' + encodeURIComponent(x.name) + '" target="_blank" rel="noopener">네이버 지도에서 보기 →</a></div>').openOn(map);
        }
      } finally { mute = false; }
    }
    const up = () => { if (!opt.app) document.querySelector(".mapbox").scrollIntoView({ behavior: "smooth", block: "center" }); };
    box.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.classList.contains("nrno")) { shut(); hubText(); return; }
      up();
      if (b.classList.contains("nrgo")) go(found[+b.dataset.i]);
    });
    el("nearRow").addEventListener("click", (e) => { const b = e.target.closest("[data-r]"); if (b) run(b.dataset.r); });
    /* 검색 — 결과를 지도에서 바로 보여 줍니다 */
    el("nrFind").addEventListener("click", async () => {
      await run(last || "3");
      if (!last) return;                                 // 기준을 못 찾았으면 안내 글을 보시게 그대로 둡니다
      up();
      document.dispatchEvent(new Event("near-map"));
    });
    bar.addEventListener("click", (e) => { e.stopPropagation(); if (e.target.closest("button")) { shut(); hubText(); } });
    drawSpots();
  }

  /* ── 사각형으로 골라 한꺼번에 옮기기 ──
     끌어서 그리거나, 두 모서리를 차례로 누릅니다. 지금 지도에 보이는 장소만 고릅니다. */
  if (canAdd && !MULTI) {
    const btn = el("boxBtn"), pan = el("boxPan"), Z = 17;
    const at = (ll) => map.project(ll, Z);
    let veil = null, frame = null, area = null, picks = [], off = new Set(), busy = false;
    btn.hidden = false;

    function collect() {
      const has = (lat, lng) => area.contains(at(L.latLng(lat, lng)));
      const out = [];
      places.forEach((p, i) => { if (mayEdit(p) && markers[i] && has(p.lat, p.lng)) out.push({ id: "r" + p.id, name: p.name, p, mark: markers[i] }); });
      if (isAdmin) foodAll.forEach((L2) => {
        const m = foodMade[L2.key];
        if (m && map.hasLayer(m.g)) m.marks.forEach((mk, n) => {
          const q = L2.places[n];
          if (m.g.hasLayer(mk) && has(q.lat, q.lng)) out.push({ id: "p" + embedId(L2, n), name: q.n, L2, n, mark: mk });
        });
      });
      return out;
    }
    const face = (x) => x.mark.getElement() && x.mark.getElement().querySelector(".cmark");
    const light = () => picks.forEach((x) => { const f = face(x); if (f) f.classList.toggle("boxed", !off.has(x.id)); });
    const unlight = () => document.querySelectorAll("#cmap .cmark.boxed").forEach((f) => f.classList.remove("boxed"));
    const left = () => picks.filter((x) => !off.has(x.id));

    function stopDraw() { if (veil) veil.remove(); veil = null; btn.classList.remove("on"); }
    function done() {
      stopDraw(); unlight();
      if (frame) map.removeLayer(frame);
      frame = area = boxAgain = null; picks = []; off = new Set();
      pan.hidden = true; pan.innerHTML = "";
    }
    function note(html) { pan.innerHTML = `<div class="bxhead"><b>${html}</b><button type="button" class="bxno" aria-label="닫기">✕</button></div>`; pan.hidden = false; }

    function begin() {
      done(); map.closePopup(); close();
      btn.classList.add("on");
      note("옮길 장소들이 들어가게 사각형을 그리세요 <small>끌어서 그리거나 두 모서리를 차례로 누르세요</small>");
      veil = document.createElement("div"); veil.className = "boxveil";
      const r = document.createElement("i"); veil.appendChild(r);
      map.getContainer().appendChild(veil);
      let a = null, held = false;
      const pt = (e) => { const b = map.getContainer().getBoundingClientRect(); return L.point(e.clientX - b.left, e.clientY - b.top); };
      const show = (b) => { r.style.cssText = `display:block;left:${Math.min(a.x, b.x)}px;top:${Math.min(a.y, b.y)}px;width:${Math.abs(a.x - b.x)}px;height:${Math.abs(a.y - b.y)}px`; };
      const end = (b) => {
        const c = [a, L.point(b.x, a.y), b, L.point(a.x, b.y)].map((q) => map.containerPointToLatLng(q));
        stopDraw();
        area = L.bounds(c.map(at));
        frame = L.polygon(c, { color: "#2b7de9", weight: 2, dashArray: "6 5", fillOpacity: .06, interactive: false }).addTo(map);
        boxAgain = () => { picks = collect(); panel(); };
        boxAgain();
      };
      ["mousedown", "touchstart", "click", "dblclick"].forEach((t) => veil.addEventListener(t, (e) => e.stopPropagation()));
      veil.addEventListener("touchend", (e) => e.preventDefault(), { passive: false });   // 뗀 자리의 단추가 잇따라 눌리지 않게
      veil.addEventListener("pointerdown", (e) => {
        e.stopPropagation(); e.preventDefault();
        try { veil.setPointerCapture(e.pointerId); } catch (err) {}
        held = true;
        if (!a) a = pt(e);
      });
      veil.addEventListener("pointermove", (e) => { if (a) show(pt(e)); });
      veil.addEventListener("pointerup", (e) => {
        e.stopPropagation();
        if (!a || !held) return;
        held = false;
        const b = pt(e);
        if (Math.abs(a.x - b.x) > 8 && Math.abs(a.y - b.y) > 8) end(b);      // 아니면 첫 모서리로 두고 다음 누름을 기다립니다
      });
      const mine = veil;
      map.once("zoomstart", () => { if (veil === mine && a) begin(); });               // 그리다 확대하면 모서리가 어긋나므로 처음부터
    }

    function panel(keepTo) {
      unlight(); light();
      const n = left().length, was = keepTo || (pan.querySelector("select") || {}).value || "";
      const open = !!(pan.querySelector("details") || {}).open;
      if (!picks.length) { note("이 사각형 안에 옮길 수 있는 장소가 없습니다"); addRedo(); return; }
      const may = new Set(catsFor({ grp: GRP }).map(([k]) => k));
      const tree = ["u", "f"].flatMap((sec) => rowsOf(sec)).filter((t) => isEmbed(t.id) || may.has(t.id));
      pan.innerHTML = `<div class="bxhead"><b>${n}곳 골랐습니다</b><button type="button" class="bxno" aria-label="닫기">✕</button></div>
        <details${open ? " open" : ""}><summary>고른 장소 보기 · 빼기</summary><div class="bxlist">${picks.map((x, i) =>
          `<label><input type="checkbox" data-i="${i}"${off.has(x.id) ? "" : " checked"}>${esc(x.name)}</label>`).join("")}</div></details>
        <div class="bxgo"><select aria-label="옮길 레이어"><option value="">옮길 레이어 고르기</option>${tree.map((t) => layerOpt(t.id, t.d)).join("")}</select>
        <button type="button" class="bxmove">옮기기</button></div>`;
      pan.hidden = false;
      pan.querySelector("select").value = was;
      pan.querySelectorAll(".bxlist input").forEach((c) => c.addEventListener("change", () => {
        const x = picks[+c.dataset.i];
        if (c.checked) off.delete(x.id); else off.add(x.id);
        light(); pan.querySelector(".bxhead b").textContent = left().length + "곳 골랐습니다";
      }));
      pan.querySelector(".bxmove").addEventListener("click", () => send(pan.querySelector("select").value));
      addRedo();
    }
    function addRedo() {
      const b = document.createElement("button");
      b.type = "button"; b.className = "bxredo"; b.textContent = "▭ 다시 그리기";
      b.addEventListener("click", begin);
      pan.appendChild(b);
    }
    /** 여섯 개씩 나누어 보냅니다 — 못 옮긴 것들의 까닭을 돌려줍니다 */
    async function each(list, job) {
      const bad = [];
      for (let i = 0; i < list.length; i += 6) {
        pan.querySelector(".bxhead b").textContent = `${Math.min(i + 6, list.length)} / ${list.length}곳 처리하는 중…`;
        await Promise.all(list.slice(i, i + 6).map(async (x) => {
          try { const { error } = await job(x); if (error) bad.push(error); else x.ok = true; } catch (e) { bad.push(e); }
        }));
      }
      return bad;
    }
    async function send(to) {
      if (busy) return;
      if (!to) { pan.querySelector("select").focus(); return; }
      const list = left().filter((x) => (x.p ? homeOf(x.p) : rootOf(EM_MARK + x.L2.key)) !== to);
      if (!list.length) { pan.querySelector(".bxhead b").textContent = left().length ? "이미 그 레이어에 있습니다" : "고른 장소가 없습니다"; return; }
      busy = true; boxAgain = null;
      pan.querySelectorAll("button,select,input").forEach((b) => { b.disabled = true; });
      /* 되돌릴 수 있게 옮기기 전 값을 표에서 읽어 둡니다 */
      const ids = list.filter((x) => x.p).map((x) => x.p.id);
      const old = {};
      let bad;
      const before = ids.length ? await sb.from("map_places").select("id,grp,category,org").in("id", ids) : { data: [] };
      if (before.error) bad = [before.error];
      else {
        before.data.forEach((r) => { old[r.id] = { grp: r.grp, category: r.category, org: r.org }; });
        bad = await each(list, (x) => (x.p ? setCat(x.p, to) : moveOut(x.L2, x.n, to, list.length > 5)));
      }
      const moved = list.filter((x) => x.ok), name = nameOf(to);
      done();
      if (moved.length && !isOn(to)) { setOn(to, true); lsWrite(LS_FOOD, [...foodOn]); }
      await draw();
      busy = false;
      note(`${moved.length}곳을 「${esc(name)}」(으)로 옮겼습니다` + (bad.length ? `<small>${list.length - moved.length}곳은 옮기지 못했습니다: ${esc(why(bad[0]))}</small>` : ""));
      if (!moved.length) return;
      const b = document.createElement("button");
      b.type = "button"; b.className = "bxredo"; b.textContent = "↶ 되돌리기";
      b.addEventListener("click", async () => {
        b.disabled = true;
        moved.forEach((x) => { x.ok = false; });
        const no = await each(moved, (x) => (x.p ? sb.from("map_places").update(old[x.p.id]).eq("id", x.p.id)
          : sb.from("map_places").delete().eq("post_id", embedId(x.L2, x.n))));
        await draw();
        note(no.length ? `되돌리지 못한 곳이 ${no.length}곳 있습니다<small>${esc(why(no[0]))}</small>` : `${moved.length}곳을 제자리로 되돌렸습니다`);
      });
      pan.appendChild(b);
    }
    pan.addEventListener("click", (e) => { e.stopPropagation(); if (e.target.closest(".bxno") && !busy) done(); });
    btn.addEventListener("click", () => { if (busy) return; if (veil) done(); else begin(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !busy && (veil || area)) done(); });
  }

  /* ── 칸 너비 조정 ── 지도 | 장소 목록 | 레이어 사이의 손잡이를 끕니다 (넓은 화면에서만, 이 기기에 기억) */
  if (!opt.app) {
    const LS_W = "skyish-map-widths", FIRST = { side: 434, ly: 226 }, MIN = 150, GAP = 20, MAP = 320;
    const row = document.querySelector(".maprow"), side = document.querySelector(".mapside");
    let w = { ...FIRST, ...lsRead(LS_W, {}) };
    const fit = (x) => {
      const most = Math.max(2 * MIN + GAP, row.clientWidth - MAP);
      const s = Math.min(most, Math.max(2 * MIN + GAP, x.side));
      return { side: s, ly: Math.min(s - GAP - MIN, Math.max(MIN, x.ly)) };
    };
    const put = (x) => { side.style.setProperty("--side-w", x.side + "px"); side.style.setProperty("--ly-w", x.ly + "px"); };
    const keep = (x) => { w = fit(x); put(w); lsWrite(LS_W, w); map.invalidateSize({ pan: false }); };
    const grip = (id, move, first) => {
      const g = el(id);
      let from = null, x0 = 0, now = null;
      g.addEventListener("pointerdown", (e) => {
        if (e.button) return;
        e.preventDefault(); g.setPointerCapture(e.pointerId);
        from = fit(w); x0 = e.clientX; now = null;
        g.classList.add("on"); document.body.classList.add("gripping");
      });
      g.addEventListener("pointermove", (e) => { if (from) { now = fit(move(from, e.clientX - x0)); put(now); } });
      const end = () => {
        if (!from) return;
        from = null; g.classList.remove("on"); document.body.classList.remove("gripping");
        if (now) keep(now);
      };
      g.addEventListener("pointerup", end);
      g.addEventListener("pointercancel", end);
      g.addEventListener("dblclick", () => keep(first(w)));
      g.addEventListener("keydown", (e) => {
        const d = e.key === "ArrowLeft" ? -16 : e.key === "ArrowRight" ? 16 : 0;
        if (d) { e.preventDefault(); keep(move(fit(w), d)); }
      });
    };
    grip("gripMap", (a, d) => ({ side: Math.max(a.side - d, a.ly + GAP + MIN), ly: a.ly }), (a) => ({ side: a.ly + FIRST.side - FIRST.ly, ly: a.ly }));
    grip("gripLy", (a, d) => ({ side: a.side, ly: a.ly - d }), (a) => ({ side: a.side, ly: FIRST.ly }));
    put(fit(w));
    window.addEventListener("resize", () => put(fit(w)));
  }

  window.addEventListener("resize", () => setTimeout(() => map.invalidateSize(), 120));
  tabHtml();
  draw();
}
