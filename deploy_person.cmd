@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================
echo  skyish.kr 배포 — 첫 화면 Get in touch 를 누르면 APP
echo ============================================
git rev-parse --is-inside-work-tree >nul 2>&1
if errorlevel 1 (
  echo [X] 이 폴더가 git 저장소가 아닙니다. HP_hompage작성 폴더 안에서 실행해 주세요.
  goto end
)
echo [1/4] 첫 화면만 담습니다
git add index.html deploy_person.cmd
git status --short index.html deploy_person.cmd
git diff --cached --quiet -- index.html deploy_person.cmd
if not errorlevel 1 (
  echo     담을 것이 없습니다 — 이미 커밋돼 있습니다. 받아 맞추고 푸시만 해 봅니다.
  goto sync
)
echo [2/4] 커밋
git -c gc.auto=0 commit -m "첫 화면: Get in touch 를 누르면 APP 으로" -- index.html deploy_person.cmd
:sync
echo [3/4] GitHub 쪽 새 커밋(최신뉴스 자동 갱신)을 먼저 받아 맞춥니다
git -c gc.auto=0 pull --rebase --autostash origin main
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
echo  올렸습니다. 1~2분 뒤 skyish.kr 첫 화면에서 Get in touch 를 누르면
echo  APP 이 열립니다.
:end
pause
