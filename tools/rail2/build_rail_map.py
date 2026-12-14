# -*- coding: utf-8 -*-
"""OSM(Geofabrik south-korea-261128.osm.pbf) → 철도 노선도 자료
   입력 : raw/relations.json (p1_relations.py), raw/geom_b.json (p2b_geom.py), 공공데이터 역 정보 4종
   출력 : out/kr-rail.json (홈페이지용), out/*.geojson·csv (연구용)
"""
import json, re, math, collections, sys, os
import pandas as pd
from shapely.geometry import LineString, MultiLineString, Point
from shapely.ops import linemerge, unary_union
import shapely
from shapely.strtree import STRtree
import pyproj

# 경로 : 환경변수로 바꿀 수 있습니다 (README 참고)
RAW = os.environ.get("RAIL_RAW", "tools/rail2/raw"); OUT = os.environ.get("RAIL_OUT", "tools/rail2/out"); DL = os.environ.get("RAIL_SRC", "tools/rail2/src")
os.makedirs(OUT, exist_ok=True)
rels = {r["id"]: r for r in json.load(open(f"{RAW}/relations.json"))}
G = json.load(open(f"{RAW}/geom_b.json"))
WAY = {w["id"]: w for w in G["ways"]}
NODE = {n["id"]: n for n in G["nodes"]}
to5179 = pyproj.Transformer.from_crs(4326, 5179, always_xy=True).transform
def P(lat, lon):  # → 5179 (m)
    return to5179(lon, lat)
def proj(geom):
    return shapely.ops.transform(to5179, geom)

TRACK = {"rail", "subway", "light_rail", "monorail", "narrow_gauge", "tram", "construction", "disused", "funicular"}

# ---------------------------------------------------------------- 1. 도시·광역철도 노선 정의
# key, 짧은표기, 이름, 영문, 색, 갈래(kind), 지역, [관계 id], 상태
M = [
 ("S1","1","수도권 전철 1호선","Line 1","#0052A4","metro","수도권",[8691899,16712694]),
 ("S2","2","서울 지하철 2호선","Line 2","#00A84D","metro","수도권",[7625892]),
 ("S3","3","수도권 전철 3호선","Line 3","#EF7C1C","metro","수도권",[7879839]),
 ("S4","4","수도권 전철 4호선","Line 4","#00A5DE","metro","수도권",[7625893]),
 ("S5","5","수도권 전철 5호선","Line 5","#996CAC","metro","수도권",[7879871]),
 ("S6","6","서울 지하철 6호선","Line 6","#CD7C2F","metro","수도권",[7919154]),
 ("S7","7","수도권 전철 7호선","Line 7","#747F00","metro","수도권",[7922930]),
 ("S8","8","수도권 전철 8호선","Line 8","#E6186C","metro","수도권",[7919019]),
 ("S9","9","서울 지하철 9호선","Line 9","#BDB092","metro","수도권",[7883317]),
 ("I1","인1","인천 도시철도 1호선","Incheon Line 1","#7CA8D5","metro","수도권",[7854149]),
 ("I2","인2","인천 도시철도 2호선","Incheon Line 2","#ED8B00","light","수도권",[7527498]),
 ("GJ","경의","경의·중앙선","Gyeongui–Jungang Line","#77C4A3","metro2","수도권",[8667957]),
 ("SB","수인","수인·분당선","Suin–Bundang Line","#FABE00","metro2","수도권",[11619514]),
 ("SS","신분","신분당선","Shinbundang Line","#D4003B","metro2","수도권",[7728256]),
 ("GC","경춘","경춘선","Gyeongchun Line","#0C8E72","metro2","수도권",[8656365]),
 ("GG","경강","경강선","Gyeonggang Line","#003DA5","metro2","수도권",[8735483]),
 ("SH","서해","서해선","Seohae Line","#8FC31F","metro2","수도권",[8725316]),
 ("AR","공항","공항철도","AREX","#0090D2","metro2","수도권",[7919001,9961461]),
 ("GA","A","GTX-A","GTX-A","#9A6292","metro2","수도권",[17443066]),
 ("GO","교외","교외선","Gyooe Line","#E06040","metro2","수도권",[18581442,18581443]),
 ("UI","우이","우이신설선","Ui–Sinseol Line","#B7C452","light","수도권",[7533584]),
 ("SL","신림","신림선","Sillim Line","#6789CA","light","수도권",[14191878]),
 ("UJ","의정","의정부경전철","U Line","#FDA600","light","수도권",[7530882]),
 ("EV","용인","용인 에버라인","EverLine","#509F22","light","수도권",[7531174]),
 ("GP","김포","김포 골드라인","Gimpo Goldline","#A17800","light","수도권",[10092721]),
 ("MG","자기","인천공항 자기부상철도","Incheon Airport Maglev","#FFB300","light","수도권",[9931364]),
 ("B1","부1","부산 도시철도 1호선","Busan Line 1","#F06A00","metro","부산·울산·경남",[8255698]),
 ("B2","부2","부산 도시철도 2호선","Busan Line 2","#81BF48","metro","부산·울산·경남",[8258658]),
 ("B3","부3","부산 도시철도 3호선","Busan Line 3","#BB8C00","metro","부산·울산·경남",[8247017]),
 ("B4","부4","부산 도시철도 4호선","Busan Line 4","#217DCB","light","부산·울산·경남",[8258702]),
 ("BG","김해","부산김해경전철","Busan–Gimhae LRT","#8652A1","light","부산·울산·경남",[7705740]),
 ("DH","동해","동해선 광역전철","Donghae Line","#0054A6","metro2","부산·울산·경남",[8272972]),
 ("D1","대1","대구 도시철도 1호선","Daegu Line 1","#D93F5C","metro","대구·경북",[7845971]),
 ("D2","대2","대구 도시철도 2호선","Daegu Line 2","#00AA80","metro","대구·경북",[7845969]),
 ("D3","대3","대구 도시철도 3호선","Daegu Line 3","#FFB100","light","대구·경북",[7845965]),
 ("DG","대경","대경선","Daegyeong Line","#1F6FB5","metro2","대구·경북",[18418133]),
 ("J1","전1","대전 도시철도 1호선","Daejeon Line 1","#007448","metro","대전·충청",[7792528]),
 ("K1","광1","광주 도시철도 1호선","Gwangju Line 1","#009088","metro","광주·전라",[13538911]),
]
NOTE = {"MG": "2022년 9월부터 운행 중단", "J2": "공사 중 (2028년 개통 예정)", "K2": "공사 중 (1단계 2026~27 개통 예정)"}

