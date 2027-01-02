@echo off
cd /d "%~dp0"
echo ==== skyish.kr deploy : MAP ====
echo  This takes 1-3 minutes. Please wait until DONE appears.
if exist ".git\index.lock" goto busy
git config gc.auto 0
git add map.html assets/js/seoul-map.js assets/js/imgshrink.js assets/js/map-key.js assets/js/card-ocr.js assets/data/embed-maps.json tools/map/build_embed.py assets/css/seoul-map.css foodmap/index.html foodmap/app.webmanifest foodmap/icon-180.png foodmap/icon-192.png foodmap/icon-512.png foodmap/maskable-512.png app.html assets/img/map-night.jpg assets/img/tokyo-skyline.png assets/img/map-seoul-night.jpg assets/img/seoul-line.png deploy_map.cmd
git diff --cached --quiet -- map.html assets/js/seoul-map.js assets/js/imgshrink.js assets/js/map-key.js assets/js/card-ocr.js assets/data/embed-maps.json tools/map/build_embed.py assets/css/seoul-map.css foodmap/index.html foodmap/app.webmanifest foodmap/icon-180.png foodmap/icon-192.png foodmap/icon-512.png foodmap/maskable-512.png app.html assets/img/map-night.jpg assets/img/tokyo-skyline.png assets/img/map-seoul-night.jpg assets/img/seoul-line.png deploy_map.cmd
if errorlevel 1 git commit -m "MAP: show layers inside map files as sub layers" -- map.html assets/js/seoul-map.js assets/js/imgshrink.js assets/js/map-key.js assets/js/card-ocr.js assets/data/embed-maps.json tools/map/build_embed.py assets/css/seoul-map.css foodmap/index.html foodmap/app.webmanifest foodmap/icon-180.png foodmap/icon-192.png foodmap/icon-512.png foodmap/maskable-512.png app.html assets/img/map-night.jpg assets/img/tokyo-skyline.png assets/img/map-seoul-night.jpg assets/img/seoul-line.png deploy_map.cmd
echo.
echo ---- pull ----
git pull --rebase --autostash origin main
if errorlevel 1 goto fail
echo.
echo ---- push ----
git push origin main
if errorlevel 1 goto fail
echo.
echo ==== DONE. skyish.kr/map.html and skyish.kr/foodmap/ will be updated in 1-2 minutes ====
goto end
:busy
echo [X] Another deploy window is still running. Close this one and wait.
goto end
:fail
echo.
echo [X] FAILED. Please send a screenshot of this window.
:end
pause
