@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================
echo  skyish.kr 배포 — DATA / 산업 / 경기도 건설산업
echo ============================================
git rev-parse --is-inside-work-tree >nul 2>&1
if errorlevel 1 (
  echo [X] 이 폴더가 git 저장소가 아닙니다. HP_hompage작성 폴더 안에서 실행해 주세요.
  goto end
)
echo [1/4] 경기도 건설산업 화면·자료만 담습니다
git add gg-construction.html assets/js/gg-construction.js "assets/data/construction" "assets/img/construction" assets/img/gg-construction-card.jpg pictures.html assets/js/main.js deploy_construction.cmd
git status --short
git diff --cached --quiet
if not errorlevel 1 (
  echo     담을 것이 없습니다 — 이미 커밋돼 있습니다. 푸시만 해 봅니다.
  goto push
)
echo [2/4] 커밋
git commit -m "DATA 산업: 경기도 건설산업 판 (공공 건설사업 114건 유형 4·16 그루핑, 분포 지도·통계, 1.GIS SHP 경계)"
:push
echo [3/4] GitHub 의 새 내용(날마다 도는 news-bot 갱신 등)을 먼저 받아 합칩니다
git pull --rebase --autostash origin main
if errorlevel 1 (
  git rebase --abort >nul 2>&1
  echo [X] GitHub 내용과 합치다 충돌이 났습니다. 아무것도 올리지 않았습니다. 위 메시지를 그대로 알려 주세요.
  goto end
)
echo [4/4] GitHub 으로 올립니다
git push origin main
if errorlevel 1 (
  echo [X] 푸시에 실패했습니다. 위 메시지를 그대로 알려 주세요.
  goto end
)
echo  올렸습니다. 1~2분 뒤 skyish.kr/pictures.html?cat=industry 에 반영됩니다.
:end
pause
