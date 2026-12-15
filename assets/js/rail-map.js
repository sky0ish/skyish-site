/* =====================================================================
   전국 철도 노선도와 역세권 — rail-map.html (2026-12-15)
   자료 : assets/data/rail/kr-rail.json
     lines[] : id, s(표기), n(이름), en, c(색), k(갈래), r(권역), km, st(역 수), td(하루 운행), g(선형), q(정차 순서)
     st[]    : id, n, en, h, a(위도), o(경도), L(노선 id), t(최상위 위계), f(위계 0/1 여섯 자리), sd, gw, on, off ...
     et      : "역번호-역번호" → 분 (KTDB GTFS 2025)
   ===================================================================== */
(function () {
"use strict";

/* 자료는 깃헙(공개)이 아니라 Supabase 비공개 보관함 analysis/rail/kr-rail.json 에 있습니다.
   로그인·승인된 분만 받을 수 있습니다. 새로 만든 자료는 admin/data.html 에 끌어다 놓으면 덮어씁니다. */
var DATA_PATH = "rail/kr-rail.json";
var KR = [[33.0, 124.6], [38.65, 131.0]];
var $ = function (id) { return document.getElementById(id); };
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
function fmt(n) { return Number(n).toLocaleString("ko-KR"); }
function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem("railmap." + k)); localStorage.setItem("railmap." + k, JSON.stringify(v)); } catch (e) { return null; } }
function cssVar(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }
var toastT;
function toast(msg) { var t = $("toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove("on"); }, 2200); }

/* ---------------------------------------------------------------- 갈래 · 위계 */
var KIND = {
  metro: { w: 1, group: "도시철도" }, metro2: { w: 1, group: "광역철도" }, light: { w: .85, group: "경전철" },
  hsr: { w: .8, group: "고속철도" }, train: { w: .62, group: "일반철도" }, freight: { w: .5, group: "화물·산업선" },
  con: { w: .8, group: "공사 중" }, svc: { w: 0, group: "열차 운행 계통" }, plan: { w: .7, group: "계획" }, old: { w: .6, group: "폐선·휴지선" }
};
var TIERS = [
  { k: "T1", n: "고속철도", c: "#8B1E3F" }, { k: "T2", n: "GTX", c: "#9A6292" }, { k: "T3", n: "일반철도", c: "#58616d" },
  { k: "T4", n: "광역전철", c: "#1F6FB5" }, { k: "T5", n: "도시철도", c: "#0E8F7E" }, { k: "T6", n: "경전철", c: "#D07A0A" },
  { k: "T7", n: "계획·공사 중", c: "#E0457B" }
];
var TIER = {}; TIERS.forEach(function (t, i) { TIER[t.k] = t; t.i = i; });
var REGIONS = ["수도권", "부산·울산·경남", "대구·경북", "대전·충청", "광주·전라", "강원"];

/* ---------------------------------------------------------------- 초성 */
var CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
function chosung(s) {
  var o = "";
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i);
    o += (c >= 0xAC00 && c <= 0xD7A3) ? CHO[Math.floor((c - 0xAC00) / 588)] : s[i];
  }
  return o;
}
function isCho(s) { return /^[ㄱ-ㅎ]+$/.test(s); }

/* ---------------------------------------------------------------- 폴리라인 풀기 */
function decode(str) {
  var pts = [], i = 0, lat = 0, lng = 0;
  while (i < str.length) {
    var b, sh = 0, r = 0;
    do { b = str.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32);
    lat += (r & 1) ? ~(r >> 1) : (r >> 1);
    sh = 0; r = 0;
    do { b = str.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32);
    lng += (r & 1) ? ~(r >> 1) : (r >> 1);
    pts.push([lat / 1e5, lng / 1e5]);
  }
  return pts;
}
function hav(a, b) {
  var R = 6371, dLa = (b[0] - a[0]) * Math.PI / 180, dLo = (b[1] - a[1]) * Math.PI / 180;
  var x = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(a[0] * Math.PI / 180) * Math.cos(b[0] * Math.PI / 180) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
  return 2 * R * Math.asin(Math.sqrt(x));
}

