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

// ---------- encounters on the way (SPEC §10.8 `travel`, §13.11, openworld-core 0.10) ----------

/** the most rolls the page lists (core's own limit: openworld-core's MAX_ENCOUNTER_ROLLS) */
export const MAX_ROLLS = 1000;
/** how much of an entry's text the journey's list shows */
export const CLIP = 280;

/** whether the core that is installed can roll for encounters (openworld-core 0.10) */
export const canRoll = (core) => ["encounterRolls", "rollTable", "travelTable"].every((f) => typeof core?.[f] === "function");

/** a number in [0, 1) from the browser's random source; the default dice of `mount` (option `random`) */
export function cryptoRandom() {
  const a = new Uint32Array(1);
  globalThis.crypto.getRandomValues(a);
  return a[0] / 4294967296;
}

/** the leftover as it was kept: a number, 0 ≤ n < 1, else 0 */
export const cleanLeftover = (n) => (typeof n === "number" && Number.isFinite(n) && n >= 0 && n < 1 ? n : 0);

/** the text cut to `max` characters, with an ellipsis when it was longer */
export const clip = (s, max = CLIP) => { const x = String(s ?? ""); return x.length > max ? `${x.slice(0, max - 1)}…` : x; };

/** the chance of a table's `travel` as the table writes it: "1 in 6" is { on: 1, of: 6 }; null for another form */
export function chanceOf(text) {
  const m = typeof text === "string" ? /^(\d{1,15}) in (\d{1,15})$/.exec(text.trim()) : null;
  if (!m) return null;
  const on = Number(m[1]), of = Number(m[2]);
  return on >= 1 && on <= of ? { on, of } : null;
}

const hoursOf = (travel) => (travel && typeof travel === "object" && Number.isFinite(travel.hours) && travel.hours > 0 ? travel.hours : null);

/** the odds of a roll on a table: "1 in 6", "always" when it has no chance, "never" when the chance is not right */
export function oddsText(table, t) {
  const written = table?.travel?.chance;
  if (written === undefined || written === null) return t("always");
  const c = chanceOf(written);
  return c ? t("{0} in {1}", c.on, c.of) : t("never");
}

/** a table's `travel` in words: "Every 4 hours of travel, 1 in 6"; "" when it has none */
export function travelWords(table, t, lang) {
  const hours = hoursOf(table?.travel);
  if (!hours) return "";
  const every = hours === 1 ? t("Every hour of travel") : t("Every {0} hours of travel", number(hours, lang, 2));
  return `${every}, ${oddsText(table, t)}`;
}

/** what a trip brings before it starts: the number of rolls and their odds. `rolls` are core's (with `table`), `total`
 *  how many core counted. "" for a trip that has no table on the way */
export function previewText(rolls, total, nameOf, t, lang) {
  const n = number(total, lang, 0), count = total === 1 ? t("1 encounter roll") : t("{0} encounter rolls", n);
  const by = new Map();
  for (const r of rolls) {
    const key = r.table.id ?? r.table;
    if (!by.has(key)) by.set(key, { table: r.table, n: 0 });
    by.get(key).n++;
  }
  const odds = [...by.values()].map((v) => oddsText(v.table, t));
  if (odds.every((o) => o === odds[0])) return total > 1 && odds[0] !== t("always") && odds[0] !== t("never") ? `${count}, ${t("{0} each", odds[0])}` : `${count}, ${odds[0]}`;
  const list = [...by.values()].slice(0, 5).map((v) => t("{0}: {1} × {2}", nameOf(v.table), v.n, oddsText(v.table, t)));
  return `${count}: ${list.join("; ")}${by.size > 5 ? "…" : ""}`;
}

/** the outcome of a journey in one line: "2 rolls, no encounters", "3 rolls, 1 encounter" */
export function summaryText(rolled, happened, lang, t) {
  const r = rolled === 1 ? t("1 roll") : t("{0} rolls", number(rolled, lang, 0));
  const e = happened === 0 ? t("no encounters") : happened === 1 ? t("1 encounter") : t("{0} encounters", number(happened, lang, 0));
  return `${r}, ${e}`;
}