def routes_of(rid, acc):
    r = rels.get(rid)
    if not r: return acc
    if r["tags"].get("type") == "route_master":
        for m in r["members"]:
            if m["type"] == "r": routes_of(m["ref"], acc)
    else:
        acc.append(r)
    return acc

def merge_lines(coords_list):
    """[[(lat,lon),...],...] → shapely (lon,lat) MultiLineString 병합"""
    ls = [LineString([(c[1], c[0]) for c in g]) for g in coords_list if len(g) >= 2]
    if not ls: return None
    u = unary_union(ls)
    if u.geom_type == "LineString": return u
    try:
        return linemerge(u)
    except ValueError:
        return u

def parts(geom):
    if geom is None: return []
    if geom.geom_type == "LineString": return [geom]
    return list(geom.geoms)

def length_km(geom):
    return round(proj(geom).length / 1000, 1) if geom is not None else 0

# ---------------------------------------------------------------- 2. 역 (역사 단위로 묶기)
def norm(s):
    s = str(s or "").strip()
    s = re.sub(r"\(.*?\)", "", s)
    s = re.sub(r"\s+", "", s).replace("·", "").replace(".", "")
    if s.endswith("역") and len(s) > 2 and s not in ("서울역",):
        s = s[:-1]
    if s == "서울역": s = "서울"
    return s

ST_NODES = []
for n in G["nodes"]:
    t = n["tags"]; rw = t.get("railway"); pt = t.get("public_transport")
    nm = t.get("name:ko") or t.get("name")
    if not nm: continue
    if rw in ("station", "halt") or (pt == "station" and rw in (None, "construction")):
        if t.get("station") == "monorail" and not any(k in nm for k in ("대구", "자기부상", "월미")):
            pass
        ST_NODES.append(n)

# 관광용·궤도열차 등 빼기
SKIP_ST = re.compile(r"레일바이크|모노레일|케이블카|스카이|해변열차|셔틀|시험")
ST_NODES = [n for n in ST_NODES if not SKIP_ST.search((n["tags"].get("name") or "") + (n["tags"].get("operator") or ""))]

# 같은 이름 · 800m 안 → 한 역사
cx = []  # complexes
byname = collections.defaultdict(list)
for n in sorted(ST_NODES, key=lambda n: (n["tags"].get("railway") == "construction", n["id"])):
    k = norm(n["tags"].get("name:ko") or n["tags"].get("name"))
    x, y = P(n["lat"], n["lon"])
    hit = None
    for c in byname[k]:
        if math.hypot(c["x"] - x, c["y"] - y) < 800:
            hit = c; break
    if hit:
        hit["nodes"].append(n)
    else:
        c = {"k": k, "x": x, "y": y, "nodes": [n]}
        byname[k].append(c); cx.append(c)
for c in cx:
    xs = [P(n["lat"], n["lon"]) for n in c["nodes"]]
    c["x"] = sum(a for a, b in xs) / len(xs); c["y"] = sum(b for a, b in xs) / len(xs)
    c["lat"] = sum(n["lat"] for n in c["nodes"]) / len(c["nodes"]); c["lon"] = sum(n["lon"] for n in c["nodes"]) / len(c["nodes"])
    c["con"] = all(n["tags"].get("railway") == "construction" for n in c["nodes"])
    c["lines"] = set()

cx_pts = [Point(c["x"], c["y"]) for c in cx]
cx_tree = STRtree(cx_pts)

def find_cx(name, lat, lon, maxd_same=1500, maxd_any=250):
    k = norm(name); x, y = P(lat, lon)
    best = None; bd = 1e9
    for c in byname.get(k, []):
        d = math.hypot(c["x"] - x, c["y"] - y)
        if d < bd: best, bd = c, d
    if best is not None and bd <= maxd_same: return best
    idx = cx_tree.query(Point(x, y).buffer(maxd_any))
    best = None; bd = 1e9
    for i in idx:
        c = cx[i]; d = math.hypot(c["x"] - x, c["y"] - y)
        if d < bd: best, bd = c, d
    return best

# ---------------------------------------------------------------- 3. 도시·광역철도 선형과 정차 순서
LINES = []
member_ways_metro = set()
for key, short, name, en, color, kind, region, rids in M:
    rs = []
    for rid in rids: routes_of(rid, rs)
    wids = []; seqs = []; ops = set()
    for r in rs:
        if r["tags"].get("operator"): ops.update(x.strip() for x in r["tags"]["operator"].split(";"))
        seq = []
        for m in r["members"]:
            if m["type"] == "w" and not (m["role"] or "").startswith("platform"):
                w = WAY.get(m["ref"])
                if w and w["tags"].get("railway") in TRACK:
                    wids.append(m["ref"])
            elif m["type"] == "n" and (m["role"] or "").startswith("stop"):
                n = NODE.get(m["ref"])
                if not n: continue
                nm = n["tags"].get("name:ko") or n["tags"].get("name")
                if not nm: continue
                c = find_cx(nm, n["lat"], n["lon"])
                if c is not None and (not seq or seq[-1] is not c):
                    seq.append(c)
        if len(seq) >= 2: seqs.append(seq)
    wids = list(dict.fromkeys(wids))
    member_ways_metro.update(wids)
    geom = merge_lines([WAY[w]["geom"] for w in wids])
    con = sum(1 for w in wids if WAY[w]["tags"].get("railway") == "construction") > len(wids) * 0.5
    # 정차 순서 : 서로 다른 순서만 (역방향은 같은 것으로)
    uniq = []; seen = set()
    for s in sorted(seqs, key=len, reverse=True):
        ids = tuple(id(c) for c in s)
        if ids in seen or ids[::-1] in seen: continue
        # 더 긴 순서에 완전히 포함되면 생략
        sset = set(ids)
        if any(sset <= set(u_ids) for u_ids in [tuple(id(c) for c in u) for u in uniq]) and len(uniq) >= 1:
            # 포함되더라도 순서가 다르면(지선) 보존 — 여기서는 단순화를 위해 생략
            seen.add(ids); continue
        seen.add(ids); uniq.append(s)
    allst = []
    for s in uniq:
        for c in s:
            if c not in allst: allst.append(c)
    for c in allst: c["lines"].add(key)
    LINES.append(dict(id=key, s=short, n=name, en=en, c=color, k=kind, r=region, op=sorted(ops),
                      geom=geom, km=length_km(geom), seqs=uniq, st=allst, status=("con" if con else "op"), note=NOTE.get(key, "")))
    print(key, name, len(rs), "routes", len(wids), "ways", LINES[-1]["km"], "km", len(allst), "st", len(uniq), "seq", "CON" if con else "")