/* ---------------------------------------------------------------- 상태 */
var D, LINES, ST, LBY = {}, map, renderers = {}, polys = {}, casings = {};
var S = {
  theme: store("theme") || (matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"),
  lang: store("lang") || "ko",
  base: store("base") || null,
  dim: store("dim") != null ? store("dim") : 70,
  ktx: store("ktx") != null ? store("ktx") : (store("xp") != null ? store("xp") : true),
  gtx: store("gtx") != null ? store("gtx") : (store("xp") != null ? store("xp") : true),
  idea: store("idea") != null ? store("idea") : true,
  train: store("train") != null ? store("train") : true,
  con: store("con") != null ? store("con") : true,
  old: store("old") != null ? store("old") : false,
  labels: store("labels") != null ? store("labels") : true,
  hidden: {}, closed: store("closed") || {},
  radius: 0, tiers: { T1: 1, T2: 1, T3: 1, T4: 1, T5: 1, T6: 1, T7: 0 }, gw: "전국",
  selLine: null, selSt: null, route: null, tool: null
};
(store("hidden") || []).forEach(function (id) { S.hidden[id] = 1; });

/* KTX(고속선)와 GTX는 맨 위 따로 한 층 — 굵게, 테두리를 둘러 다른 노선 위에 그린다 */
/* 맨 위 굵은 층 : KTX·SRT 운행 계통(rt) 과 GTX. 고속선 선로 자체는 기차 노선 층 */
function isGTX(L) { return !L.idea && !L.rt && /GTX/.test(L.n); }
function isX(L) { return !L.idea && (!!L.rt || /GTX/.test(L.n)); }
/* 발표·구상 노선(GTX-D·E·F, 2호선 김포 연장) — 데이터에서는 k:"plan" + idea:1, 화면에서는 따로 한 층 */
var IDEA_DARK = { GXD2: "#B8128A", GXF2: "#2E9440" };
var GTX_C = "#9A6292";
function lineOn(L) {
  if (S.hidden[L.id]) return false;
  if (L.idea) return S.idea;
  if (L.rt) return S.ktx;
  if (isGTX(L)) return S.gtx;
  if (L.k === "hsr" || L.k === "train" || L.k === "freight") return S.train;
  if (L.k === "con" || L.k === "plan") return S.con;
  if (L.k === "old") return S.old;
  return true;
}
function operating(L) { return L.k !== "con" && L.k !== "plan" && L.k !== "old"; }
function stName(s) {
  if (S.lang === "en" && s.en) return s.en;
  return s.n.replace(/\(.*\)$/, "");
}
function stQual(s) { var m = s.n.match(/\((.*)\)$/); return m ? m[1] : ""; }
function lineName(L) { return (S.lang === "en" && L.en) ? L.en : L.n; }
function tbadge(L, sm) {
  if (L.k === "hsr" || L.k === "train" || L.k === "freight") return '<span class="badge txt' + (sm ? " sm" : "") + '" style="--c:' + L.c + '" title="' + esc(L.n) + '">' + esc(L.n.replace(/\s*\(.*\)$/, "")) + "</span>";
  return badge(L, sm);
}
function badge(L, sm) {
  var cls = "badge" + (sm ? " sm" : "");
  if (L.k === "svc") return '<span class="' + cls + ' txt" style="--c:' + L.c + '" title="' + esc(L.n) + '">' + esc(L.s) + "</span>";
  if (L.k === "hsr" || L.k === "train" || L.k === "freight") return '<span class="' + cls + ' line" style="--c:' + L.c + '" title="' + esc(L.n) + '"></span>';
  if (L.k === "con" || L.k === "plan" || L.k === "old") return '<span class="' + cls + ' line dash" style="--c:' + L.c + '" title="' + esc(L.n) + '"></span>';
  var t = L.s || L.n.slice(0, 2);
  return '<span class="' + cls + '" style="--c:' + L.c + '" title="' + esc(L.n) + '">' + esc(t) + '</span>';
}

/* ================================================================ 시작 */
import(new URL("auth/auth.js", document.baseURI).href)
.then(function (m) { return m.loadAnalysisJson(DATA_PATH); })
.then(start).catch(function (e) {
  var b = $("busy"); b.classList.add("err");
  b.textContent = "노선도 자료를 불러오지 못했습니다: " + (e && e.message ? e.message : e) + (location.protocol === "file:" ? " — preview.cmd 로 띄운 주소에서 열어 주세요." : " — 로그인·승인 상태를 확인해 주세요.");
});

function start(data) {
  D = data; LINES = D.lines; ST = D.st;
  (D.svc || []).forEach(function (v) {
    LINES.push({ id: v.id, n: v.n, s: v.n.split(" ")[0], c: v.n.indexOf("SRT") === 0 ? "#5B2C83" : "#8B1E3F", k: "svc", g: [], q: v.q, en: "", r: "", op: [], km: 0, st: 0, note: "", td: 0 });
  });
  LINES.forEach(function (L, i) {
    L.i = i; LBY[L.id] = L;
    L.parts = L.g.map(decode);
    if (L.k === "freight" && store("hidden") == null) S.hidden[L.id] = 1;
  });
  ST.forEach(function (s, i) {
    s.i = i; s.ll = [s.a, s.o];
    s.key = (s.n + " " + (s.en || "") + " " + (s.old || "")).toLowerCase();
    s.cho = chosung(s.n.replace(/\(.*\)$/, ""));
    s.ops = s.L.filter(function (id) { return operating(LBY[id]) && !LBY[id].rt; });   // KTX 운행 계통은 환승 노선 수에 넣지 않음
    s.kt = s.L.filter(function (id) { return !!LBY[id].rt; });
    if (s.idea) { var lid = s.L.filter(function (id) { return !LBY[id].st2; })[0] || s.L[0]; s.ic = IDEA_DARK[lid] || LBY[lid].c; }
  });
  var byBase = {};
  ST.forEach(function (s) { if (!s.c) (byBase[s.n.replace(/\(.*\)$/, "")] = byBase[s.n.replace(/\(.*\)$/, "")] || []).push(s); });
  ST.forEach(function (s) {
    if (!s.c) return;
    var b = s.n.replace(/\(.*\)$/, "").replace(/\(.*$/, "");
    s.dup = (byBase[b] || []).some(function (o) { return hav(o.ll, s.ll) < .4; });
  });
  document.documentElement.setAttribute("data-theme", S.theme);
  buildMap();
  buildSide();
  buildGraph();
  readHash();
  $("busy").remove();
}

/* ================================================================ 지도 */
var BASES = {
  /* CARTO 타일이 2026년부터 키를 요구해서, 키 없이 쓸 수 있는 Esri 회색 캔버스와 OSM 기본 지도로 바꿈 */
  voyager: { n: "지도", u: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", nz: 19, a: "© OpenStreetMap contributors" },
  light: { n: "회색", u: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", nz: 16, a: "Tiles © Esri — Esri, HERE, Garmin, © OpenStreetMap contributors" },
  dark: { n: "어둡게", u: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}", nz: 16, a: "Tiles © Esri — Esri, HERE, Garmin, © OpenStreetMap contributors" },
  sat: { n: "위성", u: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", nz: 18, a: "Esri, Maxar, Earthstar Geographics" }
};
var baseLayer = null;

function buildMap() {
  map = L.map("map", { zoomControl: false, preferCanvas: true, minZoom: 6, maxZoom: 18, zoomSnap: .25, zoomDelta: .5,
    wheelPxPerZoomLevel: 90, maxBounds: [[31.5, 122.5], [40.2, 133]], maxBoundsViscosity: .7, worldCopyJump: false });
  map.fitBounds([[34.4, 126.0], [38.3, 129.6]]);
  L.control.scale({ imperial: false, position: "bottomleft" }).addTo(map);
  map.attributionControl.setPrefix(false);
  map.attributionControl.addAttribution("노선 © OpenStreetMap contributors · 역: 연구진 21레이어(2026.12) · 시간: KTDB GTFS(2025)");
  function pane(n, z) { var p = map.createPane(n); p.style.zIndex = z; return p; }
  pane("buffers", 380); pane("old", 395); pane("casing", 402); pane("train", 405); pane("con", 410); pane("metro", 420);
  pane("icasing", 424); pane("idea", 425); pane("xcasing", 428); pane("express", 430);
  pane("route", 440); pane("stations", 450); pane("tools", 460);
  ["buffers", "old", "casing", "train", "con", "metro", "icasing", "idea", "xcasing", "express", "route", "tools"].forEach(function (p) {
    renderers[p] = L.canvas({ pane: p, padding: .3, tolerance: p === "metro" || p === "train" || p === "con" || p === "idea" || p === "express" ? 5 : 0 });
  });
  setBase(S.base || (S.theme === "dark" ? "dark" : "light"));

  LINES.forEach(function (L) {
    if (L.k === "svc") return;
    var pane = L.idea ? "idea" : isX(L) ? "express" : L.k === "old" ? "old" : (L.k === "con" || L.k === "plan") ? "con" : (L.k === "hsr" || L.k === "train" || L.k === "freight") ? "train" : "metro";
    var p = L.polyline = polys[L.id] = L.polyline = L.pl = L.layer = L.poly = null;
    var pl = L.polyline = window.L.polyline(L.parts, { renderer: renderers[pane], interactive: true, lineCap: "round", lineJoin: "round", smoothFactor: 1 });
    pl.bindTooltip("", { sticky: true, className: "lt ln", direction: "bottom", offset: [0, 14] });
    pl.on("mouseover", function () { pl.setTooltipContent(esc(lineName(L)) + (L.note ? " · " + esc(L.note) : "")); });
    pl.on("click", function (e) {
      if (S.tool) return;
      L.DomEventStop = true;
      var s = hitStation(e.containerPoint);
      window.L.DomEvent.stop(e);
      if (s) selectStation(s.i, false); else selectLine(L.id, false);
    });
    polys[L.id] = pl;
    if (pane === "metro" || pane === "express" || pane === "idea") casings[L.id] = window.L.polyline(L.parts, { renderer: pane === "express" ? renderers.xcasing : pane === "idea" ? renderers.icasing : renderers.casing, interactive: false, lineCap: "round", lineJoin: "round" });
  });
  stationLayer.addTo(map);
  map.on("zoomend", restyle);
  map.on("click", onMapClick);
  map.on("dblclick", function () { if (S.tool === "ruler") rulerFinish(); });
  map.on("mousemove", onMove);
  map.on("moveend", writeHash);
  restyle();
  refreshVisibility();
}

function setBase(k) {
  S.base = k; store("base", k);
  if (baseLayer) map.removeLayer(baseLayer);
  baseLayer = null;
  if (BASES[k]) {
    baseLayer = L.tileLayer(BASES[k].u, { maxZoom: 19, maxNativeZoom: BASES[k].nz, crossOrigin: "anonymous",
      attribution: BASES[k].a, detectRetina: false }).addTo(map);
    baseLayer.getContainer && setTimeout(applyDim, 0);
  }
  applyDim();
  var bs = $("bases"); if (bs) [].forEach.call(bs.children, function (b) { b.setAttribute("aria-pressed", b.dataset.b === k ? "true" : "false"); });
}
function applyDim() {
  var tp = map.getPane("tilePane"); tp.style.opacity = (S.dim / 100).toFixed(2); tp.style.display = S.dim === 0 ? "none" : "";
}

/* 굵기 : 확대할수록 굵게 */
function baseW(z) { return z <= 7 ? 1.4 : z <= 8 ? 1.9 : z <= 9 ? 2.5 : z <= 10 ? 3 : z <= 11 ? 3.6 : z <= 12 ? 4.2 : z <= 13 ? 5 : 5.8; }
function restyle() {
  var z = map.getZoom(), w = baseW(z), casingC = cssVar("--casing");
  var sel = S.selLine, routeLines = S.route ? S.route.lines : null;
  LINES.forEach(function (L) {
    if (!polys[L.id]) return;
    var k = KIND[L.k], ww = Math.max(1, w * k.w), op = 1, dash = null, col = L.c;
    if (L.k === "con") { dash = (6 * Math.max(1, ww / 3)) + " " + (5 * Math.max(1, ww / 3)); op = .9; }
    if (L.k === "plan") { dash = "2 " + (4 * Math.max(1, ww / 2.5)); op = .85; }
    if (L.k === "old") { dash = "1 5"; op = .75; ww = Math.max(1.2, ww * .9); }
    if (L.k === "train" || L.k === "freight") op = .85;
    var x = isX(L);
    if (L.idea) { ww = Math.max(2.2, w * 1.1); op = 1; col = L.c;
      dash = L.st2 ? "1 " + Math.max(4, w * 2.6) : Math.max(5, w * 3.4) + " " + Math.max(3, w * 1.8);
      if (L.id === "GXE") ww = Math.max(1.6, ww * .62); }
    if (x) { ww = Math.max(2.6, w * 1.35); op = 1; if (/GTX/.test(L.n)) col = GTX_C;
      if (L.k === "con" || L.k === "plan") dash = (7 * Math.max(1, ww / 3)) + " " + (5 * Math.max(1, ww / 3)); }
    if (sel && sel !== L.id) op = .12;
    if (routeLines && !routeLines[L.id]) op = Math.min(op, .14);
    if (sel === L.id) ww += 1.6;
    polys[L.id].setStyle({ color: col, weight: ww, opacity: op, dashArray: dash });
    if (casings[L.id]) casings[L.id].setStyle({ color: casingC, weight: ww + (x ? 3.4 : L.idea ? 3 : 2.4), opacity: (sel && sel !== L.id) || (routeLines && !routeLines[L.id]) ? .12 : .95 });
  });
  stationLayer.redraw();
  if (bufferLayer) styleBuffers();
}
function refreshVisibility() {
  LINES.forEach(function (L) {
    if (!polys[L.id]) return;
    var on = lineOn(L), p = polys[L.id];
    if (on && !map.hasLayer(p)) p.addTo(map); else if (!on && map.hasLayer(p)) map.removeLayer(p);
    var c = casings[L.id];
    if (c) { if (on && !map.hasLayer(c)) c.addTo(map); else if (!on && map.hasLayer(c)) map.removeLayer(c); }
  });
  ST.forEach(function (s) {
    if (s.c) { s.vis = s.L.length ? s.L.some(function (id) { return lineOn(LBY[id]); }) : S.con; return; }
    s.vis = s.L.length ? s.L.some(function (id) { return lineOn(LBY[id]); }) : S.train;
  });
  stationLayer.redraw();
  drawBuffers();
  if (window._syncList) window._syncList();
  store("hidden", Object.keys(S.hidden));
}

/* ---------------------------------------------------------------- 역 : 캔버스 한 장에 점과 이름 */
var drawn = [];
var StationLayer = L.Layer.extend({
  onAdd: function (m) {
    this._c = L.DomUtil.create("canvas", "leaflet-zoom-animated");
    this._c.style.pointerEvents = "none";
    m.getPane("stations").appendChild(this._c);
    m.on("moveend zoomend resize viewreset", this._reset, this);
    m.on("zoomanim", this._anim, this);
    this._reset();
  },
  onRemove: function (m) { L.DomUtil.remove(this._c); m.off("moveend zoomend resize viewreset", this._reset, this); m.off("zoomanim", this._anim, this); },
  _anim: function (e) {
    var sc = this._map.getZoomScale(e.zoom), off = this._map._latLngBoundsToNewLayerBounds(this._map.getBounds(), e.zoom, e.center).min;
    L.DomUtil.setTransform(this._c, off, sc);
  },
  _reset: function () {
    var sz = this._map.getSize(), tl = this._map.containerPointToLayerPoint([0, 0]), r = window.devicePixelRatio || 1;
    L.DomUtil.setPosition(this._c, tl);
    this._c.width = sz.x * r; this._c.height = sz.y * r; this._c.style.width = sz.x + "px"; this._c.style.height = sz.y + "px";
    this.redraw();
  },
  redraw: function () {
    if (!this._map || !ST) return;
    var m = this._map, c = this._c, g = c.getContext("2d"), r = window.devicePixelRatio || 1, z = m.getZoom();
    var sz = m.getSize();
    g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, sz.x, sz.y);
    var ink = cssVar("--ink"), panel = cssVar("--panel"), halo = cssVar("--halo"), faint = cssVar("--faint");
    var sel = S.selLine ? LBY[S.selLine] : null, selSet = null;
    if (sel) { selSet = {}; sel.q.forEach(function (q) { q.forEach(function (i) { selSet[i] = 1; }); }); ST.forEach(function (s) { if (s.L.indexOf(sel.id) >= 0) selSet[s.i] = 1; }); }
    var rset = S.route ? S.route.stSet : null;
    drawn = [];
    var list = [];
    ST.forEach(function (s) {
      if (!s.vis) return;
      var nOps = s.ops.filter(function (id) { return lineOn(LBY[id]); }).length;
      var xfer = nOps >= 2;
      var keep = (selSet && selSet[s.i]) || (rset && rset[s.i]) || S.selSt === s.i;
      var big = s.f && s.f[0] === "1";
      if (!keep && z < 8.5 && !(big || nOps >= 4)) return;
      if (!keep && z < 10 && !xfer && !big) return;
      var p = m.latLngToContainerPoint(s.ll);
      if (p.x < -40 || p.y < -40 || p.x > sz.x + 40 || p.y > sz.y + 40) return;
      list.push({ s: s, p: p, x: xfer, n: nOps });
    });
    // 큰 역(환승)을 나중에 그려 위로
    list.sort(function (a, b) { return a.n - b.n; });
    var rad = z < 8.5 ? 1.7 : z < 10 ? 2.2 : z < 11 ? 2.8 : z < 12.5 ? 3.4 : z < 14 ? 4.2 : 5;
    list.forEach(function (o) {
      var s = o.s, dim = (selSet && !selSet[s.i]) || (rset && !rset[s.i]);
      g.globalAlpha = dim ? .22 : 1;
      var col = s.c ? (s.ic || "#E0457B") : (o.n === 1 ? LBY[s.ops.filter(function (id) { return lineOn(LBY[id]); })[0]].c : null);
      if (!s.c && o.n === 0) col = faint;
      g.beginPath();
      if (o.x) {
        g.arc(o.p.x, o.p.y, rad + 1.6, 0, Math.PI * 2);
        g.fillStyle = panel; g.fill(); g.lineWidth = z < 8.5 ? 1.3 : z < 10 ? 1.6 : 2.1; g.strokeStyle = ink; g.stroke();
      } else {
        g.arc(o.p.x, o.p.y, rad, 0, Math.PI * 2);
        g.fillStyle = panel; g.fill(); g.lineWidth = z < 10 ? 1.4 : 1.9; g.strokeStyle = col || ink;
        if (s.c) g.setLineDash([2, 2]);
        g.stroke(); g.setLineDash([]);
      }
      if (S.selSt === s.i) {
        g.beginPath(); g.arc(o.p.x, o.p.y, rad + 6, 0, Math.PI * 2); g.lineWidth = 2.5; g.strokeStyle = ink; g.stroke();
      }
      drawn.push({ i: s.i, x: o.p.x, y: o.p.y });
    });
    g.globalAlpha = 1;
    // 이름
    if (!S.labels) return;
    var showAll = z >= 12.5, showX = z >= 10.5, showBig = z >= 7;
    var occ = [];
    function free(b) { for (var i = 0; i < occ.length; i++) { var o = occ[i]; if (b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y) return false; } return true; }
    var fs = z >= 14 ? 13 : z >= 12.5 ? 12 : 11.5;
    g.font = "600 " + fs + "px " + cssVar("--sans");
    g.textBaseline = "middle"; g.lineJoin = "round";
    function rank(o) { var s = o.s; return (S.selSt === s.i ? 100 : 0) + (rset && S.route.ends[s.i] ? 90 : 0) + (selSet && selSet[s.i] ? 50 : 0) + (rset && rset[s.i] ? 40 : 0) + (s.f && s.f[0] === "1" ? 10 : 0) + o.n; }
    list.slice().sort(function (a, b) { return rank(b) - rank(a); }).forEach(function (o) {
      var s = o.s, must = S.selSt === s.i || (rset && rset[s.i] && (S.route.ends[s.i]));
      var pri = (selSet && selSet[s.i] && z >= 9.5) || (rset && rset[s.i] && z >= 9);
      if (!must && !pri && !(showAll || (showX && o.x) || (showBig && s.f && s.f[0] === "1") || (z >= 9 && o.n >= 4))) return;
      if (rset && !rset[s.i]) return;
      if (selSet && !selSet[s.i] && !must) return;
      if (s.dup && !must) return;
      var t = stName(s), w = g.measureText(t).width, x = o.p.x + rad + 5, y = o.p.y;
      var b = { x: x - 2, y: y - fs / 2 - 2, w: w + 4, h: fs + 4 };
      if (!free(b)) { b.x = o.p.x - rad - 5 - w - 2; if (!free(b)) { if (!must) return; } else x = o.p.x - rad - 5 - w; }
      occ.push(b);
      g.lineWidth = 3.5; g.strokeStyle = halo; g.strokeText(t, x, y);
      g.fillStyle = s.c ? (s.ic || "#C0306A") : ink; g.fillText(t, x, y);
    });
  }
});
var stationLayer = new StationLayer();

function hitStation(pt) {
  var best = null, bd = 12 * 12;
  for (var i = 0; i < drawn.length; i++) {
    var d = drawn[i], dx = d.x - pt.x, dy = d.y - pt.y, dd = dx * dx + dy * dy;
    if (dd < bd) { bd = dd; best = ST[d.i]; }
  }
  return best;
}
var tip = null;
function onMove(e) {
  if (S.tool === "ruler") return;
  var s = hitStation(e.containerPoint);
  map.getContainer().style.cursor = s ? "pointer" : "";
  if (s) {
    if (!tip) tip = L.tooltip({ className: "lt st", direction: "top", offset: [0, -10] });
    tip.setLatLng(s.ll).setContent(esc(s.n) + (s.ops.length ? " · " + s.ops.filter(function (id) { return lineOn(LBY[id]); }).length + "개 노선" : (s.c ? " · " + esc(s.pl || "계획") : "")));
    if (!map.hasLayer(tip)) tip.addTo(map);
  } else if (tip && map.hasLayer(tip)) map.removeLayer(tip);
}
function onMapClick(e) {
  if (S.tool === "ruler") return rulerClick(e);
  if (S.tool === "radius") return radiusClick(e);
  var s = hitStation(e.containerPoint);
  if (s) selectStation(s.i, false);
  else if (S.selLine || S.selSt != null) clearSel();
}

/* ================================================================ 역세권 원 */
var bufferLayer = null, stBuf = {};
function tierOf(s) {
  if (s.c) return S.tiers.T7 ? TIER.T7 : null;
  for (var i = 0; i < 6; i++) if (s.f[i] === "1" && S.tiers["T" + (i + 1)]) return TIERS[i];
  return null;
}
function drawBuffers() {
  if (bufferLayer) { map.removeLayer(bufferLayer); bufferLayer = null; }
  if (!S.radius) return;
  var arr = [];
  ST.forEach(function (s) {
    if (!s.vis) return;
    var t = tierOf(s); if (!t) return;
    var c = L.circle(s.ll, { radius: S.radius, renderer: renderers.buffers, interactive: false });
    c._t = t; arr.push(c);
  });
  bufferLayer = L.layerGroup(arr).addTo(map);
  styleBuffers();
}
function styleBuffers() {
  var dark = S.theme === "dark";
  if (bufferLayer) bufferLayer.eachLayer(function (c) { c.setStyle({ color: c._t.c, weight: 1, opacity: .55, fillColor: c._t.c, fillOpacity: dark ? .16 : .11 }); });
}
function toggleStBuf(i, r) {
  var k = i + ":" + r;
  if (stBuf[k]) { map.removeLayer(stBuf[k]); delete stBuf[k]; return false; }
  stBuf[k] = L.circle(ST[i].ll, { radius: r, renderer: renderers.buffers, color: cssVar("--ink"), weight: 1.5, dashArray: "4 4", fillColor: "#4f9d92", fillOpacity: .12, interactive: false }).addTo(map);
  return true;
}

/* ================================================================ 칸 크기 · 위치 (넓은 화면에서만) */
function wideScreen() { return innerWidth > 760; }
function dragOn(el, ok, start, move, end) {
  el.addEventListener("pointerdown", function (e) {
    if (!wideScreen() || e.button !== 0 || (ok && !ok(e))) return;
    var st = { x: e.clientX, y: e.clientY }; start(st, e);
    e.preventDefault(); if (el.setPointerCapture) el.setPointerCapture(e.pointerId);
    function mv(ev) { move(st, ev.clientX - st.x, ev.clientY - st.y); }
    function up() { el.removeEventListener("pointermove", mv); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); if (end) end(st); }
    el.addEventListener("pointermove", mv); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  });
}
function initPanels() {
  var app = $("app"), side = $("side"), card = $("card"), wrap = $("mapwrap"), sizer = $("sizer");
  var SW_MIN = 220, SW_MAX = 600, raf = 0;
  function refit() { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; map.invalidateSize({ pan: false }); }); }
  function setSW(w) { w = Math.max(SW_MIN, Math.min(Math.min(SW_MAX, innerWidth - 360), Math.round(w))); app.style.setProperty("--sw", w + "px"); return w; }
  function setSide(p) {
    app.classList.toggle("right", p === "right"); store("side", p);
    [].forEach.call($("sidePos").children, function (b) { b.setAttribute("aria-pressed", b.dataset.side === p ? "true" : "false"); });
    setTimeout(function () { map.invalidateSize(); applyCard(); }, 60);
  }
  if (store("sw")) setSW(store("sw"));
  setSide(store("side") === "right" ? "right" : "left");
  $("sidePos").onclick = function (e) { var b = e.target.closest("button"); if (b) setSide(b.dataset.side); };

  // 목록 칸 너비
  dragOn(sizer, null, function (st) { st.w = side.getBoundingClientRect().width; app.classList.add("sizing"); },
    function (st, dx) { st.n = setSW(st.w + (app.classList.contains("right") ? -dx : dx)); refit(); },
    function (st) { app.classList.remove("sizing"); if (st.n) store("sw", st.n); map.invalidateSize(); applyCard(); });
  sizer.ondblclick = function () { app.style.removeProperty("--sw"); store("sw", null); setTimeout(function () { map.invalidateSize(); applyCard(); }, 30); };
  sizer.onkeydown = function (e) {
    var d = e.key === "ArrowLeft" ? -20 : e.key === "ArrowRight" ? 20 : 0; if (!d) return;
    if (app.classList.contains("right")) d = -d;
    e.preventDefault(); store("sw", setSW(side.getBoundingClientRect().width + d)); map.invalidateSize();
  };

  // 역 카드 : 자리 {x, y} 와 크기 {w, h} 를 기억
  var C = store("card") || {};
  function applyCard() {
    var cs = card.style;
    if (!wideScreen()) { cs.left = cs.top = cs.right = cs.bottom = cs.width = cs.height = cs.maxHeight = ""; return; }
    var W = wrap.clientWidth, H = wrap.clientHeight;
    cs.width = C.w ? Math.min(C.w, W - 16) + "px" : "";
    if (C.x == null) { cs.left = cs.top = ""; cs.right = cs.bottom = ""; cs.height = C.h ? Math.min(C.h, H - 32) + "px" : ""; cs.maxHeight = C.h ? "none" : ""; return; }
    var w = card.offsetWidth || C.w || 300;
    var x = Math.max(8, Math.min(W - w - 8, C.x)), y = Math.max(8, Math.min(H - 120, C.y));
    cs.right = cs.bottom = "auto"; cs.left = x + "px"; cs.top = y + "px";
    if (C.h) { cs.height = Math.min(C.h, H - y - 8) + "px"; cs.maxHeight = "none"; } else { cs.height = ""; cs.maxHeight = (H - y - 8) + "px"; }
  }
  window._applyCard = applyCard;
  addEventListener("resize", function () { applyCard(); });
  function grabbable(e) { return e.target.closest(".cgrip") || (e.target.closest(".plate") && !e.target.closest("button,a,input")); }
  dragOn(card, grabbable, function (st) { st.l = card.offsetLeft; st.t = card.offsetTop; card.classList.add("moving"); },
    function (st, dx, dy) { C.x = st.l + dx; C.y = st.t + dy; applyCard(); },
    function () { card.classList.remove("moving"); C.x = card.offsetLeft; C.y = card.offsetTop; store("card", C); });
  $("cardGrip").ondblclick = function () { C = {}; store("card", null); applyCard(); };
  dragOn($("cardRes"), null, function (st) {
    if (C.x == null) { C.x = card.offsetLeft; C.y = card.offsetTop; }
    st.w = card.offsetWidth; st.h = card.offsetHeight;
  }, function (st, dx, dy) {
    C.w = Math.max(240, Math.min(720, st.w + dx)); C.h = Math.max(180, st.h + dy); applyCard();
  }, function () { store("card", C); });
  $("resetPanels").onclick = function () {
    C = {}; store("card", null); store("sw", null); app.style.removeProperty("--sw"); setSide("left"); applyCard();
    toast("칸 크기와 위치를 처음대로 돌렸습니다");
  };
}

/* ================================================================ 왼쪽 판 */
function groupsDef() {
  var g = [];
  function add(key, title, fn) { var ls = LINES.filter(function (L) { return key === "ktx" || key === "gtx" || key === "idea" ? fn(L) : fn(L) && !isX(L) && !L.idea; }); if (ls.length) g.push({ key: key, t: title, lines: ls }); }
  add("ktx", "KTX · SRT 운행 계통", function (L) { return !!L.rt; });
  add("gtx", "GTX", isGTX);
  add("sd-m", "수도권 · 지하철", function (L) { return L.r === "수도권" && L.k === "metro"; });
  add("sd-x", "수도권 · 광역철도 (신분당 · 수인분당 · 경의중앙 등)", function (L) { return L.r === "수도권" && L.k === "metro2"; });
  add("sd-l", "수도권 · 경전철", function (L) { return L.r === "수도권" && L.k === "light"; });
  REGIONS.slice(1).forEach(function (r) {
    add("rg-" + r, r, function (L) { return L.r === r && (L.k === "metro" || L.k === "metro2" || L.k === "light"); });
  });
  add("hsr", "기차 · 고속철도 선로", function (L) { return L.k === "hsr"; });
  add("train", "기차 · 일반철도", function (L) { return L.k === "train"; });
  add("freight", "기차 · 화물·산업선", function (L) { return L.k === "freight"; });
  add("con", "공사 중", function (L) { return L.k === "con"; });
  add("idea", "발표·구상 · 제5차 국가철도망 계획안", function (L) { return !!L.idea; });
  add("plan", "계획 (OpenStreetMap 표기)", function (L) { return L.k === "plan"; });
  add("old", "폐선 · 휴지선", function (L) { return L.k === "old"; });
  return g;
}
var CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
var CHEV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>';
function swatch(kind) {
  var s = '<svg viewBox="0 0 26 10" aria-hidden="true">';
  if (kind === "idea") s += '<path d="M1 2.8h24" stroke="#B8128A" stroke-width="2.6" stroke-dasharray="6 3"/><path d="M1 7.2h24" stroke="#35A445" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="0.5 4"/>';
  if (kind === "ktx") s += '<path d="M1 3h24" stroke="#8B1E3F" stroke-width="3" stroke-linecap="round"/><path d="M1 7.5h24" stroke="#0E7490" stroke-width="2.2" stroke-linecap="round"/>';
  if (kind === "gtx") s += '<path d="M1 5h24" stroke="#9A6292" stroke-width="3.6" stroke-linecap="round"/>';
  if (kind === "train") s += '<path d="M1 5h24" stroke="#4B5563" stroke-width="2.6" stroke-linecap="round"/><path d="M1 5h24" stroke="#8B1E3F" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="0 13 12 0"/>';
  if (kind === "con") s += '<path d="M1 5h24" stroke="#E0457B" stroke-width="2.6" stroke-dasharray="5 3.5"/>';
  if (kind === "old") s += '<path d="M1 5h24" stroke="#9CA3AF" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="0.5 4"/>';
  if (kind === "labels") s += '<circle cx="5" cy="5" r="3.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M11 5h13" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>';
  return s + "</svg>";
}

function buildSide() {
  var M = D.meta;
  $("stats").innerHTML = '<div><b>' + M.n_lines + '</b>운영 노선</div><div><b>' + fmt(M.n_st) + '</b>역</div><div><b>' +
    LINES.filter(function (L) { return (L.k === "con" || L.k === "plan") && !L.idea; }).length + '</b>공사·계획 노선</div>';
  $("ribbon").innerHTML = ["S1", "S2", "S3", "S4", "S5", "S6", "S7", "S8", "S9", "GJ", "SB", "SS", "AR", "GA"].map(function (id) { return LBY[id] ? '<i style="background:' + LBY[id].c + '"></i>' : ""; }).join("");
  $("foot").innerHTML = '<details><summary>자료 출처와 기준일</summary><ul>' + M.src.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") +
    "</ul>OpenStreetMap 기준일 " + esc(M.osm) + " · 만든 날 " + esc(M.built) + ". 노선 길이는 정차역 사이 직선거리에 1.1을 곱한 어림값입니다.</details>";
  // 켜고 끄기
  var LAY = [["ktx", "KTX·SRT"], ["gtx", "GTX"], ["train", "기차 노선"], ["con", "공사 중·계획"], ["idea", "발표·구상"], ["old", "폐선"], ["labels", "역 이름"]];
  $("layers").innerHTML = LAY.map(function (x) { return '<button class="tog" data-l="' + x[0] + '" aria-pressed="' + (S[x[0]] ? "true" : "false") + '">' + swatch(x[0]) + x[1] + "</button>"; }).join("");
  $("layers").addEventListener("click", function (e) {
    var b = e.target.closest(".tog"); if (!b) return;
    var k = b.dataset.l; S[k] = !S[k]; store(k, S[k]); b.setAttribute("aria-pressed", S[k] ? "true" : "false");
    if (k === "labels") stationLayer.redraw(); else refreshVisibility();
  });

  // 노선 목록
  var G = groupsDef(), html = "";
  G.forEach(function (g) {
    html += '<div class="grp' + (S.closed[g.key] ? " closed" : "") + '" data-g="' + g.key + '"><div class="grp-h">' +
      '<button class="fold" aria-expanded="' + (S.closed[g.key] ? "false" : "true") + '">' + CHEV + esc(g.t) + '</button><span class="n">' + g.lines.length + '</span><span class="sp"></span>' +
      '<button class="chk" role="checkbox" data-gc="' + g.key + '" aria-label="' + esc(g.t) + ' 모두 켜고 끄기">' + CHECK + '</button></div><div class="rows">';
    g.lines.forEach(function (L) {
      var sub = (L.en && L.k !== "con" ? esc(L.en) + " · " : "") + (L.km ? "약 " + L.km + "km" : "") + (L.st ? " · " + L.st + "역" : "") + (L.note && (L.k === "con" || L.k === "plan" || L.id === "MG") ? " · " + esc(L.note) : "");
      html += '<div class="row" data-id="' + L.id + '">' + badge(L) + '<button class="nm" data-sel="' + L.id + '"><b>' + esc(L.n) + '</b><span>' + sub + '</span></button>' +
        '<button class="chk lc" style="--c:' + L.c + '" role="checkbox" data-lc="' + L.id + '" aria-label="' + esc(L.n) + ' 켜고 끄기">' + CHECK + '</button></div>';
    });
    html += "</div></div>";
  });
  $("groups").innerHTML = html;
  $("groups").addEventListener("click", function (e) {
    var t = e.target.closest("button"); if (!t) return;
    if (t.classList.contains("fold")) {
      var gd = t.closest(".grp"), k = gd.dataset.g; gd.classList.toggle("closed"); S.closed[k] = gd.classList.contains("closed") ? 1 : 0;
      t.setAttribute("aria-expanded", S.closed[k] ? "false" : "true"); store("closed", S.closed); return;
    }
    if (t.dataset.lc) { var id = t.dataset.lc; if (S.hidden[id]) delete S.hidden[id]; else S.hidden[id] = 1; ensureMaster(LBY[id]); refreshVisibility(); return; }
    if (t.dataset.gc) {
      var gg = G.filter(function (x) { return x.key === t.dataset.gc; })[0], anyOn = gg.lines.some(function (L) { return !S.hidden[L.id]; });
      gg.lines.forEach(function (L) { if (anyOn) S.hidden[L.id] = 1; else delete S.hidden[L.id]; });
      if (!anyOn) ensureMaster(gg.lines[0]);
      refreshVisibility(); return;
    }
    if (t.dataset.sel) { var L0 = LBY[t.dataset.sel]; if (S.hidden[L0.id]) { delete S.hidden[L0.id]; } ensureMaster(L0); refreshVisibility(); selectLine(L0.id, true); }
  });
  window._syncList = function () {
    var shown = 0;
    [].forEach.call(document.querySelectorAll("#groups .row"), function (r) {
      var L = LBY[r.dataset.id], on = !S.hidden[L.id] && lineOn(L);
      if (on) shown++;
      r.classList.toggle("off", !on); r.classList.toggle("sel", S.selLine === L.id);
      r.querySelector(".chk").setAttribute("aria-checked", !S.hidden[L.id] ? "true" : "false");
    });
    G.forEach(function (g) {
      var n = g.lines.filter(function (L) { return !S.hidden[L.id]; }).length;
      var c = document.querySelector('[data-gc="' + g.key + '"]');
      c.setAttribute("aria-checked", n === 0 ? "false" : n === g.lines.length ? "true" : "mixed");
    });
    $("shown").textContent = "노선 " + shown + " / " + LINES.filter(function (L) { return L.k !== "svc"; }).length + "개 표시";
    [].forEach.call(document.querySelectorAll("#layers .tog"), function (b) { b.setAttribute("aria-pressed", S[b.dataset.l] ? "true" : "false"); });
  };
  $("allOn").onclick = function () { S.hidden = {}; S.ktx = S.gtx = S.train = S.con = S.idea = true; store("idea", true); store("ktx", true); store("gtx", true); store("train", true); store("con", true); refreshVisibility(); };
  $("allOff").onclick = function () { LINES.forEach(function (L) { if (L.k !== "svc") S.hidden[L.id] = 1; }); refreshVisibility(); };
  window._syncList();

  // 탭
  [].forEach.call(document.querySelectorAll(".tabs button"), function (b) {
    b.addEventListener("click", function () { showTab(b.dataset.tab); });
  });

  // 머리 단추
  [].forEach.call(document.querySelectorAll("[data-theme]"), function (b) {
    if (b.tagName !== "BUTTON") return;
    b.setAttribute("aria-pressed", b.dataset.theme === S.theme ? "true" : "false");
    b.onclick = function () { setTheme(b.dataset.theme); };
  });
  [].forEach.call(document.querySelectorAll("[data-lang]"), function (b) {
    b.setAttribute("aria-pressed", b.dataset.lang === S.lang ? "true" : "false");
    b.onclick = function () {
      S.lang = b.dataset.lang; store("lang", S.lang);
      [].forEach.call(document.querySelectorAll("[data-lang]"), function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      stationLayer.redraw(); if (S.selSt != null) selectStation(S.selSt, false, true); else if (S.selLine) selectLine(S.selLine, false, true);
    };
  });

  // 배경 지도
  $("bases").innerHTML = Object.keys(BASES).map(function (k) { return '<button data-b="' + k + '" aria-pressed="' + (S.base === k) + '">' + BASES[k].n + "</button>"; }).join("") +
    '<button data-b="none" aria-pressed="' + (S.base === "none") + '">없음</button>';
  $("bases").onclick = function (e) { var b = e.target.closest("button"); if (b) setBase(b.dataset.b); };
  $("dim").value = S.dim;
  $("dim").oninput = function () { S.dim = +this.value; store("dim", S.dim); applyDim(); };
  $("tBase").onclick = function (e) { e.stopPropagation(); $("basePop").classList.toggle("open"); };
  document.addEventListener("click", function (e) { if (!e.target.closest("#basePop") && !e.target.closest("#tBase")) $("basePop").classList.remove("open"); });

  $("tIn").onclick = function () { map.zoomIn(); };
  $("tOut").onclick = function () { map.zoomOut(); };
  $("tKr").onclick = function () { map.flyToBounds([[34.4, 126.0], [38.3, 129.6]], { duration: .6 }); };
  $("tMe").onclick = locateMe;
  $("tRuler").onclick = function () { setTool(S.tool === "ruler" ? null : "ruler"); };
  $("tRadius").onclick = function () { setTool(S.tool === "radius" ? null : "radius"); };
  $("hintX").onclick = function () { setTool(null); };
  $("tLink").onclick = copyLink;
  $("tPng").onclick = savePng;
  $("tFull").onclick = function () {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
    else document.exitFullscreen && document.exitFullscreen();
  };
  $("foldSide").onclick = function () { $("app").classList.toggle("collapsed"); setTimeout(function () { map.invalidateSize(); }, 50); };
  $("grab").onclick = function () {
    var a = $("app");
    if (a.classList.contains("full")) { a.classList.remove("full"); a.classList.add("collapsed"); }
    else if (a.classList.contains("collapsed")) a.classList.remove("collapsed");
    else a.classList.add("full");
  };
  $("cardX").onclick = clearSel;
  initPanels();

  // 검색
  bindSearch($("q"), $("qres"), function (hit) {
    if (hit.type === "st") selectStation(hit.i, true); else { var L = LBY[hit.id]; delete S.hidden[L.id]; ensureMaster(L); refreshVisibility(); selectLine(L.id, true); }
  }, true);
  document.addEventListener("keydown", function (e) {
    if (e.key === "/" && document.activeElement.tagName !== "INPUT") { e.preventDefault(); $("q").focus(); }
    if (e.key === "Escape") { if (S.tool) setTool(null); else clearSel(); }
  });

  buildArea(); buildRoute(); buildTop();
}
function ensureMaster(L) {
  if (L.idea) { if (!S.idea) { S.idea = true; store("idea", true); } return; }
  if (L.rt) { if (!S.ktx) { S.ktx = true; store("ktx", true); } return; }
  if (isGTX(L)) { if (!S.gtx) { S.gtx = true; store("gtx", true); } return; }
  if ((L.k === "hsr" || L.k === "train" || L.k === "freight") && !S.train) { S.train = true; store("train", true); }
  if ((L.k === "con" || L.k === "plan") && !S.con) { S.con = true; store("con", true); }
  if (L.k === "old" && !S.old) { S.old = true; store("old", true); }
}
function showTab(t) {
  [].forEach.call(document.querySelectorAll(".tabs button"), function (b) { b.setAttribute("aria-selected", b.dataset.tab === t ? "true" : "false"); });
  [].forEach.call(document.querySelectorAll(".pane"), function (p) { p.classList.toggle("on", p.id === "p-" + t); });
  if ($("app").classList.contains("collapsed") && innerWidth <= 760) $("app").classList.remove("collapsed");
}
function setTheme(t) {
  S.theme = t; store("theme", t);
  document.documentElement.setAttribute("data-theme", t);
  [].forEach.call(document.querySelectorAll("button[data-theme]"), function (b) { b.setAttribute("aria-pressed", b.dataset.theme === t ? "true" : "false"); });
  if (S.base === "light" && t === "dark") setBase("dark"); else if (S.base === "dark" && t === "light") setBase("light");
  restyle();
}

/* ---------------------------------------------------------------- 검색 */
function search(q, onlySt) {
  q = q.trim().toLowerCase(); if (!q) return [];
  var cho = isCho(q), out = [], q2 = q.length > 1 ? q.replace(/역$/, "") : q;   // "판교역"도 "판교"로 찾는다
  ST.forEach(function (s) {
    var nm = s.n.toLowerCase(), base = nm.replace(/\(.*\)$/, ""), sc = -1;
    if (cho) { if (s.cho.indexOf(q) === 0) sc = 2; else if (s.cho.indexOf(q) > 0) sc = 1; }
    else if (base === q || base === q2) sc = 5; else if (nm.indexOf(q2) === 0) sc = 4; else if (s.key.indexOf(q2) >= 0) sc = 2;
    if (sc >= 0) out.push({ type: "st", i: s.i, sc: sc + Math.min(s.ops.length, 6) * .1 + (s.c ? -.5 : 0) });
  });
  if (!onlySt) LINES.forEach(function (L) {
    if (L.k === "svc") return;
    var k = (L.n + " " + (L.s || "") + " " + (L.en || "")).toLowerCase(), sc = -1;
    if (cho) { if (chosung(L.n).indexOf(q) >= 0) sc = 1.5; }
    else if (L.n.toLowerCase() === q || (L.s || "").toLowerCase() === q) sc = 4.5; else if (k.indexOf(q) >= 0) sc = 3;
    if (sc >= 0) out.push({ type: "ln", id: L.id, sc: sc + (operating(L) ? .3 : 0) });
  });
  out.sort(function (a, b) { return b.sc - a.sc; });
  return out.slice(0, 14);
}
function bindSearch(inp, box, pick, withLines) {
  var act = -1, hits = [];
  function render() {
    hits = search(inp.value, !withLines); act = hits.length ? 0 : -1;
    if (!hits.length) { box.classList.remove("open"); box.innerHTML = inp.value.trim() ? '<div class="rh">찾는 역·노선이 없습니다. 이름 일부나 초성(ㅅㅇ)으로 찾아보세요.</div>' : ""; if (inp.value.trim()) box.classList.add("open"); return; }
    box.innerHTML = hits.map(function (h, k) {
      if (h.type === "st") {
        var s = ST[h.i];
        return '<button role="option" data-k="' + k + '" class="' + (k === 0 ? "act" : "") + '"><span style="display:flex;gap:2px">' +
          (s.ops.length ? s.ops.slice(0, 4).map(function (id) { return badge(LBY[id], true); }).join("") : (s.c ? '<span class="badge sm ring" style="--c:' + (s.ic || "#E0457B") + '">' + (s.idea ? "구" : "계") + '</span>' : "")) +
          '</span><span class="rn">' + esc(s.n) + '</span><span class="rs">' + esc(s.sd || (s.c ? s.pl : "")) + "</span></button>";
      }
      var L = LBY[h.id];
      return '<button role="option" data-k="' + k + '" class="' + (k === 0 ? "act" : "") + '">' + badge(L, true) + '<span class="rn">' + esc(L.n) + '</span><span class="rs">' + esc(KIND[L.k].group) + "</span></button>";
    }).join("");
    box.classList.add("open");
  }
  inp.addEventListener("input", render);
  inp.addEventListener("focus", function () { if (inp.value.trim()) render(); });
  inp.addEventListener("keydown", function (e) {
    if (!box.classList.contains("open")) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); act = Math.max(0, Math.min(hits.length - 1, act + (e.key === "ArrowDown" ? 1 : -1)));
      [].forEach.call(box.querySelectorAll("button"), function (b, k) { b.classList.toggle("act", k === act); if (k === act) b.scrollIntoView({ block: "nearest" }); });
    } else if (e.key === "Enter" && act >= 0) { e.preventDefault(); choose(act); }
    else if (e.key === "Escape") box.classList.remove("open");
  });
  box.addEventListener("mousedown", function (e) { var b = e.target.closest("button"); if (b) { e.preventDefault(); choose(+b.dataset.k); } });
  inp.addEventListener("blur", function () { setTimeout(function () { box.classList.remove("open"); }, 120); });
  function choose(k) { var h = hits[k]; if (!h) return; box.classList.remove("open"); pick(h, inp); }
}

