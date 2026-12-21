@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================
echo  skyish.kr 배포 — 폰 주소록 쉽게 열기 · 앱 주소록 단추
echo ============================================
git rev-parse --is-inside-work-tree >nul 2>&1
if errorlevel 1 (
  echo [X] 이 폴더가 git 저장소가 아닙니다. HP_hompage작성 폴더 안에서 실행해 주세요.
  goto end
)
echo [1/4] 주소록·앱 화면만 담습니다 (연락처 자료는 안 담깁니다)
git add app.html contact.html .gitignore assets/js/addressbook.js assets/js/contact-tabs.js deploy_phone_addr.cmd
git status --short app.html contact.html .gitignore assets/js/addressbook.js assets/js/contact-tabs.js deploy_phone_addr.cmd
git diff --cached --quiet -- app.html contact.html .gitignore assets/js/addressbook.js assets/js/contact-tabs.js deploy_phone_addr.cmd
if not errorlevel 1 (
  echo     담을 것이 없습니다 — 이미 커밋돼 있습니다. 받아 맞추고 푸시만 해 봅니다.
  goto sync
)
echo [2/4] 커밋
git -c gc.auto=0 commit -m "폰 주소록: 파일 하나로 한 번만 불러오면 저절로 열림, 앱 위쪽에 주소록 단추·skyish.kr 링크" -- app.html contact.html .gitignore assets/js/addressbook.js assets/js/contact-tabs.js deploy_phone_addr.cmd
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
echo  올렸습니다. 1~2분 뒤 폰 앱에서 오른쪽 위 새로고침을 누르면
echo  「주소록」 단추가 보입니다.
:end
pause