# ---------------------------------------------------------------- 4. 기차 (선로 이름 단위)
COMMUTER_ONLY = {"분당선", "신분당선", "일산선", "과천선", "안산선", "수인선", "안산선;수인선", "진접선", "인천국제공항선",
                 "수도권광역급행철도에이선", "병점기지선", "울산기지선", "오송정비기지선", "망우선", "용산선"}
HSR = {"경부고속선", "호남고속선", "수서평택고속선", "경부제2선"}
FREIGHT = re.compile(r"항선|화물|제철|기지선|연결선|직결선|삼각선|신항|산업선|공단|비행장|포스코|괴동|행암|미전|여천|온산|대불|부산신항|북평|옥구|가야|영일만|묵호|장성화물|신동")
infra = collections.defaultdict(list)
for w in G["ways"]:
    t = w["tags"]
    if t.get("railway") != "rail" or t.get("usage") not in ("main", "branch") or t.get("service"): continue
    nm = (t.get("name") or "").strip()
    if not nm: continue
    for part in nm.split(";"):
        part = part.strip()
        if part in COMMUTER_ONLY or not part: continue
        part = {"경부본선": "경부선", "수도권광역급행철도에이선": "GTX-A"}.get(part, part)
        infra[part].append(w)
TRAINS = []
for nm, ws in infra.items():
    geom = merge_lines([w["geom"] for w in ws])
    km = length_km(geom)
    if km < 3: continue
    hs = nm in HSR
    fr = bool(FREIGHT.search(nm)) and nm not in ("장항선",)
    TRAINS.append(dict(n=nm, geom=geom, km=km, k=("hsr" if hs else ("freight" if fr else "train")), ways=ws))
print("trains", len(TRAINS))

# ---------------------------------------------------------------- 5. 공사 중·계획 / 폐선
def clean_con(nm):
    nm = nm.strip()
    nm = {"수도권광역급행철도비선": "GTX-B", "수도권광역급행철도씨선": "GTX-C", "수도권광역급행철도에이선": "GTX-A",
          "서울 지하철 7호선 도봉산옥정선": "도봉산옥정선 (7호선 연장)", "도봉산옥정선": "도봉산옥정선 (7호선 연장)",
          "서울 경전철 동북선": "동북선", "위례선 지선": "위례선", "9호선": "9호선 연장",
          "대전 도시철도 2호선 연축지선": "대전 도시철도 2호선 (트램)", "대전 도시철도 2호선 진잠지선": "대전 도시철도 2호선 (트램)",
          "대전 도시철도 2호선": "대전 도시철도 2호선 (트램)", "평택~오송 고속철도": "평택~오송 고속철도 (2복선)",
          "서울 지하철 7호선": "7호선 연장", "옥정포천선": "옥정포천선 (7호선 연장)", "광주 도시철도 2호선 효천지선": "광주 도시철도 2호선"}.get(nm, nm)
    return nm
SKIP_OLD = re.compile(r"자전거|레일바이크|터널|교각|온천천|추추파크|테마|산책|공원")
con = collections.defaultdict(list); old = collections.defaultdict(list)
for w in G["ways"]:
    t = w["tags"]; rw = t.get("railway")
    if t.get("service"): continue
    if w["id"] in member_ways_metro: continue
    nm = (t.get("name") or t.get("construction:name") or "").strip()
    if rw in ("construction", "proposed"):
        if not nm or t.get("construction") == "platform": continue
        con[(clean_con(nm), rw)].append(w)
    elif rw in ("abandoned", "disused"):
        if SKIP_OLD.search(nm): continue
        nm = re.sub(r"^(구|옛|\(구\)|구\.)\s*", "", nm) or "이름 없는 폐선"
        old[nm].append(w)
CONS = []
for (nm, rw), ws in con.items():
    geom = merge_lines([w["geom"] for w in ws]); km = length_km(geom)
    if km < 0.3: continue
    CONS.append(dict(n=nm, geom=geom, km=km, k=("plan" if rw == "proposed" else "con")))
OLDS = []
for nm, ws in old.items():
    geom = merge_lines([w["geom"] for w in ws]); km = length_km(geom)
    if km < 0.5: continue
    OLDS.append(dict(n=nm, geom=geom, km=km))
print("con", len(CONS), "old", len(OLDS))
# 공사 중 역 → 공사 노선에 붙이기
for cl in CONS:
    pg = proj(cl["geom"])
    idx = cx_tree.query(pg.buffer(150))
    on = sorted([(pg.project(Point(cx[i]["x"], cx[i]["y"])), cx[i]) for i in idx if cx[i]["con"]], key=lambda x: x[0])
    cl["st"] = [c for d, c in on]


# ================================================================ 6. 연구진 역 자료(전국 철도역세권 21레이어)와 합치기
import geopandas as gpd
Z21 = os.environ.get("RAIL_Z21", "0.Data/역정보/전국_역정보")
UA = gpd.read_file(f"{Z21}/00_부가레이어.gpkg", layer="a1_station_all")
UB = gpd.read_file(f"{Z21}/00_부가레이어.gpkg", layer="a2_station_line")
UP = gpd.read_file(f"{Z21}/07_계획공사중_역.gpkg")
FLAGS = ["고속철도", "GTX", "일반철도", "광역전철", "도시철도", "경전철"]

