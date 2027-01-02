// ─── 사진 줄이기 ─────────────────────────────────────────────
// 「자동으로 줄이는 수정(긴 변 1600px, 미리보기용 작은 사진 별도 생성)」
//
// 휴대폰 사진은 한 장에 3~8MB 입니다. 그대로 올리면
//   · Supabase 무료 저장 한도(1GB)를 금방 채우고
//   · 사진첩을 열 때마다 원본을 통째로 내려받아 전송량(5GB/월)이 바닥납니다.
// 그래서 올리기 전에 이 브라우저 안에서 줄입니다.
//   큰 사진   긴 변 1600px · JPEG  →  보통 250~450KB   (경로 끝이 .s.jpg)
//   미리보기  긴 변  800px · JPEG  →  보통  60~120KB   (경로 끝이 .t.jpg)
// 목록·격자에는 미리보기를, 크게 볼 때만 큰 사진을 씁니다.
// 줄이면서 사진 속 위치정보(EXIF GPS)도 함께 빠집니다.
//
// 줄이지 못하는 그림(움직이는 GIF · SVG · 이 브라우저가 못 여는 HEIC 등)은
// 예전처럼 원본 그대로 올립니다 — 올리기 자체가 막히지는 않습니다.

export const FULL_MAX = 1600;
export const THUMB_MAX = 800;
const FULL_Q = 0.85;
const THUMB_Q = 0.75;
const KEEP_BYTES = 600 * 1024;       // 이미 작은 JPEG 은 다시 굽지 않고 그대로 씁니다
export const CACHE_SEC = String(60 * 60 * 24 * 30);   // 이름이 매번 달라 오래 둬도 됩니다

const SKIP = /^image\/(gif|svg\+xml)$/i;

