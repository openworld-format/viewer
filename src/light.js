// Light on a plan (SPEC §7.8, §10.11, §13.12, openworld-core 0.10): what the party brings, and the words that say how lit a
// place is. The party's settings belong to the DM's browser, like the traveller's. No DOM here.

export const LIGHT_STORAGE_KEY = "openworld-viewer:light";
export const LIGHT_UNITS = ["ft", "m"];
/** what the party can carry, with the usual reaches of SPEC §10.11 (feet); "own" has the reaches the DM types */
export const CARRIED = Object.freeze({ none: null, candle: [5, 10], torch: [20, 40], lamp: [15, 45], lantern: [30, 60], own: [20, 40] });
export const DEFAULT_LIGHT = Object.freeze({ shade: true, carry: Object.freeze({ kind: "none", bright: 20, dim: 40, unit: "ft" }), vision: null });

/** whether the core that is installed knows light (openworld-core 0.10) */
export const canLight = (core) => ["lightOf", "lightSource", "lightOnMap"].every((f) => typeof core?.[f] === "function");

/** what a place's light is for the party's time: a plain value (`bright`, `dim`, `dark`, `daylight`) is the same all day, `{ day, night }` (SPEC §7.8) gives its half */
export const lightHalf = (own, day) => (own && typeof own === "object" ? (day ? own.day : own.night) ?? null : own ?? null);

const reach = (v, d) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : d);

/** what was kept, field by field: a field that is not right is the default */
export function cleanLight(raw) {
  const o = raw && typeof raw === "object" ? raw : {}, c = o.carry && typeof o.carry === "object" ? o.carry : {}, v = o.vision && typeof o.vision === "object" ? o.vision : null;
  const bright = reach(c.bright, 20), unit = LIGHT_UNITS.includes(c.unit) ? c.unit : "ft";
  return {
    shade: o.shade !== false,
    carry: { kind: Object.hasOwn(CARRIED, c.kind) ? c.kind : "none", bright, dim: Math.max(bright, reach(c.dim, 40)), unit },
    vision: v && typeof v.size === "number" && Number.isFinite(v.size) && v.size > 0 ? { size: v.size, unit: LIGHT_UNITS.includes(v.unit) ? v.unit : "ft" } : null,
  };
}

const FT = 0.3048;
const toUnit = (n, from, to) => (from === to ? n : from === "ft" ? n * FT : n / FT);
const tidy = (n) => Math.round(n * 10) / 10;
const dist = (n, unit, lang) => `${n.toLocaleString(lang, { maximumFractionDigits: 1 })} ${unit}`;

/** the party's carried light as { name, bright, dim, unit }, or null for none; the usual reaches are in feet and are given in the chosen unit */
export function carriedLight(carry, t) {
  if (!carry || carry.kind === "none") return null;
  if (carry.kind === "own") return { name: t("its own light"), bright: carry.bright, dim: carry.dim, unit: carry.unit };
  const [b, d] = CARRIED[carry.kind];
  return { name: { candle: t("candlelight"), torch: t("torchlight"), lamp: t("lamplight"), lantern: t("lantern light") }[carry.kind], bright: tidy(toUnit(b, "ft", carry.unit)), dim: tidy(toUnit(d, "ft", carry.unit)), unit: carry.unit };
}

/**
 * How lit the place where the party is, in words. `own`: the light of the place ("bright", "dim", "dark", "daylight", or null
 * when it says none), `level`: how lit its cells are at best, `by`: the names of the sources that light it, `day`: whether it is day.
 * "" when the world says nothing about the place.
 */
export function lightWords({ own, level, by, day, carry, vision }, t, lang) {
  const stated = own === "daylight" ? (day ? "bright" : "dark") : own;
  const best = level ?? stated;
  if (!stated && !best) return "";
  const base = own === "daylight" && day && !by.length ? t("Daylight") : own === "daylight" && !day && !by.length && best === "dark" ? t("Dark: it is night")
    : best === "bright" ? t("Bright") : best === "dim" ? t("Dim") : t("Dark");
  const out = [`${base}.`];
  if (by.length) out.push(t("Light from: {0}.", by.join(", ")));
  if (best !== "bright") {
    const c = carriedLight(carry, t);
    if (c) out.push(t("The party sees by {0}: bright to {1}, dim to {2}.", c.name, dist(c.bright, c.unit, lang), dist(c.dim, c.unit, lang)));
    if (vision) out.push(t("Those with darkvision see to {0}.", dist(vision.size, vision.unit, lang)));
  }
  return out.join(" ");
}

/** the veil of a level of light, as SVG: one path of merged cells for each of `dim` and `dark`. `cells`: [[x, y, d]] the cells
 *  of a room with the path of each; `at(x, y)`: the light of the cell on the plan. "" when nothing is shaded */
export function veilSvg(cells, at) {
  const dim = [], dark = [];
  for (const [x, y, d] of cells) { const l = at(x, y); if (l === "dim") dim.push(d); else if (l === "dark") dark.push(d); }
  return dim.length || dark.length ? `<g class="light-veil" aria-hidden="true">${dim.length ? `<path class="veil-dim" d="${dim.join("")}"/>` : ""}${dark.length ? `<path class="veil-dark" d="${dark.join("")}"/>` : ""}</g>` : "";
}