U = []   # 역 목록 (운영 + 계획)
for _, r in UA.iterrows():
    x, y = P(r["위도"], r["경도"])
    U.append({"id": r["역ID"], "n": r["역명"], "k": norm(r["역명"]), "lat": r["위도"], "lon": r["경도"], "x": x, "y": y,
              "sd": r["시도"], "gw": r["권역"], "t": r["최상위위계"], "f": [int(r[f]) for f in FLAGS],
              "on": None if pd.isna(r["승차_일평균_서울카드202309"]) else round(float(r["승차_일평균_서울카드202309"])),
              "off": None if pd.isna(r["하차_일평균_서울카드202309"]) else round(float(r["하차_일평균_서울카드202309"])),
              "nd": r["신규개통일_2021이후"] if isinstance(r["신규개통일_2021이후"], str) else "",
              "src": r["좌표출처"], "c": 0, "lines": set(), "cx": []})
NU_OP = len(U)
for _, r in UP.iterrows():
    x, y = P(r["위도"], r["경도"])
    U.append({"id": f"P{_:03d}", "n": r["역명"], "k": norm(r["역명"]), "lat": r["위도"], "lon": r["경도"], "x": x, "y": y,
              "sd": r["시도"], "gw": "", "t": "T7", "f": [0] * 6, "on": None, "off": None, "nd": "", "src": r["좌표출처"],
              "c": 1, "pl": r["노선"], "goal": str(r["개통목표"]), "state": r["상태"], "lines": set(), "cx": []})
u_byname = collections.defaultdict(list)
for i, u in enumerate(U):
    if not u["c"]: u_byname[u["k"]].append(i)
u_tree = STRtree([Point(u["x"], u["y"]) for u in U[:NU_OP]])

def match_user(c):
    best = None; bd = 1e9
    for i in u_byname.get(c["k"], []):
        d = math.hypot(U[i]["x"] - c["x"], U[i]["y"] - c["y"])
        if d < bd: best, bd = i, d
    if best is not None and bd <= 1500: return best
    best = None; bd = 1e9
    for i in u_tree.query(Point(c["x"], c["y"]).buffer(300)):
        d = math.hypot(U[i]["x"] - c["x"], U[i]["y"] - c["y"])
        if d < bd: best, bd = i, d
    return best

for c in cx:
    c["u"] = None if c["con"] else match_user(c)
    if c["u"] is not None: U[c["u"]]["cx"].append(c)

# 역×노선(a2) → 노선 id
A2MAP = {"1호선": "S1", "2호선": "S2", "3호선": "S3", "4호선": "S4", "5호선": "S5", "6호선": "S6", "7호선": "S7", "8호선": "S8", "9호선": "S9",
         "인천1호선": "I1", "인천2호선": "I2", "경의중앙선": "GJ", "수인분당선": "SB", "신분당선": "SS", "경춘선": "GC", "경강선": "GG",
         "서해선": "SH", "공항철도": "AR", "GTX-A": "GA", "우이신설선": "UI", "신림선": "SL", "의정부경전철": "UJ", "용인경전철": "EV",
         "김포골드라인": "GP", "부산1호선": "B1", "부산2호선": "B2", "부산3호선": "B3", "부산4호선": "B4", "부산김해경전철": "BG",
         "동해선": "DH", "대구1호선": "D1", "대구2호선": "D2", "대구3호선": "D3", "대경선": "DG", "대전1호선": "J1", "광주1호선": "K1"}
uid2i = {u["id"]: i for i, u in enumerate(U)}
a2_lines = collections.defaultdict(set)
for _, r in UB.iterrows():
    if r["노선"] in A2MAP and r["역ID"] in uid2i: a2_lines[uid2i[r["역ID"]]].add(A2MAP[r["노선"]])

# 도시·광역철도 : 정차 순서를 연구진 역으로 옮기기
for L in LINES:
    useqs = []
    for s in L["seqs"]:
        q = []
        for c in s:
            u = c.get("u")
            if u is None: continue
            if q and q[-1] == u: continue
            q.append(u)
        if len(q) >= 2: useqs.append(q)
    L["useqs"] = useqs
    L["ust"] = sorted({u for q in useqs for u in q})
    for u in L["ust"]: U[u]["lines"].add(L["id"])
for i, ls in a2_lines.items():
    U[i]["lines"] |= ls
# a2 에는 있으나 정차 순서에서 빠진 역 보고
miss = collections.Counter()
for i, ls in a2_lines.items():
    for l in ls:
        L = next(x for x in LINES if x["id"] == l)
        if i not in L["ust"]: miss[l] += 1
print("a2-only (정차순서 누락)", dict(miss))

# ================================================================ 7. 기차 : 선로 + 연구진 위계(고속·일반·광역)로 역 붙이기
def mst_paths(idx):
    n = len(idx)
    if n < 2: return []
    xy = [(U[i]["x"], U[i]["y"]) for i in idx]
    inT = [False] * n; adj = collections.defaultdict(list); best = [1e18] * n; par = [-1] * n; best[0] = 0
    for _ in range(n):
        u = min((i for i in range(n) if not inT[i]), key=lambda i: best[i]); inT[u] = True
        if par[u] >= 0: adj[u].append(par[u]); adj[par[u]].append(u)
        for v in range(n):
            if not inT[v]:
                d = math.hypot(xy[u][0] - xy[v][0], xy[u][1] - xy[v][1])
                if d < best[v]: best[v], par[v] = d, u
    def far(src):
        dist = {src: 0}; prev = {src: None}; st = [src]
        while st:
            u = st.pop()
            for v in adj[u]:
                if v not in dist:
                    dist[v] = dist[u] + math.hypot(xy[u][0] - xy[v][0], xy[u][1] - xy[v][1]); prev[v] = u; st.append(v)
        return max(dist, key=dist.get), prev
    a, _ = far(0); b, prev = far(a)
    path = []; x = b
    while x is not None: path.append(x); x = prev[x]
    used = set(path); paths = [path]; changed = True
    while changed:
        changed = False
        for u in list(used):
            for v in adj[u]:
                if v in used: continue
                br = [u, v]; used.add(v); cur = v
                while True:
                    nxt = [w for w in adj[cur] if w not in used]
                    if not nxt: break
                    cur = nxt[0]; used.add(cur); br.append(cur)
                paths.append(br); changed = True
    return [[idx[i] for i in p] for p in paths]

