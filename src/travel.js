// Travelling on a hex map (SPEC §13.10, openworld-core 0.9): the traveller's settings, the words
// that say how far and how long a route is, and the line that draws it. The world has no field for
// the pace: it belongs to whoever travels, so the viewer keeps it (in this browser) for every world.
// No DOM here.
import { DMShape } from "openworld-core";

/** hours of travel in a day: the pace is per day of travel, and times under a day are told in hours of it */
export const HOURS_A_DAY = 8;
export const PACE_UNITS = ["mi", "km"];
export const STORAGE_KEY = "openworld-viewer:traveller";
export const DEFAULT_TRAVELLER = Object.freeze({ pace: Object.freeze({ size: 24, unit: "mi" }), slow: 2, swim: false });

/** whether the core that is installed can measure a route (openworld-core 0.9) */
export const canMeasure = (core) => ["routePlaces", "routeResult", "routeMaps"].every((f) => typeof core?.[f] === "function");

/** whether a pace as typed is right: a number above 0 */
export const validPace = (size) => typeof size === "number" && Number.isFinite(size) && size > 0;
/** whether a slow-ground factor as typed is right: a number of 1 or more */
export const validSlow = (slow) => typeof slow === "number" && Number.isFinite(slow) && slow >= 1;

/** what was kept, field by field: a field that is not right is the default */
export function cleanTraveller(raw) {
  const o = raw && typeof raw === "object" ? raw : {}, p = o.pace && typeof o.pace === "object" ? o.pace : {};
  return {
    pace: { size: validPace(p.size) ? p.size : DEFAULT_TRAVELLER.pace.size, unit: PACE_UNITS.includes(p.unit) ? p.unit : DEFAULT_TRAVELLER.pace.unit },
    slow: validSlow(o.slow) ? o.slow : DEFAULT_TRAVELLER.slow,
    swim: o.swim === true,
  };
}

/** the number as the page's language writes it */
const number = (n, lang, digits) => n.toLocaleString(lang, { maximumFractionDigits: digits });

/** a distance: "7.5 mi", "12,000 km" */
export function distanceText({ size, unit }, lang) {
  return `${number(size, lang, size < 100 ? 1 : 0)} ${unit}`;
}

/**
 * how long a route takes, in the viewer's words. Under a day it is told in hours of travel (a day is
 * HOURS_A_DAY of them): "about 4 hours" (to the half hour), and minutes under an hour; from a day, in days, with one
 * decimal under 10 and none from 10.
 */
export function timeText(days, t, lang) {
  const hours = days * HOURS_A_DAY;
  if (days < 1) {
    const minutes = Math.max(1, Math.round(hours * 60));
    if (minutes < 60) return minutes === 1 ? t("about 1 minute") : t("about {0} minutes", minutes);
    // from an hour, to the half hour: "about 3½ hours", in French "environ 3 h 30"
    const half = Math.max(1, Math.round(hours * 2) / 2), whole = Math.floor(half);
    if (half !== whole) return t("about {0}½ hours", whole);
    return whole === 1 ? t("about 1 hour") : t("about {0} hours", whole);
  }
  const d = days < 10 ? Math.round(days * 10) / 10 : Math.round(days);
  return d === 1 ? t("1 day") : t("{0} days", number(d, lang, 1));
}

/** the length of a route as one line: distance and time, or what is known of them */
export function lengthText(route, t, lang) {
  if (!route.distance) return route.steps === 1 ? t("1 cell") : t("{0} cells", number(route.steps, lang, 0));
  const dist = distanceText(route.distance, lang);
  return route.days === null ? dist : `${dist} · ${timeText(route.days, t, lang)}`;
}

/** why there is no route, in a sentence */
export function noRouteText(reason, t) {
  switch (reason) {
    case "swim": return t("There is no way on foot between these places. Turn on “Can cross deep water” and there is one.");
    case "blocked": return t("There is no way between these places: impassable ground or a wall is in the way.");
    case "level": return t("These two places are on different levels of the map.");
    case "no-map": return t("These two places are not on the same map.");
    case "not-hex": return t("Routes are measured on hex maps only.");
    case "no-cell": return t("One of these places has no ground to travel on.");
    case "traveller": return t("The pace or the slow-ground factor is not valid.");
    default: return t("That place is not known.");
  }
}

