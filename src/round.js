// Drawing a map that joins up with itself (SPEC §8.10, OWF 0.14): a cylinder, unrolled around the
// middle of the view so that it never shows an edge, and a sphere, as a globe seen from far away
// with the north up. No DOM here: it says where each cell goes on the plan.
import { DMShape } from "openworld-core";

const HEX = DMShape.HEX;
const MARGIN = 6; // a cylinder's cells drawn twice, past each end, so that a small move needs no redrawing
const mod = (n, m) => ((n % m) + m) % m;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const add = (...vs) => vs.reduce((s, v) => s.map((c, i) => c + v[i]), [0, 0, 0]);

// the corners of a sphere's cells, in space: between a cell and the two beside each corner
const CORNERS = new WeakMap();
function cornersOf(sf, X, Y) {
  if (!CORNERS.has(sf)) CORNERS.set(sf, new Map());
  const all = CORNERS.get(sf), key = `${X},${Y}`;
  if (!all.has(key)) {
    const p = sf.position(X, Y), r = Math.hypot(...p);
    const next = HEX.map((d) => { const c = sf.step(X, Y, d); return c && sf.position(...c); });
    // a pentagon's missing side has no length: both its ends are the corner between the sides beside it
    const beside = (i, by) => { while (!next[mod(i, 6)]) i += by; return next[mod(i, 6)]; };
    const pts = HEX.map((_, i) => { const v = add(p, beside(i - 1, -1), beside(i, 1)), l = Math.hypot(...v) / r; return v.map((c) => c / l); });
    all.set(key, { p, pts });
  }
  return all.get(key);
}

/**
 * @param {object} sf  the surface, from openworld-core
 * @param {number} C  plan units per cell
 * @param {object} centre  what is in the middle: { x } in cells round a cylinder, { lon, lat } in radians on a sphere
 * at(X, Y): where a cell is drawn: [{ pts, c, near, twin }], its corners (side i from corner i to the
 *   next), its centre, whether it faces the reader, whether it is drawn a second time. Empty when it
 *   is behind the globe
 */
