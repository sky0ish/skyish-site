/* =============================================================
   경기도 건설산업 — 공공 건설사업 114건 (gg-construction.html)

   자료  assets/data/construction/
         projects.json  사업 114건 (사업관리카드 3종 + 설계적정성 심의목록, 중복 4건 통합)
                        grp(대분류 4) · type(중분류 16) · mode(사업 방식 3) · phase(공정) 포함
         sigun.json     경기도 31개 시군 경계(1.GIS 시군구 SHP 를 시군으로 합침) + 시군별 집계
         emd.json       경기도 읍면동 경계(1.GIS 읍면동 SHP) + 사업이 놓인 읍면동별 사업 수
         sido_ctx.json  둘레 시도(서울·인천·강원·충북·충남) — 바탕 맥락
   만든 날  2026-12-01 · 유형(그루핑) 판 추가 2026-12-01 저녁
   ============================================================= */
(function () {
  "use strict";
  var BASE = "assets/data/construction/";
  /* 대분류 4 — 색은 고정 순서, 모양은 두 번째 표지 */
  var FIELDS = [
    { k: "교통",     c: "#257de0", shape: "line",   key: "tr" },
    { k: "공공건축", c: "#f47230", shape: "circle", key: "bd" },
    { k: "상하수도", c: "#00b894", shape: "square", key: "wt" },
    { k: "하천·재해", c: "#f2a600", shape: "tri",    key: "rv" }
  ];
  var FC = {}; FIELDS.forEach(function (f) { FC[f.k] = f; });
  var TYPES = [
    ["교통", "국가지원지방도 건설"], ["교통", "지방도 확포장·개설"], ["교통", "위험도로 구조개선"], ["교통", "도시계획도로·고가차도"], ["교통", "광역철도 시설"],
    ["공공건축", "행정·업무시설"], ["공공건축", "교육·연구시설"], ["공공건축", "복지·커뮤니티시설"], ["공공건축", "문화·관광·체험시설"], ["공공건축", "안전·환경시설"],
    ["상하수도", "정수·배수(상수도)시설"], ["상하수도", "하수처리시설"], ["상하수도", "하수관로 정비"],
    ["하천·재해", "지방하천 정비"], ["하천·재해", "생태하천·친수공간"], ["하천·재해", "재해위험 개선·방재"]
  ];
  var PHASES = [
    { k: "설계", c: "#84b9f3", cls: "d" },
    { k: "조달", c: "#257de0", cls: "p" },
    { k: "시공", c: "#0f4a96", cls: "c" }
  ];
  var PC = {}; PHASES.forEach(function (p) { PC[p.k] = p; });
  var MODES = [
    { k: "신설·신축", c: "#6f5845" },
    { k: "확장·증설", c: "#b39a80" },
    { k: "개량·정비", c: "#e2d5c5" }
  ];
  var DEPTS = ["건축시설과", "도로건설과", "북부도로과", "설계적정성 심의"];
  var SEQ = ["#efe7dd", "#dccbb8", "#c2a98f", "#9c8167", "#6f5845"];   /* 바탕은 한 색(갈회) — 사업 색과 겹치지 않게 */
  var NONE = "#f1efec";

  var P = [], SG = null, EMD = null, CTX = null, META = {};
  var state = { fields: {}, phases: {}, dept: "all", type: "all", bg: "cost", emdLines: false, tiles: false, q: "" };
  FIELDS.forEach(function (f) { state.fields[f.k] = true; });
  PHASES.forEach(function (p) { state.phases[p.k] = true; });

  /* ---------- 작은 도구 ---------- */
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function eok(m) { return m / 100; }
  function fmt(n, d) { return Number(n).toLocaleString("ko-KR", { maximumFractionDigits: d || 0, minimumFractionDigits: d || 0 }); }
  function won(m) {
    var e = Math.round(m / 100);
    if (e >= 10000) { var jo = Math.floor(e / 10000), r = e % 10000; return jo + "조" + (r ? " " + fmt(r) + "억" : ""); }
    return fmt(e) + "억";
  }
  function sum(a, f) { return a.reduce(function (s, x) { return s + f(x); }, 0); }
  function get(u) { return fetch(BASE + u, { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error(u + " " + r.status); return r.json(); }); }
  function tint(hex, f) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    function m(v) { return Math.round(v + (255 - v) * f); }
    return "rgb(" + m(r) + "," + m(g) + "," + m(b) + ")";
  }

  var tip = $("gc-tip");
  function showTip(html, ev) {
    tip.innerHTML = html; tip.classList.add("on");
    var x = ev.clientX + 14, y = ev.clientY + 14, w = tip.offsetWidth, h = tip.offsetHeight;
    if (x + w > innerWidth - 8) x = ev.clientX - w - 14;
    if (y + h > innerHeight - 8) y = ev.clientY - h - 14;
    tip.style.left = x + "px"; tip.style.top = y + "px";
  }
  function hideTip() { tip.classList.remove("on"); }
  function bindTips(root) {
    root.querySelectorAll("[data-tip]").forEach(function (el) {
      el.addEventListener("mousemove", function (e) { showTip(el.getAttribute("data-tip"), e); });
      el.addEventListener("mouseleave", hideTip);
    });
  }

  function visible(p) {
    if (!state.fields[p.grp] || !state.phases[p.phase]) return false;
    if (state.dept !== "all" && p.dept !== state.dept) return false;
    if (state.type !== "all" && p.type !== state.type) return false;
    if (state.q) {
      var hay = [p.name, p.sg.join(" "), p.route, p.dept, p.org, p.cat, p.req, p.loc, p.type, p.grp, p.mode].join(" ").toLowerCase();
      if (hay.indexOf(state.q) === -1) return false;
    }
    return true;
  }

  /* ---------- KPI ---------- */
  function median(a) { a = a.slice().sort(function (x, y) { return x - y; }); var m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; }
  function kpis() {
    var cost = sum(P, function (p) { return p.cost; });
    var km = sum(P, function (p) { return p.km || 0; });
    var sgN = SG.features.filter(function (f) { return f.properties.n > 0; }).length;
    var nKm = P.filter(function (p) { return p.km; }).length;
    $("gc-kpis").innerHTML =
      '<div class="gc-kpi"><span>공공 건설사업</span><b>' + P.length + '건</b><small>원자료 118건 · 중복 4건 통합</small></div>' +
      '<div class="gc-kpi"><span>총사업비</span><b>' + won(cost) + '</b><small>1건 평균 ' + fmt(eok(cost / P.length)) + '억 · 중앙값 ' + fmt(eok(median(P.map(function (p) { return p.cost; })))) + '억</small></div>' +
      '<div class="gc-kpi"><span>공공공사 유형</span><b>4 · 16</b><small>대분류 4개 · 중분류 16개 · 사업 방식 3개</small></div>' +
      '<div class="gc-kpi"><span>도로 연장 · 시군</span><b>' + fmt(km, 1) + 'km</b><small>연장 기재 도로 ' + nKm + '건 · 사업이 있는 시군 ' + sgN + '/31곳</small></div>';
  }

  /* ---------- 지도 ---------- */
  var map, L_ = {}, markers = {};
  var GG_BOUNDS = [[36.89, 126.37], [38.29, 127.86]];
  function shapeSvg(shape, c, s) {
    var h = s / 2;
    if (shape === "square") return '<rect x="1" y="1" width="' + (s - 2) + '" height="' + (s - 2) + '" rx="2" fill="' + c + '" stroke="#fff" stroke-width="1.5"/>';
    if (shape === "tri") return '<polygon points="' + h + ',1 ' + (s - 1) + ',' + (s - 1) + ' 1,' + (s - 1) + '" fill="' + c + '" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>';
    if (shape === "star") {
      var pts = [], R = h - 1, r = R * 0.45;
      for (var i = 0; i < 10; i++) { var a = Math.PI / 5 * i - Math.PI / 2, rr = i % 2 ? r : R; pts.push((h + rr * Math.cos(a)).toFixed(1) + "," + (h + rr * Math.sin(a)).toFixed(1)); }
      return '<polygon points="' + pts.join(" ") + '" fill="' + c + '" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>';
    }
    return '<circle cx="' + h + '" cy="' + h + '" r="' + (h - 1) + '" fill="' + c + '" stroke="#fff" stroke-width="1.5"/>';
  }
  function icon(shape, c, s) {
    return L.divIcon({ className: "gc-ico", iconSize: [s, s], iconAnchor: [s / 2, s / 2], html: '<svg width="' + s + '" height="' + s + '" viewBox="0 0 ' + s + ' ' + s + '">' + shapeSvg(shape, c, s) + "</svg>" });
  }
  function legendShape(f) {
    if (FC[f].shape === "line") return '<span class="gc-shape" style="height:4px;border-radius:2px;background:' + FC[f].c + ';width:18px"></span>';
    return '<span class="gc-shape"><svg width="14" height="14" viewBox="0 0 14 14">' + shapeSvg(FC[f].shape, FC[f].c, 14) + "</svg></span>";
  }
  var maxCost = 1;
  function px(c) { return Math.round(11 + 26 * Math.pow(c / maxCost, 0.55)); }
  function lw(c) { return 2 + 7 * Math.pow(c / maxCost, 0.6); }

  function popupHtml(p) {
    var rows = [];
    function row(k, v) { if (v != null && v !== "") rows.push("<dt>" + k + "</dt><dd>" + v + "</dd>"); }
    row("유형", '<span class="tag" style="background:' + tint(FC[p.grp].c, .75) + '">' + esc(p.grp) + "</span>" + esc(p.type));
    row("사업 방식", esc(p.mode) + ' <span style="color:#8b8280">(원문 ' + esc(p.cat) + ")</span>");
    row("시군", esc(p.sg.join(", ")));
    row("사업비", "<b>" + fmt(eok(p.cost), 1) + "억원</b> (" + fmt(p.cost) + "백만원)");
    row("공정", '<span class="gc-ph ' + PC[p.phase].cls + '">' + esc(p.phase) + "</span>");
    if (p.km) row("연장", fmt(p.km, 2) + "km");
    if (p.area) row("연면적", fmt(p.area) + "㎡");
    row("규모", esc(p.scale));
    row("노선", esc(p.route));
    row("기간", esc(p.period));
    row("추진현황", esc(p.status));
    row("향후계획", esc(p.plan));
    row("심의", esc(p.review));
    row("발주·관리", esc(p.org) + (p.req ? " · " + esc(p.req) : ""));
    row("자료", esc(p.dept === "설계적정성 심의" ? "설계적정성 심의목록" : "사업관리카드(" + p.dept + ")"));
    row("위치", esc(p.loc));
    var warn = p.prec === "시군" ? '<p class="warn">※ 위치가 「시군 일원」 수준이라 시군 안쪽 대표점에 놓았습니다.</p>'
      : (p.geom.type === "line" ? '<p class="warn">※ 선은 시점·종점을 곧게 이은 것으로 실제 노선과 다릅니다.</p>' : "");
    return '<div class="gc-pop"><h4>' + esc(p.name) + "</h4><dl>" + rows.join("") + "</dl>" + warn + "</div>";
  }

  function buildProjects() {
    maxCost = Math.max.apply(null, P.map(function (p) { return p.cost; }));
    L_.proj = L.layerGroup().addTo(map);
    P.slice().sort(function (a, b) { return b.cost - a.cost; }).forEach(function (p) {
      var g = L.featureGroup(), f = FC[p.grp], tt = "<b>" + esc(p.name) + "</b><br>" + esc(p.type) + " · " + esc(p.sg.join(", ")) + " · " + fmt(eok(p.cost)) + "억 · " + p.phase;
      if (p.geom.type === "line") {
        L.polyline(p.geom.c, { pane: "gcLines", color: "#fff", weight: lw(p.cost) + 3, opacity: .9, lineCap: "round" }).addTo(g);
        L.polyline(p.geom.c, { pane: "gcLines", color: f.c, weight: lw(p.cost), opacity: .95, lineCap: "round" }).addTo(g);
        p.geom.c.forEach(function (c) { L.circleMarker(c, { pane: "gcLines", radius: 3.5, color: f.c, weight: 2, fillColor: "#fff", fillOpacity: 1 }).addTo(g); });
      } else {
        var n = p.geom.c.length;
        p.geom.c.forEach(function (c) {
          var s = px(p.cost / Math.sqrt(n));
          if (p.type === "광역철도 시설") L.marker(c, { pane: "gcPts", icon: icon("star", f.c, s + 8), keyboard: false }).addTo(g);
          else if (p.grp === "교통") L.circleMarker(c, { pane: "gcPts", radius: s / 2, color: "#fff", weight: 1.5, fillColor: f.c, fillOpacity: .95 }).addTo(g);
          else L.marker(c, { pane: "gcPts", icon: icon(f.shape, f.c, s), keyboard: false }).addTo(g);
        });
        if (n > 1) L.polyline(p.geom.c, { pane: "gcLines", color: f.c, weight: 1.2, dashArray: "3 4", opacity: .8 }).addTo(g);
      }
      g.bindTooltip(tt, { sticky: true, direction: "top", opacity: .95 });
      g.bindPopup(popupHtml(p), { maxWidth: 340 });
      markers[p.id] = g;
    });
  }

  function choroColor(v, breaks) {
    if (!v) return NONE;
    for (var i = 0; i < breaks.length; i++) if (v < breaks[i]) return SEQ[i];
    return SEQ[SEQ.length - 1];
  }
  var BREAKS = { cost: [1000, 2000, 3000, 5000], n: [2, 4, 6, 8], emd: [2, 3, 4, 5] };
  var BLABEL = {
    cost: ["1,000억 미만", "1,000~2,000억", "2,000~3,000억", "3,000~5,000억", "5,000억 이상"],
    n: ["1건", "2~3건", "4~5건", "6~7건", "8건 이상"],
    emd: ["1건", "2건", "3건", "4건", "5건 이상"]
  };
  function bgValues() {
    var bySg = {}, byEmd = {};
    P.forEach(function (p) {
      if (!visible(p)) return;
      p.sg.forEach(function (s) { var o = bySg[s] || (bySg[s] = { n: 0, cost: 0 }); o.n += 1; o.cost += p.cost / p.sg.length; });
      (p.emds || []).forEach(function (c) { byEmd[c] = (byEmd[c] || 0) + 1; });
    });
    return { sg: bySg, emd: byEmd };
  }
  function styleBg() {
    var v = bgValues();
    map.getPane("gcEmd").style.pointerEvents = (state.bg === "emd" || state.emdLines) ? "auto" : "none";
    L_.sg.setStyle(function (f) {
      var o = v.sg[f.properties.sg], val = 0;
      if (state.bg === "cost") val = o ? eok(o.cost) : 0;
      else if (state.bg === "n") val = o ? o.n : 0;
      var fill = (state.bg === "cost" || state.bg === "n") ? choroColor(val, BREAKS[state.bg]) : "#ffffff";
      return { color: "#8f8783", weight: 1, fillColor: fill, fillOpacity: state.tiles ? (state.bg === "none" || state.bg === "emd" ? 0 : .72) : .92 };
    });
    L_.emd.setStyle(function (f) {
      var n = v.emd[f.properties.code] || 0, on = state.bg === "emd";
      return { color: "#c9c1bb", weight: (state.emdLines || on) ? .5 : 0, opacity: (state.emdLines || on) ? .9 : 0,
        fillColor: on && n ? choroColor(n, BREAKS.emd) : "#fff", fillOpacity: on && n ? .9 : 0 };
    });
    legend();
  }

  function buildMap() {
    map = L.map("gc-map", { preferCanvas: false, zoomSnap: .25, scrollWheelZoom: true, minZoom: 8 });
    map.fitBounds(GG_BOUNDS, { padding: [6, 6] });
    [["gcCtx", 340], ["gcSg", 350], ["gcEmd", 360], ["gcLbl", 380], ["gcLines", 450], ["gcPts", 460]].forEach(function (a) { map.createPane(a[0]).style.zIndex = a[1]; });
    ["gcCtx", "gcLbl"].forEach(function (n) { map.getPane(n).style.pointerEvents = "none"; });
    var cv = L.canvas({ pane: "gcEmd", padding: .3 });
    L_.tiles = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", { maxZoom: 18, attribution: "바탕 Esri" });
    map.attributionControl.addAttribution("경계: 시도·시군구·읍면동 SHP · 위치: OpenStreetMap Nominatim");
    L_.ctx = L.geoJSON(CTX, { pane: "gcCtx", interactive: false, style: { color: "#d9d4cf", weight: .8, fillColor: "#ebe8e4", fillOpacity: 1 } }).addTo(map);
    L_.sg = L.geoJSON(SG, {
      pane: "gcSg", style: { color: "#8f8783", weight: 1, fillColor: "#fff", fillOpacity: .92 },
      onEachFeature: function (f, lyr) {
        lyr.on("mousemove", function (e) {
          var v = bgValues().sg[f.properties.sg], pr = f.properties;
          showTip("<b>" + esc(pr.sg) + "</b> " + (pr.north ? "(북부)" : "(남부)") + "<br>" + (v ? "보이는 사업 " + v.n + "건 · " + fmt(eok(v.cost)) + "억" : "보이는 사업 없음") +
            "<br><span style='opacity:.75'>전체 " + pr.n + "건 · 교통 " + pr.tr + " · 공공건축 " + pr.bd + " · 상하수도 " + pr.wt + " · 하천·재해 " + pr.rv + "</span>", e.originalEvent);
        });
        lyr.on("mouseout", hideTip);
      }
    }).addTo(map);
    L_.emd = L.geoJSON(EMD, {
      renderer: cv, style: { weight: 0, opacity: 0, fillOpacity: 0 },
      onEachFeature: function (f, lyr) {
        lyr.on("mousemove", function (e) {
          var n = bgValues().emd[f.properties.code] || 0;
          showTip("<b>" + esc(f.properties.gu || f.properties.sg) + " " + esc(f.properties.name) + "</b><br>" + (n ? "사업 위치 " + n + "건" : "사업 위치 없음"), e.originalEvent);
        });
        lyr.on("mouseout", hideTip);
      }
    }).addTo(map);
    L_.lbl = L.layerGroup(SG.features.map(function (f) {
      return L.marker([f.properties.cy, f.properties.cx], { pane: "gcLbl", interactive: false, keyboard: false,
        icon: L.divIcon({ className: "", iconSize: [80, 16], iconAnchor: [40, 8],
          html: '<div style="text-align:center;font-size:11px;color:#4a4442;text-shadow:0 0 3px #fff,0 0 3px #fff,0 0 3px #fff;white-space:nowrap">' + esc(f.properties.sg) + "</div>" }) });
    })).addTo(map);
    buildProjects();
    map.on("zoomend", function () { map.getPane("gcLbl").style.opacity = map.getZoom() >= 8.75 ? 1 : 0; });
    styleBg();
  }

  function applyFilter() {
    var n = 0, cost = 0;
    P.forEach(function (p) {
      var on = visible(p), g = markers[p.id];
      if (on) { n++; cost += p.cost; if (!L_.proj.hasLayer(g)) L_.proj.addLayer(g); }
      else if (L_.proj.hasLayer(g)) L_.proj.removeLayer(g);
    });
    var c = $("gc-count"); if (c) c.textContent = "보이는 사업 " + n + "건 · " + won(cost);
    var sel = $("gc-type"); if (sel && sel.value !== state.type) sel.value = state.type;
    styleBg(); listRender();
  }

  function legend() {
    var h = "<b>유형(대분류) · 모양</b>";
    FIELDS.forEach(function (f) {
      var n = P.filter(function (p) { return p.grp === f.k; }).length;
      h += '<div class="row">' + legendShape(f.k) + esc(f.k) + ' <span style="color:#8b8280">' + n + "</span></div>";
    });
    h += '<div class="row" style="font-size:.72rem;color:#8b8280"><span class="gc-shape"><svg width="14" height="14" viewBox="0 0 14 14">' + shapeSvg("star", FC["교통"].c, 14) + '</svg></span>철도 · 도로 선 = 시점–종점</div>';
    h += '<div style="font-size:.72rem;color:#8b8280;margin-top:.15rem">크기·굵기 = 사업비</div>';
    if (state.type !== "all") h += '<div style="font-size:.74rem;margin-top:.2rem"><b style="display:inline;color:#4a4442">중분류</b> ' + esc(state.type) + "</div>";
    if (state.bg !== "none") {
      var t = { cost: "시군 사업비", n: "시군 사업 수", emd: "읍면동 사업 위치 수" }[state.bg];
      h += "<hr><b>" + t + "</b><div class=\"ramp\">" + SEQ.map(function (c) { return '<i style="background:' + c + '"></i>'; }).join("") +
        '</div><div class="ramp-l"><span>' + BLABEL[state.bg][0] + "</span><span>" + BLABEL[state.bg][4] + "</span></div>" +
        '<div class="row" style="font-size:.72rem;color:#8b8280"><i style="width:12px;height:10px;border-radius:2px;background:' + NONE + ';border:1px solid #ddd;margin:0"></i>해당 사업 없음</div>';
    }
    $("gc-legend").innerHTML = h;
  }

  function controls() {
    var h = '<fieldset><legend>유형</legend>';
    FIELDS.forEach(function (f) {
      var n = P.filter(function (p) { return p.grp === f.k; }).length;
      h += '<label class="fb-check"><input type="checkbox" data-f="' + f.k + '" checked>' +
        (f.shape === "line" ? '<span class="sw sw--line" style="background:' + f.c + '"></span>' : '<span class="sw" style="background:' + f.c + ';border-radius:' + (f.shape === "circle" ? "50%" : "3px") + '"></span>') +
        esc(f.k) + ' <span class="fb-fig__src">' + n + "</span></label>";
    });
    h += '<label class="fb-check" style="gap:.35rem">중분류 <select id="gc-type" style="font:inherit;font-size:.82rem;padding:.12rem .3rem;border:1px solid var(--line);border-radius:6px;background:#fff">' +
      '<option value="all">전체 16개</option>' + FIELDS.map(function (f) {
        return '<optgroup label="' + f.k + '">' + TYPES.filter(function (t) { return t[0] === f.k; }).map(function (t) {
          return '<option value="' + esc(t[1]) + '">' + esc(t[1]) + " (" + P.filter(function (p) { return p.type === t[1]; }).length + ")</option>";
        }).join("") + "</optgroup>";
      }).join("") + "</select></label>";
    h += '</fieldset><fieldset><legend>공정</legend>';
    PHASES.forEach(function (p) {
      var n = P.filter(function (x) { return x.phase === p.k; }).length;
      h += '<label class="fb-check"><input type="checkbox" data-ph="' + p.k + '" checked><span class="sw" style="background:' + p.c + '"></span>' + p.k + ' <span class="fb-fig__src">' + n + "</span></label>";
    });
    h += '</fieldset><span class="gc-count" id="gc-count"></span>';
    $("gc-ctl-field").innerHTML = h;

    var h2 = '<fieldset><legend>자료</legend><button type="button" class="chip active" data-d="all">전체</button>';
    DEPTS.forEach(function (d) { h2 += '<button type="button" class="chip" data-d="' + d + '">' + esc(d) + " " + P.filter(function (p) { return p.dept === d; }).length + "</button>"; });
    h2 += '</fieldset><fieldset><legend>바탕</legend>' +
      [["cost", "시군 사업비"], ["n", "시군 사업 수"], ["emd", "읍면동 사업 위치"], ["none", "칠하지 않음"]].map(function (b) {
        return '<button type="button" class="chip' + (b[0] === state.bg ? " active" : "") + '" data-bg="' + b[0] + '">' + b[1] + "</button>";
      }).join("") + "</fieldset>" +
      '<fieldset><legend>겹쳐 보기</legend><label class="fb-check"><input type="checkbox" id="gc-emdl">읍면동 경계</label>' +
      '<label class="fb-check"><input type="checkbox" id="gc-tiles">배경지도</label></fieldset>';
    $("gc-ctl-more").innerHTML = h2;

    $("gc-ctl-field").addEventListener("change", function (e) {
      var t = e.target;
      if (t.dataset.f) state.fields[t.dataset.f] = t.checked;
      if (t.dataset.ph) state.phases[t.dataset.ph] = t.checked;
      if (t.id === "gc-type") state.type = t.value;
      applyFilter();
    });
    $("gc-ctl-more").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.dataset.d) { state.dept = b.dataset.d; b.parentNode.querySelectorAll("[data-d]").forEach(function (x) { x.classList.toggle("active", x === b); }); applyFilter(); }
      if (b.dataset.bg) { state.bg = b.dataset.bg; b.parentNode.querySelectorAll("[data-bg]").forEach(function (x) { x.classList.toggle("active", x === b); }); styleBg(); }
    });
    $("gc-emdl").addEventListener("change", function (e) { state.emdLines = e.target.checked; styleBg(); });
    $("gc-tiles").addEventListener("change", function (e) {
      state.tiles = e.target.checked;
      if (state.tiles) { L_.tiles.addTo(map); L_.tiles.bringToBack(); map.removeLayer(L_.ctx); } else { map.removeLayer(L_.tiles); L_.ctx.addTo(map); }
      styleBg();
    });
  }
  /* 다른 칸에서 중분류를 고르면 지도로 옮겨 가 그 유형만 보입니다 */
  function pickType(t) {
    state.type = t; FIELDS.forEach(function (f) { state.fields[f.k] = true; });
    document.querySelectorAll("#gc-ctl-field [data-f]").forEach(function (x) { x.checked = true; });
    applyFilter();
    $("fig1").scrollIntoView({ behavior: "smooth", block: "start" });
    var b = null;
    P.forEach(function (p) { if (p.type === t) { var gb = markers[p.id].getBounds(); b = b ? b.extend(gb) : L.latLngBounds(gb.getSouthWest(), gb.getNorthEast()); } });
    if (b && b.isValid()) setTimeout(function () { map.fitBounds(b.pad(.25), { maxZoom: 11 }); }, 350);
  }

  /* ---------- ② 유형 트리맵 (대분류 → 중분류, 정사각형에 가깝게 나눔) ---------- */
  function squarify(items, x, y, w, h) {
    var out = [], rest = items.slice(), total = sum(rest, function (d) { return d.v; });
    var scale = (w * h) / (total || 1);
    rest.forEach(function (d) { d.a = d.v * scale; });
    function worst(row, side) {
      var s = sum(row, function (d) { return d.a; }), mx = 0, mn = Infinity;
      row.forEach(function (d) { mx = Math.max(mx, d.a); mn = Math.min(mn, d.a); });
      return Math.max(side * side * mx / (s * s), (s * s) / (side * side * mn));
    }
    while (rest.length) {
      var side = Math.min(w, h), row = [rest[0]], i = 1;
      while (i < rest.length && worst(row.concat([rest[i]]), side) <= worst(row, side)) { row.push(rest[i]); i++; }
      rest = rest.slice(row.length);
      var s = sum(row, function (d) { return d.a; });
      if (w >= h) {
        var cw = s / h, cy = y;
        row.forEach(function (d) { var ch = d.a / cw; out.push({ d: d, x: x, y: cy, w: cw, h: ch }); cy += ch; });
        x += cw; w -= cw;
      } else {
        var rh = s / w, cx = x;
        row.forEach(function (d) { var rw = d.a / rh; out.push({ d: d, x: cx, y: y, w: rw, h: rh }); cx += rw; });
        y += rh; h -= rh;
      }
    }
    return out;
  }
  var treeMode = "cost";
  function treemap() {
    var box = $("gc-tree"), W = box.clientWidth, H = Math.max(360, Math.min(520, Math.round(W * 0.52)));
    box.style.height = H + "px";
    var key = treeMode;
    var groups = FIELDS.map(function (f) {
      var ps = P.filter(function (p) { return p.grp === f.k; });
      return { f: f, v: key === "cost" ? sum(ps, function (p) { return p.cost; }) : ps.length, n: ps.length, cost: sum(ps, function (p) { return p.cost; }) };
    }).sort(function (a, b) { return b.v - a.v; });
    var html = "", totalCost = sum(P, function (p) { return p.cost; });
    squarify(groups, 0, 0, W, H).forEach(function (gr) {
      var f = gr.d.f;
      var types = TYPES.filter(function (t) { return t[0] === f.k; }).map(function (t) {
        var ps = P.filter(function (p) { return p.type === t[1]; });
        return { t: t[1], v: key === "cost" ? sum(ps, function (p) { return p.cost; }) : ps.length, n: ps.length, cost: sum(ps, function (p) { return p.cost; }) };
      }).filter(function (d) { return d.v > 0; }).sort(function (a, b) { return b.v - a.v; });
      squarify(types, gr.x, gr.y, gr.w, gr.h).forEach(function (r, i) {
        var d = r.d, shade = types.length > 1 ? i / (types.length - 1) * .5 : 0;
        var dark = shade < .26 && (f.k === "교통" || f.k === "공공건축");
        var big = r.w > 120 && r.h > 46, mid = r.w > 70 && r.h > 34;
        var tipH = "<b>" + esc(d.t) + "</b> (" + f.k + ")<br>" + d.n + "건 · " + won(d.cost) + " · 사업비의 " + (d.cost / totalCost * 100).toFixed(1) + "%<br><span style='opacity:.75'>누르면 지도에서 이 유형만 봅니다</span>";
        html += '<button type="button" class="gc-tm" data-type="' + esc(d.t) + '" data-tip="' + esc(tipH) + '" style="left:' + r.x + "px;top:" + r.y + "px;width:" + r.w + "px;height:" + r.h + "px;background:" + tint(f.c, shade) + ";color:" + (dark ? "#fff" : "#2b2725") + '">' +
          (mid ? '<span class="t">' + esc(d.t) + "</span>" : "") + (big || (mid && r.h > 44) ? '<span class="v">' + d.n + "건 · " + fmt(eok(d.cost)) + "억</span>" : "") + "</button>";
      });
      html += '<span class="gc-tm-g" style="left:' + gr.x + "px;top:" + gr.y + "px;width:" + gr.w + "px;height:" + gr.h + 'px"></span>';
    });
    box.innerHTML = html;
    bindTips(box);
    box.querySelectorAll("[data-type]").forEach(function (b) { b.addEventListener("click", function () { hideTip(); pickType(b.dataset.type); }); });
    $("gc-tree-keys").innerHTML = groups.map(function (g) {
      return '<span><i style="background:' + g.f.c + '"></i>' + esc(g.f.k) + " " + g.n + "건 · " + won(g.cost) + "</span>";
    }).join("");
  }

  /* 유형 × 공정 · 사업 방식 표 (칸 색 = 건수) */
  function matrix() {
    var maxN = 0;
    TYPES.forEach(function (t) { PHASES.concat(MODES).forEach(function (c) { maxN = Math.max(maxN, P.filter(function (p) { return p.type === t[1] && (p.phase === c.k || p.mode === c.k); }).length); }); });
    var h = '<thead><tr><th scope="col">대분류</th><th scope="col">중분류</th><th scope="col" class="num">건수</th><th scope="col" class="num">사업비(억)</th>' +
      PHASES.map(function (c) { return '<th scope="col" class="num">' + c.k + "</th>"; }).join("") + '<th class="gap" aria-hidden="true"></th>' +
      MODES.map(function (c) { return '<th scope="col" class="num">' + c.k + "</th>"; }).join("") + "</tr></thead><tbody>";
    FIELDS.forEach(function (f) {
      var ts = TYPES.filter(function (t) { return t[0] === f.k; });
      ts.forEach(function (t, i) {
        var ps = P.filter(function (p) { return p.type === t[1]; });
        h += '<tr data-type="' + esc(t[1]) + '">' + (i === 0 ? '<th scope="rowgroup" rowspan="' + ts.length + '" style="border-left:4px solid ' + f.c + '">' + esc(f.k) + "</th>" : "") +
          "<td>" + esc(t[1]) + '</td><td class="num">' + ps.length + '</td><td class="num">' + fmt(eok(sum(ps, function (p) { return p.cost; }))) + "</td>";
        PHASES.forEach(function (c) {
          var n = ps.filter(function (p) { return p.phase === c.k; }).length;
          h += '<td class="num cell" style="background:' + (n ? tint("#257de0", 1 - n / maxN * .85) : "transparent") + ";color:" + (n / maxN > .7 ? "#fff" : "#2b2725") + '">' + (n || "·") + "</td>";
        });
        h += '<td class="gap" aria-hidden="true"></td>';
        MODES.forEach(function (c) {
          var n = ps.filter(function (p) { return p.mode === c.k; }).length;
          h += '<td class="num cell" style="background:' + (n ? tint("#6f5845", 1 - n / maxN * .85) : "transparent") + ";color:" + (n / maxN > .7 ? "#fff" : "#2b2725") + '">' + (n || "·") + "</td>";
        });
        h += "</tr>";
      });
    });
    var tot = function (fn) { return P.filter(fn).length; };
    h += '</tbody><tfoot><tr><th colspan="2">합계</th><td class="num">' + P.length + '</td><td class="num">' + fmt(eok(sum(P, function (p) { return p.cost; }))) + "</td>" +
      PHASES.map(function (c) { return '<td class="num">' + tot(function (p) { return p.phase === c.k; }) + "</td>"; }).join("") + '<td class="gap"></td>' +
      MODES.map(function (c) { return '<td class="num">' + tot(function (p) { return p.mode === c.k; }) + "</td>"; }).join("") + "</tr></tfoot>";
    $("gc-matrix").innerHTML = h;
    $("gc-matrix").querySelectorAll("tbody tr").forEach(function (tr) { tr.addEventListener("click", function () { pickType(tr.dataset.type); }); });
  }

  /* 유형별 사업비 분포 — 점 하나가 사업 1건 (로그 눈금) */
  function dots() {
    var box = $("gc-dots"), W = Math.max(560, box.clientWidth), rowH = 26, top = 26, left = 168, right = 18;
    var H = top + TYPES.length * rowH + 30;
    var lo = Math.log10(5), hi = Math.log10(4000);
    function X(e) { return left + (Math.log10(Math.max(5, e)) - lo) / (hi - lo) * (W - left - right); }
    var s = '<svg viewBox="0 0 ' + W + " " + H + '" width="100%" height="' + H + '" role="img" aria-label="중분류별 사업비 분포">';
    [10, 30, 100, 300, 1000, 3000].forEach(function (t) {
      s += '<line x1="' + X(t) + '" x2="' + X(t) + '" y1="' + (top - 6) + '" y2="' + (H - 24) + '" stroke="#eee"/>' +
        '<text x="' + X(t) + '" y="' + (H - 8) + '" font-size="11" text-anchor="middle" fill="#8b8280">' + fmt(t) + "억</text>";
    });
    TYPES.forEach(function (t, i) {
      var y = top + i * rowH + rowH / 2, f = FC[t[0]];
      var ps = P.filter(function (p) { return p.type === t[1]; }), cs = ps.map(function (p) { return eok(p.cost); });
      s += '<text x="' + (left - 10) + '" y="' + (y + 4) + '" font-size="12" text-anchor="end" fill="#4a4442">' + esc(t[1]) + "</text>";
      if (i && TYPES[i - 1][0] !== t[0]) s += '<line x1="8" x2="' + (W - right) + '" y1="' + (y - rowH / 2) + '" y2="' + (y - rowH / 2) + '" stroke="#e6e0db"/>';
      var md = median(cs);
      s += '<line x1="' + X(md) + '" x2="' + X(md) + '" y1="' + (y - 9) + '" y2="' + (y + 9) + '" stroke="#2b2725" stroke-width="2"/>';
      ps.forEach(function (p, k) {
        var jy = y + ((k * 37) % 13 - 6) * 0.9;
        s += '<circle class="gc-dot" data-id="' + p.id + '" data-tip="' + esc("<b>" + esc(p.name) + "</b><br>" + esc(p.type) + " · " + esc(p.sg.join(", ")) + "<br>" + fmt(eok(p.cost), 1) + "억 · " + p.phase + " · " + p.mode) +
          '" cx="' + X(eok(p.cost)).toFixed(1) + '" cy="' + jy.toFixed(1) + '" r="5.5" fill="' + f.c + '" stroke="#fff" stroke-width="1.5"/>';
      });
    });
    s += '<text x="' + left + '" y="14" font-size="11" fill="#8b8280">세로 막대 = 중분류별 중앙값 · 점을 누르면 지도에서 그 사업을 엽니다</text></svg>';
    box.innerHTML = s;
    bindTips(box);
    box.querySelectorAll(".gc-dot").forEach(function (c) { c.addEventListener("click", function () { hideTip(); focusProject(+c.getAttribute("data-id")); }); });
  }

  /* ---------- 막대 ---------- */
  function barRow(name, swatch, segs, wPct, val, tipHtml) {
    var tot = sum(segs, function (s) { return s.v; }), inner = "";
    segs.forEach(function (s) { if (s.v > 0) inner += '<span style="width:' + (s.v / tot * 100) + "%;background:" + s.c + '"></span>'; });
    return '<div class="gc-bar" data-tip="' + esc(tipHtml) + '"><span class="gc-bar__n">' + (swatch ? '<i style="background:' + swatch + '"></i>' : "") + esc(name) +
      '</span><span class="gc-bar__t"><span style="display:flex;width:' + wPct + '%;height:100%;background:none;margin:0">' + inner + '</span></span><span class="gc-bar__v">' + val + "</span></div>";
  }
  function keys(id, list) { $(id).innerHTML = list.map(function (x) { return '<span><i style="background:' + x.c + '"></i>' + esc(x.k) + "</span>"; }).join(""); }

  var fieldMode = "n";
  function fieldBars() {
    var tot = sum(P, function (p) { return p.cost; });
    var rows = FIELDS.map(function (f) { var ps = P.filter(function (p) { return p.grp === f.k; }); return { f: f, n: ps.length, cost: sum(ps, function (p) { return p.cost; }) }; });
    var key = fieldMode === "n" ? "n" : "cost", mx = Math.max.apply(null, rows.map(function (r) { return r[key]; }));
    $("gc-field").innerHTML = rows.map(function (r) {
      var val = fieldMode === "n" ? r.n + "건" : fmt(eok(r.cost)) + "억";
      var tipH = "<b>" + r.f.k + "</b><br>" + r.n + "건 (" + (r.n / P.length * 100).toFixed(1) + "%)<br>사업비 " + won(r.cost) + " (" + (r.cost / tot * 100).toFixed(1) + "%)";
      return barRow(r.f.k, r.f.c, [{ v: 1, c: r.f.c }], r[key] / mx * 100, val, tipH);
    }).join("");
    $("gc-field-sub").textContent = fieldMode === "n" ? "사업 수 · 전체 " + P.length + "건" : "사업비(억원) · 전체 " + won(tot);
    bindTips($("gc-field"));
  }
  function phaseBars() {
    keys("gc-ph-keys", PHASES);
    var groups = DEPTS.map(function (d) { return { k: d, ps: P.filter(function (p) { return p.dept === d; }) }; });
    groups.push({ k: "전체", ps: P });
    $("gc-phase").innerHTML = groups.map(function (g) {
      var segs = PHASES.map(function (ph) { return { k: ph.k, v: g.ps.filter(function (p) { return p.phase === ph.k; }).length, c: ph.c }; });
      var tipH = "<b>" + g.k + "</b> " + g.ps.length + "건<br>" + segs.map(function (s) { return s.k + " " + s.v + "건 (" + (s.v / g.ps.length * 100).toFixed(1) + "%)"; }).join("<br>");
      return barRow(g.k, null, segs, 100, g.ps.length + "건", tipH);
    }).join("");
    bindTips($("gc-phase"));
  }
  var SIZE = [[0, 10000, "100억 미만"], [10000, 30000, "100~300억"], [30000, 50000, "300~500억"], [50000, 100000, "500~1,000억"], [100000, 1e12, "1,000억 이상"]];
  function sizeBars() {
    keys("gc-size-keys", FIELDS);
    var tot = sum(P, function (p) { return p.cost; });
    var rows = SIZE.map(function (b) { var ps = P.filter(function (p) { return p.cost >= b[0] && p.cost < b[1]; }); return { k: b[2], ps: ps, cost: sum(ps, function (p) { return p.cost; }) }; });
    var mx = Math.max.apply(null, rows.map(function (r) { return r.ps.length; }));
    $("gc-size").innerHTML = rows.map(function (r) {
      var segs = FIELDS.map(function (f) { return { k: f.k, v: r.ps.filter(function (p) { return p.grp === f.k; }).length, c: f.c }; });
      var tipH = "<b>" + r.k + "</b> " + r.ps.length + "건 · " + won(r.cost) + " (사업비의 " + (r.cost / tot * 100).toFixed(1) + "%)<br>" + segs.filter(function (s) { return s.v; }).map(function (s) { return s.k + " " + s.v + "건"; }).join(" · ");
      var sh = r.cost / tot * 100;
      return barRow(r.k, null, segs, r.ps.length / mx * 100, r.ps.length + "건 (" + (sh < 1 ? sh.toFixed(1) : Math.round(sh)) + "%)", tipH);
    }).join("");
    $("gc-size-src").textContent = "1,000억 이상 " + rows[4].ps.length + "건이 사업비의 " + Math.round(rows[4].cost / tot * 100) + "%";
    bindTips($("gc-size"));
  }
  function regionBars() {
    keys("gc-reg-keys", FIELDS);
    var tot = sum(P, function (p) { return p.cost; });
    var regs = ["남부", "북부"].map(function (r) { var ps = P.filter(function (p) { return p.region === r; }); return { k: r, ps: ps, cost: sum(ps, function (p) { return p.cost; }) }; });
    var mx = Math.max.apply(null, regs.map(function (r) { return r.ps.length; }));
    $("gc-region").innerHTML = regs.map(function (r) {
      var segs = FIELDS.map(function (f) { return { k: f.k, v: r.ps.filter(function (p) { return p.grp === f.k; }).length, c: f.c }; });
      var tipH = "<b>경기 " + r.k + "</b> " + r.ps.length + "건 · " + won(r.cost) + "<br>" + segs.filter(function (s) { return s.v; }).map(function (s) { return s.k + " " + s.v; }).join(" · ");
      return barRow("경기 " + r.k, null, segs, r.ps.length / mx * 100, r.ps.length + "건", tipH);
    }).join("");
    var area = { 남부: 0, 북부: 0 };
    SG.features.forEach(function (f) { area[f.properties.north ? "북부" : "남부"] += f.properties.area_km2; });
    $("gc-reg-meta").innerHTML = regs.map(function (r) {
      return "<dt>경기 " + r.k + "</dt><dd>" + r.ps.length + "건(" + (r.ps.length / P.length * 100).toFixed(1) + "%) · 사업비 " + won(r.cost) + "(" + (r.cost / tot * 100).toFixed(1) + "%) · 면적 100㎢당 " + (r.ps.length / area[r.k] * 100).toFixed(2) + "건</dd>";
    }).join("");
    bindTips($("gc-region"));
  }
  function ordererBars() {
    keys("gc-ord-keys", FIELDS);
    var ORD = [["경기도 건설본부", "경기도 건설본부"], ["시·군", "시·군"], ["경기도 실·국", "경기도 실·국"], ["경기도교육청", "경기도교육청"], ["경기도 직속기관", "소방재난본부"]];
    var mx = Math.max.apply(null, ORD.map(function (o) { return P.filter(function (p) { return p.orderer === o[0]; }).length; }));
    $("gc-ord").innerHTML = ORD.map(function (o) {
      var ps = P.filter(function (p) { return p.orderer === o[0]; });
      var segs = FIELDS.map(function (f) { return { k: f.k, v: ps.filter(function (p) { return p.grp === f.k; }).length, c: f.c }; });
      var tipH = "<b>" + o[1] + "</b> " + ps.length + "건 · " + won(sum(ps, function (p) { return p.cost; })) + "<br>" + segs.filter(function (s) { return s.v; }).map(function (s) { return s.k + " " + s.v; }).join(" · ");
      return barRow(o[1], null, segs, ps.length / mx * 100, ps.length + "건", tipH);
    }).join("");
    bindTips($("gc-ord"));
  }

  var sgMode = "cost", sgSort = { k: "cost", dir: -1 };
  function sgRows() { return SG.features.map(function (f) { return f.properties; }).filter(function (p) { return p.n > 0; }); }
  function sgBars() {
    keys("gc-sg-keys", FIELDS);
    var rows = sgRows().sort(function (a, b) { return (b[sgMode] - a[sgMode]) || (b.n - a.n); });
    var mx = Math.max.apply(null, rows.map(function (r) { return r[sgMode]; }));
    $("gc-sg").innerHTML = rows.map(function (r) {
      var segs = FIELDS.map(function (f) { return { k: f.k, v: sgMode === "cost" ? r[f.key + "_c"] : r[f.key], n: r[f.key], c: f.c }; });
      var tipH = "<b>" + r.sg + "</b> " + (r.north ? "(북부)" : "(남부)") + "<br>" + r.n + "건 · " + fmt(eok(r.cost)) + "억<br>" +
        segs.filter(function (s) { return s.n; }).map(function (s) { return s.k + " " + s.n + "건" + (sgMode === "cost" ? " " + fmt(eok(s.v)) + "억" : ""); }).join(" · ") +
        "<br>설계 " + r.design + " · 조달 " + r.proc + " · 시공 " + r.cons;
      return barRow(r.sg, null, segs, r[sgMode] / mx * 100, sgMode === "cost" ? fmt(eok(r.cost)) + "억" : r.n + "건", tipH);
    }).join("");
    bindTips($("gc-sg"));
    $("gc-sg-src").textContent = "사업이 있는 시군 " + rows.length + "곳 / 31곳";
    $("gc-sg-n").textContent = rows.length;
  }
  function sgTable() {
    var rows = sgRows().sort(function (a, b) {
      var x = a[sgSort.k], y = b[sgSort.k];
      if (sgSort.k === "sg") return sgSort.dir * String(x).localeCompare(String(y), "ko");
      return sgSort.dir * (x - y);
    });
    $("gc-sg-table").innerHTML = rows.map(function (r) {
      return "<tr><td>" + esc(r.sg) + (r.north ? ' <span class="fb-fig__src">북부</span>' : "") + "</td><td>" + r.n + "</td><td>" + fmt(eok(r.cost)) +
        "</td><td>" + (r.tr || "·") + "</td><td>" + (r.bd || "·") + "</td><td>" + (r.wt || "·") + "</td><td>" + (r.rv || "·") + "</td></tr>";
    }).join("");
    document.querySelectorAll("#fig5 th").forEach(function (th) {
      var b = th.querySelector("[data-k]"); if (!b) return;
      var on = b.dataset.k === sgSort.k;
      if (on) th.setAttribute("aria-sort", sgSort.dir > 0 ? "ascending" : "descending"); else th.removeAttribute("aria-sort");
      b.querySelector(".fb-sort__a").textContent = on ? (sgSort.dir > 0 ? "▲" : "▼") : "";
    });
  }

  /* ---------- 설계적정성 심의 월별 ---------- */
  var RES = [{ k: "조건부채택", c: "#257de0" }, { k: "원안·조건부", c: "#f47230" }, { k: "적격", c: "#00b894" }, { k: "결과 미기재", c: "#c9c2bd" }];
  function resOf(r) {
    var t = r.split("→").pop();
    if (t.indexOf("미기재") >= 0) return "결과 미기재";
    if (t.indexOf("원안") >= 0 && t.indexOf("조건부") >= 0) return "원안·조건부";
    if (t.indexOf("조건부") >= 0) return "조건부채택";
    if (t.indexOf("원안") >= 0) return "원안채택";
    if (t.indexOf("적격") >= 0) return "적격";
    return "결과 미기재";
  }
  function reviewChart() {
    keys("gc-rev-keys", RES);
    var months = [], cnt = {};
    for (var y = 2025; y <= 2026; y++) for (var m = 1; m <= 12; m++) { if (y === 2026 && m > 10) break; months.push(y + "." + (m < 10 ? "0" : "") + m); }
    P.forEach(function (p) {
      if (!p.review) return;
      var mm = p.review.match(/(\d{4})\.(\d{1,2})/); if (!mm) return;
      var k = mm[1] + "." + (mm[2].length < 2 ? "0" : "") + mm[2];
      var o = cnt[k] || (cnt[k] = { list: [] }); var r = resOf(p.review); o[r] = (o[r] || 0) + 1; o.list.push(p.name);
    });
    var mx = 0; months.forEach(function (k) { mx = Math.max(mx, cnt[k] ? cnt[k].list.length : 0); });
    $("gc-rev").innerHTML = months.map(function (k) {
      var o = cnt[k], n = o ? o.list.length : 0, segs = "";
      RES.forEach(function (r) { if (o && o[r.k]) segs = '<span style="height:' + (o[r.k] / mx * 100) + "%;background:" + r.c + '"></span>' + segs; });
      var tipH = "<b>" + k + "</b> 심의 " + n + "건" + (o ? "<br>" + RES.filter(function (r) { return o[r.k]; }).map(function (r) { return r.k + " " + o[r.k]; }).join(" · ") + "<br><span style='opacity:.8'>" + o.list.slice(0, 6).map(esc).join("<br>") + (o.list.length > 6 ? "<br>…" : "") + "</span>" : "");
      return '<div class="gc-col" data-tip="' + esc(tipH) + '"><span class="gc-col__b"><em class="gc-col__n">' + (n || "") + "</em>" + segs + '</span><span class="gc-col__x">' + (k.slice(5) === "01" ? k.slice(2, 4) + "년<br>" : "") + k.slice(5) + "</span></div>";
    }).join("");
    bindTips($("gc-rev"));
    var rev = P.filter(function (p) { return p.review; });
    var c = {}; rev.forEach(function (p) { var r = resOf(p.review); c[r] = (c[r] || 0) + 1; });
    $("gc-rev-src").textContent = "심의 " + rev.length + "건 · " + RES.filter(function (r) { return c[r.k]; }).map(function (r) { return r.k + " " + c[r.k]; }).join(" · ");
  }

  /* ---------- 목록 ---------- */
  var listSort = { k: "cost", dir: -1 };
  function listRender() {
    var rows = P.filter(visible).sort(function (a, b) {
      var k = listSort.k, x = a[k], y = b[k];
      if (k === "sg") { x = a.sg.join(","); y = b.sg.join(","); }
      if (typeof x === "string" || typeof y === "string") return listSort.dir * String(x).localeCompare(String(y), "ko");
      return listSort.dir * (x - y);
    });
    $("gc-list").innerHTML = rows.map(function (p) {
      return '<tr data-id="' + p.id + '"><td class="num">' + p.id + "</td><td>" + esc(p.name) + '</td><td><span class="dot" style="background:' + FC[p.grp].c + '"></span>' + esc(p.type) +
        '</td><td>' + esc(p.mode) + "</td><td>" + esc(p.sg.join(", ")) + '</td><td class="num">' + fmt(eok(p.cost), 1) + '</td><td><span class="gc-ph ' + PC[p.phase].cls + '">' + p.phase +
        "</span></td><td>" + esc(p.dept) + "</td></tr>";
    }).join("");
    $("gc-q-n").textContent = rows.length + "건 · " + won(sum(rows, function (p) { return p.cost; }));
    $("gc-list-src").textContent = "지금 " + rows.length + "건";
    document.querySelectorAll("#fig8 th").forEach(function (th) {
      var b = th.querySelector("[data-l]"); if (!b) return;
      var on = b.dataset.l === listSort.k;
      if (on) th.setAttribute("aria-sort", listSort.dir > 0 ? "ascending" : "descending"); else th.removeAttribute("aria-sort");
      b.querySelector(".fb-sort__a").textContent = on ? (listSort.dir > 0 ? "▲" : "▼") : "";
    });
  }
  function focusProject(id) {
    var g = markers[id]; if (!g) return;
    $("fig1").scrollIntoView({ behavior: "smooth", block: "start" });
    var b = g.getBounds();
    setTimeout(function () {
      if (b.isValid()) map.fitBounds(b.pad(1.2), { maxZoom: 12 });
      if (!L_.proj.hasLayer(g)) L_.proj.addLayer(g);
      g.openPopup(b.getCenter());
    }, 350);
  }

  function wire() {
    document.querySelectorAll("[data-fm]").forEach(function (b) {
      b.addEventListener("click", function () { fieldMode = b.dataset.fm; document.querySelectorAll("[data-fm]").forEach(function (x) { x.classList.toggle("on", x === b); }); fieldBars(); });
    });
    document.querySelectorAll("[data-tm]").forEach(function (b) {
      b.addEventListener("click", function () { treeMode = b.dataset.tm; document.querySelectorAll("[data-tm]").forEach(function (x) { x.classList.toggle("on", x === b); }); treemap(); });
    });
    document.querySelectorAll("[data-sm]").forEach(function (b) {
      b.addEventListener("click", function () { sgMode = b.dataset.sm; document.querySelectorAll("[data-sm]").forEach(function (x) { x.classList.toggle("on", x === b); }); sgBars(); });
    });
    document.querySelectorAll("#fig5 [data-k]").forEach(function (b) {
      b.addEventListener("click", function () { var k = b.dataset.k; sgSort = { k: k, dir: sgSort.k === k ? -sgSort.dir : (k === "sg" ? 1 : -1) }; sgTable(); });
    });
    document.querySelectorAll("#fig8 [data-l]").forEach(function (b) {
      b.addEventListener("click", function () {
        var k = b.dataset.l;
        listSort = { k: k, dir: listSort.k === k ? -listSort.dir : (["name", "type", "mode", "sg", "dept", "phase", "id"].indexOf(k) >= 0 ? 1 : -1) };
        listRender();
      });
    });
    $("gc-q").addEventListener("input", function (e) { state.q = e.target.value.trim().toLowerCase(); applyFilter(); });
    $("gc-list").addEventListener("click", function (e) { var tr = e.target.closest("tr[data-id]"); if (tr) focusProject(+tr.dataset.id); });
    var t; addEventListener("resize", function () { clearTimeout(t); t = setTimeout(function () { treemap(); dots(); }, 200); });
  }

  Promise.all([get("projects.json"), get("sigun.json"), get("emd.json"), get("sido_ctx.json")]).then(function (r) {
    META = r[0].meta; P = r[0].projects; SG = r[1]; EMD = r[2]; CTX = r[3];
    kpis(); controls(); buildMap(); applyFilter();
    treemap(); matrix(); dots();
    fieldBars(); phaseBars(); sizeBars(); regionBars(); ordererBars(); sgBars(); sgTable(); reviewChart(); wire();
    $("gc-busy").hidden = true;
  }).catch(function (e) {
    $("gc-busy").textContent = "자료를 불러오지 못했습니다: " + e.message;
    console.error(e);
  });
})();
