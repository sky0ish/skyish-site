@echo off
cd /d "%~dp0"
echo ==== skyish.kr deploy ====
if exist ".git\index.lock" goto busy
git config gc.auto 0
git add blog.html assets/css/style.css assets/js/notes-date.js assets/js/notes-album.js deploy_menu.cmd
git diff --cached --quiet
if errorlevel 1 git commit -m "Diary: date picker, send attached photos to an album"
echo.
echo ---- pull ----
git pull --rebase --autostash
if errorlevel 1 goto fail
echo.
echo ---- push ----
git push
if errorlevel 1 goto fail
echo.
echo ==== DONE. skyish.kr will be updated in 1-2 minutes ====
goto end
:busy
echo [X] Another deploy window is still running. Close this one and wait.
goto end
:fail
echo.
echo [X] FAILED. Please send a screenshot of this window.
:end
pause