/**
 * Rolls every roll of a journey, in order (§13.11 "A roll"). `used(table)` gives the Set of the entries already
 * used of a `sequence` table (a Set that is kept for the next roll of the journey, so that two rolls of one journey
 * on one table never give the same entry). Gives [{ roll, result, n }]: `n` is the number of the encounter, from 1,
 * or 0 when the roll brought none.
 */
export function rollJourney(rolls, rollTable, random, used) {
  let n = 0;
  return rolls.map((roll) => {
    const set = roll.table?.mode === "sequence" ? used(roll.table) : undefined;
    const result = rollTable(roll.table, { random, used: set });
    if (result.happens && set) set.add(result.index);
    return { roll, result, n: result.happens ? ++n : 0 };
  });
}

/** the places a stop can be at: the holder of the cells of the encounter when it is a place, else the last place
 *  the route went through before it (the party's own place at the start) */
export function stopPlace(route, step, isPlace) {
  for (let i = step; i >= 1; i--) if (isPlace(route.cells[i].id)) return route.cells[i].id;
  return route.from;
}

/** where something is along the line, at the share `f` (0 to 1) of the step between two cells: [{ at, dir }], one
 *  for each copy of the line. `copies` is the line (flatLine's or a projection's) through those two cells; `whole` is the
 *  number of points a copy has when none of it is out of sight (2, and 7 on a globe) */
export function spotsAlong(copies, f, whole) {
  const out = [];
  for (const c of copies) {
    const run = c.pts.length === 1 ? c.pts[0] : null;
    if (!run || run.length !== whole) continue;
    const pos = f * (run.length - 1), i = Math.min(run.length - 2, Math.floor(pos)), k = pos - i;
    const [a, b] = [run[i], run[i + 1]], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    out.push({ at: [a[0] + dx * k, a[1] + dy * k], dir: [dx / len, dy / len] });
  }
  return out;
}

/** the share of the step into cell `step` that has been done at `hour` of the journey; hours: [hours of each step] */
export function shareOfStep(hours, step, hour) {
  let before = 0;
  for (let i = 1; i < step; i++) before += hours[i];
  return hours[step] > 0 ? Math.min(1, Math.max(0, (hour - before) / hours[step])) : 1;
}

const PUSH = 34; // how far, in screen pixels, a number stays from an end of the line (the ring there is 22 px wide)
const STEP_APART = 22;

/** the numbers on the line, as SVG: a disc with the number of the encounter, kept off the two ends of the line by
 *  CSS, whatever the zoom. marks: [{ n, at, dir }]; ends: the points of the start and the end of the line, in sight */
export function marksSvg(marks, ends) {
  const seen = new Map();
  return `<g class="route-marks" aria-hidden="true">${marks.map(({ n, at: [x, y], dir: [ux, uy] }) => {
    const key = `${Math.round(x * 4)},${Math.round(y * 4)}`, k = seen.get(key) ?? 0;
    seen.set(key, k + 1);
    // away from the nearest end along the line, then apart from the numbers on the same spot
    let push = null;
    for (const [e, sign] of ends) {
      const d = Math.hypot(e[0] - x, e[1] - y);
      if (!push || d < push.d) push = { d, sign };
    }
    const sx = push ? -push.sign * ux : 0, sy = push ? -push.sign * uy : 0;
    const away = push ? `var(--px) * 1px * max(0, ${PUSH} - ${round2(push.d)} / var(--px))` : "0px";
    const apart = `var(--px) * ${k * STEP_APART}px`;
    const move = (c, s) => `calc(${away} * ${round2(s * 1000) / 1000} + ${apart} * ${round2(c * 1000) / 1000})`;
    return `<g class="route-mark" style="transform:translate(${move(ux, sx)},${move(uy, sy)})"><g data-upright data-cx="${round2(x)}" data-cy="${round2(y)}">`
      + `<circle class="route-mark-disc" cx="${round2(x)}" cy="${round2(y)}"/><text class="route-mark-n" x="${round2(x)}" y="${round2(y)}" text-anchor="middle" dominant-baseline="central">${n}</text></g></g>`;
  }).join("")}</g>`;
}
