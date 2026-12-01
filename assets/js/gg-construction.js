/* =============================================================
   경기도 건설산업 — 공공 건설사업 114건 (gg-construction.html)

   자료  assets/data/construction/
         projects.json  사업 114건 (사업관리카드 3종 + 설계적정성 심의목록, 중복 4건 통합)
         sigun.json     경기도 31개 시군 경계(1.GIS 시군구 SHP 를 시군으로 합침) + 시군별 집계
         emd.json       경기도 읍면동 경계(1.GIS 읍면동 SHP) + 사업이 놓인 읍면동별 사업 수
         sido_ctx.json  둘레 시도(서울·인천·강원·충북·충남) — 바탕 맥락
   만든 날  2026-12-01
   ============================================================= */
(function () {
  "use strict";
  var BASE = "assets/data/construction/";
  var FIELDS = [
    { k: "도로",     c: "#257de0", shape: "line"   },
    { k: "건축",     c: "#f47230", shape: "circle" },
    { k: "상하수도", c: "#00b894", shape: "square" },
    { k: "하천·재해", c: "#f2a600", shape: "tri"    },
    { k: "철도",     c: "#ee7fac", shape: "star"   }
  ];
  var FC = {}; FIELDS.forEach(function (f) { FC[f.k] = f; });
  var PHASES = [
    { k: "설계", c: "#84b9f3", cls: "d" },
    { k: "조달", c: "#257de0", cls: "p" },
    { k: "시공", c: "#0f4a96", cls: "c" }
  ];
  var PC = {}; PHASES.forEach(function (p) { PC[p.k] = p; });
  var DEPTS = ["건축시설과", "도로건설과", "북부도로과", "설계적정성 심의"];
  var SEQ = ["#efe7dd", "#dccbb8", "#c2a98f", "#9c8167", "#6f5845"];   /* 바탕은 한 색(갈회) 밝음→어두움 — 사업 색(파랑·주황…)과 겹치지 않게 */
  var NONE = "#f1efec";

  var P = [], SG = null, EMD = null, CTX = null, META = {};
  var state = {
    fields: {}, phases: {}, dept: "all", bg: "cost", emdLines: false, tiles: false, q: ""
  };
  FIELDS.forEach(function (f) { state.fields[f.k] = true; });
  PHASES.forEach(function (p) { state.phases[p.k] = true; });

  /* ---------- 작은 도구 ---------- */
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function eok(m) { return m / 100; }                                   /* 백만원 → 억원 */
  function fmt(n, d) { return Number(n).toLocaleString("ko-KR", { maximumFractionDigits: d || 0, minimumFractionDigits: d || 0 }); }
  function won(m) {                                                     /* 백만원 → "1조 2,345억" */
    var e = Math.round(m / 100);
    if (e >= 10000) { var jo = Math.floor(e / 10000), r = e % 10000; return jo + "조" + (r ? " " + fmt(r) + "억" : ""); }
    return fmt(e) + "억";
  }
  function get(u) { return fetch(BASE + u, { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error(u + " " + r.status); return r.json(); }); }

  /* 막대·마커 공용 말풍선 */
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
    if (!state.fields[p.field] || !state.phases[p.phase]) return false;
    if (state.dept !== "all" && p.dept !== state.dept) return false;
    if (state.q) {
      var hay = [p.name, p.sg.join(" "), p.route, p.dept, p.org, p.cat, p.req, p.loc].join(" ").toLowerCase();
      if (hay.indexOf(state.q) === -1) return false;
    }
    return true;
  }

  /* ---------- KPI ---------- */
  function kpis() {
    var cost = P.reduce(function (s, p) { return s + p.cost; }, 0);
    var km = P.reduce(function (s, p) { return s + (p.km || 0); }, 0);
    var area = P.reduce(function (s, p) { return s + (p.area || 0); }, 0);
    var sgN = SG.features.filter(function (f) { return f.properties.n > 0; }).length;
    var nKm = P.filter(function (p) { return p.km; }).length, nAr = P.filter(function (p) { return p.area; }).length;
    $("gc-kpis").innerHTML =
      '<div class="gc-kpi"><span>공공 건설사업</span><b>' + P.length + '건</b><small>원자료 118건 · 중복 4건 통합</small></div>' +
      '<div class="gc-kpi"><span>총사업비</span><b>' + won(cost) + '</b><small>1건 평균 ' + fmt(eok(cost / P.length)) + '억 · 중앙값 ' + fmt(eok(median(P.map(function (p) { return p.cost; })))) + '억</small></div>' +
      '<div class="gc-kpi"><span>도로 연장</span><b>' + fmt(km, 1) + 'km</b><small>연장이 적힌 도로사업 ' + nKm + '건 합계</small></div>' +
      '<div class="gc-kpi"><span>사업이 있는 시군</span><b>' + sgN + '곳</b><small>31개 시군 중 · 건축 연면적 ' + fmt(area) + '㎡(' + nAr + '건)</small></div>';
  }
  function median(a) { a = a.slice().sort(function (x, y) { return x - y; }); var m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; }

  /* ---------- 지도 ---------- */
  var map, L_ = {}, markers = {};
  var GG_BOUNDS = [[36.89, 126.37], [38.29, 127.86]];

  function fieldIcon(f, px) {
    var c = FC[f].c, s = px, h = s / 2, svg;
    if (FC[f].shape === "square") svg = '<rect x="1" y="1" width="' + (s - 2) + '" height="' + (s - 2) + '" rx="2" fill="' + c + '" stroke="#fff" stroke-width="1.5"/>';
    else if (FC[f].shape === "tri") svg = '<polygon points="' + h + ',1 ' + (s - 1) + ',' + (s - 1) + ' 1,' + (s - 1) + '" fill="' + c + '" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>';
    else if (FC[f].shape === "star") {
      var pts = [], R = h - 1, r = R * 0.45;
      for (var i = 0; i < 10; i++) { var a = Math.PI / 5 * i - Math.PI / 2, rr = i % 2 ? r : R; pts.push((h + rr * Math.cos(a)).toFixed(1) + "," + (h + rr * Math.sin(a)).toFixed(1)); }
      svg = '<polygon points="' + pts.join(" ") + '" fill="' + c + '" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>';
    } else svg = '<circle cx="' + h + '" cy="' + h + '" r="' + (h - 1) + '" fill="' + c + '" stroke="#fff" stroke-width="1.5"/>';
    return L.divIcon({ className: "gc-ico", iconSize: [s, s], iconAnchor: [h, h], html: '<svg width="' + s + '" height="' + s + '" viewBox="0 0 ' + s + ' ' + s + '">' + svg + "</svg>" });
  }
  function legendShape(f) {
    if (FC[f].shape === "line") return '<span class="gc-shape" style="height:4px;border-radius:2px;background:' + FC[f].c + ';width:18px"></span>';
    var tmp = fieldIcon(f, 14).options.html;
    return '<span class="gc-shape">' + tmp + "</span>";
  }
  var maxCost = 1;
  function px(c) { return Math.round(11 + 26 * Math.pow(c / maxCost, 0.55)); }
  function lw(c) { return 2 + 7 * Math.pow(c / maxCost, 0.6); }

  function popupHtml(p) {
    var rows = [];
    function row(k, v) { if (v != null && v !== "") rows.push("<dt>" + k + "</dt><dd>" + v + "</dd>"); }
    row("분야", esc(p.field) + (p.road ? " · " + esc(p.road) : "") + (p.cat && p.cat !== p.field ? ' <span style="color:#8b8280">(' + esc(p.cat) + ")</span>" : ""));
    row("시군", esc(p.sg.join(", ")));
    row("사업비", "<b>" + fmt(eok(p.cost), 1) + "억원</b> (" + fmt(p.cost) + "백만원)");
    row("공정", '<span class="gc-ph ' + PC[p.phase].cls + '">' + esc(p.phase) + "</span>");
    if (p.km) row("연장", fmt(p.km, 2) + "km");
    if (p.area) row("연면적", fmt(p.area) + "㎡");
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
    /* 큰 사업이 아래로 가도록 사업비 큰 순서로 먼저 그립니다 */
    P.slice().sort(function (a, b) { return b.cost - a.cost; }).forEach(function (p) {
      var g = L.featureGroup(), f = FC[p.field], tt = "<b>" + esc(p.name) + "</b><br>" + esc(p.sg.join(", ")) + " · " + fmt(eok(p.cost)) + "억 · " + p.phase;
      if (p.geom.type === "line") {
        L.polyline(p.geom.c, { pane: "gcLines", color: "#fff", weight: lw(p.cost) + 3, opacity: .9, lineCap: "round" }).addTo(g);
        L.polyline(p.geom.c, { pane: "gcLines", color: f.c, weight: lw(p.cost), opacity: .95, lineCap: "round" }).addTo(g);
        p.geom.c.forEach(function (c) {
          L.circleMarker(c, { pane: "gcLines", radius: 3.5, color: f.c, weight: 2, fillColor: "#fff", fillOpacity: 1 }).addTo(g);
        });
      } else {
        var n = p.geom.c.length;
        p.geom.c.forEach(function (c) {
          var s = px(p.cost / Math.sqrt(n));
          if (p.field === "도로") L.circleMarker(c, { pane: "gcPts", radius: s / 2, color: "#fff", weight: 1.5, fillColor: f.c, fillOpacity: .95 }).addTo(g);
          else L.marker(c, { pane: "gcPts", icon: fieldIcon(p.field, s), keyboard: false }).addTo(g);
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
  /* 지금 걸린 거르기로 시군·읍면동 값을 다시 셉니다 */
  function bgValues() {
    var bySg = {}, byEmd = {};
    P.forEach(function (p) {
      if (!visible(p)) return;
      p.sg.forEach(function (s) {
        var o = bySg[s] || (bySg[s] = { n: 0, cost: 0 });
        o.n += 1; o.cost += p.cost / p.sg.length;
      });
      (p.emds || []).forEach(function (c) { byEmd[c] = (byEmd[c] || 0) + 1; });
    });
    return { sg: bySg, emd: byEmd };
  }
  function styleBg() {
    var v = bgValues();
    L_.sg.setStyle(function (f) {
      var o = v.sg[f.properties.sg], val = 0;
      if (state.bg === "cost") val = o ? eok(o.cost) : 0;
      else if (state.bg === "n") val = o ? o.n : 0;
      var fill = (state.bg === "cost" || state.bg === "n") ? choroColor(val, BREAKS[state.bg]) : "#ffffff";
      return { color: "#8f8783", weight: 1, fillColor: fill, fillOpacity: state.tiles ? (state.bg === "none" || state.bg === "emd" ? 0 : .72) : .92 };
    });
    L_.emd.setStyle(function (f) {
      var n = v.emd[f.properties.code] || 0, on = state.bg === "emd";
      return {
        color: "#c9c1bb", weight: (state.emdLines || on) ? .5 : 0, opacity: (state.emdLines || on) ? .9 : 0,
        fillColor: on && n ? choroColor(n, BREAKS.emd) : "#fff", fillOpacity: on && n ? .9 : 0
      };
    });
    legend();
  }

  function buildMap() {
    map = L.map("gc-map", { preferCanvas: false, zoomSnap: .25, scrollWheelZoom: true, minZoom: 8 });
    map.fitBounds(GG_BOUNDS, { padding: [6, 6] });
    map.createPane("gcCtx").style.zIndex = 340;
    map.createPane("gcSg").style.zIndex = 350;
    map.createPane("gcEmd").style.zIndex = 360;
    map.createPane("gcLbl").style.zIndex = 380;
    map.createPane("gcLines").style.zIndex = 450;
    map.createPane("gcPts").style.zIndex = 460;
    ["gcCtx", "gcSg", "gcEmd", "gcLbl"].forEach(function (n) { map.getPane(n).style.pointerEvents = n === "gcSg" || n === "gcEmd" ? "auto" : "none"; });
    var cv = L.canvas({ pane: "gcEmd", padding: .3 });
    L_.tiles = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 18, attribution: "바탕 Esri · 경계 1.GIS SHP"
    });
    map.attributionControl.addAttribution("경계: 시도·시군구·읍면동 SHP · 위치: OpenStreetMap Nominatim");

    L_.ctx = L.geoJSON(CTX, { pane: "gcCtx", interactive: false, style: { color: "#d9d4cf", weight: .8, fillColor: "#ebe8e4", fillOpacity: 1 } }).addTo(map);
    L_.sg = L.geoJSON(SG, {
      pane: "gcSg",
      style: { color: "#8f8783", weight: 1, fillColor: "#fff", fillOpacity: .92 },
      onEachFeature: function (f, lyr) {
        lyr.on("mousemove", function (e) {
          var v = bgValues().sg[f.properties.sg];
          var pr = f.properties;
          showTip("<b>" + esc(pr.sg) + "</b> " + (pr.north ? "(북부)" : "(남부)") + "<br>" +
            (v ? "보이는 사업 " + v.n + "건 · " + fmt(eok(v.cost)) + "억" : "보이는 사업 없음") +
            "<br><span style='opacity:.75'>전체 " + pr.n + "건 · 도로 " + pr.road + " · 건축 " + pr.bld + " · 상하수도 " + pr.water + " · 하천 " + pr.river + "</span>", e.originalEvent);
        });
        lyr.on("mouseout", hideTip);
      }
    }).addTo(map);
    L_.emd = L.geoJSON(EMD, {
      renderer: cv,
      style: { weight: 0, opacity: 0, fillOpacity: 0 },
      onEachFeature: function (f, lyr) {
        lyr.on("mousemove", function (e) {
          if (state.bg !== "emd" && !state.emdLines) return;
          var n = bgValues().emd[f.properties.code] || 0;
          showTip("<b>" + esc(f.properties.gu || f.properties.sg) + " " + esc(f.properties.name) + "</b><br>" + (n ? "사업 위치 " + n + "건" : "사업 위치 없음"), e.originalEvent);
        });
        lyr.on("mouseout", hideTip);
      }
    }).addTo(map);
    /* 시군 이름 */
    L_.lbl = L.layerGroup(SG.features.map(function (f) {
      return L.marker([f.properties.cy, f.properties.cx], {
        pane: "gcLbl", interactive: false, keyboard: false,
        icon: L.divIcon({ className: "", iconSize: [80, 16], iconAnchor: [40, 8],
          html: '<div style="text-align:center;font-size:11px;color:#4a4442;text-shadow:0 0 3px #fff,0 0 3px #fff,0 0 3px #fff;white-space:nowrap">' + esc(f.properties.sg) + "</div>" })
      });
    })).addTo(map);
    buildProjects();
    map.on("zoomend", function () { var z = map.getZoom(); map.getPane("gcLbl").style.opacity = z >= 9 ? 1 : 0; });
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
    styleBg();
    listRender();
  }

  function legend() {
    var h = "<b>분야 · 모양</b>";
    FIELDS.forEach(function (f) {
      var n = P.filter(function (p) { return p.field === f.k; }).length;
      h += '<div class="row">' + legendShape(f.k) + esc(f.k) + ' <span style="color:#8b8280">' + n + "</span></div>";
    });
    h += '<div style="font-size:.72rem;color:#8b8280;margin-top:.15rem">크기·굵기 = 사업비</div>';
    if (state.bg !== "none") {
      var t = { cost: "시군 사업비", n: "시군 사업 수", emd: "읍면동 사업 위치 수" }[state.bg];
      h += "<hr><b>" + t + "</b><div class=\"ramp\">" + SEQ.map(function (c) { return '<i style="background:' + c + '"></i>'; }).join("") +
        '</div><div class="ramp-l"><span>' + BLABEL[state.bg][0] + "</span><span>" + BLABEL[state.bg][4] + "</span></div>" +
        '<div class="row" style="font-size:.72rem;color:#8b8280"><i style="width:12px;height:10px;border-radius:2px;background:' + NONE + ';border:1px solid #ddd;margin:0"></i>해당 사업 없음</div>';
    }
    $("gc-legend").innerHTML = h;
  }

  function controls() {
    var h = '<fieldset><legend>분야</legend>';
    FIELDS.forEach(function (f) {
      var n = P.filter(function (p) { return p.field === f.k; }).length;
      h += '<label class="fb-check"><input type="checkbox" data-f="' + f.k + '" checked>' +
        (f.shape === "line" ? '<span class="sw sw--line" style="background:' + f.c + '"></span>' : '<span class="sw" style="background:' + f.c + ';border-radius:' + (f.shape === "circle" ? "50%" : "3px") + '"></span>') +
        esc(f.k) + ' <span class="fb-fig__src">' + n + "</span></label>";
    });
    h += '</fieldset><fieldset><legend>공정</legend>';
    PHASES.forEach(function (p) {
      var n = P.filter(function (x) { return x.phase === p.k; }).length;
      h += '<label class="fb-check"><input type="checkbox" data-ph="' + p.k + '" checked><span class="sw" style="background:' + p.c + '"></span>' + p.k + ' <span class="fb-fig__src">' + n + "</span></label>";
    });
    h += '</fieldset><span class="gc-count" id="gc-count"></span>';
    $("gc-ctl-field").innerHTML = h;

    var h2 = '<fieldset><legend>자료</legend><button type="button" class="chip active" data-d="all">전체</button>';
    DEPTS.forEach(function (d) {
      var n = P.filter(function (p) { return p.dept === d; }).length;
      h2 += '<button type="button" class="chip" data-d="' + d + '">' + esc(d) + " " + n + "</button>";
    });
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
      applyFilter();
    });
    $("gc-ctl-more").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.dataset.d) {
        state.dept = b.dataset.d;
        b.parentNode.querySelectorAll("[data-d]").forEach(function (x) { x.classList.toggle("active", x === b); });
        applyFilter();
      }
      if (b.dataset.bg) {
        state.bg = b.dataset.bg;
        b.parentNode.querySelectorAll("[data-bg]").forEach(function (x) { x.classList.toggle("active", x === b); });
        styleBg();
      }
    });
    $("gc-emdl").addEventListener("change", function (e) { state.emdLines = e.target.checked; styleBg(); });
    $("gc-tiles").addEventListener("change", function (e) {
      state.tiles = e.target.checked;
      if (state.tiles) { L_.tiles.addTo(map); L_.tiles.bringToBack(); map.removeLayer(L_.ctx); }
      else { map.removeLayer(L_.tiles); L_.ctx.addTo(map); }
      styleBg();
    });
  }

  /* ---------- 막대 ---------- */
  function barRow(name, swatch, segs, total, maxTotal, val, tipHtml) {
    var w = maxTotal ? total / maxTotal * 100 : 0, inner = "";
    segs.forEach(function (s) { if (s.v > 0) inner += '<span style="width:' + (s.v / total * 100) + "%;background:" + s.c + '"></span>'; });
    return '<div class="gc-bar" data-tip="' + esc(tipHtml) + '"><span class="gc-bar__n">' + (swatch ? '<i style="background:' + swatch + '"></i>' : "") + esc(name) +
      '</span><span class="gc-bar__t"><span style="display:flex;width:' + w + '%;height:100%;background:none;margin:0">' + inner +
      "</span></span><span class=\"gc-bar__v\">" + val + "</span></div>";
  }
  function keys(id, list) {
    $(id).innerHTML = list.map(function (x) { return '<span><i style="background:' + x.c + '"></i>' + esc(x.k) + "</span>"; }).join("");
  }

  var fieldMode = "n";
  function fieldBars() {
    var tot = P.reduce(function (s, p) { return s + p.cost; }, 0);
    var rows = FIELDS.map(function (f) {
      var ps = P.filter(function (p) { return p.field === f.k; });
      return { f: f, n: ps.length, cost: ps.reduce(function (s, p) { return s + p.cost; }, 0) };
    });
    var key = fieldMode === "n" ? "n" : "cost";
    var mx = Math.max.apply(null, rows.map(function (r) { return r[key]; }));
    $("gc-field").innerHTML = rows.map(function (r) {
      var val = fieldMode === "n" ? r.n + "건" : fmt(eok(r.cost)) + "억";
      var tipH = "<b>" + r.f.k + "</b><br>" + r.n + "건 (" + (r.n / P.length * 100).toFixed(1) + "%)<br>사업비 " + won(r.cost) + " (" + (r.cost / tot * 100).toFixed(1) + "%)";
      return barRow(r.f.k, r.f.c, [{ v: 1, c: r.f.c }], 1, 1, val, tipH).replace('width:100%;height:100%;background:none', "width:" + (r[key] / mx * 100) + "%;height:100%;background:none");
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
      return barRow(g.k, null, segs, g.ps.length, g.ps.length, g.ps.length + "건", tipH);
    }).join("");
    bindTips($("gc-phase"));
  }

  var SIZE = [[0, 10000, "100억 미만"], [10000, 30000, "100~300억"], [30000, 50000, "300~500억"], [50000, 100000, "500~1,000억"], [100000, 1e12, "1,000억 이상"]];
  function sizeBars() {
    keys("gc-size-keys", FIELDS);
    var tot = P.reduce(function (s, p) { return s + p.cost; }, 0);
    var rows = SIZE.map(function (b) {
      var ps = P.filter(function (p) { return p.cost >= b[0] && p.cost < b[1]; });
      return { k: b[2], ps: ps, cost: ps.reduce(function (s, p) { return s + p.cost; }, 0) };
    });
    var mx = Math.max.apply(null, rows.map(function (r) { return r.ps.length; }));
    $("gc-size").innerHTML = rows.map(function (r) {
      var segs = FIELDS.map(function (f) { return { k: f.k, v: r.ps.filter(function (p) { return p.field === f.k; }).length, c: f.c }; });
      var tipH = "<b>" + r.k + "</b> " + r.ps.length + "건 · " + won(r.cost) + " (사업비의 " + (r.cost / tot * 100).toFixed(1) + "%)<br>" +
        segs.filter(function (s) { return s.v; }).map(function (s) { return s.k + " " + s.v + "건"; }).join(" · ");
      var sh = r.cost / tot * 100;
      return barRow(r.k, null, segs, r.ps.length, mx, r.ps.length + "건 (" + (sh < 1 ? sh.toFixed(1) : Math.round(sh)) + "%)", tipH);
    }).join("");
    var big = rows[4];
    $("gc-size-src").textContent = "1,000억 이상 " + big.ps.length + "건이 사업비의 " + Math.round(big.cost / tot * 100) + "%";
    bindTips($("gc-size"));
  }

  function regionBars() {
    keys("gc-reg-keys", FIELDS);
    var tot = P.reduce(function (s, p) { return s + p.cost; }, 0);
    var regs = ["남부", "북부"].map(function (r) {
      var ps = P.filter(function (p) { return p.region === r; });
      return { k: r, ps: ps, cost: ps.reduce(function (s, p) { return s + p.cost; }, 0) };
    });
    var mx = Math.max.apply(null, regs.map(function (r) { return r.ps.length; }));
    $("gc-region").innerHTML = regs.map(function (r) {
      var segs = FIELDS.map(function (f) { return { k: f.k, v: r.ps.filter(function (p) { return p.field === f.k; }).length, c: f.c }; });
      var tipH = "<b>경기 " + r.k + "</b> " + r.ps.length + "건 · " + won(r.cost) + "<br>" + segs.filter(function (s) { return s.v; }).map(function (s) { return s.k + " " + s.v; }).join(" · ");
      return barRow("경기 " + r.k, null, segs, r.ps.length, mx, r.ps.length + "건", tipH);
    }).join("");
    var area = { 남부: 0, 북부: 0 };
    SG.features.forEach(function (f) { area[f.properties.north ? "북부" : "남부"] += f.properties.area_km2; });
    $("gc-reg-meta").innerHTML = regs.map(function (r) {
      return "<dt>경기 " + r.k + "</dt><dd>" + r.ps.length + "건(" + (r.ps.length / P.length * 100).toFixed(1) + "%) · 사업비 " + won(r.cost) +
        "(" + (r.cost / tot * 100).toFixed(1) + "%) · 면적 100㎢당 " + (r.ps.length / area[r.k] * 100).toFixed(2) + "건</dd>";
    }).join("");
    bindTips($("gc-region"));
  }

  var sgMode = "cost", sgSort = { k: "cost", dir: -1 };
  function sgRows() {
    return SG.features.map(function (f) { return f.properties; }).filter(function (p) { return p.n > 0; });
  }
  function sgBars() {
    keys("gc-sg-keys", FIELDS);
    var rows = sgRows().sort(function (a, b) { return (b[sgMode] - a[sgMode]) || (b.n - a.n); });
    var mx = Math.max.apply(null, rows.map(function (r) { return r[sgMode]; }));
    var FK = { "도로": "road", "건축": "bld", "상하수도": "water", "하천·재해": "river", "철도": "rail" };
    $("gc-sg").innerHTML = rows.map(function (r) {
      /* 사업비 기준이면 분야별 사업비(여러 시군 사업은 나눠 담은 값)로, 사업 수 기준이면 분야별 건수로 칸을 나눕니다 */
      var segs = FIELDS.map(function (f) {
        var v = sgMode === "cost"
          ? P.filter(function (p) { return p.field === f.k && p.sg.indexOf(r.sg) >= 0; }).reduce(function (s, p) { return s + p.cost / p.sg.length; }, 0)
          : r[FK[f.k]];
        return { k: f.k, v: v, n: r[FK[f.k]], c: f.c };
      });
      var tipH = "<b>" + r.sg + "</b> " + (r.north ? "(북부)" : "(남부)") + "<br>" + r.n + "건 · " + fmt(eok(r.cost)) + "억<br>" +
        segs.filter(function (s) { return s.n; }).map(function (s) { return s.k + " " + s.n + "건" + (sgMode === "cost" ? " " + fmt(eok(s.v)) + "억" : ""); }).join(" · ") +
        "<br>설계 " + r.design + " · 조달 " + r.proc + " · 시공 " + r.cons;
      var tot = segs.reduce(function (a, x) { return a + x.v; }, 0);
      var html = barRow(r.sg, null, segs, tot, tot, sgMode === "cost" ? fmt(eok(r.cost)) + "억" : r.n + "건", tipH);
      return html.replace('width:100%;height:100%;background:none', "width:" + (r[sgMode] / mx * 100) + "%;height:100%;background:none");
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
        "</td><td>" + (r.road || "·") + "</td><td>" + (r.bld || "·") + "</td><td>" + (r.water || "·") + "</td><td>" + (r.river || "·") + "</td></tr>";
    }).join("");
    document.querySelectorAll("#fig4 th").forEach(function (th) {
      var b = th.querySelector("[data-k]"); if (!b) return;
      var on = b.dataset.k === sgSort.k;
      if (on) th.setAttribute("aria-sort", sgSort.dir > 0 ? "ascending" : "descending"); else th.removeAttribute("aria-sort");
      b.querySelector(".fb-sort__a").textContent = on ? (sgSort.dir > 0 ? "▲" : "▼") : "";
    });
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
      return '<tr data-id="' + p.id + '"><td class="num">' + p.id + "</td><td>" + esc(p.name) + '</td><td><span class="dot" style="background:' + FC[p.field].c + '"></span>' + esc(p.field) +
        "</td><td>" + esc(p.sg.join(", ")) + '</td><td class="num">' + fmt(eok(p.cost), 1) + '</td><td><span class="gc-ph ' + PC[p.phase].cls + '">' + p.phase +
        "</span></td><td>" + esc(p.dept) + "</td></tr>";
    }).join("");
    var cost = rows.reduce(function (s, p) { return s + p.cost; }, 0);
    $("gc-q-n").textContent = rows.length + "건 · " + won(cost);
    $("gc-list-src").textContent = "사업비 큰 순 · 지금 " + rows.length + "건";
    document.querySelectorAll("#fig5 th").forEach(function (th) {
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
      b.addEventListener("click", function () {
        fieldMode = b.dataset.fm;
        document.querySelectorAll("[data-fm]").forEach(function (x) { x.classList.toggle("on", x === b); });
        fieldBars();
      });
    });
    document.querySelectorAll("[data-sm]").forEach(function (b) {
      b.addEventListener("click", function () {
        sgMode = b.dataset.sm;
        document.querySelectorAll("[data-sm]").forEach(function (x) { x.classList.toggle("on", x === b); });
        sgBars();
      });
    });
    document.querySelectorAll("#fig4 [data-k]").forEach(function (b) {
      b.addEventListener("click", function () {
        var k = b.dataset.k;
        sgSort = { k: k, dir: sgSort.k === k ? -sgSort.dir : (k === "sg" ? 1 : -1) };
        sgTable();
      });
    });
    document.querySelectorAll("#fig5 [data-l]").forEach(function (b) {
      b.addEventListener("click", function () {
        var k = b.dataset.l;
        listSort = { k: k, dir: listSort.k === k ? -listSort.dir : (["name", "field", "sg", "dept", "phase", "id"].indexOf(k) >= 0 ? 1 : -1) };
        listRender();
      });
    });
    $("gc-q").addEventListener("input", function (e) { state.q = e.target.value.trim().toLowerCase(); applyFilter(); });
    $("gc-list").addEventListener("click", function (e) { var tr = e.target.closest("tr[data-id]"); if (tr) focusProject(+tr.dataset.id); });
  }

  Promise.all([get("projects.json"), get("sigun.json"), get("emd.json"), get("sido_ctx.json")]).then(function (r) {
    META = r[0].meta; P = r[0].projects; SG = r[1]; EMD = r[2]; CTX = r[3];
    kpis(); controls(); buildMap(); applyFilter();
    fieldBars(); phaseBars(); sizeBars(); regionBars(); sgBars(); sgTable(); wire();
    $("gc-busy").hidden = true;
  }).catch(function (e) {
    $("gc-busy").textContent = "자료를 불러오지 못했습니다: " + e.message;
    console.error(e);
  });
})();