/* ================================================================ 선택 : 역명판 · 노선 카드 */
function openCard(html) { $("cardBody").innerHTML = html; $("card").classList.add("open"); if (window._applyCard) window._applyCard(); }
function clearSel() {
  S.selLine = null; S.selSt = null; $("card").classList.remove("open");
  restyle(); window._syncList(); writeHash();
}
function neighbors(i) {
  var rows = [], seen = {};
  ST[i].ops.concat(ST[i].kt).forEach(function (id) {
    var L = LBY[id]; if (!lineOn(L) && !S.hidden[id]) { /* 꺼진 기차 노선도 보여 줌 */ }
    L.q.forEach(function (q) {
      for (var p = 0; p < q.length; p++) if (q[p] === i) {
        var pv = p > 0 ? q[p - 1] : null, nx = p < q.length - 1 ? q[p + 1] : null;
        var key = id + ":" + [pv, nx].sort().join(",");
        if (seen[key]) continue; seen[key] = 1; rows.push({ L: L, pv: pv, nx: nx });
      }
    });
  });
  return rows;
}
var RMAX = null;
function selectStation(i, fly, keepView) {
  var s = ST[i]; S.selSt = i; S.selLine = null;
  if (!RMAX) { RMAX = 1; ST.forEach(function (x) { if (x.on) RMAX = Math.max(RMAX, x.on + x.off); }); }
  if (fly && !keepView) map.flyTo(s.ll, Math.max(map.getZoom(), 14), { duration: .7 });
  var q = stQual(s), subs = [];
  if (S.lang === "en") { subs.push(s.n.replace(/\(.*\)$/, "")); } else if (s.en) subs.push(s.en);
  if (s.h && s.h !== "-") subs.push(s.h); if (q) subs.push(q);
  var h = '<div class="plate"><div class="ko">' + esc(stName(s)) + '</div><div class="sub">' + subs.map(function (x) { return "<span>" + esc(x) + "</span>"; }).join("") + "</div>" +
    '<div class="lines">' + s.L.map(function (id) { return tbadge(LBY[id]); }).join("") + "</div></div>";
  var nb = neighbors(i);
  if (nb.length) {
    h += '<div class="dirs">' + nb.map(function (r) {
      return '<div class="dir" style="--c:' + r.L.c + '">' +
        '<button class="pv' + (r.pv == null ? " end" : "") + '" data-st="' + r.pv + '">' + (r.pv == null ? "" : esc(stName(ST[r.pv]))) + "</button>" +
        tbadge(r.L, true) +
        '<button class="nx' + (r.nx == null ? " end" : "") + '" data-st="' + r.nx + '">' + (r.nx == null ? "" : esc(stName(ST[r.nx]))) + "</button></div>";
    }).join("") + "</div>";
  }
  h += '<div class="body"><dl class="kv">';
  if (!s.c) {
    h += "<dt>위계</dt><dd><div class=\"flags\">" + TIERS.slice(0, 6).map(function (t, k) {
      return '<span class="flag' + (s.f[k] === "1" ? " on" : "") + '" style="--c:' + t.c + '">' + t.n + "</span>"; }).join("") + "</div></dd>";
  } else {
    h += "<dt>상태</dt><dd><b>" + esc(s.state || "공사 중") + "</b>" + (s.goal ? " · 개통 목표 " + esc(s.goal) : "") + "</dd>";
    if (s.pl) h += "<dt>계획 노선</dt><dd>" + esc(s.pl) + "</dd>";
    if (s.src) h += "<dt>좌표</dt><dd>" + esc(s.src) + "</dd>";
  }
  if (s.ren) h += "<dt>역명</dt><dd>" + esc(s.ren) + "</dd>";
  if (s.sd) h += "<dt>시도</dt><dd>" + esc(s.sd) + (s.gw ? " · " + esc(s.gw) : "") + "</dd>";
  if (s.on != null) {
    h += '<dt>승하차</dt><dd><div class="ride num">하루 평균 승차 ' + fmt(s.on) + " · 하차 " + fmt(s.off) + '<div class="bar"><i style="width:' + Math.max(2, (s.on + s.off) / RMAX * 100).toFixed(1) + '%"></i></div>' +
      '<span style="font-size:11.5px;color:var(--faint)">서울 교통카드 2023.9, 카드 자료에 있는 노선만</span></div></dd>';
  }
  if (s.no && s.no.length) h += "<dt>역번호</dt><dd>" + s.no.map(esc).join("<br>") + "</dd>";
  if (s.ad) h += "<dt>주소</dt><dd>" + esc(s.ad) + "</dd>";
  if (s.op && s.op.length) h += "<dt>운영</dt><dd>" + s.op.map(esc).join(", ") + "</dd>";
  if (s.od) h += "<dt>개업</dt><dd>" + esc(s.od) + "</dd>";
  if (s.nd) h += "<dt>신규 개통</dt><dd>" + esc(s.nd) + "</dd>";
  h += "<dt>좌표</dt><dd class=\"num\">" + s.a.toFixed(5) + ", " + s.o.toFixed(5) + "</dd></dl>";
  h += '<div class="acts"><button class="btn" data-act="from">여기서 출발</button><button class="btn" data-act="to">여기로 도착</button>' +
    '<button class="btn" data-act="b500" aria-pressed="' + !!stBuf[i + ":500"] + '">반경 500m</button><button class="btn" data-act="b1000" aria-pressed="' + !!stBuf[i + ":1000"] + '">반경 1km</button></div></div>';
  openCard(h);
  bindCard(i);
  restyle(); window._syncList(); writeHash();
}
function bindCard(i) {
  var body = $("cardBody");
  body.onclick = function (e) {
    var b = e.target.closest("button"); if (!b) return;
    if (b.dataset.st != null && b.dataset.st !== "null" && b.dataset.st !== "") return selectStation(+b.dataset.st, true);
    if (b.dataset.line) return selectLine(b.dataset.line, true);
    var a = b.dataset.act;
    if (a === "from" || a === "to") { setOD(a, i); showTab("route"); return; }
    if (a === "b500" || a === "b1000") { var on = toggleStBuf(i, a === "b500" ? 500 : 1000); b.setAttribute("aria-pressed", on); if (on) map.flyTo(ST[i].ll, Math.max(map.getZoom(), a === "b500" ? 15 : 14), { duration: .6 }); }
  };
}
function selectLine(id, fly, keep) {
  var L = LBY[id]; S.selLine = id; S.selSt = null;
  if (fly && !keep) { var b = L.polyline.getBounds(); if (b.isValid()) map.flyToBounds(b, { padding: [60, 60], duration: .7, maxZoom: 14 }); }
  var h = '<div class="lhead" style="--c:' + L.c + '"><div class="t">' + badge(L) + '<div><h2>' + esc(lineName(L)) + "</h2>" +
    (L.en && S.lang !== "en" ? '<div class="en">' + esc(L.en) + "</div>" : "") + "</div></div>" +
    '<div class="lstats num">' + (L.km ? "<div><b>" + L.km + "</b>km (어림)</div>" : "") + (L.st ? "<div><b>" + L.st + "</b>역</div>" : "");
  if (L.td) {
    var per = L.td / 2, head = per ? Math.round(19 * 60 / per) : 0;
    h += "<div><b>" + fmt(L.td) + "</b>회/일 (양방향)</div>" + (head ? "<div><b>" + head + "</b>분 평균 간격</div>" : "");
  }
  h += "</div>" + (L.op && L.op.length ? '<div class="en" style="margin-top:10px">운영 ' + L.op.map(esc).join(", ") + "</div>" : "") +
    (L.note ? '<div class="en" style="margin-top:4px">' + esc(L.note) + "</div>" : "") + "</div>";
  h += '<div class="body" style="--c:' + L.c + '">';
  if (!L.q.length) h += '<p class="lead" style="margin-top:12px">이 노선에는 정차역 정보가 없습니다. 선형만 표시합니다.</p>';
  L.q.forEach(function (q, k) {
    if (k > 0) h += '<div class="bh">' + (L.k === "train" || L.k === "hsr" ? "갈래 " : "운행 계통 ") + (k + 1) + " · " + esc(stName(ST[q[0]])) + " ~ " + esc(stName(ST[q[q.length - 1]])) + "</div>";
    h += '<ol class="strip">' + q.map(function (si, p) {
      var s = ST[si], others = s.ops.filter(function (x) { return x !== L.id; }), nx = q[p + 1], t = nx != null ? D.et[Math.min(si, nx) + "-" + Math.max(si, nx)] : null;
      return '<li class="' + (others.length ? "xf" : "") + '"><button data-st="' + si + '">' + esc(stName(s)) + "</button>" +
        (others.length ? '<span class="tt">' + others.slice(0, 5).map(function (x) { return tbadge(LBY[x], true); }).join("") + "</span>" : "") +
        (t ? '<span class="min num">' + Math.round(t * 10) / 10 + "분</span>" : "") + "</li>";
    }).join("") + "</ol>";
  });
  h += "</div>";
  openCard(h);
  bindCard(null);
  restyle(); window._syncList(); writeHash();
  var row = document.querySelector('#groups .row[data-id="' + id + '"]'); if (row && fly) row.scrollIntoView({ block: "nearest" });
}

