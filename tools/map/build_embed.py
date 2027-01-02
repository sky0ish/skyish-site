# -*- coding: utf-8 -*-
"""
1_MAP 의 KMZ·KML 을 모두 사이트에 심는 자료로 굽습니다.
  돌리는 법 :  홈피 뿌리에서   python tools/map/build_embed.py
  결과      :  assets/data/embed-maps.json

· 2026-08 에 이미 심은 다섯 지도(부산출장·강원도·경기북부·국내여행·서울맛집)는 열쇠와 차례를 그대로 둡니다.
  홈페이지에서 옮기거나 고친 기록이 이 열쇠에 물려 있습니다 — 새로 생긴 장소는 맨 뒤에만 붙입니다.
· 나머지 지도는 파일 하나가 어미 레이어, 그 안의 폴더가 하위 레이어입니다.
· 새 파일을 1_MAP 에 넣고 다시 돌리면 그것도 레이어가 됩니다.
"""
import glob, io, json, os, re, sys, unicodedata, zipfile
import xml.etree.ElementTree as ET
sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.path.join(ROOT, "1_MAP")
OUT = os.path.join(ROOT, "assets", "data", "embed-maps.json")

# 이미 심은 지도 : 파일 이름에 든 말 → 열쇠 앞머리
OLD = {"부산출장": "부산출장", "강원도여행": "강원도여행", "경기북부": "경기북부", "국내여행": "국내여행", "서울ㅡ맛집": "서울"}
# 화면에 보일 이름 (사람 이름이 든 파일 이름은 그대로 내보내지 않습니다)
TITLE = {
    "2024 01 영국여행": "영국여행 (2024.1)", "202404_동경출장_강식옥진아": "동경출장 (2024.4)",
    "2025_2월_파리여행": "파리여행 (2025.2)", "2026 0421-0503  이태리여행 ♡ 제목없는 지도": "이탈리아여행 (2026.4)",
    "베네치아_미래": "베네치아", "기타지역": "기타지역 휴게소 맛집", "후쿠오카 여행": "후쿠오카여행",
    "동경 가볼만한 곳": "동경 가볼만한 곳", "양평, 가평": "양평·가평", "제목없는 지도": "제목없는 지도 (분교 2곳)",
}
FIX = {"갈만한곳곳": "갈만한 곳", "가볼곳": "가볼 곳", "나폴리피렌체피사루카": "나폴리·피렌체·피사·루카", "firenze": "Firenze",
       "Firenze_불가": "Firenze (못 간 곳)", "Station_Airport": "역·공항", "호텔_펜션": "호텔·펜션", "식당호텔": "식당·호텔", "호탤": "호텔"}
PALETTE = ["#d63a2f", "#2a5fa8", "#e0a70a", "#3f8b4a", "#8a6bb0", "#0288D1", "#c85a12", "#b0468f", "#2b8f8f", "#7a5230"]
PARENT = ["#37474F", "#5D4037", "#283593", "#00695C", "#AD1457", "#4527A0", "#9E5A00", "#33691E"]

tag = lambda e: e.tag.split("}")[-1]
kid = lambda e, n: next((x for x in e if tag(x) == n), None)
text = lambda e, n: ((kid(e, n).text or "") if kid(e, n) is not None else "").strip()
slug = lambda s: re.sub(r"[^a-z0-9가-힣]+", "-", s.lower()).strip("-")


def read(path):
    if path.lower().endswith(".kmz"):
        with zipfile.ZipFile(path) as z:
            return ET.fromstring(z.read(next(n for n in z.namelist() if n.lower().endswith(".kml"))))
    return ET.parse(path).getroot()


def places(box):
    out = []
    for pm in box.iter():
        if tag(pm) != "Placemark":
            continue
        co = next((x.text for x in pm.iter() if tag(x) == "coordinates" and x.text), "")
        m = re.match(r"\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)", co)
        if not m:
            continue
        p = {"n": re.sub(r"\s+", " ", text(pm, "name")) or "이름 없음", "lat": round(float(m[2]), 6), "lng": round(float(m[1]), 6)}
        d = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", text(pm, "description"))).strip()[:200]
        if d:
            p["d"] = d
        out.append(p)
    return out


