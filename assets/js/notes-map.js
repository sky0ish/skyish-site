// ─── 글 안의 주소를 지도로 ───
//   「게시판에 주소가 들어가면 해당 주소를 게시판 내에서 지도에서 확대해서 볼수 있게 해줘」
//   · 「내용」 과 「장소」 에 주소가 있으면 내용 칸 바로 아래에 지도가 펴집니다. 주소가 여럿이면 단추로 고릅니다.
//   · ＋/－ · 두 번 누르기 · (지도를 한 번 누른 뒤) 휠로 확대하고, 「크게 보기」 로 화면 가득 폅니다.
//   · 좌표는 카카오 → OpenStreetMap 차례로 찾습니다. 글에는 아무것도 적어 넣지 않습니다.
const $ = (id) => document.getElementById(id);
const MAX = 6;
const KEEP = "skyish-notemap";
const esc = (s) => String(s == null ? "" : s)
  .replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/* ── 주소 찾아내기 ── */
const SIDO = "(?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충청?북|충청?남|전라?북|전라?남|경상?북|경상?남|제주)" +
             "(?:특별자치시|특별자치도|특별시|광역시|도|시)?";
const SGG = "[가-힣]{1,8}(?:시|군|구)";
const HEAD = "(?:" + SIDO + "\\s+(?:" + SGG + "\\s+){0,3}|(?:" + SGG + "\\s+){1,3})";
const NUM = "\\d+(?:-\\d+)?(?![\\d]|\\s*(?:명|시간|개|년|월|일|차|회|번째|분))";
const ROAD = "(?:[가-힣0-9]+(?:읍|면|동)\\s+)?[가-힣0-9·]+(?:로|길)\\s*(?:\\d+번?길\\s*)?(?:지하\\s*)?" + NUM;
const LOT = "(?:[가-힣0-9]+(?:읍|면)\\s+)?[가-힣0-9]+(?:동|리|가|읍|면)\\s+(?:산\\s*)?" + NUM;
const ADDR = new RegExp("(?<![가-힣])" + HEAD + "(?:" + ROAD + "|" + LOT + ")", "g");
/* 일본 주소 — 구글 달력에서 넘어온 「일본 〒156-0032 도쿄도 …」 꼴 */
const KEN = "(?:도쿄도|홋카이도|오사카부|교토부|[가-힣]{2,5}현|東京都|北海道|大阪府|京都府|[一-龥]{2,3}県)";
const JP = new RegExp("〒\\s*\\d{3}-?\\d{4}|\\d{3}-?\\d{4}\\s*,?\\s*(?:일본|日本|Japan)|(?:일본|日本|Japan)[\\s,]+" + KEN + "[^\\n]*\\d|[都道府県][^\\n]*[市区町村][^\\n]*\\d");

const keyOf = (a) => a.replace(/^(..)(?:특별자치시|특별자치도|특별시|광역시|도|시)?\s/, "$1 ").replace(/\s+/g, "");

