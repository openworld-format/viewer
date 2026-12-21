// Fog of war on a player's plan: one pre-rendered image of the cover, in the plan's own coordinates, drawn again only when the known
// cells change. Moving, zooming and turning the plan then cost what moving a picture costs: no filter runs while the view moves.
//
// The mask is made in four steps, all on a small bitmap: the known cells are painted white (`d`, SVG path text); that is blurred
// by about half a cell; the blur is stirred with value noise, so that its edge is a ragged, soft line and not the grid; and where the
// cells themselves are (a little softened) the fog is cleared whatever the noise says, so that a room is clear up to its walls.
// The cover itself has a faint cloudy shading of its own, a lighter and a darker grey in broad patches. It does not move.

const hash = (x, y) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const fade = (t) => t * t * (3 - 2 * t);
/** smooth value noise in [0, 1], one lattice step per unit */
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = fade(x - xi), fy = fade(y - yi);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
const smooth = (lo, hi, v) => { const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo))); return t * t * (3 - 2 * t); };

/** a box blur of half-width r, along rows (or columns), the outside counting as 0 */
function blurAxis(src, dst, w, h, r, columns) {
  const n = columns ? h : w, lines = columns ? w : h, step = columns ? w : 1, line = columns ? 1 : w, k = 1 / (2 * r + 1);
  for (let l = 0; l < lines; l++) {
    const base = l * line;
    let sum = 0;
    for (let i = 0; i <= Math.min(r, n - 1); i++) sum += src[base + i * step];
    for (let i = 0; i < n; i++) {
      dst[base + i * step] = sum * k;
      const add = i + r + 1, drop = i - r;
      if (add < n) sum += src[base + add * step];
      if (drop >= 0) sum -= src[base + drop * step];
    }
  }
}
/** three box blurs each way: close to a Gaussian of the given deviation (in pixels) */
function blur(a, w, h, sigma) {
  const r = Math.max(1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2));
  let b = new Float32Array(a.length);
  a = Float32Array.from(a);
  for (let pass = 0; pass < 3; pass++) {
    blurAxis(a, b, w, h, r, false);
    blurAxis(b, a, w, h, r, true);
  }
  return a;
}

/** the largest side of the bitmap, in pixels: enough for a soft edge, small enough to be made in a few tens of milliseconds */
export const FOG_MAX_PX = 900;
/** pixels of the bitmap for one cell, at most */
export const FOG_CELL_PX = 14;

/**
 * The fog over a plan, as an image.
 * @param d    the known cells: SVG path text, in the plan's units
 * @param box  { x0, y0, x1, y1 } the part of the plan the image covers (in the same units); it must reach more than a cell and a half
 *             past the known cells, and everything beyond it is covered by the same plain colour as its edge
 * @param cell the size of a cell in those units
 * @param rgb  [r, g, b] the colour of the fog
 * @returns { url, x, y, width, height } the image (a PNG, as a data URL) and where it goes, in the plan's units
 */
export function fogImage({ d, box, cell, rgb }) {
  const w0 = box.x1 - box.x0, h0 = box.y1 - box.y0;
  const s = Math.min(FOG_CELL_PX / cell, FOG_MAX_PX / Math.max(w0, h0));
  const w = Math.max(2, Math.ceil(w0 * s)), h = Math.max(2, Math.ceil(h0 * s)), cellPx = cell * s;
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const cx = cv.getContext("2d", { willReadFrequently: true });
  cx.setTransform(s, 0, 0, s, -box.x0 * s, -box.y0 * s);
  cx.fillStyle = "#fff";
  cx.fill(new Path2D(d));
  cx.setTransform(1, 0, 0, 1, 0, 0);
  const px = cx.getImageData(0, 0, w, h), K = new Float32Array(w * h);
  for (let i = 0; i < K.length; i++) K[i] = px.data[i * 4 + 3] / 255;
  const near = blur(K, w, h, 0.14 * cellPx), wide = blur(K, w, h, 0.45 * cellPx);
  const edge = 2 * cell * s; // the shading of the cover goes quiet over the last two cells, so that the plain colour beyond joins it
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, u = (x + 0.5) / s + box.x0, v = (y + 0.5) / s + box.y0;
    const b = wide[i];
    let clear = 0;
    if (b > 0.004 || near[i] > 0.004) {
      const rag = 0.65 * vnoise(u / (2.4 * cell), v / (2.4 * cell)) + 0.35 * vnoise(u / (1.1 * cell) + 17.3, v / (1.1 * cell) + 5.1);
      const stirred = b + (rag - 0.5) * 0.55 * Math.min(1, b * 3.5);
      clear = Math.max(smooth(0.05, 0.45, stirred), smooth(0.15, 0.45, near[i]));
    }
    const quiet = Math.min(1, Math.min(x, y, w - 1 - x, h - 1 - y) / edge);
    const shade = (0.6 * vnoise(u / (7 * cell) + 3.1, v / (7 * cell) + 8.7) + 0.4 * vnoise(u / (3 * cell) + 9.4, v / (3 * cell) + 1.3) - 0.5) * 0.22 * quiet;
    const o = i * 4;
    for (let c = 0; c < 3; c++) px.data[o + c] = Math.max(0, Math.min(255, rgb[c] * (1 + shade) + (shade > 0 ? 255 * shade * 0.35 : 0)));
    px.data[o + 3] = Math.round((1 - clear) * 255);
  }
  cx.putImageData(px, 0, 0);
  return { url: cv.toDataURL("image/png"), x: box.x0, y: box.y0, width: w / s, height: h / s };
}

/** a CSS colour as [r, g, b], or the fallback when the browser does not know it */
export function rgbOf(css, fallback) {
  const c = document.createElement("canvas").getContext("2d");
  c.fillStyle = "#010203";
  c.fillStyle = String(css || "").trim() || "#010203";
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c.fillStyle);
  if (!m || (m[1] === "01" && m[2] === "02" && m[3] === "03" && css !== "#010203")) return fallback;
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

/** a short key for a long string (the known cells): cheap, and enough to tell two drawings apart */
export function keyOf(text) {
  let a = 0x811c9dc5, b = 0x1b873593;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b + c, 2246822519) ^ (b >>> 15); }
  return `${text.length}.${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`;
}