/* ================================================================ 역세권 탭 */
function buildArea() {
  $("radius").onclick = function (e) {
    var b = e.target.closest("button"); if (!b) return;
    S.radius = +b.dataset.r; [].forEach.call(this.children, function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
    drawBuffers();
    if (S.radius && map.getZoom() < 8) map.setZoom(9);
  };
  $("tiers").innerHTML = TIERS.map(function (t) { return '<button class="tier" style="--c:' + t.c + '" data-t="' + t.k + '" aria-pressed="' + (!!S.tiers[t.k]) + '"><i></i>' + t.n + "</button>"; }).join("");
  $("tiers").onclick = function (e) {
    var b = e.target.closest(".tier"); if (!b) return;
    S.tiers[b.dataset.t] = S.tiers[b.dataset.t] ? 0 : 1; b.setAttribute("aria-pressed", !!S.tiers[b.dataset.t]); drawBuffers();
  };
  $("gwSeg").onclick = function (e) {
    var b = e.target.closest("button"); if (!b) return;
    S.gw = b.dataset.gw; [].forEach.call(this.children, function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); areaTable();
  };
  areaTable();
}
function areaTable() {
  var U = D.meta.union, rows = {};
  ["500", "1000"].forEach(function (r) { (U[r] || []).forEach(function (x) { if (x[1] !== S.gw) return; rows[x[0]] = rows[x[0]] || { n: x[2] }; rows[x[0]][r] = x[3]; }); });
  var h = "<thead><tr><th>위계</th><th>역</th><th>500m (ha)</th><th>1km (ha)</th></tr></thead><tbody>";
  TIERS.slice(0, 6).forEach(function (t) {
    var r = rows[t.k]; if (!r) return;
    h += '<tr><td><i style="--c:' + t.c + '"></i>' + t.n + "</td><td>" + fmt(r.n) + "</td><td>" + fmt(r["500"] || 0) + "</td><td>" + fmt(r["1000"] || 0) + "</td></tr>";
  });
  var a = rows.ALL; if (a) h += '<tr class="total"><td>전체 (중복 제외)</td><td>' + fmt(a.n) + "</td><td>" + fmt(a["500"]) + "</td><td>" + fmt(a["1000"]) + "</td></tr>";
  $("areaT").innerHTML = h + "</tbody>";
}

/* ================================================================ 길찾기 */
var ADJ = [];   // 역 → [[이웃, 노선, 분]]
var SPEED = { metro: 34, metro2: 48, light: 30, hsr: 165, train: 78, svc: 185 };
function buildGraph() {
  ST.forEach(function () { ADJ.push([]); });
  LINES.forEach(function (L) {
    if (!SPEED[L.k] || L.rt) return;   // 길찾기는 svc 계통으로
    var seen = {};
    L.q.forEach(function (q) {
      for (var p = 0; p + 1 < q.length; p++) {
        var a = q[p], b = q[p + 1], k = Math.min(a, b) + "-" + Math.max(a, b);
        if (seen[k]) continue; seen[k] = 1;
        var t = D.et[k];
        if (!t) { var d = hav(ST[a].ll, ST[b].ll) * 1.15; t = d / SPEED[L.k] * 60 + (L.k === "svc" ? 2 : L.k === "hsr" ? 1 : L.k === "train" ? .4 : .6); }
        ADJ[a].push([b, L.i, t]); ADJ[b].push([a, L.i, t]);
      }
    });
  });
}
function isTrain(li) { var k = LINES[li].k; return k === "hsr" || k === "train" || k === "svc"; }
function findRoute(o, d) {
  var NL = LINES.length, dist = {}, prev = {}, heap = [];
  function push(c, k) { heap.push([c, k]); var i = heap.length - 1; while (i > 0) { var p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; var t = heap[p]; heap[p] = heap[i]; heap[i] = t; i = p; } }
  function pop() { var top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; var i = 0; for (;;) { var l = 2 * i + 1, r = l + 1, m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; var t = heap[m]; heap[m] = heap[i]; heap[i] = t; i = m; } } return top; }
  var lines0 = {}; ADJ[o].forEach(function (e) { lines0[e[1]] = 1; });
  Object.keys(lines0).forEach(function (li) { var k = o * NL + (+li); dist[k] = 0; push(0, k); });
  var goal = null;
  while (heap.length) {
    var it = pop(), c = it[0], k = it[1];
    if (c > dist[k]) continue;
    var v = Math.floor(k / NL), li = k % NL;
    if (v === d) { goal = k; break; }
    ADJ[v].forEach(function (e) {
      var nk, nc;
      if (e[1] === li) { nk = e[0] * NL + li; nc = c + e[2]; }
      else return;
      if (dist[nk] == null || nc < dist[nk] - 1e-9) { dist[nk] = nc; prev[nk] = k; push(nc, nk); }
    });
    // 갈아타기
    var seenL = {};
    ADJ[v].forEach(function (e) {
      if (e[1] === li || seenL[e[1]]) return; seenL[e[1]] = 1;
      var a = isTrain(li), b = isTrain(e[1]);
      var sv = LINES[li].k === "svc" && LINES[e[1]].k === "svc";
      var nk = v * NL + e[1], pen = sv ? .5 : a && b ? 3 : (a || b) ? 10 : 4, nc = c + pen;
      if (dist[nk] == null || nc < dist[nk] - 1e-9) { dist[nk] = nc; prev[nk] = k; push(nc, nk); }
    });
  }
  if (goal == null) return null;
  var path = [], k2 = goal;
  while (k2 != null) { path.push(k2); k2 = prev[k2]; }
  path.reverse();
  var legs = [], cur = null;
  path.forEach(function (k3, idx) {
    var v = Math.floor(k3 / NL), li = k3 % NL;
    if (!cur || cur.li !== li) {
      if (cur && cur.sts[cur.sts.length - 1] === v && cur.sts.length === 1) { cur.li = li; return; }
      cur = { li: li, sts: [v], t0: dist[k3] }; legs.push(cur);
    } else cur.sts.push(v);
    cur.t1 = dist[k3];
  });
  legs = legs.filter(function (g) { return g.sts.length > 1; });
  // 고속열차 계통끼리 이어지면 한 구간으로 (같은 열차가 계속 달리는 경우가 많음)
  var mg = [];
  legs.forEach(function (g) {
    var p = mg[mg.length - 1];
    if (p && LINES[p.li].k === "svc" && LINES[g.li].k === "svc") { p.sts = p.sts.concat(g.sts.slice(1)); p.t1 = g.t1; if (p.names.indexOf(LINES[g.li].n) < 0) p.names.push(LINES[g.li].n); }
    else { g.names = [LINES[g.li].n]; mg.push(g); }
  });
  legs = mg;
  var total = dist[goal], km = 0;
  legs.forEach(function (g) { for (var i = 0; i + 1 < g.sts.length; i++) km += hav(ST[g.sts[i]].ll, ST[g.sts[i + 1]].ll) * 1.15; });
  return { legs: legs, min: total, km: km };
}
var OD = { from: null, to: null }, routeLayer = null;
function setOD(which, i) {
  OD[which] = i; $(which === "from" ? "oFrom" : "oTo").value = ST[i].n;
  if (OD.from != null && OD.to != null) runRoute();
}
function buildRoute() {
  bindSearch($("oFrom"), $("rFrom"), function (h) { setOD("from", h.i); }, false);
  bindSearch($("oTo"), $("rTo"), function (h) { setOD("to", h.i); }, false);
  $("swap").onclick = function () { var a = OD.from; OD.from = OD.to; OD.to = a; $("oFrom").value = OD.from != null ? ST[OD.from].n : ""; $("oTo").value = OD.to != null ? ST[OD.to].n : ""; if (OD.from != null && OD.to != null) runRoute(); };
  $("go").onclick = function () {
    if (OD.from == null || OD.to == null) { toast("출발역과 도착역을 목록에서 골라 주세요"); return; }
    runRoute();
  };
  $("clr").onclick = function () { OD = { from: null, to: null }; $("oFrom").value = ""; $("oTo").value = ""; $("routeOut").innerHTML = ""; clearRoute(); };
}
function clearRoute() { if (routeLayer) { map.removeLayer(routeLayer); routeLayer = null; } S.route = null; restyle(); writeHash(); }
function runRoute() {
  if (OD.from === OD.to) { toast("출발역과 도착역이 같습니다"); return; }
  var r = findRoute(OD.from, OD.to);
  clearRoute();
  if (!r) { $("routeOut").innerHTML = '<p class="lead" style="margin-top:14px">두 역을 잇는 철도 경로를 찾지 못했습니다. 운영 중인 노선으로 이어지지 않는 역(공사 중·계획 역 등)일 수 있습니다.</p>'; return; }
  var tr = r.legs.length - 1;
  var h = '<div class="route-sum"><b class="num">' + fmtMin(r.min) + '</b><span class="num">갈아타기 ' + tr + "번 · 약 " + Math.round(r.km) + "km</span></div><ol class=\"legs\">";
  r.legs.forEach(function (g, k) {
    var L = LINES[g.li], a = ST[g.sts[0]], b = ST[g.sts[g.sts.length - 1]];
    h += '<li class="leg" style="--c:' + L.c + '"><span class="dot"></span><button class="st" data-st="' + a.i + '">' + esc(a.n) + "</button>" +
      '<div class="meta">' + badge(L, true) + "<span>" + esc(g.names.join(" → ")) + " · " + (g.sts.length - 1) + "개 역 · " + fmtMin(g.t1 - g.t0) + "</span></div></li>";
    if (k === r.legs.length - 1) h += '<li class="leg end" style="--c:' + L.c + '"><span class="dot"></span><button class="st" data-st="' + b.i + '">' + esc(b.n) + "</button></li>";
  });
  h += "</ol>";
  $("routeOut").innerHTML = h;
  $("routeOut").onclick = function (e) { var b = e.target.closest("[data-st]"); if (b) selectStation(+b.dataset.st, true); };
  // 지도에 그리기
  var arr = [], lines = {}, stSet = {}, ends = {};
  ends[OD.from] = 1; ends[OD.to] = 1;
  var casingC = cssVar("--casing");
  r.legs.forEach(function (g) {
    var ll = g.sts.map(function (i) { stSet[i] = 1; return ST[i].ll; });
    ends[g.sts[0]] = 1; ends[g.sts[g.sts.length - 1]] = 1;
    lines[LINES[g.li].id] = 1;
    arr.push(L.polyline(ll, { renderer: renderers.route, color: casingC, weight: 11, opacity: .95, lineCap: "round", lineJoin: "round", interactive: false }));
    arr.push(L.polyline(ll, { renderer: renderers.route, color: LINES[g.li].c, weight: 6.5, opacity: 1, lineCap: "round", lineJoin: "round", interactive: false }));
  });
  routeLayer = L.layerGroup(arr).addTo(map);
  S.route = { lines: lines, stSet: stSet, ends: ends, o: OD.from, d: OD.to };
  S.selLine = null; S.selSt = null; $("card").classList.remove("open");
  var bb = L.latLngBounds(Object.keys(stSet).map(function (i) { return ST[i].ll; }));
  map.flyToBounds(bb, { padding: [70, 70], duration: .7, maxZoom: 14 });
  restyle(); writeHash();
}
function fmtMin(m) { m = Math.round(m); return m >= 60 ? Math.floor(m / 60) + "시간 " + (m % 60) + "분" : m + "분"; }

