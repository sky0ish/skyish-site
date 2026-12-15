# -*- coding: utf-8 -*-
"""kr-rail.json 역 보정 (2026.12.15 점검) — 공공데이터 「전체_도시철도역사정보_20260630」·OSM 대조 결과.

python fix_stations.py <in kr-rail.json> <out kr-rail.json>

1) 역 이름 바뀐 곳 5곳 (도시철도역사정보 2026.6.30 기준)
2) 빠진 역: 동해선(광역전철) 좌천 — 일광과 월내 사이
3) 잘못 붙은 노선: 부산 1호선 좌천에 경부선·동해선이 붙어 있던 것
4) 정차역 순서: GTX-A 성남(수서~구성), 대경선 북삼(사곡~왜관), 영동선 정동진~강릉, 경강선 상·하행 한 줄
다시 돌려도 결과가 같다.
"""
import json, sys

SRC, OUT = sys.argv[1], sys.argv[2]
D = json.load(open(SRC, encoding="utf-8"))
ST, LBY = D["st"], {L["id"]: L for L in D["lines"]}


def one(name):
    hits = [i for i, s in enumerate(ST) if s["n"] == name and not s["c"]]
    assert len(hits) == 1, (name, hits)
    return hits[0]


def has(name): return any(s["n"] == name and not s["c"] for s in ST)


# 1) 이름 ------------------------------------------------------------------
REN = [("당고개", "불암산", "Buramsan", "2024.12 역명 변경 (구 당고개)"),
       ("뚝섬유원지", "자양", "Jayang", "역명 변경 — 자양(뚝섬한강공원) (구 뚝섬유원지)"),
       ("대공원(대구)", "수성알파시티", "Suseong Alpha City", "역명 변경 — 수성알파시티(삼성라이온즈파크) (구 대공원)"),
       ("운동장·송담대", "용인중앙시장", "Yongin Jungang Market", "역명 변경 — 용인중앙시장(용인예술과학대) (구 운동장·송담대)"),
       ("신길온천", "능길", "Neunggil", "역명 변경 (구 신길온천)")]
for old, new, en, why in REN:
    if has(new): continue
    i = one(old); s = ST[i]
    s["n"], s["en"], s["old"], s["ren"] = new, en, old, why
    s["h"] = ""

# 2) 동해선 좌천 -------------------------------------------------------------
if not has("좌천(기장)"):
    ST.append({"id": "K90001", "n": "좌천(기장)", "en": "Jwacheon", "h": "佐川", "a": 35.311762, "o": 129.245186,
               "L": ["DH", "T7"], "t": "T4", "f": "000100", "sd": "부산", "gw": "비수도권", "c": 0,
               "ad": "부산광역시 기장군 장안읍 좌천리", "op": ["한국철도공사"], "od": "2021-12-28",
               "src": "OSM 역 좌표 · 공공데이터 도시철도역사정보(2026.6.30)에 있으나 연구진 21레이어에 없던 역"})
jw = one("좌천(기장)")

# 3) 부산 1호선 좌천에 잘못 붙은 기차 노선 떼기 ---------------------------------------
bj = one("좌천")
for lid in ("T4", "T7"):
    if lid in ST[bj]["L"]:
        ST[bj]["L"].remove(lid)
        LBY[lid]["q"] = [[i for i in q if i != bj] for q in LBY[lid]["q"]]


def insert_between(lid, a, b, x):
    for q in LBY[lid]["q"]:
        if x in q: continue
        for k in range(len(q) - 1):
            if {q[k], q[k + 1]} == {a, b}:
                q.insert(k + 1, x); break


# 좌천(기장): 일광–월내 사이
for lid in ("DH", "T7"):
    insert_between(lid, one("일광"), one("월내"), jw)

# 4) 순서 -------------------------------------------------------------------
sn = one("성남")
insert_between("GA", one("수서"), one("구성"), sn)

dg = LBY["DG"]["q"][0]
bs = one("북삼")
if dg.index(bs) != dg.index(one("사곡")) + 1:
    dg.remove(bs); dg.insert(dg.index(one("사곡")) + 1, bs)

gn, jd = one("강릉"), one("정동진")
for q in LBY["T14"]["q"]:
    if q[-1] == jd: q.append(gn)
    elif q[0] == jd: q.insert(0, gn)
if "T14" not in ST[gn]["L"]: ST[gn]["L"].append("T14")

# 경강선: OSM 상·하행 관계가 서로 다른 역을 빠뜨려(성남 / 세종대왕릉·여주) 역명판에 두 줄로 나오던 것을 한 줄로
GG = ["판교(경기)", "성남", "이매", "삼동", "경기광주", "초월", "곤지암", "신둔도예촌", "이천", "부발", "세종대왕릉", "여주"]
LBY["GG"]["q"] = [[one(n) for n in GG]]

for L in D["lines"]:
    if L.get("idea") or not L["q"]: continue
    L["st"] = len({i for q in L["q"] for i in q})
D["meta"]["n_st"] = sum(1 for s in ST if not s["c"])
D["meta"]["fix"] = "2026-12-15 역명 변경 5·동해선 좌천 추가·정차 순서 보정"
json.dump(D, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("ok", D["meta"]["n_st"], "역")
