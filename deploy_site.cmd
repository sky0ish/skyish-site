@echo off
cd /d "%~dp0"
echo ==== skyish.kr deploy ====
if exist ".git\index.lock" goto busy
git config gc.auto 0
git add assets/js/cost.js assets/js/cost-parse.js assets/js/contact-tabs.js assets/css/news.css assets/js/main.js assets/js/media.js assets/js/todo.js assets/js/sites.js assets/css/style.css index.html media.html contact.html tools/test/cost.mjs deploy_site.cmd
git diff --cached --quiet
if errorlevel 1 git commit -m "Cost of Living update, YouTube menu moved to RESEARCH, multi-delete todo, course sites"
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