/** the places a route goes through, in order and once each: the names of the places it passes, but not
 *  its two ends. `nameOf(id)` gives the name of a holder of cells, or "" for the map's own ground. */
export function placesPassed(route, nameOf) {
  const out = [], seen = new Set([nameOf(route.from), nameOf(route.to)]);
  for (const { id } of route.cells) {
    const name = nameOf(id);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push(name);
  }
  return out;
}

// ---------- the line ----------

const GRID = DMShape.grid(true, () => false), SHIFTED = DMShape.grid(true, () => true);
const round2 = (n) => Math.round(n * 100) / 100;

/** the line of a route on a flat map, in plan units of `C` per cell: the same shape as a round map's
 *  (round.js): [{ pts: [[[x, y], …]], start, end, main }] */
export function flatLine(cells, C) {
  // a cell says whether its row is drawn shifted half a cell right: a map whose first row is marked draws its even rows so
  const pts = cells.map(([X, Y, shifted]) => { const [x, y] = (shifted ? SHIFTED : GRID).centre(X, Y); return [x * C, y * C]; });
  return [{ pts: [pts], start: pts[0], end: pts[pts.length - 1], main: true }];
}

/** a label for each of some places, all different: the name, then where it lies (the names of what it is in,
 *  the nearest first as many as it takes), then a number. items: [{ label, where: [names, from the top] }] */
export function uniqueLabels(items) {
  const base = items.map((i) => i.label), depth = items.reduce((d, i) => Math.max(d, i.where.length), 0);
  const counts = (list) => list.reduce((m, l) => m.set(l, (m.get(l) ?? 0) + 1), new Map());
  const clash = counts(base), alike = (list) => counts(list).size < list.length;
  let out = base;
  for (let k = 1; k <= depth && alike(out); k++) out = items.map((it, i) => (clash.get(base[i]) > 1 && it.where.length ? `${it.label} (${it.where.slice(-k).join(" › ")})` : it.label));
  // what is still alike gets a number, one that is no other place's text
  const used = new Set(out), first = new Set(), last = new Map();
  return out.map((l) => {
    if (!first.has(l)) { first.add(l); return l; }
    let n = last.get(l) ?? 1, text;
    do { n++; text = `${l} (${n})`; } while (used.has(text));
    used.add(text);
    last.set(l, n);
    return text;
  });
}

/** the points of a line, the copies in sight of it all together */
export const pointsOf = (copies) => copies.flatMap((c) => c.pts.flat());

/** the line as SVG, over the ground and under the names: a halo, the line, a dot at its start and a
 *  target at its end. Strokes are in screen pixels, whatever the zoom */
export function lineSvg(copies) {
  const d = copies.flatMap((c) => c.pts.filter((p) => p.length > 1).map((p) => `M${p.map(([x, y]) => `${round2(x)} ${round2(y)}`).join("L")}`)).join("");
  const dot = (cls, [x, y]) => `<path class="${cls}" d="M${round2(x)} ${round2(y)}h0"/>`;
  // a ring round the end, so that it shows round a marker drawn over it (a village, a port)
  const ring = (cls, [x, y]) => `<circle class="route-ring ${cls}" cx="${round2(x)}" cy="${round2(y)}"/>`;
  const at = (key) => copies.map((c) => c[key]).filter(Boolean);
  return `<g class="route-line" aria-hidden="true"><path class="route-halo" d="${d}"/><path class="route-core" d="${d}"/>`
    + `${at("start").map((p) => dot("route-start-halo", p) + ring("route-ring-halo", p) + ring("route-ring-start", p) + dot("route-start", p)).join("")}`
    + `${at("end").map((p) => dot("route-end-halo", p) + ring("route-ring-halo route-ring-big", p) + ring("route-ring-end", p) + dot("route-end", p) + dot("route-end-eye", p)).join("")}</g>`;
}
