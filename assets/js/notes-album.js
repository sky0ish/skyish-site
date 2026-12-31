// ─── 글쓰기 창 — 붙인 사진을 사진첩(INFO)에 담기 ───
//   「사진이 있으면 앨범에 클릭해서 올릴수있게 해줘」
//   · 붙임 사진마다 「앨범에 담기」 단추. 있는 앨범을 고르거나 새 앨범을 만듭니다.
//   · 글의 사진은 그대로 두고 한 장을 따로 올립니다. 글을 지워도 앨범 사진은 남습니다.
//   · 같은 사진을 같은 앨범에 두 번 담지 않습니다 (사진 내용으로 가립니다).
//   · 새 앨범은 Daily Life(비공개)가 기본. 공개 갈래를 고르시면 미리 알려 드립니다.
import { sb, currentUser, myProfile } from "../../auth/auth.js";
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
/* gallery.js 의 CATS · PUBLIC_CATS 와 같습니다 */
const CATS = [["daily", "Daily Life"], ["house", "House"], ["etc", "ETC"], ["urban", "Urban"], ["arch", "Architecture"],
  ["architects", "Architects"], ["renovation", "Architectural Renovation"], ["regeneration", "Urban Regeneration"]];
const NAME = Object.fromEntries(CATS);
const OPEN = ["urban", "arch", "architects", "renovation", "regeneration"];
const MAX = 2000;

/** 큰 사진은 줄여서 담습니다. 다시 그리므로 사진 속 위치 정보(GPS)도 빠집니다 */
async function shrink(blob) {
  if (/gif/i.test(blob.type)) return { blob, ext: "gif" };
  const im = await createImageBitmap(blob, { imageOrientation: "from-image" });
  const k = Math.min(1, MAX / Math.max(im.width, im.height));
  const c = document.createElement("canvas");
  c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
  const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(im, 0, 0, c.width, c.height);
  const out = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.88));
  if (!out) throw new Error("사진을 줄이지 못했습니다");
  return { blob: out, ext: "jpg" };
}
const hashOf = async (blob) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()))]
  .slice(0, 12).map((x) => x.toString(16).padStart(2, "0")).join("");

/** 한 장 담기 — 이미 있으면 false */
async function addOne(pic, album, sort, user) {
  const src = pic.querySelector(".ftimg");
  if (!src || !src.src) throw new Error("사진이 아직 열리지 않았습니다");
  const r = await fetch(src.src);
  if (!r.ok) throw new Error("사진을 받아오지 못했습니다");
  const raw = await r.blob();
  const { blob, ext } = await shrink(raw);
  const path = "gallery/" + album.category + "/note_" + album.id + "_" + (await hashOf(raw)) + "." + ext;
  const had = await sb.from("gallery_photos").select("id").eq("album_id", album.id).eq("storage_path", path).limit(1);
  if (had.error) throw had.error;
  if (had.data.length) return false;
  const box = sb.storage.from("gallery");
  const up = await box.upload(path, blob, { cacheControl: "3600", contentType: blob.type });
  /* 전에 올리다 만 파일이 남아 있으면 그것을 그대로 씁니다 */
  if (up.error && !/exist|duplicate/i.test(up.error.message || "")) throw up.error;
  const ins = await sb.from("gallery_photos").insert({
    album_id: album.id, image_url: box.getPublicUrl(path).data.publicUrl, storage_path: path,
    sort, owner_name: user.label, created_by: user.id });
  if (ins.error) { await box.remove([path]); throw ins.error; }
  return true;
}