export function project(sf, C, centre) {
  if (sf.form === "cylinder") {
    const g = DMShape.grid(true), W = sf.width;
    return { sf, centre,
      // a line through cells [[X, Y], …]: one unbroken path, drawn at each of the copies of the world in sight
      line(cells) {
        const xs = [];
        let k = 0;
        cells.forEach(([X, Y], i) => {
          const [px, py] = g.centre(X, Y);
          let x = px + k * W;
          if (i && Math.abs(x - xs[i - 1][0]) > W / 2) { k -= Math.round((x - xs[i - 1][0]) / W); x = px + k * W; }
          xs.push([x, py]);
        });
        const lo = Math.min(...xs.map((p) => p[0])), hi = Math.max(...xs.map((p) => p[0])), first = Math.round((centre.x - (lo + hi) / 2) / W);
        const copies = [];
        for (const m of [first, first - 1, first + 1]) {
          if (m !== first && (hi + m * W < centre.x - W / 2 - MARGIN || lo + m * W > centre.x + W / 2 + MARGIN)) continue;
          const pts = xs.map(([x, y]) => [(x + m * W) * C, y * C]);
          copies.push({ pts: [pts], start: pts[0], end: pts[pts.length - 1], main: m === first });
        }
        return copies;
      },
      at(X, Y) {
      const [px, py] = g.centre(X, Y), corners = g.corners(X, Y);
      const first = Math.round((centre.x - px) / W), out = [];
      for (const k of [first, first - 1, first + 1]) {
        if (k !== first && Math.abs(px + k * W - centre.x) > W / 2 + MARGIN) continue;
        out.push({ c: [(px + k * W) * C, py * C], pts: corners.map(([x, y]) => [(x + k * W) * C, y * C]), near: true, twin: k !== first });
      }
      return out;
    } };
  }
  const { lon, lat } = centre, sl = Math.sin(lon), cl = Math.cos(lon), sp = Math.sin(lat), cp = Math.cos(lat), R = sf.radius;
  const turn = ([x, y, z]) => { const z1 = x * sl + z * cl; return [x * cl - z * sl, y * cp - z1 * sp, y * sp + z1 * cp]; };
  return { sf, centre,
    // a line through cells [[X, Y], …], along the globe; the part behind it is left out: [{ pts: [[[x, y], …], …], start, end }]
    line(cells) {
      const spots = cells.map(([X, Y]) => sf.position(X, Y)), runs = [];
      let run = null;
      const seen = (q) => { const [x, y, z] = turn(q); return { z, at: [x * C, -y * C] }; };
      const put = (s) => { if (!run) runs.push((run = [])); run.push(s.at); };
      let last = null;
      for (let i = 0; i < spots.length; i++) {
        const steps = i ? 6 : 1;
        for (let s = 1; s <= steps; s++) {
          const q = i ? add(spots[i - 1].map((c) => c * (1 - s / steps)), spots[i].map((c) => c * (s / steps))) : spots[0], l = Math.hypot(...q) / R;
          const now = seen(q.map((c) => c / l));
          if (now.z >= 0) {
            // coming round the rim: the line starts on it
            if (!run && last) { const k = last.z / (last.z - now.z); put({ at: [last.at[0] + (now.at[0] - last.at[0]) * k, last.at[1] + (now.at[1] - last.at[1]) * k] }); }
            put(now);
          } else if (run) {
            const k = last.z / (last.z - now.z);
            put({ at: [last.at[0] + (now.at[0] - last.at[0]) * k, last.at[1] + (now.at[1] - last.at[1]) * k] });
            run = null;
          }
          last = now;
        }
      }
      const a = seen(spots[0]), b = seen(spots[spots.length - 1]);
      return [{ pts: runs, start: a.z >= 0 ? a.at : null, end: b.z >= 0 ? b.at : null, main: true }];
    },
    at(X, Y) {
    const { p, pts } = cornersOf(sf, X, Y), [cx, cy, depth] = turn(p);
    if (depth < 0) return [];
    return [{ c: [cx * C, -cy * C], near: depth > R * 0.35, twin: false, pts: pts.map((q) => {
      const [x, y, z] = turn(q), l = Math.hypot(x, y), k = z < 0 && l ? R / l : 1; // past the rim: on it
      return [x * k * C, -y * k * C];
    }) }];
  } };
}

/** the middle of some cells, [[X, Y], …]: what to centre the view on */
export function middle(sf, cells) {
  const m = add([0, 0, 0], ...cells.map(([X, Y]) => sf.position(X, Y)));
  // a ring round the world has its middle inside it: one of its cells instead
  const v = Math.hypot(m[0], sf.form === "sphere" ? m[1] : 0, m[2]) < 0.1 * cells.length * sf.radius ? sf.position(...cells[0]) : m;
  if (sf.form === "cylinder") return { x: mod(Math.atan2(v[0], v[2]) * sf.radius, sf.width) };
  return { lon: Math.atan2(v[0], v[2]), lat: Math.asin(clamp(v[1] / Math.hypot(...v), -1, 1)) };
}

/** a globe's centre after its view moved by (dx, dy) plan units: the north stays up */
export function rolled(sf, C, { lon, lat }, [dx, dy]) {
  const R = sf.radius * C, to = clamp(lat - Math.asin(clamp(dy / R, -1, 1)), -Math.PI / 2, Math.PI / 2);
  return { lon: lon + Math.asin(clamp(dx / R, -1, 1)) / Math.max(0.3, Math.cos(to)), lat: to };
}

/** between two centres of a globe, the short way round */
export function between(a, b, e) {
  const d = mod(b.lon - a.lon + Math.PI, 2 * Math.PI) - Math.PI;
  return { lon: a.lon + d * e, lat: a.lat + (b.lat - a.lat) * e };
}

/** how far, in cells, the middle of the view may be from the centre a cylinder was drawn around,
 *  when the view is `wide` cells across */
export const slack = (sf, wide) => Math.max(0.5, sf.width / 2 + MARGIN - wide / 2 - 1);