for tr in TRAINS:
    tr["pg"] = pg = proj(tr["geom"])
    on = []
    for i in u_tree.query(pg.buffer(160)):
        u = U[i]
        if tr["k"] == "hsr":
            if not u["f"][0]: continue
        elif not (u["f"][0] or u["f"][2] or u["f"][3]):
            continue
        if pg.distance(Point(u["x"], u["y"])) <= 150: on.append(i)
    tr["ust"] = on
    for i in on: U[i]["lines"].add("T:" + tr["n"])
# 2차 : 기차역(고속·일반·광역 위계)인데 선로에 못 붙은 역 → 700m 안의 가장 가까운 선로
fix = 0
for i, u in enumerate(U[:NU_OP]):
    if not (u["f"][0] or u["f"][2]): continue
    if any(l.startswith("T:") for l in u["lines"]): continue
    pt = Point(u["x"], u["y"]); best = []
    for tr in TRAINS:
        if tr["k"] == "freight": continue
        if tr["k"] == "hsr" and not u["f"][0]: continue
        d = tr["pg"].distance(pt)
        if d <= 700: best.append((d, tr))
    best.sort(key=lambda x: x[0])
    for d, tr in best[:2]:
        if d <= best[0][0] + 80:
            tr["ust"].append(i); u["lines"].add("T:" + tr["n"]); fix += 1
print("기차역 2차 연결", fix)
for tr in TRAINS:
    tr["useqs"] = mst_paths(tr["ust"])

# 공사·계획 노선 : 연구진 계획역 + OSM 공사역
# 양산선(도시철도, 2026.12.31 개통 예정)은 OSM 에 모노레일 선로로 들어 있음
ys = [w for w in G["ways"] if w["tags"].get("railway") == "monorail" and (w["tags"].get("name") or "") == "양산선" and not w["tags"].get("service")]
if ys:
    g = merge_lines([w["geom"] for w in ys])
    CONS.append(dict(n="양산선", geom=g, km=length_km(g), k="con", st=[]))
# 같은 이름의 공사·계획 노선은 하나로 (공사 중 우선)
_m = {}
for cl in CONS:
    if cl["n"] in _m:
        o = _m[cl["n"]]
        o["geom"] = unary_union([o["geom"], cl["geom"]]); o["km"] = round(o["km"] + cl["km"], 1)
        o["k"] = "con" if "con" in (o["k"], cl["k"]) else "plan"; o["st"] = o.get("st", []) + cl.get("st", [])
    else:
        _m[cl["n"]] = cl
CONS = list(_m.values())
PL2CON = {"GTX-B": ["GTX-B"], "GTX-C": ["GTX-C"], "위례선(트램)": ["위례선"], "양산선": ["양산선"], "GTX-A": ["GTX-A"], "서해선": ["서해선"]}
CONS.sort(key=lambda t: -t["km"])
for i, cl in enumerate(CONS): cl["id"] = f"C{i}"
for u in U:
    if u["c"]:
        for nm in PL2CON.get(u["pl"], []):
            for cl in CONS:
                if cl["n"] == nm: u["lines"].add(cl["id"])
        if u["pl"] == "GTX-A": u["lines"].add("GA")
        if u["pl"] == "서해선": u["lines"].add("SH")
# OSM 공사역(연구진 자료에 없는 것 : 광주 2호선·사상하단선 등)
extra = 0
for cl in CONS:
    for c in cl.get("st", []):
        if any(u["c"] and u["k"] == c["k"] and math.hypot(u["x"] - c["x"], u["y"] - c["y"]) < 1500 for u in U[NU_OP:]): continue
        if "ui" not in c:
            nm = collections.Counter(n["tags"].get("name:ko") or n["tags"].get("name") for n in c["nodes"]).most_common(1)[0][0]
            U.append({"id": f"O{len(U):04d}", "n": nm, "k": c["k"], "lat": c["lat"], "lon": c["lon"], "x": c["x"], "y": c["y"], "sd": "", "gw": "",
                      "t": "T7", "f": [0] * 6, "on": None, "off": None, "nd": "", "src": "OpenStreetMap(공사 중 역)", "c": 1, "pl": cl["n"],
                      "goal": "", "state": "공사중", "lines": set(), "cx": [c]})
            c["ui"] = len(U) - 1; extra += 1
        U[c["ui"]]["lines"].add(cl["id"])
    cl["ust"] = [c["ui"] for c in cl.get("st", []) if "ui" in c]
for cl in CONS:
    # 계획역 순서 : 선로에 투영
    pg = proj(cl["geom"]); idx = [i for i, u in enumerate(U) if cl["id"] in u["lines"]]
    cl["ust"] = sorted(idx, key=lambda i: pg.project(Point(U[i]["x"], U[i]["y"])))
print("OSM 공사역 추가", extra)

# ================================================================ 8. 공공데이터·OSM 으로 역 정보 보강
off = pd.read_excel(f"{DL}/전체_도시철도역사정보_20260630.xlsx"); off["k"] = off["역사명"].map(norm)
rafis = pd.read_csv(f"{DL}/국가철도공단_RAFIS_역 정보_20240816.csv", encoding="cp949"); rafis["k"] = rafis["역명"].map(norm)
rafis_open = {}
for _, r in rafis.iterrows():
    if pd.isna(r["역폐지일자"]) and isinstance(r["역신설일자"], str): rafis_open.setdefault(r["k"], r["역신설일자"])
