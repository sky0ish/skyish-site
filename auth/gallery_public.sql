-- ═══════════════════════════════════════════════════════════
--  사진첩 — 건축·도시 갈래만 누구나 보게 합니다 (2026.12.31)
--    어디에?  skyish.kr 쪽 Supabase → SQL Editor → 통째로 붙여넣고 Run
--
--  공개   Urban · Architecture · Architects · Architectural Renovation · Urban Regeneration
--  그대로 House · Daily Life · ETC 는 로그인·승인된 분만
--  보관함은 비공개인 채로 둡니다. 공개 갈래의 사진만 임시 주소를 받을 수 있습니다.
--  여러 번 돌려도 괜찮습니다. 되돌리려면 auth/gallery_private.sql 을 돌린 뒤 맨 아래 두 줄을 돌리세요.
-- ═══════════════════════════════════════════════════════════
begin;

create or replace function public.gallery_public_cat(c text)
returns boolean language sql immutable
as $$ select coalesce(c in ('urban','arch','architects','renovation','regeneration'), false) $$;

-- 그 사진첩이 공개 갈래인가 · 그 파일이 공개 사진첩의 사진인가 (참·거짓만 알려 줍니다)
create or replace function public.gallery_public_album(a uuid)
returns boolean language sql security definer stable set search_path = public
as $$ select exists (select 1 from public.gallery_albums g
                      where g.id = a and public.gallery_public_cat(g.category)) $$;

create or replace function public.gallery_public_file(f text)
returns boolean language sql security definer stable set search_path = public
as $$ select exists (select 1 from public.gallery_photos p
                       join public.gallery_albums g on g.id = p.album_id
                      where public.gallery_public_cat(g.category)
                        and (p.storage_path = f
                             or (p.storage_path is null and right(p.image_url, length(f) + 9) = '/gallery/' || f))) $$;

drop policy if exists "read albums" on public.gallery_albums;
create policy "read albums" on public.gallery_albums
  for select using (public.is_approved() or public.gallery_public_cat(category));

drop policy if exists "read photos" on public.gallery_photos;
create policy "read photos" on public.gallery_photos
  for select using (public.is_approved() or public.gallery_public_album(album_id));

drop policy if exists "gallery read public" on storage.objects;
create policy "gallery read public" on storage.objects
  for select using (bucket_id = 'gallery' and public.gallery_public_file(name));

-- 로그인 안 한 분은 필요한 칸만 — 만든 분 이름·번호는 읽지 못합니다
revoke select on public.gallery_albums, public.gallery_photos from anon;
grant select (id, title, category, event_date, created_at, cover_url, address, lat, lng, feature)
  on public.gallery_albums to anon;
grant select (id, album_id, storage_path, image_url, caption, sort, created_at)
  on public.gallery_photos to anon;

commit;

-- 확인 — 아래 목록이 이제 누구에게나 보이는 사진첩입니다. 성함이 든 이름이 있으면 고치거나 갈래를 옮기세요.
select category as 갈래, title as 사진첩, event_date as 날짜
  from public.gallery_albums where public.gallery_public_cat(category)
 order by category, event_date desc;

-- 되돌릴 때 (gallery_private.sql 다음에):
--   drop policy if exists "gallery read public" on storage.objects;
--   grant select on public.gallery_albums, public.gallery_photos to anon;
