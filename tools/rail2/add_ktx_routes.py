# -*- coding: utf-8 -*-
"""KTX·KTX-이음·SRT 운행 계통을 지도에 그릴 노선으로 덧붙인다.

python add_ktx_routes.py <in kr-rail.json> <out kr-rail.json>

- 정차역 : 한국철도공사 「KTX 노선별 역정보」(2025.11) 로 만든 svc 계통 (길찾기용으로 이미 들어 있던 것)
  + SRT 는 수서~천안아산 뒤로 경부·호남고속선 정차역을 잇는다.
- 선형 : 이웃한 두 정차역이 함께 있는 기존 선로(고속선·일반철도·전철)를 따라가고, 없으면 직선.
- 예전 화면 코드와도 깨지지 않게 k 는 "hsr" 그대로 두고 "rt": 1 로 표시한다.
  (새 화면은 rt 노선을 「KTX·GTX」 층에 굵게 그리고, 환승 노선 수·길찾기에는 넣지 않는다)
"""
import json, math, sys

SRC, OUT = sys.argv[1], sys.argv[2]
D = json.load(open(SRC, encoding="utf-8"))
ST, LINES = D["st"], D["lines"]

# 다시 돌려도 같도록 이전 결과를 걷어낸다
old = {L["id"] for L in LINES if L.get("rt")}
LINES[:] = [L for L in LINES if not L.get("rt")]
for s in ST: s["L"] = [x for x in s["L"] if x not in old]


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


TRACK = {L["id"]: [dec(p) for p in L["g"]] for L in LINES
         if L.get("g") and L["k"] in ("hsr", "train", "metro", "metro2", "con") and not L.get("idea")}


def P(i): return (ST[i]["a"], ST[i]["o"])


def along(a, b):
    A, B = P(a), P(b)
    straight = hav(A, B)
    best = None
    for lid in set(ST[a]["L"]) & set(ST[b]["L"]):
        for part in TRACK.get(lid, []):
            ia = min(range(len(part)), key=lambda i: hav(part[i], A))
            ib = min(range(len(part)), key=lambda i: hav(part[i], B))
            if hav(part[ia], A) > .8 or hav(part[ib], B) > .8 or ia == ib: continue
            seg = part[ia:ib + 1] if ia < ib else part[ib:ia + 1][::-1]
            ln = sum(hav(seg[i], seg[i + 1]) for i in range(len(seg) - 1))
            if ln > straight * 1.8 + .5: continue
            if best is None or ln < best[0]: best = (ln, seg)
    seg = best[1] if best else [A, B]
    return [A] + seg[1:-1] + [B]


def one(name):
    hits = [i for i, s in enumerate(ST) if s["n"] == name and not s["c"]]
    assert len(hits) == 1, (name, hits)
    return hits[0]


SVC = {v["n"]: v["q"] for v in D["svc"]}
SRT_B = ["수서", "동탄", "평택지제", "천안아산", "오송"]
ROUTES = [
    ("RK1", "KTX 경부선", "KTX", "#8B1E3F", SVC["KTX 경부선"] + SVC["KTX 포항"]),
    ("RK2", "KTX 호남선", "KTX", "#8B1E3F", SVC["KTX 호남선"]),
    ("RK3", "KTX 전라선", "KTX", "#8B1E3F", SVC["KTX 전라선"]),
    ("RK4", "KTX 경전선", "KTX", "#8B1E3F", SVC["KTX 경전선"]),
    ("RK5", "KTX 강릉선", "KTX", "#8B1E3F", SVC["KTX 강릉선"]),
    ("RK6", "KTX-이음 중앙선", "이음", "#0E7490", SVC["KTX-이음 중앙선"]),
    ("RK7", "KTX-이음 중부내륙선", "이음", "#0E7490", SVC["KTX-이음 중부내륙선"]),
    ("RK8", "SRT", "SRT", "#5A2149",
     [[one(n) for n in SRT_B + ["대전", "김천구미", "서대구", "동대구", "경주", "울산", "부산"]],
      [one(n) for n in SRT_B + ["공주", "익산", "정읍", "광주송정", "나주", "목포"]]]),
]
NOTE = {"RK8": "SRT 정차역은 경부·호남 주요 정차역 기준(열차마다 다름)"}

for rid, name, short, col, qs in ROUTES:
    parts, seen, tot, stset = [], set(), 0.0, set()
    for q in qs:
        cs = []
        for a, b in zip(q, q[1:]):
            seg = along(a, b)
            cs += seg if not cs else seg[1:]
            k = (min(a, b), max(a, b))
            if k not in seen:
                seen.add(k); tot += sum(hav(seg[i], seg[i + 1]) for i in range(len(seg) - 1))
        parts.append(enc(cs)); stset.update(q)
    for i in stset:
        if rid not in ST[i]["L"]: ST[i]["L"].append(rid)
    LINES.append({"id": rid, "s": short, "n": name, "en": "", "c": col, "k": "hsr", "rt": 1, "r": "", "op": [],
                  "km": round(tot, 1), "st": len(stset), "note": NOTE.get(rid, "운행 계통 · 정차역은 열차마다 다를 수 있음"),
                  "status": "op", "td": 0, "g": parts, "q": [list(q) for q in qs]})
    print(rid, name, round(tot, 1), "km", len(stset), "역")

D["meta"]["n_rt"] = len(ROUTES)
json.dump(D, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