for u in U:
    rows = off[off["k"] == u["k"]]
    no = []; addr = ""; en = ""; hani = ""; ops = set()
    for _, r in rows.iterrows():
        x, y = P(r["역위도"], r["역경도"])
        if math.hypot(x - u["x"], y - u["y"]) > 1500: continue
        no.append(f'{r["노선명"]} {r["역번호"]}')
        addr = addr or (r["역사도로명주소"] if isinstance(r["역사도로명주소"], str) else "")
        en = en or (r["영문역사명"] if isinstance(r["영문역사명"], str) else "")
        hani = hani or (r["한자역사명"] if isinstance(r["한자역사명"], str) else "")
        if isinstance(r["운영기관명"], str): ops.add(r["운영기관명"])
    nodes = [n for c in u["cx"] for n in c["nodes"]]
    en = en or next((n["tags"].get("name:en") for n in nodes if n["tags"].get("name:en")), "")
    hani = hani or next((n["tags"].get("name:ko-Hani") or n["tags"].get("name:zh") for n in nodes if (n["tags"].get("name:ko-Hani") or n["tags"].get("name:zh"))), "")
    for n in nodes:
        o = n["tags"].get("operator")
        if o: ops.update(x.strip() for x in o.split(";"))
    if not addr:
        n0 = next((n for n in nodes if n["tags"].get("addr:street")), None)
        if n0:
            t = n0["tags"]; addr = " ".join(x for x in [t.get("addr:province"), t.get("addr:city"), t.get("addr:district"), t.get("addr:street"), t.get("addr:housenumber")] if x)
    od = next((n["tags"].get("start_date") for n in nodes if n["tags"].get("start_date")), "") or rafis_open.get(u["k"], "")
    u.update(no=no[:8], addr=addr, en=en, hani=hani, ops=sorted(ops)[:4], od=od)

# ================================================================ 9. KTDB GTFS(2025) : 역 간 소요시간 · 하루 운행횟수 (도시·광역철도)
GT = json.load(open(os.path.join(RAW, "gtfs_rail_agg.json")))
GMAP = {"GTX-A": "GA", "경강선": "GG", "경의중앙선": "GJ", "경춘선": "GC", "공항철도": "AR", "광주1호선": "K1", "김포도시철도": "GP",
        "대경선": "DG", "대구1호선": "D1", "대구2호선": "D2", "대구3호선": "D3", "대전1호선": "J1", "동해선": "DH", "부산1호선": "B1",
        "부산2호선": "B2", "부산3호선": "B3", "부산4호선": "B4", "부산김해경전철": "BG", "서울1호선": "S1", "서울2호선": "S2", "서울3호선": "S3",
        "서울4호선": "S4", "서울5호선": "S5", "서울6호선": "S6", "서울7호선": "S7", "서울8호선": "S8", "서울9호선": "S9", "서해선": "SH",
        "수인분당선": "SB", "신림선": "SL", "신분당선": "SS", "용인경전철": "EV", "우이신설경전철": "UI", "의정부경전철": "UJ",
        "인천1호선": "I1", "인천2호선": "I2"}
trips_day = collections.Counter()
for rid, (sn, ln, ty) in GT["routes"].items():
    if ty == "1" and sn in GMAP: trips_day[GMAP[sn]] += GT["tripcount"].get(rid, 0)
gstop_u = {}
for sid, (nm, la, lo) in GT["stops"].items():
    k = norm(re.sub(r"\(.*?\)", "", nm)); x, y = P(la, lo)
    best = None; bd = 1e9
    for i in u_byname.get(k, []):
        d = math.hypot(U[i]["x"] - x, U[i]["y"] - y)
        if d < bd: best, bd = i, d
    if best is None or bd > 1500:
        best = None; bd = 1e9
        for i in u_tree.query(Point(x, y).buffer(200)):
            d = math.hypot(U[i]["x"] - x, U[i]["y"] - y)
            if d < bd: best, bd = i, d
    if best is not None: gstop_u[sid] = best
etime = {}
for a, b, rid, med, n in GT["edges"]:
    ua, ub = gstop_u.get(a), gstop_u.get(b)
    if ua is None or ub is None or ua == ub or med <= 0: continue
    key = (min(ua, ub), max(ua, ub))
    if key not in etime or med < etime[key]: etime[key] = med
print("GTFS 역 매칭", len(gstop_u), "/", len(GT["stops"]), " 구간 시간", len(etime))

# ================================================================ 10. 내보내기
def region_of(lat, lon):
    if lat > 36.9 and lon < 127.85 and not (lat < 37.3 and lon > 127.6): return "수도권"
    if lat > 37.0 and lon >= 127.6: return "강원"
    if lat < 35.6 and lon > 128.45: return "부산·울산·경남"
    if lat >= 35.6 and lon > 128.3: return "대구·경북"
    if lon < 127.6 and lat < 35.9: return "광주·전라"
    return "대전·충청"

def enc_poly(coords):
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

def enc_geom(geom, tol):
    res = []
    for p in parts(geom):
        s = p.simplify(tol, preserve_topology=False)
        cs = [(y, x) for x, y in s.coords]
        if len(cs) >= 2: res.append(enc_poly(cs))
    return res

def useq_km(seqs, fallback):
    seen = set(); tot = 0
    for q in seqs:
        for a, b in zip(q, q[1:]):
            k = (min(a, b), max(a, b))
            if k in seen: continue
            seen.add(k); tot += math.hypot(U[a]["x"] - U[b]["x"], U[a]["y"] - U[b]["y"])
    return round(tot * 1.1 / 1000, 1) if tot > 0 else fallback

TCOL = {"hsr": "#8B1E3F", "train": "#4B5563", "freight": "#9CA3AF"}
lines_out = []
for L in LINES:
    if L["geom"] is None: continue
    td = trips_day.get(L["id"], 0)
    lines_out.append({"id": L["id"], "s": L["s"], "n": L["n"], "en": L["en"], "c": L["c"], "k": L["k"], "r": L["r"],
                      "op": L["op"], "km": useq_km(L["useqs"], round(L["km"] / 2, 1)), "st": len(L["ust"]), "note": L["note"],
                      "status": L["status"], "td": td, "g": enc_geom(L["geom"], 0.00004), "q": L["useqs"]})
TRAINS.sort(key=lambda t: (0 if t["k"] == "hsr" else (1 if t["k"] == "train" else 2), -t["km"]))
for i, tr in enumerate(TRAINS):
    tr["out_id"] = f"T{i}"
    lines_out.append({"id": tr["out_id"], "s": "", "n": tr["n"], "en": "", "c": TCOL[tr["k"]], "k": tr["k"], "r": "기차", "op": [],
                      "km": useq_km(tr["useqs"], round(tr["km"] / 2, 1)), "st": len(tr["ust"]), "note": "", "status": "op", "td": 0,
                      "g": enc_geom(tr["geom"], 0.00008), "q": tr["useqs"]})
