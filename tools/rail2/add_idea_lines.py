# -*- coding: utf-8 -*-
"""발표·구상 노선(GTX-D·E·F, 2호선 신정지선 김포 연장)을 kr-rail.json 에 덧붙인다.

python add_idea_lines.py <in kr-rail.json> <out kr-rail.json>

- 근거: 국토교통부 「교통 분야 3대 혁신 전략」(2024.1.25) GTX-D·E·F 최적안(1·2단계 구분),
  「제5차 국가철도망 구축계획(안)」 공청회(2026.12.4) 신규 반영 사업(GTX-D·E·F, 2호선 신정지선 김포 연장).
- 역 위치가 정해지지 않은 곳(대장·교산·광명시흥·왕숙·풍양·평창·신정릉·신월사거리·김포 등)은
  지구·동 중심의 어림 좌표다. 기존 역과 겹치는 역은 그 역의 좌표를 빌린다.
- 선형은 개념도 수준: 두 역이 같은 기존 노선 위에 있으면 그 선로를 따라가고, 아니면 직선으로 잇는다.
- 이전 화면 코드와도 깨지지 않도록 k 는 "plan" 그대로 두고 "idea": 1 로 표시한다.
"""
import json, math, sys

SRC, OUT = sys.argv[1], sys.argv[2]
D = json.load(open(SRC, encoding="utf-8"))
ST, LINES = D["st"], D["lines"]
LBY = {L["id"]: L for L in LINES}

# 다시 돌려도 같은 결과가 나오도록 이전에 붙인 구상 노선·역을 먼저 걷어낸다
LINES[:] = [L for L in LINES if not L.get("idea")]
keep = [i for i, s in enumerate(ST) if not s.get("idea")]
if len(keep) != len(ST):
    remap = {old: new for new, old in enumerate(keep)}
    ST[:] = [ST[i] for i in keep]
    for L in LINES:
        L["q"] = [[remap[i] for i in q] for q in L["q"]]
LBY = {L["id"]: L for L in LINES}


def dec(s):
    pts, i, lat, lon = [], 0, 0, 0
    while i < len(s):
        for k in range(2):
            sh = res = 0
            while True:
                b = ord(s[i]) - 63; i += 1
                res |= (b & 0x1f) << sh; sh += 5
                if b < 0x20: break
            v = ~(res >> 1) if res & 1 else res >> 1
            if k == 0: lat += v
            else: lon += v
        pts.append((lat / 1e5, lon / 1e5))
    return pts


def enc(coords):
    out = []; plat = plon = 0
    for lat, lon in coords:
        ilat = int(round(lat * 1e5)); ilon = int(round(lon * 1e5))
        for v in (ilat - plat, ilon - plon):
            v = ~(v << 1) if v < 0 else (v << 1)
            while v >= 0x20:
                out.append(chr((0x20 | (v & 0x1f)) + 63)); v >>= 5
            out.append(chr(v + 63))
        plat, plon = ilat, ilon
    return "".join(out)


def hav(a, b):
    R = 6371.0
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    x = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * R * math.asin(math.sqrt(x))


def find(name):
    hits = [i for i, s in enumerate(ST) if s["n"] == name and not s["c"]]
    assert len(hits) == 1, (name, hits)
    return hits[0]


