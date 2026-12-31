// ─── Contact 「Cost of Living」 — 카드 이용내역으로 본 생활비 ─────────────────
//
//  「달마다 얼마큼씩 쓰는지 … 사용하는 항목별로 통계를 내줘. 매달마다!
//    1년치를 한꺼번에 볼 수 있게 … 항목별로 1년치 그래프 … 선의 색을 달리해서
//    증가하는지 감소하는지 알 수 있게」
//
//  · 「📂 카드내역 읽기」 — 10.장보기/카드내역 의 엑셀(카드사 「이용내역조회」)을 이 브라우저가 읽습니다.
//  · 카드 내역은 **이 브라우저에만** 둡니다 (localStorage). 서버·GitHub 로 가지 않습니다.
//    카드번호 · 승인번호는 읽지도 않습니다.
//  · 관리자만 봅니다.
import { currentUser, myProfile } from "../../auth/auth.js";
import * as C from "./cost-parse.js?v=202612311530";
import * as FK from "./fs-keep.js?v=202609250900";

const XLSX_LIB = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm";
const OWNERS = ["whlove@gmail.com", "skyish76@gmail.com"];
const K_PRIV = "skyish-cost-priv";            // 가게 이름 규칙 (10.장보기/카드내역/가맹점분류.json)
const K_TX = "skyish-cost-tx", K_FIX = "skyish-cost-fix", K_HIDE = "skyish-cost-hide", K_META = "skyish-cost-meta";
const esc = (s) => String(s == null ? "" : s)
  .replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") || d; } catch (e) { return d; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const ymLabel = (ym) => (+ym.slice(5)) + "월";

