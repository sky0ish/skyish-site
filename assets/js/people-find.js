// ─── 글에서 「만난 사람」 찾기 (화면 없는 순수 모듈 — tools/test/people-find.mjs 로 시험) ───
//
//   findPeople(title, body, known, self) → { met: [이름], said: [이름] }
//     met   만난 것이 분명한 사람 — 「점심(가, 나)」 「○○과 저녁」 「○○ 교수를 만나」
//     said  글에 이름만 나온 아는 사람 — 저절로 넣지 않고 눌러서 넣게 합니다
//           (만나지 않고 이야기에만 나온 분이 만남 통계에 섞이지 않게)
//   known 은 명함첩과 예전 글의 「만난 사람」 에 있던 이름들(Set) 입니다.

const SUR = "김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노하곽성차주우구민진지엄채원천방공현함변염여추도소석선설마길연위표명기반라왕금옥육인맹제모탁국어은편용예봉사부";
const MEAL = "점심|저녁|아침|식사|밥|커피|티타임|만남|만찬|오찬|조찬|회식|브런치|술";
const MEET = MEAL + "|회의|미팅|면담|인터뷰|간담회|자문|만나|만났|만난|뵙|뵈|뵀";
const JOB = "박사|교수|위원장|연구위원|위원|본부장|센터장|부장|차장|과장|팀장|실장|국장|원장|부원장|소장|대표|이사|의원|시장|주무관|선생|작가|기자|변호사|대리|사장|회장|총장|학장|님|씨";
const JOBRE = "(?:\\s*(?:선임|책임|수석)?\\s*(?:" + JOB + ")(?:님)?)";

const looksName = (s) => /^[가-힣]{3}$/.test(s) && SUR.indexOf(s[0]) >= 0;
const bare = (s) => String(s || "").replace(/\s*[(（].*$/, "").replace(new RegExp(JOBRE + "$"), "").replace(/\s+/g, "").trim();
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 「가, 나 (소속)」 칸 → 이름들 */
export const namesIn = (field) => String(field || "").split(/\s*[,、·;/]\s*|\n+/).map(bare).filter(Boolean);

export function findPeople(title, body, known, self) {
  const K = known instanceof Set ? known : new Set(known || []);
  const me = new Set([].concat(self || []));
  /* 아래 칸에서 저절로 옮겨 적힌 줄은 보지 않습니다 — 지운 이름이 되살아나지 않게 */
  const text = (String(title || "") + "\n" + String(body || "")).split(/\r?\n/)
    .filter((l) => !/^\s*(만난 사람|참석자|사람|만난|참석|장소|시각|행사|맛집|캘린더)\s*[:：]/.test(l));
  const met = [], said = [];
  const add = (list, n) => { if (n && !me.has(n) && list.indexOf(n) < 0) list.push(n); };

  text.forEach((line) => {
    /* ① 괄호 안 이름 — 「점심(가, 나)」. 밥·만남 말 뒤거나, 회의 말 뒤에 아는 이름이 하나라도 있을 때 */
    const paren = new RegExp("(" + MEET + ")[^()（）\\n]{0,8}[(（]([^)）\\n]{2,120})[)）]", "g");
    let m;
    while ((m = paren.exec(line))) {
      const parts = m[2].split(/\s*[,、·/]\s*/).map(bare).filter(Boolean);
      const meal = new RegExp("^(?:" + MEAL + ")$").test(m[1]);
      if (!meal && !parts.some((p) => K.has(p))) continue;
      parts.forEach((p) => { if (K.has(p) || looksName(p)) add(met, p); });
    }
    if (!K.size && !new RegExp(JOB).test(line)) return;

    /* ② 이 줄에 나온 이름들과 그 자리 */
    const spots = [];
    K.forEach((n) => {
      if (n.length < 2 || me.has(n)) return;
      let i = -1;
      while ((i = line.indexOf(n, i + 1)) >= 0) {
        if (i > 0 && /[가-힣]/.test(line[i - 1])) continue;               // 다른 낱말의 한가운데
        spots.push({ n, i, e: i + n.length, known: true });
      }
    });
    const tr = new RegExp("(^|[^가-힣])([가-힣]{3})(?=" + JOBRE + ")", "g");
    while ((m = tr.exec(line))) if (looksName(m[2]) && !me.has(m[2])) {
      const i = m.index + m[1].length;
      if (!spots.some((s) => s.i === i)) spots.push({ n: m[2], i, e: i + 3, known: false });
    }
    spots.sort((a, b) => a.i - b.i || b.e - a.e);

    /* ③ 「○○(직함)과 … 점심」 「○○을 만나」 — 뒤에서부터 보아 이어진 이름(가, 나와)도 함께 */
    const withRe = new RegExp("^" + JOBRE + "?(?:이랑|랑|하고|과|와)(?:\\s*함께|\\s*같이)?[^.!?…\\n]{0,24}?(?:" + MEET + "|함께|같이)");
    const seeRe  = new RegExp("^" + JOBRE + "?(?:을|를)?\\s*(?:만나|만났|만난|만남|뵙|뵈|뵀)");
    const joinRe = new RegExp("^" + JOBRE + "?\\s*(?:,|·|、|이랑|랑|하고|과|와|및)\\s*$");
    let nextMet = null;
    for (let k = spots.length - 1; k >= 0; k--) {
      const s = spots[k], rest = line.slice(s.e);
      const ok = withRe.test(rest) || seeRe.test(rest) ||
        (nextMet && joinRe.test(line.slice(s.e, nextMet.i)));
      if (ok) { nextMet = s; s.met = true; }
    }
    spots.forEach((s) => { if (s.met) add(met, s.n); });
    /* ④ 나머지는 이름만 나온 분 — 두 자 이름은 흔한 낱말과 겹쳐서 뺍니다 */
    spots.forEach((s) => { if (!s.met && s.known && s.n.length >= 3) add(said, s.n); });
  });
  return { met, said: said.filter((n) => met.indexOf(n) < 0) };
}