function mount(user) {
  const host = $("nmPics");
  if (!host) return false;
  if (host.dataset.album) return true;
  host.dataset.album = "1";
  const pan = document.createElement("div");
  pan.className = "nqt__pan nalb"; pan.hidden = true;
  pan.innerHTML =
    '<label for="naA">담을 앨범</label><select id="naA"></select>' +
    '<div id="naNew"><label for="naT">새 앨범 이름</label><input type="text" id="naT" maxlength="120">' +
      '<label for="naC">갈래</label><select id="naC">' +
        CATS.map(([k, v]) => '<option value="' + k + '">' + v + (OPEN.includes(k) ? " — 누구나 볼 수 있음" : "") + "</option>").join("") + "</select></div>" +
    '<label class="nalb__all"><input type="checkbox" id="naAll"> <span></span></label>' +
    '<p class="nalb__open" id="naO" hidden>이 앨범은 로그인하지 않은 방문자에게도 보입니다. 다른 분 얼굴이 있으면 비공개 앨범을 골라 주세요.</p>' +
    '<div class="nqt__row"><button type="button" class="nbtn nbtn--go nmini" id="naGo">담기</button>' +
      '<button type="button" class="nbtn nmini" id="naX">닫기</button></div>' +
    '<p class="nmsg" id="naM" role="status"></p>';
  const q = (s) => pan.querySelector(s);
  const sel = q("#naA"), name = q("#naT"), cat = q("#naC"), all = q("#naAll"), msg = q("#naM"), go = q("#naGo");
  /* 여기서 적는 것은 글을 고치는 것이 아닙니다 — 「저장되지 않았습니다」 가 뜨지 않게 */
  ["input", "change"].forEach((e) => pan.addEventListener(e, (ev) => ev.stopPropagation()));
  let albums = [], pic = null, busy = false;

  const look = () => {
    const a = albums.find((x) => String(x.id) === sel.value);
    q("#naNew").hidden = !!a;
    q("#naO").hidden = !OPEN.includes(a ? a.category : cat.value);
  };
  const fill = (keep) => {
    sel.innerHTML = '<option value="">＋ 새 앨범 만들기</option>' + albums.map((a) =>
      '<option value="' + esc(a.id) + '">' + esc((a.event_date ? String(a.event_date).slice(0, 10).replace(/-/g, ".") + " " : "") +
        a.title + " · " + (NAME[a.category] || a.category)) + "</option>").join("");
    sel.value = keep || ""; look();
  };
  sel.addEventListener("change", look); cat.addEventListener("change", look);
  const day = () => { const m = $("nmD").value.match(/^(\d{4})[.-](\d{2})[.-](\d{2})/); return m ? m[1] + "-" + m[2] + "-" + m[3] : null; };

  async function show(p) {
    if (busy) return;
    if (pic === p && !pan.hidden) { pan.hidden = true; return; }
    pic = p;
    p.querySelector(".nmpic__head").insertAdjacentElement("afterend", pan);
    pan.hidden = false; msg.textContent = "앨범을 불러오는 중…"; go.disabled = true;
    const n = host.querySelectorAll(".nmpic").length;
    all.checked = false; q(".nalb__all").hidden = n < 2;
    q(".nalb__all span").textContent = "이 글의 사진 " + n + "장 모두 담기";
    /* 이름은 행사명 → 제목(일기는 날짜만이면 날짜) 순으로 채워 둡니다 */
    name.value = ($("nmE").value.trim() || $("nmT").value.trim()).slice(0, 120);
    cat.value = "daily";
    const r = await sb.from("gallery_albums").select("id,title,category,event_date,created_at");
    if (r.error) { msg.textContent = "앨범을 불러오지 못했습니다 — " + r.error.message; return; }
    albums = (r.data || []).sort((a, b) => String(b.event_date || b.created_at || "").localeCompare(String(a.event_date || a.created_at || "")));
    const same = albums.find((a) => a.title === name.value);
    fill(same ? String(same.id) : ""); msg.textContent = ""; go.disabled = false;
  }

  go.addEventListener("click", async () => {
    if (busy) return;
    const pics = all.checked ? [...host.querySelectorAll(".nmpic")] : [pic];
    let a = albums.find((x) => String(x.id) === sel.value);
    if (!a && !name.value.trim()) { msg.textContent = "새 앨범 이름을 적어 주세요."; name.focus(); return; }
    busy = true; go.disabled = true;
    let ok = 0, had = 0; const bad = [];
    try {
      if (!a) {
        msg.textContent = "앨범을 만드는 중…";
        const r = await sb.from("gallery_albums").insert({ category: cat.value, title: name.value.trim(), event_date: day(),
          owner_admin: !!user.admin, owner_name: user.label, created_by: user.id }).select().single();
        if (r.error) throw r.error;
        a = r.data; albums.unshift(a); fill(String(a.id));
      }
      const c = await sb.from("gallery_photos").select("sort").eq("album_id", a.id);
      let at = (c.data || []).reduce((m, x) => Math.max(m, (x.sort || 0) + 1), 0);
      for (let i = 0; i < pics.length; i++) {
        msg.textContent = "담는 중… " + (i + 1) + "/" + pics.length;
        try { if (await addOne(pics[i], a, at, user)) { ok++; at++; } else had++; mark(pics[i]); }
        catch (e) { bad.push((e && e.message) || "까닭 모름"); }
      }
      msg.innerHTML = esc([ok ? ok + "장을 「" + a.title + "」 에 담았습니다." : "", had ? had + "장은 이미 담겨 있습니다." : "",
        bad.length ? bad.length + "장은 담지 못했습니다 — " + bad[0] : ""].filter(Boolean).join(" ")) +
        (ok || had ? ' <a href="album.html?a=' + encodeURIComponent(a.id) + '" target="_blank" rel="noopener">앨범 보기</a>' : "");
    } catch (e) { msg.textContent = "담지 못했습니다 — " + ((e && e.message) || "까닭 모름"); }
    busy = false; go.disabled = false;
  });
  q("#naX").addEventListener("click", () => { if (!busy) pan.hidden = true; });

  const mark = (p) => { const b = p.querySelector(".nalb__btn"); if (b) b.textContent = "✓ 앨범에 담음"; };
  const dress = () => host.querySelectorAll(".nmpic").forEach((p) => {
    if (p.querySelector(".nalb__btn")) return;
    const b = document.createElement("button");
    b.type = "button"; b.className = "nbtn nmini nalb__btn"; b.textContent = "앨범에 담기";
    b.addEventListener("click", () => show(p).catch((e) => { msg.textContent = (e && e.message) || "열지 못했습니다"; }));
    p.querySelector(".nmpic__head").appendChild(b);
  });
  new MutationObserver(dress).observe(host, { childList: true });
  dress();
  return true;
}

export async function initNoteAlbum() {
  const u = await currentUser().catch(() => null);
  if (!u) return;
  const me = await myProfile().catch(() => null);
  const admin = !!(me && me.is_admin);
  const user = { id: u.id, admin, label: admin ? "" : ((me && me.name) || "") };
  if (mount(user)) return;
  const host = $("notesapp");
  if (!host) return;
  const ob = new MutationObserver(() => { if (mount(user)) ob.disconnect(); });
  ob.observe(host, { childList: true, subtree: true });
}
