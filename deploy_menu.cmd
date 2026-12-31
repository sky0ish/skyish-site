@echo off
cd /d "%~dp0"
echo ==== skyish.kr deploy ====
if exist ".git\index.lock" goto busy
git config gc.auto 0
git add assets/js/cost.js assets/js/cost-parse.js assets/js/contact-tabs.js assets/css/news.css assets/js/main.js assets/js/home-cal.js assets/js/people-find.js assets/js/notes-people.js assets/js/notes-stickers.js assets/js/notes-quotes.js assets/js/sticker-art.js assets/js/notes-diarymark.js app.html blog.html tools/test/people-find.mjs assets/js/media.js assets/js/todo.js assets/js/sites.js assets/css/style.css admin/data.html admin/index.html admin/members.html admin/travel-gri.html auth/login.html auth/mypage.html auth/signup.html blog-write.html contact.html defense-cluster.html defense-companies.html flood-basement.html gallery.html album.html note.html auth/gallery_public.sql index.html media.html pictures.html presentations.html talk.html travel-gri.html travel-post.html travel.html works.html tools/test/cost.mjs deploy_menu.cmd
git apply --cached deploy_gallery.patch
git diff --cached --quiet
if errorlevel 1 git commit -m "Gallery: architecture and urban albums open to visitors, month total in cost tooltip"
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