/** 글에서 주소를 뽑습니다 — [{ name, addr, jp }] */
export function findAddrs(text) {
  const out = [], seen = new Set();
  const add = (addr, name, jp) => {
    const k = keyOf(addr);
    if (!addr || seen.has(k) || out.length >= MAX) return;
    seen.add(k);
    out.push({ addr, name: name && name.length <= 40 ? name : "", jp });
  };
  const tidy = (s) => s.replace(/^\s*(?:장소|위치|주소|맛집|place)\s*[:：]\s*/i, "").replace(/^[\s·\-–—•⊙@,;]+|[\s(（\[,:：;·]+$/g, "").trim();
  String(text || "").split(/\n/).forEach((line) => {
    if (JP.test(line)) {
      const s = tidy(line);
      const cut = s.search(/〒|일본|Japan|日本/);
      const name = cut > 1 && /^(?:〒|일본|Japan|日本)[\s,]*\S+.*\S/.test(s.slice(cut)) ? tidy(s.slice(0, cut)) : "";
      add((name ? s.slice(cut) : s).replace(/[)）]\s*$/, ""), name, true);
      return;
    }
    let from = 0;
    for (const m of line.matchAll(ADDR)) {
      add(m[0].replace(/\s+/g, " ").trim(), tidy(line.slice(from, m.index).split(/[;)）]/).pop().replace(/[(（].*$/, "")), false);
      from = m.index + m[0].length;
    }
  });
  return out;
}

/* ── 좌표 찾기 ── */
let kakaoWait = null;
function kakao() {
  return kakaoWait || (kakaoWait = (async () => {
    try {
      if (!(window.kakao && window.kakao.maps)) {
        const { KAKAO_JS_KEY: key } = await import("./map-key.js?v=" + Math.floor(Date.now() / 6e5));
        if (!key) return null;
        await tag("script", { src: "https://dapi.kakao.com/v2/maps/sdk.js?autoload=false&libraries=services&appkey=" + encodeURIComponent(key.trim()) });
      }
      await new Promise((ok, no) => { window.kakao.maps.load(ok); setTimeout(no, 8000); });
      return window.kakao.maps.services;
    } catch (e) { return null; }
  })());
}
async function byKakao(q) {
  const S = await kakao();
  if (!S) return null;
  return new Promise((ok) => {
    setTimeout(() => ok(null), 6000);
    try {
      new S.Geocoder().addressSearch(q, (d, st) => ok(st === S.Status.OK && d[0] ? { lat: +d[0].y, lng: +d[0].x } : null));
    } catch (e) { ok(null); }
  });
}
/* OpenStreetMap 은 1초에 한 번만 물어야 합니다 */
let osmLast = 0;
async function byOsm(params) {
  const wait = osmLast + 1100 - Date.now();
  osmLast = Math.max(Date.now(), osmLast + 1100);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  try {
    const r = await fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=ko&" + params);
    const j = await r.json();
    if (!j || !j[0]) return null;
    const at = { lat: +j[0].lat, lng: +j[0].lon };
    if (!/^(?:building|house|place)$/.test(j[0].addresstype || "")) at.rough = true;   // 길·동까지만 찾은 것
    return at;
  } catch (e) { return null; }
}
const found = (() => { try { return JSON.parse(localStorage.getItem(KEEP)) || {}; } catch (e) { return {}; } })();
async function locate(a) {
  const k = keyOf(a.addr);
  if (found[k]) return found[k];
  let hit = null;
  if (a.jp) {
    const bare = a.addr.replace(/〒?\s*\d{3}-?\d{4}(?!\d)/, " ").replace(/일본|Japan|日本/g, " ");
    const one = (t) => t.replace(/[,，]/g, " ").replace(/\s+/g, " ").trim();
    let flat = one(bare);
    const from = flat.search(new RegExp(KEN));
    /* 「동네 번지, 구, 도쿄도」 처럼 거꾸로 적힌 것은 바로 세웁니다 */
    if (from > 0) flat = /\s/.test(flat.slice(from)) ? flat.slice(from) : one(bare.split(/[,，]/).reverse().join(" "));
    let w = flat.split(" ");
    for (let n = 0; n < 4 && w.length && !hit; n++) {        // 안 나오면 뒤에서부터 덜어 냅니다
      hit = await byOsm("countrycodes=jp&q=" + encodeURIComponent(w.join(" ")));
      if (hit && n) hit.rough = true;
      w = w.slice(0, -1);
    }
  } else {
    hit = await byKakao(a.addr) || await byOsm("countrycodes=kr&q=" + encodeURIComponent(a.addr));
    if (!hit) {                                   // 번지를 덜어 내고 길·동까지만
      hit = await byOsm("countrycodes=kr&q=" + encodeURIComponent(a.addr.replace(/\s*(?:산\s*|지하\s*)?\d+(?:-\d+)?$/, "")));
      if (hit) hit.rough = true;
    }
  }
  if (hit) {
    found[k] = hit;
    try {
      const ks = Object.keys(found);
      if (ks.length > 300) delete found[ks[0]];
      localStorage.setItem(KEEP, JSON.stringify(found));
    } catch (e) {}
  }
  return hit;
}

/* ── 화면 ── */
function tag(name, attrs) {
  return new Promise((ok, no) => {
    const t = Object.assign(document.createElement(name), attrs);
    t.onload = ok; t.onerror = no;
    setTimeout(no, 10000);
    document.head.appendChild(t);
  });
}
let leafletWait = null;
const leaflet = () => leafletWait || (leafletWait = (async () => {
  const at = new URL("../vendor/leaflet/", import.meta.url).href;
  await Promise.all([
    tag("link", { rel: "stylesheet", href: at + "leaflet.css" }),
    window.L ? null : tag("script", { src: at + "leaflet.js" }),
  ]);
  return window.L;
})().catch((e) => { leafletWait = null; throw e; }));

const CSS = `
.nmap { margin: 10px 0 4px; border: 1px solid var(--line); border-radius: 9px; overflow: hidden; background: #fff; }
.nmap[hidden] { display: none; }
.nmap__bar { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 8px 10px; }
.nmap__pick { display: flex; flex-wrap: wrap; gap: 6px; flex: 1 1 120px; min-width: 0; }
.nmap__pick button { max-width: 100%; padding: .35em .8em; border: 1px solid var(--line); border-radius: 999px; background: #fff;
  color: var(--ink); font: inherit; font-size: .78rem; text-align: left; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; cursor: pointer; }
.nmap__pick button[aria-pressed="true"] { border-color: var(--teal); background: #eef6f5; font-weight: 500; }
.nmap__view { height: 260px; position: relative; isolation: isolate; background: #eeece6; }
.nmap__foot { display: flex; flex-wrap: wrap; gap: 4px 14px; margin: 0; padding: 7px 10px; font-size: .76rem; color: #5a5648; }
.nmap__foot span { flex: 1 1 200px; }
.nmap__foot a { color: var(--teal-text); text-decoration: underline; }
.nmap__view .leaflet-popup-content { margin: 10px 14px; font-size: .82rem; line-height: 1.5; }
.nmap.big { position: fixed; inset: 16px; z-index: 30; margin: 0; display: flex; flex-direction: column; box-shadow: 0 0 0 100vmax rgba(20,18,17,.6); }
.nmap.big .nmap__view { flex: 1; height: auto; min-height: 0; }
@media (max-width: 640px) { .nmap.big { inset: 0; border-radius: 0; } .nmap__view { height: 230px; } }`;

function mount() {
  const body = $("nmB"), place = $("nmP"), name = $("nmTitle"), modal = $("nModal");
  if (!body || !place || !name || !modal) return false;
  if ($("nmMap")) return true;
  document.head.appendChild(Object.assign(document.createElement("style"), { textContent: CSS }));
  const box = document.createElement("div");
  box.id = "nmMap"; box.className = "nmap"; box.hidden = true;
  box.innerHTML = '<div class="nmap__bar"><div class="nmap__pick"></div>' +
    '<button type="button" class="nbtn nmini" data-big>⤢ 크게 보기</button></div>' +
    '<div class="nmap__view"></div>' +
    '<p class="nmap__foot"><span role="status"></span><a data-kk target="_blank" rel="noopener">카카오맵</a>' +
    '<a data-nv target="_blank" rel="noopener">네이버 지도</a><a data-gg target="_blank" rel="noopener">구글 지도</a></p>';
  body.insertAdjacentElement("afterend", box);
  const pick = box.querySelector(".nmap__pick"), say = box.querySelector("[role=status]"), bigBtn = box.querySelector("[data-big]");
  let list = [], cur = 0, sig = "", turn = 0, map = null, pin = null;

  const big = (on) => {
    if (box.classList.contains("big") === on) return;
    box.classList.toggle("big", on);
    bigBtn.textContent = on ? "✕ 작게 보기" : "⤢ 크게 보기";
    if (!map) return;
    const c = pin ? pin.getLatLng() : map.getCenter();
    map.invalidateSize({ animate: false });
    map.setView(c, map.getZoom(), { animate: false });
    map.scrollWheelZoom[on ? "enable" : "disable"]();
    if (window.L.Browser.mobile) map.dragging[on ? "enable" : "disable"]();   // 작을 때는 손가락 하나로 글을 내립니다
  };

  async function show(i) {
    cur = i;
    const a = list[i], mine = ++turn;
    pick.querySelectorAll("button").forEach((b, n) => b.setAttribute("aria-pressed", String(n === i)));
    const q = encodeURIComponent(a.addr);
    const kk = box.querySelector("[data-kk]"), nv = box.querySelector("[data-nv]");
    kk.href = "https://map.kakao.com/link/search/" + q;
    nv.href = "https://map.naver.com/p/search/" + q;
    kk.hidden = nv.hidden = a.jp;
    box.querySelector("[data-gg]").href = "https://www.google.com/maps/search/?api=1&query=" + q;
    say.textContent = "위치를 찾는 중…";
    if (pin) { pin.remove(); pin = null; }
    let L, at;
    try { [L, at] = await Promise.all([leaflet(), locate(a)]); }
    catch (e) { if (mine === turn) say.textContent = "지도를 불러오지 못했습니다. 인터넷 연결을 확인해주세요."; return; }
    if (mine !== turn || box.hidden) return;
    if (!map) {
      map = L.map(box.querySelector(".nmap__view"), { scrollWheelZoom: box.classList.contains("big"),
        dragging: !L.Browser.mobile || box.classList.contains("big") }).setView([37.5665, 126.978], 11);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(map);
      map.on("click", () => map.scrollWheelZoom.enable());
      map.getContainer().addEventListener("mouseleave", () => { if (!box.classList.contains("big")) map.scrollWheelZoom.disable(); });
    }
    map.invalidateSize({ animate: false });
    if (!at) { say.textContent = "이 주소의 위치를 찾지 못했습니다. 오른쪽 지도에서 찾아보세요."; return; }
    map.setView([at.lat, at.lng], at.rough ? 15 : 17, { animate: false });
    const icon = L.icon({ ...L.Icon.Default.prototype.options,
      iconUrl: new URL("../vendor/leaflet/images/marker-icon.png", import.meta.url).href,
      iconRetinaUrl: new URL("../vendor/leaflet/images/marker-icon-2x.png", import.meta.url).href,
      shadowUrl: new URL("../vendor/leaflet/images/marker-shadow.png", import.meta.url).href });
    pin = L.marker([at.lat, at.lng], { icon, alt: a.name || a.addr }).addTo(map)
      .bindPopup((a.name ? "<b>" + esc(a.name) + "</b><br>" : "") + esc(a.addr));
    say.textContent = at.rough ? "정확한 번지까지는 찾지 못해 근처를 보여 드립니다."
      : L.Browser.mobile ? "두 손가락으로 확대하세요." : "＋/－ 로 확대합니다. 지도를 한 번 누르면 휠로도 됩니다.";
  }

  function look() {
    if (!modal.classList.contains("on")) { if (sig) { sig = ""; turn++; big(false); box.hidden = true; } return; }
    const next = findAddrs(place.value + "\n" + body.value), s = JSON.stringify(next);
    if (s === sig) return;
    const was = list[cur] && sig ? list[cur].addr : "";
    sig = s; list = next;
    if (!list.length) { turn++; big(false); box.hidden = true; return; }
    box.hidden = false;
    pick.innerHTML = list.map((a) => '<button type="button" title="' + esc(a.addr) + '">📍 ' + esc(a.name || a.addr) + "</button>").join("");
    show(Math.max(0, list.findIndex((a) => a.addr === was)));
  }

  pick.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) show([...pick.children].indexOf(b));
  });
  bigBtn.addEventListener("click", () => big(!box.classList.contains("big")));
  /* 크게 편 채 Esc 를 누르면 글 창이 아니라 지도만 줄입니다 */
  window.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !box.classList.contains("big")) return;
    e.preventDefault(); e.stopImmediatePropagation(); big(false);
  }, true);
  let t = 0;
  const soon = () => { clearTimeout(t); t = setTimeout(look, 600); };
  body.addEventListener("input", soon);
  place.addEventListener("input", soon);
  new MutationObserver(() => setTimeout(look, 0)).observe(modal, { attributes: true, attributeFilter: ["class"] });
  /* 붙임 파일을 읽어 본문이 저절로 채워질 때는 알림이 없어 가끔 들여다봅니다 */
  setInterval(() => { if (modal.classList.contains("on") && document.activeElement !== body && document.activeElement !== place) look(); }, 1500);
  look();
  return true;
}

export function initNoteMap() {
  if (mount()) return;
  const host = $("notesapp");
  if (!host) return;
  const ob = new MutationObserver(() => { if (mount()) ob.disconnect(); });
  ob.observe(host, { childList: true, subtree: true });
}