/* ================================================================ 환승역 TOP */
function buildTop() {
  var arr = ST.filter(function (s) { return !s.c; }).sort(function (a, b) { return b.ops.length - a.ops.length || ((b.on || 0) + (b.off || 0)) - ((a.on || 0) + (a.off || 0)); }).slice(0, 15);
  $("topList").innerHTML = arr.map(function (s) {
    return '<li><div><button data-st="' + s.i + '"><span class="tn">' + esc(s.n) + '</span> <span style="color:var(--muted);font-size:12px">' + s.ops.length + "개 노선</span></button>" +
      '<div class="tbs">' + s.ops.map(function (id) { return badge(LBY[id], true); }).join("") + "</div></div></li>";
  }).join("");
  $("topList").onclick = function (e) { var b = e.target.closest("[data-st]"); if (b) selectStation(+b.dataset.st, true); };
}

/* ================================================================ 도구 : 거리 · 반경 · 내 위치 */
var toolLayer = null, rPts = [], rLine = null, rLab = null, radR = 1000;
function setTool(t) {
  S.tool = t;
  $("tRuler").setAttribute("aria-pressed", t === "ruler"); $("tRadius").setAttribute("aria-pressed", t === "radius");
  if (toolLayer) { map.removeLayer(toolLayer); toolLayer = null; }
  rPts = []; rLine = null; rLab = null; rDone = false;
  map.doubleClickZoom[t ? "disable" : "enable"]();
  map.getContainer().style.cursor = t ? "crosshair" : "";
  if (t) { toolLayer = L.layerGroup().addTo(map); }
  var hint = $("hint");
  if (t === "ruler") { $("hintT").textContent = "지도를 눌러 점을 찍으세요. 두 번 누르면 끝납니다."; hint.classList.add("on"); }
  else if (t === "radius") {
    $("hintT").innerHTML = '반경 <span class="seg" style="background:rgba(255,255,255,.14)" id="radSeg">' + [500, 1000, 2000].map(function (r) {
      return '<button data-r="' + r + '" aria-pressed="' + (r === radR) + '" style="color:inherit">' + (r < 1000 ? r + "m" : r / 1000 + "km") + "</button>"; }).join("") + "</span> 지도를 눌러 원을 그립니다";
    hint.classList.add("on");
    $("radSeg").onclick = function (e) { var b = e.target.closest("button"); if (!b) return; radR = +b.dataset.r; [].forEach.call(this.children, function (x) { x.setAttribute("aria-pressed", x === b); }); };
  } else hint.classList.remove("on");
}
function rulerClick(e) {
  if (rDone) { rDone = false; rPts = []; rLine = null; rLab = null; toolLayer.clearLayers(); $("hintT").textContent = "지도를 눌러 점을 찍으세요. 두 번 누르면 끝납니다."; }
  var ll = e.latlng;
  if (rPts.length && map.latLngToContainerPoint(rPts[rPts.length - 1]).distanceTo(map.latLngToContainerPoint(ll)) < 3) return;
  rPts.push(ll);
  var ink = cssVar("--ink");
  L.circleMarker(ll, { renderer: renderers.tools, radius: 4.5, color: ink, weight: 2, fillColor: cssVar("--panel"), fillOpacity: 1 }).addTo(toolLayer);
  if (!rLine) rLine = L.polyline(rPts, { renderer: renderers.tools, color: ink, weight: 2.5, dashArray: "6 5" }).addTo(toolLayer); else rLine.setLatLngs(rPts);
  var km = 0; for (var i = 1; i < rPts.length; i++) km += map.distance(rPts[i - 1], rPts[i]) / 1000;
  if (rLab) toolLayer.removeLayer(rLab);
  rLab = L.marker(ll, { icon: L.divIcon({ className: "", html: '<div class="mlabel">' + (km < 1 ? Math.round(km * 1000) + " m" : km.toFixed(2) + " km") + "</div>", iconSize: [0, 0] }), interactive: false }).addTo(toolLayer);
  rKm = km;
}
var rKm = 0, rDone = false;
function rulerFinish() {
  if (S.tool !== "ruler" || rPts.length < 2) return;
  $("hintT").textContent = "총 " + (rKm < 1 ? Math.round(rKm * 1000) + " m" : rKm.toFixed(2) + " km") + " · 지도를 누르면 새로 잽니다";
  rDone = true;
}
function radiusClick(e) {
  toolLayer.clearLayers();
  var ll = e.latlng, ink = cssVar("--ink");
  L.circle(ll, { renderer: renderers.tools, radius: radR, color: ink, weight: 2, dashArray: "6 5", fillColor: "#4f9d92", fillOpacity: .1 }).addTo(toolLayer);
  L.circleMarker(ll, { renderer: renderers.tools, radius: 4, color: ink, weight: 2, fillColor: cssVar("--panel"), fillOpacity: 1 }).addTo(toolLayer);
  var inside = ST.filter(function (s) { return !s.c && map.distance(ll, s.ll) <= radR; });
  var names = inside.slice(0, 6).map(function (s) { return s.n.replace(/\(.*\)$/, ""); }).join(", ") + (inside.length > 6 ? " 외" : "");
  L.marker(ll, { icon: L.divIcon({ className: "", html: '<div class="mlabel">반경 ' + (radR < 1000 ? radR + "m" : radR / 1000 + "km") + " · 역 " + inside.length + "곳</div>", iconSize: [0, 0] }), interactive: false }).addTo(toolLayer);
  if (inside.length) toast(names);
}
var meLayer = null;
function locateMe() {
  if (!navigator.geolocation) { toast("이 브라우저에서는 위치를 쓸 수 없습니다"); return; }
  navigator.geolocation.getCurrentPosition(function (p) {
    var ll = [p.coords.latitude, p.coords.longitude];
    if (meLayer) map.removeLayer(meLayer);
    meLayer = L.layerGroup([L.circle(ll, { renderer: renderers.tools, radius: p.coords.accuracy, color: "#1F6FB5", weight: 1, fillOpacity: .08 }),
      L.circleMarker(ll, { renderer: renderers.tools, radius: 6, color: "#fff", weight: 2.5, fillColor: "#1F6FB5", fillOpacity: 1 })]).addTo(map);
    map.flyTo(ll, 14, { duration: .7 });
    var near = ST.filter(function (s) { return !s.c; }).map(function (s) { return [map.distance(ll, s.ll), s]; }).sort(function (a, b) { return a[0] - b[0]; })[0];
    if (near) toast("가장 가까운 역 : " + near[1].n + " (" + (near[0] < 1000 ? Math.round(near[0]) + "m" : (near[0] / 1000).toFixed(1) + "km") + ")");
  }, function () { toast("위치를 가져오지 못했습니다. 브라우저의 위치 권한을 확인해 주세요"); }, { enableHighAccuracy: true, timeout: 8000 });
}