# 이름 → (기존역 이름 | (위도, 경도, 좌표 설명), 시도)
NEW = "역 위치 미정 — "
P = {
    "인천공항": ("인천공항1터미널",), "영종": ("영종",), "청라": ("청라국제도시",), "가정": ("가정",), "작전": ("작전",),
    "계양": ("계양",), "장기": ("장기",),
    "검단": ((37.6025, 126.6883, NEW + "검단신도시 일대(검단호수공원역 좌표 차용)"), "인천"),
    "대장": ((37.5430, 126.7785, NEW + "부천 대장지구 일대 어림"), "경기"),
    "부천종합운동장": ("부천종합운동장",),
    "광명시흥": ((37.4400, 126.8460, NEW + "광명시흥 공공주택지구 일대 어림"), "경기"),
    "가산": ("가산디지털단지",), "신림": ("신림",), "사당": ("사당",), "강남": ("강남",), "삼성": ("삼성(서울)",),
    "잠실": ("잠실",), "강동": ("강동",),
    "교산": ((37.5228, 127.2040, NEW + "하남 교산지구 일대 어림"), "경기"),
    "팔당": ("팔당",), "수서": ("수서",), "모란": ("모란",), "경기광주": ("경기광주",), "곤지암": ("곤지암",),
    "이천": ("이천",), "부발": ("부발",), "여주": ("여주",), "원주": ("원주",),
    "등촌": ("등촌",), "디지털미디어시티": ("디지털미디어시티",), "연신내": ("연신내",),
    "평창": ((37.6137, 126.9698, NEW + "종로구 평창동 일대 어림"), "서울"),
    "신정릉": ((37.6100, 127.0050, NEW + "성북구 정릉동 일대 어림"), "서울"),
    "광운대": ("광운대",), "신내": ("신내",), "구리": ("구리",),
    "왕숙2": ((37.6148, 127.1883, NEW + "남양주 왕숙2지구(일패·이패동) 일대 어림"), "경기"),
    "덕소": ("덕소",),
    "왕숙": ((37.6480, 127.1750, NEW + "남양주 왕숙지구(진건) 일대 어림"), "경기"),
    "풍양": ((37.7000, 127.1650, NEW + "남양주 진접·진건(풍양) 일대 어림"), "경기"),
    "탑석": ("탑석",), "의정부": ("의정부",), "장흥": ("장흥",), "대곡": ("대곡(경기)",), "김포공항": ("김포공항",),
    "신천": ("신천(경기)",), "시흥시청": ("시흥시청",), "초지": ("초지",), "야목": ("야목",), "오목천": ("오목천",),
    "수원": ("수원",), "기흥": ("기흥",), "정자": ("정자",), "복정": ("복정",),
    "까치산": ("까치산",),
    "신월사거리": ((37.5360, 126.8283, "신설 검토역 — 양천구 신월동 신월사거리 교차로 좌표"), "서울"),
    "김포": ((37.6060, 126.7619, NEW + "김포시 고촌읍 일대 어림(경유지·종점 미정)"), "경기"),
}

GOAL1, GOAL2 = "2035 (1단계 개통 목표)", "미정 (2단계·후순위)"
IDEAS = [
    dict(id="GXD1", n="GTX-D (1단계)", s="D", c="#B8128A", st2=False, goal=GOAL1,
         note="제5차 국가철도망 구축계획(안) · 1단계 2035 개통 목표 · 김포 장기·인천공항 ~ 강남 ~ 교산·원주",
         q=[["장기", "검단", "계양", "대장"],
            ["인천공항", "영종", "청라", "가정", "작전", "대장"],
            ["대장", "부천종합운동장", "광명시흥", "가산", "신림", "사당", "강남", "삼성", "잠실", "강동", "교산"],
            ["삼성", "수서", "모란", "경기광주", "곤지암", "이천", "부발", "여주", "원주"]]),
    dict(id="GXD2", n="GTX-D (2단계)", s="D", c="#DE8CC4", st2=True, goal=GOAL2,
         note="2단계 · 교산 ~ 팔당", q=[["교산", "팔당"]]),
    dict(id="GXE", n="GTX-E", s="E", c="#8C4A2F", st2=False, goal=GOAL1,
         note="전 구간 1단계 · 2035 개통 목표 · 인천공항 ~ 대장(D와 공용) ~ 연신내 ~ 광운대 ~ 덕소",
         q=[["인천공항", "영종", "청라", "가정", "작전", "대장", "등촌", "디지털미디어시티", "연신내", "평창", "신정릉",
             "광운대", "신내", "구리", "왕숙2", "덕소"]]),
    dict(id="GXF1", n="GTX-F (1단계)", s="F", c="#2E9440", st2=False, goal=GOAL1,
         note="순환선 1단계 · 교산 ~ 덕소 ~ 왕숙2 · 2035 개통 목표", q=[["교산", "덕소", "왕숙2"]]),
    dict(id="GXF2", n="GTX-F (2단계)", s="F", c="#9ACD8F", st2=True, goal=GOAL2,
         note="2단계 · 수인분당선(복정~초지)·서해선(초지~대곡)·교외선(대곡~의정부) 선로 활용 구상",
         q=[["왕숙2", "왕숙", "풍양", "탑석", "의정부", "장흥", "대곡", "김포공항", "부천종합운동장", "신천", "시흥시청",
             "초지", "야목", "오목천", "수원", "기흥", "정자", "모란", "복정", "교산"]]),
    dict(id="L2K", n="2호선 신정지선 김포 연장", s="2", c="#00A84D", st2=False, goal="미정",
         note="제5차 국가철도망 구축계획(안) 신규 반영 · 까치산 ~ 신월사거리 ~ 김포 · 경유지·역 위치 미정",
         q=[["까치산", "신월사거리", "김포"]]),
]

# ---------------------------------------------------------------- 역
idx = {}       # 구상역 이름 → 새 ST 번호
base = {}      # 구상역 이름 → 기존역 번호(있으면)
lines_of = {}
for I in IDEAS:
    for q in I["q"]:
        for nm in q: lines_of.setdefault(nm, [])
        for nm in q:
            if I["id"] not in lines_of[nm]: lines_of[nm].append(I["id"])