/** 그림을 엽니다 — 사진의 회전 정보(EXIF)를 따라 바로 세웁니다 */
async function open(file) {
  if (typeof createImageBitmap === "function") {
    try {
      const bm = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { src: bm, w: bm.width, h: bm.height, done: () => bm.close && bm.close() };
    } catch (e) { /* 아래 방법으로 */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return { src: img, w: img.naturalWidth, h: img.naturalHeight, done: () => URL.revokeObjectURL(url) };
  } catch (e) {
    URL.revokeObjectURL(url);
    return null;
  }
}

/** 긴 변이 max 를 넘지 않게 그린 판 */
function paint(src, w, h, max) {
  const k = Math.min(1, max / Math.max(w, h));
  const cw = Math.max(1, Math.round(w * k));
  const ch = Math.max(1, Math.round(h * k));
  const c = document.createElement("canvas");
  c.width = cw; c.height = ch;
  const g = c.getContext("2d");
  g.fillStyle = "#fff";              // 투명한 PNG 는 흰 바탕으로
  g.fillRect(0, 0, cw, ch);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.drawImage(src, 0, 0, cw, ch);
  return c;
}

const blobOf = (canvas, q) => new Promise((ok) => canvas.toBlob((b) => ok(b), "image/jpeg", q));

const stem = (name) => String(name || "photo").replace(/\.[^./\\]+$/, "") || "photo";
const asFile = (blob, name) => new File([blob], stem(name) + ".jpg",
  { type: "image/jpeg", lastModified: Date.now() });

/** 원본 확장자 (줄이지 못해 그대로 올릴 때) */
export function extOf(file, fallback = "jpg") {
  return (String(file && file.name || "").split(".").pop() || fallback)
    .toLowerCase().replace(/[^a-z0-9]/g, "") || fallback;
}

/** 큰 사진과 미리보기를 함께 만듭니다.
 *  돌려주는 것: { full: File, thumb: File|null, w, h }  — 줄이지 못하면 null */
export async function photoPair(file, { max = FULL_MAX, thumb = THUMB_MAX } = {}) {
  if (!file || !/^image\//i.test(file.type || "") || SKIP.test(file.type)) return null;
  const im = await open(file);
  if (!im || !im.w || !im.h) return null;
  try {
    const big = paint(im.src, im.w, im.h, max);
    let full = null;
    const small = /^image\/jpe?g$/i.test(file.type) && Math.max(im.w, im.h) <= max && file.size <= KEEP_BYTES;
    if (small) {
      full = new File([file], stem(file.name) + ".jpg", { type: "image/jpeg", lastModified: Date.now() });
    } else {
      const b = await blobOf(big, FULL_Q);
      if (!b) return null;
      /* 다시 구웠더니 오히려 커졌고 원본이 이미 알맞은 JPEG 이면 원본을 씁니다 */
      full = (b.size >= file.size && /^image\/jpe?g$/i.test(file.type) && Math.max(im.w, im.h) <= max)
        ? new File([file], stem(file.name) + ".jpg", { type: "image/jpeg", lastModified: Date.now() })
        : asFile(b, file.name);
    }
    /* 미리보기는 줄여 둔 판에서 한 번 더 줄입니다 (한 번에 크게 줄이는 것보다 곱습니다) */
    let tf = null;
    if (thumb) {
      const t = paint(big, big.width, big.height, thumb);
      const tb = await blobOf(t, THUMB_Q);
      if (tb) tf = asFile(tb, stem(file.name) + "_t");
    }
    return { full, thumb: tf, w: big.width, h: big.height };
  } catch (e) {
    return null;
  } finally {
    im.done();
  }
}

/** 큰 사진 하나만 (미리보기 없이) — 줄일 수 없거나 줄여도 이득이 없으면 null */
export async function shrinkImage(file, { max = FULL_MAX } = {}) {
  const p = await photoPair(file, { max, thumb: 0 });
  if (!p) return null;
  return p.full.size < file.size ? p.full : null;
}

/* ── 경로 짓기 ──────────────────────────────────────────────
   줄인 사진은 「…이름.s.jpg」, 그 미리보기는 「…이름.t.jpg」.
   경로만 보고 미리보기가 있는지 압니다 — 표(DB)를 고치지 않아도 됩니다.
   예전 사진(…이름.jpg)은 미리보기가 없으니 원본을 그대로 씁니다. */
export function thumbPathOf(path) {
  const p = String(path || "");
  return /\.s\.jpg$/i.test(p) ? p.replace(/\.s\.jpg$/i, ".t.jpg") : "";
}
export const isShrunk = (path) => /\.s\.jpg$/i.test(String(path || ""));

/** 보관함에 올립니다 — 큰 사진 + 미리보기.
 *  base 는 확장자 없는 경로 (예: gallery/arch/1761_ab12cd).
 *  돌려주는 것: { path, thumbPath, shrunk, bytes } */
export async function uploadPhoto(store, base, file) {
  const pair = await photoPair(file);
  if (!pair) {
    /* 줄이지 못한 그림 — 예전처럼 원본 그대로 */
    const path = `${base}.${extOf(file)}`;
    const up = await store.upload(path, file, { cacheControl: CACHE_SEC });
    if (up.error) throw up.error;
    return { path, thumbPath: "", shrunk: false, bytes: file.size };
  }
  return uploadPair(store, base, pair);
}

/* 이미 같은 이름이 올라가 있다는 답 — 하다 만 일을 다시 할 때 생깁니다 */
const already = (err) => /exist|duplicate|409/i.test(String((err && (err.message || err.statusCode || err.error)) || ""));

/** photoPair 로 만든 한 쌍을 올립니다 (옛 사진 줄이기에서도 씁니다) */
export async function uploadPair(store, base, pair, { tolerateExisting = false } = {}) {
  const path = `${base}.s.jpg`;
  const up = await store.upload(path, pair.full, { cacheControl: CACHE_SEC, contentType: "image/jpeg" });
  if (up.error && !(tolerateExisting && already(up.error))) throw up.error;
  let thumbPath = "";
  if (pair.thumb) {
    /* 미리보기가 안 올라가도 사진은 올라간 것입니다 — 화면은 큰 사진으로 대신 그립니다 */
    try {
      const tp = `${base}.t.jpg`;
      const r = await store.upload(tp, pair.thumb, { cacheControl: CACHE_SEC, contentType: "image/jpeg" });
      if (!r.error || (tolerateExisting && already(r.error))) thumbPath = tp;
    } catch (e) { /* 그대로 둡니다 */ }
  }
  return { path, thumbPath, shrunk: true, bytes: pair.full.size + (pair.thumb ? pair.thumb.size : 0) };
}