_opnames = {L["n"] for L in LINES} | {t["n"] for t in TRAINS} | {"GTX-A", "신분당선", "서해선", "경강선", "동해선", "장항선", "경전선", "호남고속선"}
CONS = [cl for cl in CONS if cl["n"] not in ("회천중앙역", "별내선", "병점기지선", "옥계역 지선")]
for cl in CONS:
    rp = cl["geom"].representative_point()
    if cl["n"] in _opnames and cl["k"] == "con": cl["n"] = cl["n"] + " (공사 구간)"
    elif cl["n"] in _opnames: cl["n"] = cl["n"] + " (계획 구간)"
    lines_out.append({"id": cl["id"], "s": "", "n": cl["n"], "en": "", "c": "#E0457B" if cl["k"] == "con" else "#8E7CC3", "k": cl["k"],
                      "r": region_of(rp.y, rp.x), "op": [], "km": round(cl["km"] / (2 if cl["km"] > 20 else 1), 1), "st": len(cl["ust"]),
                      "note": ("개통 예정 2026.12.31" if cl["n"] == "양산선" else ("공사 중" if cl["k"] == "con" else "계획 (OSM 표기)")),
                      "status": cl["k"], "td": 0, "g": enc_geom(cl["geom"], 0.00006), "q": [cl["ust"]] if len(cl["ust"]) >= 2 else []})
OLDS.sort(key=lambda t: -t["km"])
for i, ol in enumerate(OLDS):
    rp = ol["geom"].representative_point()
    lines_out.append({"id": f"X{i}", "s": "", "n": ol["n"], "en": "", "c": "#9CA3AF", "k": "old", "r": region_of(rp.y, rp.x), "op": [],
                      "km": ol["km"], "st": 0, "note": "폐선·휴지선", "status": "old", "td": 0, "g": enc_geom(ol["geom"], 0.0001), "q": []})
ORDER = {l["id"]: i for i, l in enumerate(lines_out)}
key2out = {L["id"]: L["id"] for L in LINES}
for tr in TRAINS: key2out["T:" + tr["n"]] = tr["out_id"]
for cl in CONS: key2out[cl["id"]] = cl["id"]

st_out = []
for u in U:
    Ls = sorted({key2out[k] for k in u["lines"] if k in key2out}, key=lambda x: ORDER[x])
    row = {"id": u["id"], "n": u["n"], "en": u["en"], "h": u["hani"], "a": round(u["lat"], 5), "o": round(u["lon"], 5), "L": Ls,
           "t": u["t"], "f": "".join(str(x) for x in u["f"]), "sd": u["sd"], "gw": u["gw"], "c": u["c"]}
    if u["on"] is not None: row["on"] = u["on"]; row["off"] = u["off"]
    if u["nd"]: row["nd"] = u["nd"]
    if u["no"]: row["no"] = u["no"]
    if u["addr"]: row["ad"] = u["addr"]
    if u["ops"]: row["op"] = u["ops"]
    if u["od"]: row["od"] = u["od"]
    if u["c"]: row.update(pl=u.get("pl", ""), goal=u.get("goal", ""), state=u.get("state", ""), src=u["src"])
    st_out.append(row)
# 구간 소요시간 (분) : GTFS 값이 있는 것만, 나머지는 화면에서 거리로 추정
E = {}
for l in lines_out:
    for q in l["q"]:
        for a, b in zip(q, q[1:]):
            k = (min(a, b), max(a, b))
            if k in etime: E[f"{k[0]}-{k[1]}"] = etime[k]
meta = {"osm": "2026-11-28", "built": "2026-12-15", "gtfs": "KTDB 대중교통 GTFS(2025)",
        "src": ["연구진 「전국 철도역세권 21레이어」(2026.12) — 역 1,233곳·계획역 46곳·위계·승하차(서울 교통카드 2023.9)",
                "OpenStreetMap(© OpenStreetMap contributors, ODbL) — 노선 선형·정차 순서·공사 중/폐선",
                "국가철도공단 전체 도시철도역사정보(2026.6.30)·RAFIS 역 정보(2024.8.16) — 역번호·주소·개업일",
                "KTDB 대중교통 GTFS(2025) — 도시·광역철도 역 간 소요시간·하루 운행횟수"],
        "n_lines": sum(1 for l in lines_out if l["k"] not in ("con", "plan", "old", "freight")),
        "n_st": sum(1 for s in st_out if not s["c"]), "n_plan": sum(1 for s in st_out if s["c"])}
# 열차 운행 계통(길찾기 전용, 지도에는 그리지 않음) : 코레일 KTX 노선별 역정보 + SRT
SVC = []
_ktx = pd.read_csv(f"{DL}/한국철도공사_KTX 노선별 역정보_20251121.csv", encoding="cp949")
_alias = {"여수EXPO": "여수엑스포", "울산(통도사)": "울산", "진부(오대산)": "진부", "판교(경기)": "판교"}
def _find(nm):
    k = norm(_alias.get(nm, nm)); c = [i for i in u_byname.get(k, []) if U[i]["f"][0] or U[i]["f"][2] or U[i]["f"][3]] or u_byname.get(k, [])
    if not c and k == "판교": c = [i for i, u in enumerate(U[:NU_OP]) if u["n"].startswith("판교")]
    return c[0] if c else None
