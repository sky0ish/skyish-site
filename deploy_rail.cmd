@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================
echo  skyish.kr 배포 — DATA / 역세권 「전국 철도 노선도와 역세권」
echo ============================================
git rev-parse --is-inside-work-tree >nul 2>&1
if errorlevel 1 (
  echo [X] 이 폴더가 git 저장소가 아닙니다. HP_hompage작성 폴더 안에서 실행해 주세요.
  goto end
)
echo [1/4] 노선도 화면 · DATA 목록(역세권 갈래) · 자료 올리기 화면만 담습니다 (자료는 비공개 보관함)
git add .gitignore rail-map.html pictures.html assets/js/rail-map.js assets/js/main.js assets/img/rail-map-card.jpg assets/js/admin-data.js admin/data.html tools/rail2/README.md tools/rail2/osm_1_relations.py tools/rail2/osm_2_geometry.py tools/rail2/gtfs_rail_agg.py tools/rail2/build_rail_map.py tools/rail2/fix_stations.py tools/rail2/add_ktx_routes.py tools/rail2/add_idea_lines.py deploy_rail.cmd
git status --short rail-map.html pictures.html assets/js/rail-map.js assets/js/main.js assets/js/admin-data.js admin/data.html assets/img/rail-map-card.jpg tools/rail2 deploy_rail.cmd
git diff --cached --quiet
if not errorlevel 1 (
  echo     담을 것이 없습니다 — 이미 커밋돼 있습니다. 받아 맞추고 푸시만 해 봅니다.
  goto sync
)
echo [2/4] 커밋
git commit -m "철도 노선도: KTX·SRT 운행 계통 8개 노선과 KTX·SRT/GTX 따로 켜고 끄기, 좌우 칸 좁힘·너비 끌어 조절·역 카드 옮기기"
:sync
echo [3/4] GitHub 쪽 새 커밋(최신뉴스 자동 갱신)을 먼저 받아 맞춥니다
git pull --rebase --autostash origin main
if errorlevel 1 (
  echo [X] 받아 맞추기에 실패했습니다. 위 메시지를 그대로 알려 주세요.
  goto end
)
echo [4/4] GitHub 으로 올립니다
git push origin main
if errorlevel 1 (
  echo [X] 푸시에 실패했습니다. 위 메시지를 그대로 알려 주세요.
  goto end
)
echo.
echo  올렸습니다. 1~2분 뒤 skyish.kr/pictures.html?cat=station 에
echo  「전국 철도 노선도와 역세권」 카드가 보이면 반영된 것입니다.
:end
pause