order = []
for I in IDEAS:
    for q in I["q"]:
        for nm in q:
            if nm not in order: order.append(nm)

for k, nm in enumerate(order):
    spec = P[nm]
    ids = lines_of[nm]
    pl = " · ".join(dict.fromkeys(LBY_n for LBY_n in [next(I["n"] for I in IDEAS if I["id"] == i) for i in ids]))
    stage2 = all(next(I for I in IDEAS if I["id"] == i)["st2"] for i in ids)
    rec = {"id": "Q%03d" % (k + 1), "n": nm, "en": "", "h": "", "L": ids, "t": "T7", "f": "000000", "gw": "", "c": 1,
           "pl": pl + " (구상)", "goal": GOAL2 if stage2 else (next(I for I in IDEAS if I["id"] == ids[0])["goal"]),
           "state": "발표·구상", "idea": 1}
    if isinstance(spec[0], str):
        b = find(spec[0]); s0 = ST[b]; base[nm] = b
        rec.update(a=s0["a"], o=s0["o"], sd=s0.get("sd", ""), ad=s0.get("ad", ""), op=s0.get("op", []),
                   src="기존역 좌표 차용 (" + s0["n"] + ")")
        if s0.get("en"): rec["en"] = s0["en"]
        if s0.get("h"): rec["h"] = s0["h"]
    else:
        la, lo, why = spec[0]
        rec.update(a=la, o=lo, sd=spec[1], src=why)
    idx[nm] = len(ST)
    ST.append(rec)

# ---------------------------------------------------------------- 선형
GEOM = {L["id"]: [dec(p) for p in L["g"]] for L in LINES if L.get("g")}


def along(a, b):
    """두 기존역이 같은 노선 위에 있으면 그 선로를 잘라 쓴다."""
    if a is None or b is None: return None
    A, B = (ST[a]["a"], ST[a]["o"]), (ST[b]["a"], ST[b]["o"])
    straight = hav(A, B)
    best = None
    for lid in set(ST[a]["L"]) & set(ST[b]["L"]):
        for part in GEOM.get(lid, []):
            ia = min(range(len(part)), key=lambda i: hav(part[i], A))
            ib = min(range(len(part)), key=lambda i: hav(part[i], B))
            if hav(part[ia], A) > .6 or hav(part[ib], B) > .6 or ia == ib: continue
            seg = part[ia:ib + 1] if ia < ib else part[ib:ia + 1][::-1]
            ln = sum(hav(seg[i], seg[i + 1]) for i in range(len(seg) - 1))
            if ln > straight * 1.8 + .5: continue
            if best is None or ln < best[0]: best = (ln, seg)
    return best[1] if best else None


def km_of(cs): return sum(hav(cs[i], cs[i + 1]) for i in range(len(cs) - 1))


for I in IDEAS:
    parts, qs, seen, tot = [], [], set(), 0.0
    for q in I["q"]:
        cs = []
        for x, y in zip(q, q[1:]):
            A, B = (ST[idx[x]]["a"], ST[idx[x]]["o"]), (ST[idx[y]]["a"], ST[idx[y]]["o"])
            seg = along(base.get(x), base.get(y)) or [A, B]
            seg = [A] + seg[1:-1] + [B]
            cs += seg if not cs else seg[1:]
            key = tuple(sorted((x, y)))
            if key not in seen: seen.add(key); tot += km_of(seg)
        parts.append(enc(cs)); qs.append([idx[nm] for nm in q])
    nst = len({nm for q in I["q"] for nm in q})
    LINES.append({"id": I["id"], "s": I["s"], "n": I["n"], "en": "", "c": I["c"], "k": "plan", "idea": 1,
                  "st2": 1 if I["st2"] else 0, "r": "수도권" if I["id"] != "GXD1" else "수도권", "op": [],
                  "km": round(tot, 1), "st": nst, "note": I["note"], "status": "idea", "td": 0, "g": parts, "q": qs})
    print(I["id"], I["n"], round(tot, 1), "km", nst, "역")

src_line = ("발표·구상 노선: 국토교통부 「교통 분야 3대 혁신 전략」(2024.1.25) GTX-D·E·F 최적안(1·2단계), "
            "「제5차 국가철도망 구축계획(안)」 공청회(2026.12.4) — 선형·역 위치는 개념도 수준의 어림")
D["meta"]["src"] = [x for x in D["meta"]["src"] if not x.startswith("발표·구상 노선")] + [src_line]
D["meta"]["n_idea"] = len(IDEAS)
json.dump(D, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("stations", len(ST), "lines", len(LINES))
