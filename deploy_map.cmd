@echo off
cd /d "%~dp0"
echo ==== skyish.kr deploy : MAP ====
if exist ".git\index.lock" goto busy
git config gc.auto 0
git add map.html assets/js/seoul-map.js assets/js/imgshrink.js assets/css/seoul-map.css deploy_map.cmd
git diff --cached --quiet -- map.html assets/js/seoul-map.js assets/js/imgshrink.js assets/css/seoul-map.css deploy_map.cmd
if errorlevel 1 git commit -m "MAP: add layers by title, list places of embedded map layers, scrollable layer panel" -- map.html assets/js/seoul-map.js assets/js/imgshrink.js assets/css/seoul-map.css deploy_map.cmd
echo.
echo ---- pull ----
git pull --rebase --autostash origin main
if errorlevel 1 goto fail
echo.
echo ---- push ----
git push origin main
if errorlevel 1 goto fail
echo.
echo ==== DONE. skyish.kr/map.html will be updated in 1-2 minutes ====
goto end
:busy
echo [X] Another deploy window is still running. Close this one and wait.
goto end
:fail
echo.
echo [X] FAILED. Please send a screenshot of this window.
:end
pause