/* ================================================================ 주소 · 공유 · 그림 저장 */
var hashLock = false;
function writeHash() {
  if (hashLock || !map) return;
  var c = map.getCenter(), h = "#map=" + map.getZoom().toFixed(2) + "/" + c.lat.toFixed(4) + "/" + c.lng.toFixed(4);
  if (S.selSt != null) h += "&st=" + ST[S.selSt].id; else if (S.selLine) h += "&ln=" + S.selLine;
  if (S.route) h += "&rt=" + ST[S.route.o].id + "," + ST[S.route.d].id;
  history.replaceState(null, "", location.pathname + location.search + h);
}
function readHash() {
  var h = location.hash.slice(1), P = {};
  h.split("&").forEach(function (kv) { var i = kv.indexOf("="); if (i > 0) P[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1)); });
  hashLock = true;
  if (P.map) { var a = P.map.split("/").map(Number); if (a.length === 3 && !isNaN(a[0])) map.setView([a[1], a[2]], a[0], { animate: false }); }
  var byId = {}; ST.forEach(function (s) { byId[s.id] = s.i; });
  if (P.rt) { var p = P.rt.split(","); if (byId[p[0]] != null && byId[p[1]] != null) { OD.from = byId[p[0]]; OD.to = byId[p[1]]; $("oFrom").value = ST[OD.from].n; $("oTo").value = ST[OD.to].n; showTab("route"); runRoute(); } }
  else if (P.st && byId[P.st] != null) selectStation(byId[P.st], !P.map);
  else if (P.ln && LBY[P.ln]) selectLine(P.ln, !P.map);
  hashLock = false; writeHash();
}
function copyLink() {
  writeHash();
  var u = location.href;
  (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () { toast("지금 화면의 주소를 복사했습니다"); }, function () { prompt("이 주소를 복사하세요", u); });
}
function savePng() {
  var box = map.getContainer(), r = box.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  var cv = document.createElement("canvas"); cv.width = r.width * dpr; cv.height = r.height * dpr;
  var g = cv.getContext("2d"); g.scale(dpr, dpr);
  g.fillStyle = cssVar("--ground"); g.fillRect(0, 0, r.width, r.height);
  try {
    if (S.dim > 0) {
      g.globalAlpha = S.dim / 100;
      [].forEach.call(box.querySelectorAll(".leaflet-tile-pane img.leaflet-tile-loaded"), function (img) {
        var q = img.getBoundingClientRect(); g.drawImage(img, q.left - r.left, q.top - r.top, q.width, q.height);
      });
      g.globalAlpha = 1;
    }
    ["buffers", "old", "casing", "train", "con", "metro", "icasing", "idea", "xcasing", "express", "route", "stations", "tools"].forEach(function (p) {
      [].forEach.call(map.getPane(p).querySelectorAll("canvas"), function (c) {
        var q = c.getBoundingClientRect(); g.drawImage(c, q.left - r.left, q.top - r.top, q.width, q.height);
      });
    });
    g.font = "600 12px " + cssVar("--sans"); g.fillStyle = cssVar("--muted");
    g.fillText("전국 철도 노선도 · skyish.kr · 노선 © OpenStreetMap contributors" + (S.dim > 0 && BASES[S.base] ? " · 배경 " + BASES[S.base].a : ""), 12, r.height - 12);
    cv.toBlob(function (b) {
      if (!b) { toast("그림을 만들지 못했습니다"); return; }
      var a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "철도노선도_" + new Date().toISOString().slice(0, 10) + ".png";
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      toast("그림 파일로 저장했습니다");
    });
  } catch (e) { toast("배경 지도 때문에 저장하지 못했습니다. 배경 밝기를 '노선만'으로 두고 다시 저장해 보세요"); }
}
})();