export async function initCost(mountId = "costapp", sectionId = "costsec") {
  const mount = document.getElementById(mountId);
  if (!mount) return false;
  const section = document.getElementById(sectionId);
  const user = await currentUser();
  const me = user ? await myProfile().catch(() => null) : null;
  const mail = ((user && user.email) || "").toLowerCase();
  if (!((me && me.is_admin) || OWNERS.indexOf(mail) >= 0)) { if (section) section.remove(); else mount.remove(); return false; }

  let tx = get(K_TX, []), fix = get(K_FIX, {}), hide = get(K_HIDE, []), meta = get(K_META, {});
  C.setPrivate(get(K_PRIV, {}));
  tx.forEach((x) => { if (/^일시불/.test(x.c || "")) x.c = "삼성"; });      // 파일 이름을 못 알아보던 때 읽은 것
  let sel = "";                      // 펼쳐 볼 달 (YYYY-MM)
  /* 「흐름」 · 「지출 비율」 — 단추로 바꿔 봅니다 (이 브라우저에 기억) */
  let showTotal = true;
  let view = get("skyish-cost-view", "items");
  let shareYm = "";                  // 비율을 볼 달 ("" = 전체 기간)
  let focus = "";                    // 눌러서 강조한 항목 (상세가 아래에 펼쳐짐)
  let monCat = "";                   // 달 상세에서 펼친 항목
  let cellSel = "";                  // 표에서 누른 숫자 — "항목|달" (달이 비면 전체 기간)
  let animate = true;                // 처음 그릴 때만 선이 그려지는 움직임
  let lastX = null, lastStx = [];
  /* 「대분류」 · 「중분류」 — 그래프를 어느 묶음으로 볼지 (이 브라우저에 기억) */
  /* 기본은 중분류 — 「그냥 중분류로 그래프 만들어줘」 (예전 기억 「big」 은 새 열쇠로 버립니다) */
  let level = get("skyish-cost-level2", "small");
  const isG = (k) => String(k).startsWith("g:");
  const nameOf = (k) => isG(k) ? C.GROUP_NAME[k.slice(2)] : C.CAT_NAME[k];
  const colorOf = (k) => isG(k) ? C.GROUP_COLOR[k.slice(2)] : C.CAT_COLOR[k];
  const inFocus = (catK) => isG(focus) ? C.GROUP_OF[catK] === focus.slice(2) : catK === focus;

  mount.innerHTML =
    '<div class="col">' +
      '<div class="col__bar">' +
        '<button type="button" class="nbtn nbtn--go" id="colRead" title="10.장보기/카드내역 폴더의 엑셀을 읽습니다 (Shift 를 누른 채 누르면 폴더를 새로 고릅니다)">📂 카드내역 읽기</button>' +
        '<span class="col__meta" id="colMeta"></span>' +
      "</div>" +
      '<p class="col__note">카드 내역은 <b>이 컴퓨터 브라우저에만</b> 저장됩니다 — 서버나 GitHub 로 올라가지 않습니다. 카드번호·승인번호는 읽지 않습니다.</p>' +
      '<div class="col__cards" id="colCards"></div>' +
      '<p class="col__lag" id="colLag" hidden></p>' +
      '<div class="col__viewbar"><h3 class="gro__h" id="colViewH"></h3>' +
        '<span class="col__lv col__view" id="colView"><button type="button" data-view="items">1년 흐름</button>' +
        '<button type="button" data-view="share">지출 비율</button></span></div>' +
      '<div class="col__legend" id="colLegend"></div>' +
      '<div class="col__chart" id="colChart"></div>' +
      '<div id="colCat"></div>' +
      '<h3 class="gro__h">매달 항목별 <small>— 단위 천원 · 항목 이름을 누르면 그래프에서 그 선만 · <b>숫자를 누르면 가게와 이용내역</b> · 달을 누르면 그 달 자세히</small></h3>' +
      '<p class="col__how"><b>추세</b> = 최근 3달 한 달 평균이 그 앞 3달 한 달 평균보다 몇 % 늘었나(▲)·줄었나(▼). ' +
      '월별 증가율의 평균이 아닙니다 — 한 달씩은 오르내림이 커서 석 달씩 묶어 견줍니다. ±5% 안이면 「–」.</p>' +
      '<div class="col__tablewrap"><table class="col__table" id="colTable"></table></div>' +

      '<div id="colMonth"></div>' +
      '<div id="colGuideBox"></div>' +
      '<h3 class="gro__h">항목별 해당 가게 <small>— 대분류 · 중분류 · 이 기간에 쓴 가게 (많이 쓴 차례 · 금액은 천원)</small></h3>' +
      '<div class="col__tablewrap"><table class="col__shops" id="colShops"></table></div>' +
    "</div>";
  const $ = (id) => document.getElementById(id);

  function render() {
    /* 통계는 다 쓴 달만 — 진행 중인 달(예: 10.01~10.03)은 셈에서 뺍니다 */
    /* ① 모든 카드가 함께 있는 기간만 (한 카드만 있는 앞 달은 적게 보여서)  ② 다 쓴 달만 */
    const cp = C.commonPeriod(tx);
    const cc = C.completeOnly(cp.list);
    const stx = cc.list;
    const byCard = {};
    C.live(stx).forEach((x) => { if (x.a > 0) { const c = x.c || "카드"; byCard[c] = byCard[c] || { n: 0, a: 0 }; byCard[c].n++; byCard[c].a += x.a; } });
    const M = C.byMonth(stx, fix);
    if (!M.length) {
      $("colMeta").textContent = "";
      $("colCards").innerHTML = '<p class="gro__none">아직 읽은 카드 내역이 없습니다 — 「📂 카드내역 읽기」 로 10.장보기/카드내역 폴더를 골라 주세요.</p>';
      ["colLegend", "colChart", "colCat", "colTable", "colMonth", "colGuideBox", "colShops"].forEach((id) => { $(id).innerHTML = ""; });
      return;
    }
    const X = C.matrix(stx, fix, 12);
    lastStx = stx;
    const live = C.live(stx);
    $("colMeta").textContent = (meta.file ? meta.file + " · " : "") + live.length + "건 · " +
      live[live.length - 1].d.replace(/-/g, ".") + " ~ " + live[0].d.replace(/-/g, ".") +
      (meta.read ? " · 읽은 때 " + meta.read : "") +
      (Object.keys(byCard).length > 1 ? " · " + Object.entries(byCard).map(([c, v]) => c + " " + v.n + "건 " + C.man(v.a)).join(" + ") : "") +
      (cp.dropped.length ? " · " + cp.from.replace("-", ".") + " 전은 " + cp.dropped.map((q) => q.c + " " + q.n + "건").join(", ") +
        "만 있어 통계에서 뺐습니다 (모든 카드가 있는 달부터)" : "") +
      (cc.cut ? " · " + ymLabel(cc.cut.ym) + "(" + cc.cut.from.slice(5).replace("-", ".") + "~" + cc.cut.to.slice(5).replace("-", ".") +
        ", " + cc.cut.n + "건)은 아직 끝나지 않은 달이라 통계에서 뺐습니다" : "");

    const lag = C.lagging(stx);
    $("colLag").hidden = !lag.length;
    $("colLag").textContent = lag.map((q) => q.c + " 카드는 " + q.to.replace("-", ".") + " 까지만 있습니다").join(" · ") +
      " — 그 뒤 달은 실제보다 적게 보일 수 있습니다. 최근 내역을 폴더에 넣고 다시 읽어 주세요.";

    /* 요약 카드 */
    const cur = M[0], prev = M[1];
    const real = (X.partial ? X.totals.slice(0, -1) : X.totals).filter((v) => v > 0);
    const avg = real.reduce((a, b) => a + b, 0) / (real.length || 1);
    const year = M.filter((x) => x.ym.slice(0, 4) === cur.ym.slice(0, 4)).reduce((a, b) => a + b.total, 0);
    const pct = (a, b) => (a && b) ? (a.total - b.total) / (b.total || 1) : null;
    const arrow = (d, b) => d == null ? "" : (d >= 0 ? "▲ " : "▼ ") + Math.abs(Math.round(d * 100)) + "% (" + ymLabel(b.ym) + " 대비)";
    const diff = pct(cur, prev), diff2 = pct(prev, M[2]);
    $("colCards").innerHTML =
      card(cur.ym.slice(0, 4) + "년 " + ymLabel(cur.ym) + " (다 쓴 마지막 달)", C.man(cur.total), cur.n + "건 · " + arrow(diff, prev)) +
      card(prev ? ymLabel(prev.ym) : "지난달", prev ? C.man(prev.total) : "—",
           arrow(diff2, M[2])) +
      card("월평균 (최근 " + real.length + "달)", C.man(avg), "") +
      card(cur.ym.slice(0, 4) + "년 합계", C.man(year), M.filter((x) => x.ym.startsWith(cur.ym.slice(0, 4))).length + "달");

    const V = level === "big" ? C.groupMatrix(X) : X;
    lastX = V;
    drawView(V); drawCat(); drawTable(X); drawMonth(); drawGuide(); drawShops();
  }
  const card = (h, v, s) => '<div class="col__card"><span>' + esc(h) + "</span><b>" + esc(v) + "</b><small>" + esc(s) + "</small></div>";

  function drawView(V) {
    const shr = view === "share";
    $("colView").querySelectorAll("button").forEach((b) => {
      const on = b.dataset.view === view; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on);
    });
    $("colViewH").innerHTML = shr ? "항목별 지출 비율 <small>— 달을 고르면 그 달 비율 · 항목을 누르면 상세</small>"
      : "항목별 1년 흐름 <small>— 마우스를 올리면 그 달 금액 · 선을 누르면 그 항목 상세 · 아래 단추로 선 끄고 켜기</small>";
    drawLegend(V);
    if (shr) drawShare(V); else drawChart(V);
  }

  /* 지출 비율 — 전체 기간 또는 한 달을 100% 로 */
  function drawShare(X) {
    const i = X.months.indexOf(shareYm);
    if (i < 0) shareYm = "";
    const rows = X.rows.map((r) => ({ k: r.k, v: i < 0 ? r.sum : r.vals[i] })).filter((r) => r.v > 0).sort((a, b) => b.v - a.v);
    const tot = rows.reduce((a, r) => a + r.v, 0) || 1, p = (v) => 100 * v / tot;
    $("colChart").innerHTML =
      '<div class="col__shr"><div class="col__shm"><button type="button" data-shm="" class="' + (shareYm ? "" : "on") + '">전체</button>' +
        X.months.map((ym) => '<button type="button" data-shm="' + ym + '" class="' + (ym === shareYm ? "on" : "") + '">' + ymLabel(ym) + "</button>").join("") +
        "<b>" + C.man(tot) + "</b></div>" +
      '<div class="col__strip">' + rows.map((r) => '<i title="' + esc(nameOf(r.k) + " " + p(r.v).toFixed(1) + "%") + '" style="width:' + p(r.v).toFixed(2) + "%;background:" + colorOf(r.k) + '">' +
        (p(r.v) >= 5 ? Math.round(p(r.v)) + "%" : "") + "</i>").join("") + "</div>" +
      rows.map((r) => '<button type="button" class="col__shrow' + (focus === r.k ? " on" : "") + '" data-shk="' + r.k + '"><span>' + esc(nameOf(r.k)) + "</span>" +
        '<u><i style="width:' + (100 * r.v / rows[0].v).toFixed(1) + "%;background:" + colorOf(r.k) + '"></i></u>' +
        "<b>" + p(r.v).toFixed(1) + "%</b><small>" + C.man(r.v) + "</small></button>").join("") + "</div>";
  }

  /* 지출 점검 — 달마다 과했던 것 · 줄이는 방법 (셈은 cost-parse.js 의 advise) */
  function drawGuide() {
    const box = $("colGuideBox"), A = C.advise(lastStx, fix);
    if (!A) { box.innerHTML = ""; return; }
    const m0 = (v) => Math.round(v / 10000).toLocaleString("ko-KR") + "만원";
    const dot = (k) => '<i style="background:' + C.CAT_COLOR[k] + '"></i>';
    box.innerHTML =
      '<h3 class="gro__h">지출 점검 <small>— 달마다 평소보다 많이 쓴 항목 · 달을 누르면 그 달 자세히</small></h3>' +
      '<p class="col__how"><b>평소</b> = 그 항목의 달별 금액을 줄 세웠을 때 가운데 값. 평소의 1.5배가 넘고 10만원 이상 더 쓴 항목만 짚습니다 (많이 넘은 차례로 셋까지).</p>' +
      '<div class="col__ovs">' + A.months.map((q) =>
        '<div class="col__ov"><button type="button" data-ym="' + q.ym + '"><b>' + ymLabel(q.ym) + "</b><span>" + m0(q.total) + "</span>" +
          '<small class="' + (q.diff > 0 ? "up" : "down") + '">' + (Math.abs(q.diff) < 50000 ? "평소와 비슷" : "평소보다 " + (q.diff > 0 ? "+" : "−") + m0(Math.abs(q.diff))) + "</small></button>" +
          (q.over.length ? "<ul>" + q.over.map((o) =>
            "<li>" + dot(o.k) + "<b>" + esc(C.CAT_NAME[o.k]) + "</b> " + m0(o.v) + " <em>(평소 " + m0(o.med) + ")</em>" +
            "<small>" + o.shops.map((s) => esc(s.m) + " " + m0(s.a) + (s.n > 1 ? " · " + s.n + "번" : "")).join(", ") + "</small></li>").join("") + "</ul>"
            : '<p class="gro__none">크게 넘은 항목이 없습니다.</p>') + "</div>").join("") + "</div>" +
      (A.save.length ?
        '<h3 class="gro__h">줄이는 가이드 <small>— 월 한도를 지켰다면 ' + A.months.length + "달 동안 약 " + m0(A.saveSum) + " 덜 썼습니다</small></h3>" +
        '<p class="col__how"><b>월 한도</b> = 평소 금액을 만원 단위로 올린 것. 지난 달들의 절반은 이미 지킨 금액이라 무리한 목표가 아닙니다. 의료·학회·교통·여행은 필요에 따라 달라 뺐습니다.</p>' +
        '<div class="col__tablewrap"><table class="col__ruletab col__guide"><thead><tr><th>항목</th><th>월평균</th><th>월 한도</th><th>넘은 달</th><th>줄일 수 있던 금액</th><th>이렇게</th></tr></thead><tbody>' +
        A.save.map((s) => "<tr><th>" + dot(s.k) + esc(C.CAT_NAME[s.k]) + '</th><td class="n">' + m0(s.avg) + '</td><td class="n"><b>' + m0(s.cap) + '</b></td><td class="n">' +
          s.times + '달</td><td class="n">' + m0(s.save) + "</td><td>" + esc(C.TIPS[s.k]) + "</td></tr>").join("") +
        "</tbody></table></div>" +
        '<ol class="col__steps">' +
          "<li><b>월초</b> 위 한도를 다음 달 예산으로 정합니다 — 모두 더해 한 달 " + m0(A.save.reduce((a, s) => a + s.cap, 0)) + " (지금 월평균 " + m0(A.save.reduce((a, s) => a + s.avg, 0)) + ").</li>" +
          "<li><b>매주</b> 카드 앱에서 이번 달 합계를 한 번 봅니다. 셋째 주 전에 한도의 70%를 넘은 항목은 그 달엔 멈춥니다.</li>" +
          "<li><b>10만원 넘는 결제</b>는 하루 뒤에 정합니다 — 많이 쓴 달은 대개 큰 결제 몇 건이 만듭니다.</li>" +
          "<li><b>월말</b> 카드 내역을 다시 읽어, 가장 많이 넘은 항목 하나만 골라 다음 달에 줄입니다.</li></ol>" : "") +
      (A.taxi.n > 0 ? '<p class="col__desc"><b>택시</b> ' + A.taxi.n + "번 · " + m0(A.taxi.a) + (A.taxi.nn > 0 ? " — 그중 밤 10시~새벽 4시 " + A.taxi.nn + "번 · " + m0(A.taxi.na) : "") +
        ". 세 번에 한 번만 대중교통으로 바꾸면 약 " + m0(A.taxi.a / 3) + " 줄어듭니다.</p>" : "");
  }

  function drawLegend(X) {
    const sw = '<span class="col__lv"><button type="button" data-lv="big" class="' + (level === "big" ? "on" : "") + '">대분류</button>' +
      '<button type="button" data-lv="small" class="' + (level === "small" ? "on" : "") + '">중분류</button></span>';
    const all = X.rows.reduce((a, r) => a + r.sum, 0) || 1;
    $("colLegend").innerHTML = view === "share" ? sw : sw +
      '<button type="button" data-k="__total" class="' + (showTotal ? "on" : "") + '"><i style="background:#1c1a19"></i>합계</button>' +
      X.rows.map((r) => '<button type="button" data-k="' + r.k + '" class="' + (hide.indexOf(r.k) < 0 ? "on" : "") + '">' +
        '<i style="background:' + colorOf(r.k) + '"></i>' + esc(nameOf(r.k)) + " <em>" + (100 * r.sum / all).toFixed(1) + "%</em></button>").join("");
  }

  /* 선 그래프 — 손으로 그린 SVG (바깥 라이브러리 없이) */
  function drawChart(X) {
    const W = 920, H = 340, L = 56, R = 104, T = 16, B = 34;      // 오른쪽은 항목 이름 자리
    const lines = X.rows.filter((r) => hide.indexOf(r.k) < 0).map((r) => ({ k: r.k, vals: r.vals, color: colorOf(r.k), w: isG(r.k) ? 3 : 2.4 }));
    if (showTotal) lines.unshift({ k: "__total", vals: X.totals, color: "#1c1a19", w: 1.8, dash: "6 5" });
    const max = Math.max(1, ...lines.flatMap((l) => l.vals));
    const step = niceStep(max / 4);
    const top = Math.ceil(max / step) * step;
    const x = (i) => L + (W - L - R) * (X.months.length === 1 ? 0.5 : i / (X.months.length - 1));
    const y = (v) => T + (H - T - B) * (1 - Math.max(0, v) / top);
    let g = "";
    for (let v = 0; v <= top + 1; v += step) {
      g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" class="grid"/>' +
           '<text x="' + (L - 6) + '" y="' + (y(v) + 4) + '" class="ylab">' + (v / 10000).toLocaleString("ko-KR") + "만</text>";
    }
    X.months.forEach((ym, i) => {
      g += '<text x="' + x(i) + '" y="' + (H - 10) + '" class="xlab">' + ymLabel(ym) + "</text>";
    });
    g += '<line class="guide" id="colGuide" x1="0" x2="0" y1="' + T + '" y2="' + (H - B) + '" visibility="hidden"/>';
    g += '<rect class="hover" x="' + L + '" y="' + T + '" width="' + (W - L - R) + '" height="' + (H - T - B) + '"/>';
    /* 선 끝(마지막 달)에 항목 이름 — 겹치지 않게 위아래로 벌리고, 가는 줄로 제 선과 잇습니다 */
    const lastI = X.months.length - 1, gap = Math.min(14, (H - T - 14) / Math.max(1, lines.length)), labY = {};
    const labs = lines.map((l) => ({ k: l.k, y: y(l.vals[lastI]) })).sort((a, b) => a.y - b.y);
    labs.forEach((q, i) => { if (i) q.y = Math.max(q.y, labs[i - 1].y + gap); });
    for (let i = labs.length - 1, lim = H - B + 6; i >= 0; i--) { labs[i].y = Math.min(labs[i].y, lim); lim = labs[i].y - gap; }
    labs.forEach((q) => { labY[q.k] = q.y; });
    lines.forEach((l) => {
      const ex = x(lastI), ey = y(l.vals[lastI]), ly = labY[l.k];
      const pts = l.vals.map((v, i) => x(i) + "," + y(v)).join(" ");
      const dim = focus && focus !== l.k ? " dim" : "", on = focus === l.k ? " on" : "";
      g += '<g class="ln' + dim + on + '" data-k="' + l.k + '">' +
        '<polyline class="hit" points="' + pts + '"/>' +
        '<polyline class="draw" points="' + pts + '" fill="none" stroke="' + l.color + '" stroke-width="' + (on ? l.w + 1.6 : l.w) + '"' +
          (l.dash ? ' stroke-dasharray="' + l.dash + '"' : "") + ' stroke-linejoin="round" stroke-linecap="round"/>' +
        l.vals.map((v, i) => v ? '<circle cx="' + x(i) + '" cy="' + y(v) + '" r="' + (on ? 4.5 : 3.2) + '" fill="' + l.color + '"/>' : "").join("") +
        '<path class="lead" d="M' + (ex + 5) + " " + ey + "L" + (ex + 15) + " " + ly + '" stroke="' + l.color + '"/>' +
        '<text class="lname" x="' + (ex + 18) + '" y="' + (ly + 3.8) + '" fill="' + l.color + '">' + esc(l.k === "__total" ? "합계" : nameOf(l.k)) + "</text>" +
        "</g>";
    });
    $("colChart").innerHTML =
      '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="항목별 1년 지출 그래프">' + g + "</svg>" +
      '<div class="col__tip" id="colTip" hidden></div>';

    const svg = $("colChart").querySelector("svg");
    /* 처음 그릴 때 — 선이 왼쪽에서 오른쪽으로 그려집니다 */
    if (animate) {
      animate = false;
      svg.querySelectorAll("polyline.draw").forEach((pl, i) => {
        if (pl.getAttribute("stroke-dasharray")) return;          // 점선(합계)은 그대로
        const len = pl.getTotalLength ? pl.getTotalLength() : 0;
        if (!len) return;
        pl.style.strokeDasharray = len; pl.style.strokeDashoffset = len;
        pl.getBoundingClientRect();
        pl.style.transition = "stroke-dashoffset 1.1s cubic-bezier(.22,.61,.36,1) " + (i * 0.05) + "s";
        pl.style.strokeDashoffset = "0";
        pl.addEventListener("transitionend", () => { pl.style.strokeDasharray = ""; pl.style.transition = ""; }, { once: true });
      });
    }

    /* 마우스를 올리면 — 가까운 달의 세로선과 그 달 금액들 */
    const tip = $("colTip"), guide = $("colGuide");
    const toSvg = (ev) => {
      const m = svg.getScreenCTM && svg.getScreenCTM();
      if (!m) return null;
      const p = svg.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY;
      return p.matrixTransform(m.inverse());
    };
    const show = (ev) => {
      const p = toSvg(ev); if (!p) return;
      const n = X.months.length;
      const i = Math.max(0, Math.min(n - 1, Math.round((p.x - L) / ((W - L - R) / Math.max(1, n - 1)))));
      guide.setAttribute("x1", x(i)); guide.setAttribute("x2", x(i)); guide.setAttribute("visibility", "visible");
      const rows = lines.filter((l) => l.k !== "__total" && (!focus || l.k === focus))   // 총액은 달 옆에
        .map((l) => ({ k: l.k, v: l.vals[i], c: l.color })).filter((r) => r.v)
        .sort((a, b) => (a.k === "__total" ? -1 : b.k === "__total" ? 1 : b.v - a.v));
      tip.innerHTML = "<b>" + X.months[i].slice(0, 4) + "년 " + ymLabel(X.months[i]) + '<em class="col__tipt">' + C.won(X.totals[i]) + "</em></b>" + rows.map((r) =>
        '<span class="' + (r.k === "__total" ? "tot" : "") + '"><i style="background:' + r.c + '"></i>' +
        esc(r.k === "__total" ? "합계" : nameOf(r.k)) + "<em>" + C.won(r.v) + "</em><small>" + (100 * r.v / (X.totals[i] || 1)).toFixed(1) + "%</small></span>").join("");
      tip.hidden = false;
      const box = $("colChart").getBoundingClientRect();
      const left = ev.clientX - box.left + 14;
      tip.style.left = Math.max(4, Math.min(left, box.width - tip.offsetWidth - 8)) + "px";
      tip.style.top = Math.max(6, ev.clientY - box.top - tip.offsetHeight / 2) + "px";
    };
    const hideTip = () => { tip.hidden = true; guide.setAttribute("visibility", "hidden"); };
    const hover = svg.querySelector("rect.hover");
    hover.addEventListener("mousemove", show);
    hover.addEventListener("mouseleave", hideTip);
    svg.querySelectorAll("g.ln").forEach((gEl) => {
      gEl.addEventListener("mousemove", show);
      gEl.addEventListener("mouseleave", hideTip);
      gEl.addEventListener("click", () => {
        const k = gEl.dataset.k;
        if (k === "__total") return;
        focus = focus === k ? "" : k;
        render();
        if (focus) $("colCat").scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
    });
  }

  /* 항목 상세 — 선을 누르면 */
  function drawCat() {
    const box = $("colCat");
    const X = lastX;
    if (!focus || !X) { box.innerHTML = ""; return; }
    const r = X.rows.find((q) => q.k === focus);
    if (!r) { focus = ""; box.innerHTML = ""; return; }
    const color = colorOf(focus);
    const vals = r.vals;
    const maxV = Math.max(1, ...vals);
    const hi = vals.indexOf(Math.max(...vals));
    const nz = vals.map((v, i) => [v, i]).filter((q) => q[0] > 0);
    const lo = nz.length ? nz.reduce((a, b) => (b[0] < a[0] ? b : a))[1] : -1;
    const total = X.totals.reduce((a, b) => a + b, 0);
    const merch = C.byMerchant(lastStx, fix).filter((m) => inFocus(m.k)).slice(0, 12);
    /* 대분류면 그 안의 중분류가 얼마씩인지 */
    const subs = isG(focus) ? (r.subs || []).slice().sort((a, b) => b.sum - a.sum) : [];
    const tcls = r.trend == null ? "" : r.trend > 0.05 ? "up" : r.trend < -0.05 ? "down" : "";
    const trend = r.trend == null ? "—" : (Math.abs(r.trend) < 0.05 ? "비슷함"
      : (r.trend > 0 ? "▲ " : "▼ ") + Math.round(Math.abs(r.trend) * 100) + "%");
    box.innerHTML =
      '<div class="col__cat" style="--c:' + color + '">' +
        '<div class="col__cathead"><i></i><b>' + esc(nameOf(focus)) + "</b>" +
          (isG(focus) ? "<small>" + esc(C.GROUPS.find((G) => G.g === focus.slice(2)).ks.map((k) => C.CAT_NAME[k]).join(" · ")) + "</small>" : "") +
          '<button type="button" class="nbtn nmini" id="colCatX">전체 보기</button></div>' +
        '<div class="col__catnums">' +
          "<div><span>합계</span><b>" + C.man(r.sum) + "</b><small>전체의 " + Math.round(100 * r.sum / (total || 1)) + "%</small></div>" +
          "<div><span>월평균</span><b>" + C.man(r.avg) + "</b><small>" + X.months.length + "달</small></div>" +
          "<div><span>가장 많이 쓴 달</span><b>" + ymLabel(X.months[hi]) + "</b><small>" + C.won(vals[hi]) + "</small></div>" +
          "<div><span>가장 적게 쓴 달</span><b>" + (lo >= 0 ? ymLabel(X.months[lo]) : "—") + "</b><small>" + (lo >= 0 ? C.won(vals[lo]) : "") + "</small></div>" +
          '<div><span>추세</span><b class="' + tcls + '">' + trend + "</b><small>최근 3달 vs 그 앞 3달</small></div>" +
        "</div>" +
        '<div class="col__catbars">' + vals.map((v, i) =>
          '<button type="button" data-ym="' + X.months[i] + '" title="' + esc(ymLabel(X.months[i]) + " · " + C.won(v) + " — 누르면 그 달 상세") + '">' +
          '<em>' + (v ? Math.round(v / 10000) + "만" : "") + "</em>" +
          '<i style="height:' + (100 * v / maxV).toFixed(1) + '%"></i>' +
          "<span>" + ymLabel(X.months[i]) + "</span></button>").join("") + "</div>" +
        (subs.length ? '<h4 class="col__h4">중분류</h4><div class="col__bars">' + subs.map((q) =>
          '<div class="col__barrow"><span>' + esc(C.CAT_NAME[q.k]) + '</span><div><i style="width:' + (100 * q.sum / (subs[0].sum || 1)).toFixed(1) +
          "%;background:" + C.CAT_COLOR[q.k] + '"></i></div><b>' + C.man(q.sum) + "</b><small>" + Math.round(100 * q.sum / (r.sum || 1)) + "%</small></div>").join("") + "</div>" : "") +
        (!isG(focus) ? '<p class="col__desc">' + esc(C.DESC[focus] || "") + "</p>" : "") +
        '<h4 class="col__h4">' + esc(nameOf(focus)) + "에서 많이 쓴 곳</h4>" +
        (merch.length ? '<ol class="col__merch">' + merch.map((m) =>
          "<li><span>" + esc(m.m) + "</span><small>" + (isG(focus) ? esc(C.CAT_NAME[m.k]) + " · " : "") + m.n + "번</small><b>" + C.won(m.a) + "</b></li>").join("") + "</ol>"
          : '<p class="gro__none">—</p>') +
      "</div>";
    $("colCatX").addEventListener("click", () => { focus = ""; render(); });
  }
  function niceStep(v) {
    const p = Math.pow(10, Math.floor(Math.log10(v || 1)));
    const n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
  }

  function drawTable(X) {
    const trend = (t) => t == null ? "" : (Math.abs(t) < 0.05 ? '<span class="tr flat">–</span>'
      : '<span class="tr ' + (t > 0 ? "up" : "down") + '">' + (t > 0 ? "▲" : "▼") + Math.round(Math.abs(t) * 100) + "%</span>");
    const num = (k, ym, v) => v ? '<button type="button" class="col__num' + (cellSel === k + "|" + ym ? " on" : "") + '" data-cell="' + k + "|" + ym +
      '" title="' + C.won(v) + ' — 눌러서 가게와 내역 보기">' + cell(v) + "</button>" : cell(v);
    const open = (k) => cellSel && cellSel.split("|")[0] === k
      ? '<tr class="col__open"><td colspan="' + (X.months.length + 4) + '">' + cellDetail(k, cellSel.split("|")[1]) + "</td></tr>" : "";
    const cell = (v) => v ? Math.round(v / 1000).toLocaleString("ko-KR") : '<span class="z">·</span>';
    const GX = C.groupMatrix(X);
    /* 왼쪽 칸 — 이름 + 들어가는 것 + 예시 (작은 글씨) */
    const left = (r, kind) => {
      let sub = "";
      if (kind === "sub" || (kind === "big" && r.subs.length === 1)) {
        const k = kind === "sub" ? r.k : r.subs[0].k;
        sub = '<small class="col__d">' + esc(C.DESC[k] || "") + "</small>" +
              "";
      } else if (kind === "big") {
        sub = '<small class="col__d">' + esc(r.subs.slice().sort((a, b) => b.sum - a.sum).map((q) => C.CAT_NAME[q.k]).join(" · ")) + "</small>";
      }
      return '<th><button type="button" class="col__rowk" data-fk="' + r.k + '" title="눌러서 그래프에서 이 선만 보기">' +
        '<i style="background:' + colorOf(r.k) + '"></i>' + esc(nameOf(r.k)) + "</button>" + sub + "</th>";
    };
    const allSum = X.totals.reduce((a, b) => a + b, 0) || 1;
    const row = (r, kind) => '<tr class="' + kind + (focus === r.k ? " on" : "") + '">' + left(r, kind) +
      r.vals.map((v, i) => "<td>" + num(r.k, X.months[i], v) + "</td>").join("") +
      "<td>" + num(r.k, "", r.avg) + "</td><td>" + (100 * r.sum / allSum).toFixed(1) + "%</td><td>" + trend(r.trend) + "</td></tr>" + open(r.k);
    $("colTable").innerHTML =
      '<thead><tr><th>항목 <small>— 들어가는 것 (가게는 맨 아래 표)</small></th>' + X.months.map((ym) =>
        '<th><button type="button" data-ym="' + ym + '" class="' + (sel === ym ? "on" : "") + '">' + ymLabel(ym) + "</button></th>").join("") +
      '<th>월평균</th><th title="전체 기간 합계에서 차지하는 몫">비율</th><th title="최근 3달 한 달 평균 vs 그 앞 3달 한 달 평균">추세</th></tr></thead><tbody>' +
      GX.rows.map((G) => row(G, "big") +
        (G.subs.length > 1 ? G.subs.slice().sort((a, b) => b.sum - a.sum).map((q) => row(q, "sub")).join("") : "")).join("") +
      '</tbody><tfoot><tr><th>합계</th>' + X.totals.map((v, i) => "<td>" + num("*", X.months[i], v) + "</td>").join("") +
      "<td>" + cell(X.totals.filter((v) => v).reduce((a, b) => a + b, 0) / (X.totals.filter((v) => v).length || 1)) + "</td><td>100%</td><td></td></tr>" + open("*") + "</tfoot>";
  }

  /* 표의 숫자를 누르면 — 달이면 그 달 이용내역, 월평균이면 전체 기간의 가게별 합계 */
  function cellDetail(k, ym) {
    const all = lastStx.filter((x) => {
      if (ym && !x.d.startsWith(ym)) return false;
      const c = C.category(x.m, fix);
      return k === "*" || (isG(k) ? C.GROUP_OF[c] === k.slice(2) : c === k);
    });
    const total = all.reduce((a, x) => a + x.a, 0), name = k === "*" ? "모든 항목" : nameOf(k);
    /* 전체취소는 원래 결제와 짝지어 함께 뺍니다 */
    const list = all.slice();
    let gone = 0;
    all.filter((x) => x.x === 1 && x.a < 0).forEach((n) => {
      const i = list.findIndex((p) => p.a === -n.a && p.m === n.m && p.d === n.d && p.t === n.t);
      if (i < 0) return;
      list.splice(i, 1); list.splice(list.indexOf(n), 1); gone++;
    });
    const head = '<div class="col__ohead"><b>' + (ym ? ym.slice(0, 4) + "년 " + ymLabel(ym) : "전체 기간") + " · " + esc(name) + "</b> " + C.won(total) +
      (ym ? " · " + list.length + "건" : "") + (gone ? " <small>(취소된 결제 " + gone + "건은 뺐습니다)</small>" : "") +
      '<button type="button" class="nbtn nmini" data-cellx="1">닫기</button></div>';
    if (!ym) {
      const ms = C.byMerchant(all, fix), top = ms.slice(0, 60);
      return head + '<table class="col__olist">' + top.map((m) => "<tr><td>" + esc(m.m) + "</td><td>" + esc(C.CAT_NAME[m.k]) + "</td><td class=\"n\">" + m.n + '번</td><td class="n"><b>' + C.won(m.a) + "</b></td></tr>").join("") + "</table>" +
        (ms.length > top.length ? '<p class="col__desc">많이 쓴 60곳만 보입니다 (모두 ' + ms.length + "곳).</p>" : "");
    }
    return head + '<table class="col__olist">' + list.sort((a, b) => b.a - a.a).map((x) =>
      "<tr><td>" + esc(x.d.slice(5).replace("-", ".")) + " " + esc(x.t) + "</td><td>" + esc(x.m) + (x.c ? ' <small class="col__card">' + esc(x.c) + "</small>" : "") +
      '</td><td class="n"><b>' + C.won(x.a) + "</b>" + (x.x === 2 ? " <small>(부분취소)</small>" : "") + '</td><td><select data-m="' + esc(x.m) + '" title="갈래 바꾸기 — 같은 가게는 앞으로도 그 갈래">' +
      C.CATS.map((c) => '<option value="' + c.k + '"' + (c.k === C.category(x.m, fix) ? " selected" : "") + ">" + esc(c.name) + "</option>").join("") + "</select></td></tr>").join("") + "</table>";
  }

  /* 대분류 / 중분류 / 해당 가게 — 「각 항목별 해당하는 가게 명은 따로 맨 아래쪽에 표를 만들어서」 */
  function drawShops() {
    const merch = C.byMerchant(lastStx, fix);
    const nice = (m) => m.replace(/\s*\(?주식회사\)?\s*|\(주\)\s*|\(유\)\s*|\(사\)\s*/g, " ").replace(/\s+/g, " ").trim();
    const sumK = {};
    merch.forEach((m) => { sumK[m.k] = (sumK[m.k] || 0) + m.a; });
    const groups = C.GROUPS.map((G) => ({ G, ks: G.ks.filter((k) => sumK[k]).sort((a, b) => sumK[b] - sumK[a]) }))
      .filter((x) => x.ks.length)
      .sort((a, b) => b.ks.reduce((t, k) => t + sumK[k], 0) - a.ks.reduce((t, k) => t + sumK[k], 0));
    $("colShops").innerHTML =
      "<thead><tr><th>대분류</th><th>중분류</th><th>해당 가게</th></tr></thead><tbody>" +
      groups.map(({ G, ks }) => ks.map((k, j) => {
        const list = merch.filter((m) => m.k === k);
        return "<tr>" +
          (j === 0 ? '<th rowspan="' + ks.length + '" class="g" style="border-left:4px solid ' + G.color + '">' + esc(G.name) +
            "<small>" + C.man(ks.reduce((t, q) => t + sumK[q], 0)) + "</small></th>" : "") +
          '<td class="k"><i style="background:' + C.CAT_COLOR[k] + '"></i>' + esc(C.CAT_NAME[k]) +
            "<small>" + C.man(sumK[k]) + " · " + list.length + "곳</small></td>" +
          '<td class="shops">' + list.map((m) => '<span title="' + esc(m.m + " · " + m.n + "번 · " + C.won(m.a)) + '">' + esc(nice(m.m)) +
            " <em>" + Math.round(m.a / 1000).toLocaleString("ko-KR") + "</em></span>").join("") + "</td></tr>";
      }).join("")).join("") + "</tbody>";
  }

  /* 달 하나 자세히 — 항목 막대 · 많이 쓴 곳 · 내역 (갈래를 바꾸면 그 가맹점은 앞으로도 그 갈래) */
  function drawMonth() {
    const box = $("colMonth");
    if (!sel) { box.innerHTML = ""; return; }
    const list = C.completeOnly(C.commonPeriod(tx).list).list.filter((x) => x.d.startsWith(sel));
    const total = list.reduce((a, b) => a + b.a, 0);
    const cats = {};
    list.forEach((x) => { const k = C.category(x.m, fix); cats[k] = (cats[k] || 0) + x.a; });
    const ranked = Object.entries(cats).sort((a, b) => b[1] - a[1]);
    const merch = C.byMerchant(list, fix).slice(0, 12);
    box.innerHTML =
      '<div class="col__month"><h3 class="gro__h">' + sel.slice(0, 4) + "년 " + ymLabel(sel) + " — " + C.won(total) + " · " + list.length + "건" +
        ' <button type="button" class="nbtn nmini" id="colClose">닫기</button></h3>' +
      '<p class="col__how">항목을 누르면 결제 내역이 금액이 큰 순서로 펼쳐집니다.</p>' +
      '<div class="col__bars">' + ranked.map(([k, v]) =>
        '<div class="col__barrow col__barbtn' + (monCat === k ? " on" : "") + '" role="button" tabindex="0" aria-expanded="' + (monCat === k) + '" data-mk="' + k + '"><span>' + esc(C.CAT_NAME[k]) + '</span><div><i style="width:' + (100 * v / (ranked[0][1] || 1)).toFixed(1) +
        "%;background:" + C.CAT_COLOR[k] + '"></i></div><b>' + C.won(v) + "</b><small>" + Math.round(100 * v / (total || 1)) + "%</small></div>" +
        (monCat === k ? '<div class="col__mopen">' + cellDetail(k, sel) + "</div>" : "")).join("") + "</div>" +
      '<h4 class="col__h4">많이 쓴 곳</h4><ol class="col__merch">' + merch.map((m) =>
        "<li><span>" + esc(m.m) + "</span><small>" + esc(C.CAT_NAME[m.k]) + " · " + m.n + "번</small><b>" + C.won(m.a) + "</b></li>").join("") + "</ol>" +
      '<details class="col__tx"><summary>이 달 내역 ' + list.length + "건 — 갈래가 틀리면 고르개로 바꿔 주세요 (같은 가맹점은 앞으로도 그 갈래)</summary>" +
      "<table>" + list.map((x) => "<tr><td>" + esc(x.d.slice(5).replace("-", ".")) + " " + esc(x.t) + "</td><td>" + esc(x.m) + (x.c ? ' <small class="col__card">' + esc(x.c) + "</small>" : "") + "</td><td class=\"n\">" +
        C.won(x.a) + (x.x === 2 ? " <small>(부분취소)</small>" : "") + '</td><td><select data-m="' + esc(x.m) + '">' +
        C.CATS.map((c) => '<option value="' + c.k + '"' + (c.k === C.category(x.m, fix) ? " selected" : "") + ">" + esc(c.name) + "</option>").join("") +
        "</select></td></tr>").join("") + "</table></details></div>";
  }

  mount.addEventListener("click", (e) => {
    const cb = e.target.closest("button[data-cell]");
    if (cb) { cellSel = cellSel === cb.dataset.cell ? "" : cb.dataset.cell; render(); return; }
    if (e.target.closest("[data-cellx]")) { if (e.target.closest(".col__mopen")) monCat = ""; else cellSel = ""; render(); return; }
    const mk = e.target.closest("[data-mk]");
    if (mk) { monCat = monCat === mk.dataset.mk ? "" : mk.dataset.mk; render(); return; }
    const rk = e.target.closest("button.col__rowk");
    if (rk) {
      const k = rk.dataset.fk;
      const want = isG(k) ? "big" : "small";
      if (level !== want) { level = want; put("skyish-cost-level2", level); }
      const hi = hide.indexOf(k); if (hi >= 0) { hide.splice(hi, 1); put(K_HIDE, hide); }   // 꺼 둔 선이면 다시 켭니다
      if (view !== "items") { view = "items"; put("skyish-cost-view", view); }     // 항목을 고르면 항목별 그래프로
      focus = focus === k ? "" : k;
      render();
      $("colChart").scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const vw = e.target.closest("#colView button[data-view]");
    if (vw) { view = vw.dataset.view; put("skyish-cost-view", view); focus = ""; render(); return; }
    const sm = e.target.closest("button[data-shm]");
    if (sm) { shareYm = sm.dataset.shm; render(); return; }
    const sk = e.target.closest("button[data-shk]");
    if (sk) { focus = focus === sk.dataset.shk ? "" : sk.dataset.shk; render(); return; }
    const lv = e.target.closest("#colLegend button[data-lv]");
    if (lv) { level = lv.dataset.lv; put("skyish-cost-level2", level); focus = ""; render(); return; }
    const lg = e.target.closest("#colLegend button[data-k]");
    if (lg) {
      const k = lg.dataset.k;
      if (k === "__total") showTotal = !showTotal;
      else { const i = hide.indexOf(k); if (i >= 0) hide.splice(i, 1); else { hide.push(k); if (focus === k) focus = ""; } put(K_HIDE, hide); }
      render(); return;
    }
    const mb = e.target.closest("button[data-ym]");
    if (mb) { monCat = ""; sel = sel === mb.dataset.ym ? "" : mb.dataset.ym; render();
      if (sel) $("colMonth").scrollIntoView({ behavior: "smooth", block: "start" }); return; }
    if (e.target.closest("#colClose")) { sel = ""; render(); }
  });
  mount.addEventListener("keydown", (e) => {
    const mk = (e.key === "Enter" || e.key === " ") && e.target.closest("[data-mk]");
    if (mk) { e.preventDefault(); mk.click(); }
  });
  mount.addEventListener("change", (e) => {
    const s = e.target.closest("select[data-m]");
    if (!s) return;
    fix[s.dataset.m] = s.value; put(K_FIX, fix); render();
  });

  /* ── 카드내역 읽기 ── */
  async function walk(dir, out, depth) {
    for await (const h of dir.values()) {
      if (h.kind === "directory") { if (depth < 2) await walk(h, out, depth + 1); continue; }
      if ((/\.(xlsx|xls|csv)$/i.test(h.name) && !/^~\$/.test(h.name)) || /가맹점분류\.json$/.test(h.name)) out.push(h);
    }
  }
  $("colRead").addEventListener("click", async (ev) => {
    if (typeof window.showDirectoryPicker !== "function") { alert("컴퓨터에서 쓰는 기능입니다."); return; }
    const got = await FK.pick("cost", { mode: "read", id: "skyish-cost", again: !!(ev && ev.shiftKey) });
    const dir = got && got.handle;
    if (!dir) return;
    const btn = $("colRead"); btn.disabled = true; btn.textContent = "읽는 중…";
    try {
      const files = []; await walk(dir, files, 0);
      if (!files.length) { alert("이 폴더에 엑셀(xlsx)이 없습니다 — 10.장보기/카드내역 폴더를 골라 주세요."); return; }
      /* 가게 이름 규칙 (비공개 파일) */
      const pj = files.find((h) => /가맹점분류\.json$/.test(h.name));
      if (pj) {
        try { const map = JSON.parse(await (await pj.getFile()).text()); put(K_PRIV, map); C.setPrivate(map); } catch (e) {}
      }
      const X = await import(/* @vite-ignore */ XLSX_LIB);
      let parts = [], names = [];
      for (const h of files.filter((f) => !/\.json$/.test(f.name))) {
        const wb = X.read(await (await h.getFile()).arrayBuffer(), { type: "array", cellDates: false });
        let one = [];
        wb.SheetNames.forEach((sn) => {
          const rows = X.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: "" });
          one = one.concat(C.fromSheet(rows, C.cardOf(h.name)));
        });
        if (one.length) { parts.push({ rows: one, to: one.map((x) => x.d).sort().pop() }); names.push(h.name); }
      }
      const before = tx.length;
      /* 끝 날짜가 이른 파일부터 — 겹치는 기간은 나중 파일이 이깁니다 */
      parts.sort((a, b) => a.to.localeCompare(b.to)).forEach((p) => { tx = C.replaceRange(tx, p.rows); });
      put(K_TX, tx);
      const d = new Date();
      meta = { file: names.join(", "), read: (d.getMonth() + 1) + "." + d.getDate() + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0") };
      put(K_META, meta);
      render();
      alert("읽었습니다 — " + "파일 " + parts.length + "개, 모두 " + tx.length + "건 (앞서보다 " + (tx.length >= before ? "+" : "") + (tx.length - before) + "건)." +
            "\n전체취소된 결제는 합계에서 뺍니다.");
    } catch (err) {
      alert("읽지 못했습니다 — " + (err && err.message));
    } finally { btn.disabled = false; btn.textContent = "📂 카드내역 읽기"; }
  });

  render();
  return true;
}
