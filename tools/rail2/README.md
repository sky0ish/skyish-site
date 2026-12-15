# 전국 철도 노선도 자료 만들기 (rail-map.html)

`rail-map.html` 이 읽는 `kr-rail.json` 을 만드는 방법입니다.
자료는 공개 저장소가 아니라 **Supabase 비공개 보관함 `analysis/rail/kr-rail.json`** 에 둡니다 (로그인·승인된 분만 받음).
(예전 `tools/rail/` 은 MAP 화면의 서울 역 점만 만드는 것으로, 이것과 따로입니다.)

## 들어가는 자료

| 자료 | 쓰는 곳 | 둔 곳 |
|---|---|---|
| OpenStreetMap 한국 추출본 `south-korea-YYMMDD.osm.pbf` (Geofabrik) | 노선 선형 · 정차 순서 · 공사 중/계획/폐선 | 내려받기 폴더 → `tools/rail2/src/` |
| 연구진 「전국 철도역세권 21레이어」 (2026.12) | 역 1,233곳 · 계획역 46곳 · 위계 · 승하차 · 역세권 합집합 면적 | `0.Data/역정보/전국_역정보/` |
| 국가철도공단 전체 도시철도역사정보 (xlsx) · RAFIS 역 정보 (csv) | 역번호 · 주소 · 영문/한자 · 개업일 | `tools/rail2/src/` |
| 한국철도공사 KTX 노선별 역정보 (csv) | KTX 정차역 (길찾기용 열차 계통) | `tools/rail2/src/` |
| KTDB 대중교통 GTFS (2025) zip | 도시·광역철도 역 간 소요시간 · 하루 운행횟수 | `0.Data/역정보/KTDB 철도링크/` |

## 순서

```bash
pip install osmium shapely pyproj geopandas pyogrio openpyxl pandas
set RAIL_RAW=tools/rail2/raw          # 중간 파일 (저장소에 올리지 않음)
set RAIL_OUT=tools/rail2/out          # 결과
set RAIL_SRC=tools/rail2/src          # 공공데이터 원본
set RAIL_Z21=0.Data/역정보/전국_역정보

python tools/rail2/osm_1_relations.py  tools/rail2/src/south-korea-261128.osm.pbf
python tools/rail2/osm_2_geometry.py   tools/rail2/src/south-korea-261128.osm.pbf
python tools/rail2/gtfs_rail_agg.py    "0.Data/역정보/KTDB 철도링크/대중교통GTFS(2025년 기준)_261027.zip"  tools/rail2/raw/gtfs_rail_agg.json
python tools/rail2/build_rail_map.py
python tools/rail2/fix_stations.py   tools/rail2/out/kr-rail.json tools/rail2/out/kr-rail.json
python tools/rail2/add_ktx_routes.py tools/rail2/out/kr-rail.json tools/rail2/out/kr-rail.json
python tools/rail2/add_idea_lines.py tools/rail2/out/kr-rail.json tools/rail2/out/kr-rail.json
```

- `fix_stations.py` : 2026.12.15 점검 보정 — 역명 변경 5곳(당고개→불암산, 뚝섬유원지→자양, 대공원→수성알파시티, 운동장·송담대→용인중앙시장, 신길온천→능길), 동해선 좌천 추가, GTX-A 성남·대경선 북삼·영동선 강릉 정차 순서.
- `add_ktx_routes.py` : KTX·KTX-이음·SRT 운행 계통 8개(코레일 KTX 노선별 역정보 정차역)를 기존 선로를 따라 그릴 노선으로 만듭니다. `k:"hsr"` + `rt:1` — 화면에서는 「KTX·SRT」 층, 환승 노선 수·길찾기에는 넣지 않습니다.
- `add_idea_lines.py` : 발표·구상 노선(GTX-D·E·F 1·2단계, 2호선 신정지선 김포 연장). 근거는 국토부 「교통 분야 3대 혁신 전략」(2024.1.25)과 「제5차 국가철도망 구축계획(안)」 공청회(2026.12.4). 정해지지 않은 역은 지구 중심 어림 좌표이고, 선형은 기존 선로를 따르거나 직선인 개념도입니다. 예전 화면 코드와도 깨지지 않게 `k:"plan"` + `idea:1` 로 넣습니다.

만든 `tools/rail2/out/kr-rail.json` 을 **admin/data.html** (분석 자료 올리기)에 끌어다 놓으면 `rail/` 폴더에 덮어씁니다.

`build_rail_map.py` 는 연구용 파일도 함께 만듭니다 — `전국_철도노선.gpkg`(EPSG:5186, 노선·역 두 레이어),
`전국_철도노선_lines.geojson`, `전국_역_노선연결.csv`, `노선별_정차역_순서.csv`.

## 정리 규칙 (요약)

- **도시·광역철도·경전철 38개 노선** : OSM 의 노선 관계(route_master)에서 선형과 정차 순서를 가져와, 같은 이름·1.5km 안(아니면 300m 안 가장 가까운) 연구진 역에 맞춥니다.
- **기차 노선** : OSM 선로(`railway=rail`, 본선·지선)를 선로 이름(경부선·중앙선 …)으로 묶고, 연구진 위계가 고속·일반·광역인 역 가운데 150m 안(못 붙은 기차역은 700m 안 가장 가까운 선로)을 그 노선 역으로 봅니다. 역 순서는 최소신장트리로 정합니다.
- **공사 중·계획** : OSM `railway=construction/proposed` 를 이름별로 묶고, 연구진 계획역 + OSM 공사역(광주 2호선·사상하단선 등)을 붙입니다.
- **길찾기** : 역 간 시간은 GTFS 중앙값, 없으면 거리로 어림. KTX·SRT 는 코레일 KTX 노선별 역정보로 만든 열차 계통을 씁니다.
- 노선 길이는 정차역 사이 직선거리 × 1.1 의 어림값입니다.

## 출처 표기

노선 © OpenStreetMap contributors (ODbL) · 배경 지도 © Esri / © OpenStreetMap (2026.12부터 CARTO 는 키를 요구해 뺐음) · 역 : 연구진 21레이어(2026.12) · 시간 : KTDB 대중교통 GTFS(2025).