SEQS = [
 ("KTX 경부선", ["행신", "서울", "광명", "천안아산", "오송", "대전", "김천구미", "동대구", "경주", "울산", "부산"]),
 ("KTX 경부선", ["서울", "영등포", "수원", "천안아산"]),
 ("KTX 경부선", ["동대구", "경산", "밀양", "물금", "구포", "부산"]),
 ("KTX 경부선", ["대전", "서대구", "동대구"]),
 ("KTX 포항", ["경주", "포항"]),
 ("KTX 경전선", ["동대구", "밀양", "진영", "창원중앙", "창원", "마산", "진주"]),
 ("KTX 호남선", ["행신", "서울", "용산", "광명", "천안아산", "오송", "공주", "익산", "김제", "정읍", "장성", "광주송정", "나주", "목포"]),
 ("KTX 호남선", ["오송", "서대전", "계룡", "논산", "익산"]),
 ("KTX 전라선", ["익산", "전주", "남원", "곡성", "구례구", "순천", "여천", "여수엑스포"]),
 ("KTX 강릉선", ["서울", "청량리", "상봉", "덕소", "양평", "서원주", "만종", "횡성", "둔내", "평창", "진부", "강릉"]),
 ("KTX 강릉선", ["강릉", "정동진", "묵호", "동해"]),
 ("KTX-이음 중앙선", ["청량리", "양평", "서원주", "원주", "제천", "단양", "풍기", "영주", "안동", "의성", "영천", "경주", "태화강", "부전"]),
 ("KTX-이음 중부내륙선", ["판교", "부발", "가남", "감곡장호원", "앙성온천", "충주", "살미", "수안보온천", "연풍", "문경"]),
 ("SRT", ["수서", "동탄", "평택지제", "천안아산"]),
]
for nm, seq in SEQS:
    idx = [x for x in (_find(n) for n in seq) if x is not None]
    old = next((v for v in SVC if v["n"] == nm), None)
    if old: old["q"].append(idx)
    else: SVC.append({"id": f"V{len(SVC)}", "n": nm, "q": [idx]})
print("SVC", [(v["n"], sum(len(q) for q in v["q"])) for v in SVC])
UN = {}
for lay, key in (("c3_union_500m", "500"), ("c3_union_1km", "1000")):
    g = gpd.read_file(f"{Z21}/00_부가레이어.gpkg", layer=lay)
    for _, r in g.iterrows(): UN.setdefault(key, []).append([r["위계"], r["권역"], int(r["역수"]), round(float(r["면적_ha"]))])
meta["union"] = UN
J = {"meta": meta, "lines": lines_out, "st": st_out, "et": E, "svc": SVC}
def _np(o):
    import numpy as np
    if isinstance(o, np.integer): return int(o)
    if isinstance(o, np.floating): return float(o)
    raise TypeError(type(o))
json.dump(J, open(f"{OUT}/kr-rail.json", "w"), ensure_ascii=False, separators=(",", ":"), default=_np)
print("kr-rail.json", os.path.getsize(f"{OUT}/kr-rail.json") // 1024, "KB", meta["n_lines"], meta["n_st"], meta["n_plan"], "edges with time", len(E))

# ================================================================ 11. 연구용 파일
def fc(features): return {"type": "FeatureCollection", "features": features}
feats = []
def add(lid, nm, k, r, col, km, stt, g, extra=None):
    p = {"id": lid, "name": nm, "kind": k, "region": r, "colour": col, "km_est": km, "status": stt}
    if extra: p.update(extra)
    feats.append({"type": "Feature", "properties": p, "geometry": g.__geo_interface__})
for L in LINES:
    if L["geom"] is not None:
        add(L["id"], L["n"], L["k"], L["r"], L["c"], next(l["km"] for l in lines_out if l["id"] == L["id"]), L["status"], L["geom"],
            {"trips_per_day": trips_day.get(L["id"], 0), "operator": ";".join(L["op"])})
for tr in TRAINS: add(tr["out_id"], tr["n"], tr["k"], "기차", TCOL[tr["k"]], next(l["km"] for l in lines_out if l["id"] == tr["out_id"]), "op", tr["geom"])
for cl in CONS: add(cl["id"], cl["n"], cl["k"], "", "", cl["km"], cl["k"], cl["geom"])
for i, ol in enumerate(OLDS): add(f"X{i}", ol["n"], "old", "", "", ol["km"], "old", ol["geom"])
json.dump(fc(feats), open(f"{OUT}/전국_철도노선_lines.geojson", "w"), ensure_ascii=False, default=_np)
gpd.GeoDataFrame.from_features(feats, crs=4326).to_crs(5186).to_file(f"{OUT}/전국_철도노선.gpkg", layer="rail_lines", driver="GPKG")
rows = []
name_of = {l["id"]: l["n"] for l in lines_out}
for s in st_out:
    rows.append({"역ID": s["id"], "역명": s["n"], "영문": s["en"], "한자": s["h"], "노선": ";".join(name_of[x] for x in s["L"]), "노선수": len(s["L"]),
                 "최상위위계": s["t"], "위계플래그(고속·GTX·일반·광역·도시·경전)": s["f"], "시도": s["sd"], "권역": s["gw"],
                 "승차_일평균": s.get("on"), "하차_일평균": s.get("off"), "역번호": ";".join(s.get("no", [])), "주소": s.get("ad", ""),
                 "운영기관": ";".join(s.get("op", [])), "개업일": s.get("od", ""), "신규개통일": s.get("nd", ""), "계획역": s["c"],
                 "계획노선": s.get("pl", ""), "개통목표": s.get("goal", ""), "상태": s.get("state", ""), "위도": s["a"], "경도": s["o"]})
sdf = pd.DataFrame(rows)
sdf.to_csv(f"{OUT}/전국_역_노선연결.csv", index=False, encoding="utf-8-sig")
gpd.GeoDataFrame(sdf, geometry=gpd.points_from_xy(sdf["경도"], sdf["위도"]), crs=4326).to_crs(5186).to_file(f"{OUT}/전국_철도노선.gpkg", layer="stations_lines", driver="GPKG")
seqrows = []
for l in lines_out:
    for qi, q in enumerate(l["q"]):
        for order, si in enumerate(q):
            nxt = q[order + 1] if order + 1 < len(q) else None
            k = f"{min(si, nxt)}-{max(si, nxt)}" if nxt is not None else None
            seqrows.append({"노선ID": l["id"], "노선": l["n"], "갈래": l["k"], "계통": qi + 1, "순서": order + 1, "역ID": st_out[si]["id"], "역명": st_out[si]["n"],
                            "다음역까지_분(GTFS)": E.get(k) if k else None})
pd.DataFrame(seqrows).to_csv(f"{OUT}/노선별_정차역_순서.csv", index=False, encoding="utf-8-sig")
print("research files ok", len(feats), len(rows), len(seqrows))
