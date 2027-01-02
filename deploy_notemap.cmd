@echo off
cd /d "%~dp0"
echo ==== skyish.kr deploy : address map in notes ====
echo  This takes 1-3 minutes. Please wait until DONE appears.
if exist ".git\index.lock" goto busy
git config gc.auto 0
findstr /c:"notes-map.js" blog.html >nul
if errorlevel 1 goto fail
git add assets/js/notes-map.js deploy_notemap.cmd
git show HEAD:blog.html | findstr /c:"notes-map.js" >nul
if errorlevel 1 git apply --cached --ignore-whitespace deploy_notemap.patch
git diff --cached --quiet
if errorlevel 1 git commit -m "BLOG: show addresses in a note on a zoomable map"
echo.
echo ---- pull ----
git pull --rebase --autostash origin main
if errorlevel 1 goto fail
echo.
echo ---- push ----
git push origin main
if errorlevel 1 goto fail
echo.
echo ==== DONE. skyish.kr/blog.html will be updated in 1-2 minutes ====
goto end
:busy
echo [X] Another deploy window is still running. Close this one and wait.
goto end
:fail
echo.
echo [X] FAILED. Please send a screenshot of this window.
:end
pause