def folders(path):
    r = read(path)
    fs = [(text(f, "name"), places(f)) for f in r.iter() if tag(f) == "Folder"]
    return [f for f in fs if f[1]] or [("", places(r))]


old = json.load(io.open(OUT, encoding="utf-8"))["layers"]
layers = [L for L in old if not L.get("src")]           # 처음 심은 층들
keys = {L["key"] for L in layers}
stems = {}
for p in sorted(glob.glob(os.path.join(SRC, "*.km[lz]"))):
    stems.setdefault(unicodedata.normalize("NFC", os.path.splitext(os.path.basename(p))[0]), []).append(p)

fresh, skipped = [], []
for stem, paths in stems.items():
    paths.sort(key=lambda p: p.lower().endswith(".kml"))  # 같은 이름이면 KMZ 가 먼저입니다
    fs = folders(paths[0])
    for more in paths[1:]:                                # KML 쌍둥이에만 있는 장소를 더합니다
        for name, ps in folders(more):
            mine = next((f for f in fs if f[0] == name), None)
            if not mine:
                if ps: fs.append((name, ps))
                continue
            have = {(q["n"], round(q["lat"], 4)) for q in mine[1]}
            mine[1].extend(q for q in ps if (q["n"], round(q["lat"], 4)) not in have)
    fs = [f for f in fs if f[1]]
    if not fs:
        skipped.append(stem); continue

    head = next((v for k, v in OLD.items() if k in stem), None)
    if head:
        for name, ps in fs:
            key = slug(head + "-" + (name if name and "제목없" not in name else "all"))
            L = next((x for x in layers if x["key"] == key), None)
            if not L:
                raise SystemExit("못 찾은 층: " + key)
            have = {(q["n"], round(q["lat"], 4)) for q in L["places"]}
            add = [q for q in ps if (q["n"], round(q["lat"], 4)) not in have]
            L["places"] += add
            for q in add: print("  + %s ← %s" % (L["name"], q["n"]))
        continue

    i = len(fresh)
    title = TITLE.get(stem, stem)
    board = "urban" if "균형발전" in stem else "trip"
    if board == "urban": fs.sort(key=lambda f: f[0])
    base = {"grp": "hot", "on": ["hot", board], "src": title}
    pk = "m-" + slug(title)
    if len(fs) == 1:
        fresh.append([{"key": pk, "name": title, "color": PARENT[i % len(PARENT)], **base, "places": fs[0][1]}])
        continue
    group = [{"key": pk, "name": title, "color": PARENT[i % len(PARENT)], **base, "places": []}]
    for n, (name, ps) in enumerate(fs):
        nm = FIX.get(name, name.replace("_", " ")) if name and "제목없" not in name else "기타"
        k = pk + "-" + slug(name or "etc")
        while k in keys or any(k == g["key"] for g in group): k += "x"
        group.append({"key": k, "name": nm, "color": PALETTE[n % len(PALETTE)], **base, "parent": pk, "places": ps})
    fresh.append(group)

# 핫플 화면에서 1_MAP 의 지도를 모두 볼 수 있게 합니다
for L in layers:
    if L["grp"] != "hot": L["on"] = ["hot", L["grp"]]
layers += [L for g in fresh for L in g]
data = {"name": "심긴 지도", "from": "1_MAP (tools/map/build_embed.py)",
        "count": sum(len(L["places"]) for L in layers), "layers": layers}
with io.open(OUT, "w", encoding="utf-8", newline="\n") as f:
    f.write(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
for g in fresh:
    print("%s  %d곳 : %s" % (g[0]["name"], sum(len(x["places"]) for x in g), ", ".join("%s %d" % (x["name"], len(x["places"])) for x in g[1:])))
print("건너뜀:", skipped, "| 층", len(layers), "· 점", data["count"])
