// OpenWorld Viewer — an embeddable DM viewer for OpenWorld Format worlds (https://openworld.observer).
// Shows one location at a time: its contents in the centre, its exits around it by compass
// direction, its floor plan, a map of its level, and the scenario (quests, scenes, clues).
//
//   const viewer = OpenWorldViewer.mount(element, { world, state, onChange, … });
//
// The host page owns the world and the play state (SPEC.md Appendix A): the viewer reads the
// state it is given and reports every change through onChange. Without onChange it keeps the
// state in localStorage. One viewer per page: mounting again replaces the previous one.
import "./shape.js";
import "./scenario.js";
import { LOCALES } from "./locales.js";

const DMShape = globalThis.DMShape;
const DMScenario = globalThis.DMScenario;

const DIRS = {
  n: { arrow: "↑", label: "north" },
  ne: { arrow: "↗", label: "north-east" },
  e: { arrow: "→", label: "east" },
  se: { arrow: "↘", label: "south-east" },
  s: { arrow: "↓", label: "south" },
  sw: { arrow: "↙", label: "south-west" },
  w: { arrow: "←", label: "west" },
  nw: { arrow: "↖", label: "north-west" },
  up: { icon: "stairs-up", label: "up" },
  down: { icon: "stairs-down", label: "down" },
  in: { icon: "door", label: "in" },
  out: { icon: "door", label: "out" },
};
const COMPASS = ["n", "ne", "e", "se", "s", "sw", "w", "nw"];
const mod = (n, m) => ((n % m) + m) % m;
// the screen area a direction goes to when the view is turned `q` quarter turns
// (q = 1: east at the top). up and down keep their strips; in/out go to the bottom row.
function screenCell(d, q) {
  if (COMPASS.includes(d)) return COMPASS[mod(COMPASS.indexOf(d) - 2 * q, 8)];
  return d === "up" || d === "down" ? d : "other";
}

export const ICONS = {
  "stairs-up": '<path d="M3 20h5v-5h5v-5h5V5h3"/><path d="M14 4h7v7"/>',
  "stairs-down": '<path d="M3 5h5v5h5v5h5v5h3"/><path d="M21 13v7h-7"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  door: '<path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17"/><path d="M3 21h18"/><circle cx="14.5" cy="12.5" r="1" fill="currentColor"/>',
  trap: '<path d="M12 3 2 21h20z"/><path d="M12 10v5"/><path d="M12 18v.01"/>',
  mob: '<path d="M5 11a7 7 0 1 1 14 0v4h-3v4H8v-4H5z"/><circle cx="9" cy="11" r="1.4"/><circle cx="15" cy="11" r="1.4"/>',
  loot: '<circle cx="12" cy="12" r="8"/><path d="M12 7v10"/><path d="M9 10h5a2 2 0 0 1 0 4H9"/>',
  clue: '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
  event: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  npc: '<circle cx="12" cy="7" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  fixture: '<path d="M12 3 3 8v8l9 5 9-5V8z"/><path d="m3 8 9 5 9-5"/><path d="M12 13v8"/>',
  "encounter-table": '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1"/><circle cx="15" cy="15" r="1"/><circle cx="15" cy="9" r="1"/><circle cx="9" cy="15" r="1"/>',
  service: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8a3 3 0 0 1 6 0"/>',
  document: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6"/><path d="M9 17h4"/>',
  passage: '<path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17"/><path d="M3 21h18"/><circle cx="14.5" cy="12.5" r="1" fill="currentColor"/>',
  ladder: '<path d="M8 3v18"/><path d="M16 3v18"/><path d="M8 7h8"/><path d="M8 12h8"/><path d="M8 17h8"/>',
  "lift-up": '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M12 17V8"/><path d="m8.5 11 3.5-3.5 3.5 3.5"/>',
  "lift-down": '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M12 7v9"/><path d="m8.5 13 3.5 3.5 3.5-3.5"/>',
  "trapdoor-up": '<rect x="3" y="9" width="18" height="12" rx="1"/><path d="M6 9 8 3h8l2 6"/><path d="M12 18v-6"/><path d="m9.5 14.5 2.5-2.5 2.5 2.5"/>',
  pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  recentre: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 2v3"/><path d="M12 19v3"/><path d="M2 12h3"/><path d="M19 12h3"/>',
  "trapdoor-down": '<rect x="3" y="9" width="18" height="12" rx="1"/><path d="M6 9 8 3h8l2 6"/><path d="M12 12v6"/><path d="m9.5 15.5 2.5 2.5 2.5-2.5"/>',
};
// the icon of an up/down exit, by what the passage is
const UPDOWN = { stairs: "stairs", ladder: "ladder", dumbwaiter: "lift", lift: "lift", elevator: "lift", shaft: "lift", trapdoor: "trapdoor" };
// every type has one colour (CSS --c-<type>) and one icon, wherever it shows
const typeIcon = (type) => `<span class="ticon t-${esc(type)}">${icon(ICONS[type] ? type : "fixture")}</span>`;
export const icon = (name) => `<svg class="icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
// the mark on an exit: an arrow pointing where it is on screen, or an icon for up/down/in/out
function exitMark(d, cell, nature) {
  if (DIRS[d]?.arrow) return DIRS[cell]?.arrow || DIRS[d].arrow;
  if (d === "up" || d === "down") {
    const k = UPDOWN[nature] || "stairs";
    return icon(k === "ladder" ? "ladder" : `${k}-${d}`);
  }
  return DIRS[d] ? icon(DIRS[d].icon) : "•";
}

const TYPE_LABELS = {
  location: "Location", passage: "Passage", mob: "Creatures", loot: "Loot", clue: "Clue",
  npc: "NPC", trap: "Trap", fixture: "Feature", event: "Event",
  "encounter-table": "Random encounters", service: "Services", document: "Document", quest: "Quest", node: "Scene",
};
const OBJECT_ORDER = ["npc", "mob", "fixture", "loot", "document", "clue", "trap", "event", "encounter-table", "service"];
const NATURES = {
  door: "door", gate: "gate", stairs: "stairs", ladder: "ladder", trapdoor: "trapdoor", tunnel: "tunnel",
  corridor: "corridor", street: "street", road: "road", path: "path", bridge: "bridge", window: "window", portal: "portal",
  dumbwaiter: "dumbwaiter", lift: "lift", elevator: "elevator", shaft: "shaft", archway: "archway", portcullis: "portcullis",
};
const CLOSURES = { closed: "closed", locked: "locked", barred: "barred" };
const RARITIES = {
  common: "common", uncommon: "uncommon", rare: "rare", "very-rare": "very rare", legendary: "legendary", artifact: "artifact",
};
const ATTITUDES = { friendly: "friendly", neutral: "neutral", hostile: "hostile" };
// passages that are in the floor or ceiling when they go up or down (§8.7, from 0.6)
const FLOOR_NATURES = new Set(["stairs", "ladder", "trapdoor", "dumbwaiter", "lift", "shaft"]);
// what can sit on a passage and be marked on its exit icon
const PASSAGE_MARKS = {
  trap: "Trap in the passage", mob: "Creatures in the passage", loot: "Loot in the passage",
  clue: "Clue in the passage", event: "Event in the passage", npc: "NPC in the passage",
};

// ---------- interface language ----------
// The viewer's own words (never the world's texts) go through t(): the English text is the key.
// options.locale: "en" (default), "fr", or an object { "English text": "translation" } over English.
let STR = {};
const t = (s, ...a) => String(STR[s] ?? s).replace(/\{(\d)\}/g, (_, i) => a[i]);
const EN = JSON.parse(JSON.stringify({ DIRS, TYPE_LABELS, NATURES, CLOSURES, RARITIES, ATTITUDES, PASSAGE_MARKS }));
function setLocale(locale) {
  STR = typeof locale === "object" && locale ? locale : LOCALES[locale] || {};
  for (const [k, v] of Object.entries(EN.DIRS)) DIRS[k].label = t(v.label);
  for (const [name, map] of Object.entries({ TYPE_LABELS, NATURES, CLOSURES, RARITIES, ATTITUDES, PASSAGE_MARKS }))
    for (const [k, v] of Object.entries(EN[name])) map[k] = t(v);
}

const tr = (...a) => t(...a);

// escapes text for HTML
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// ---------- the viewer's markup ----------

function template(opts) {
  const home = opts.home && opts.home.href
    ? `<a class="home-link" href="${esc(opts.home.href)}" title="${esc(opts.home.title || "")}">${esc(opts.home.label || t("Home"))}</a>` : "";
  const actions = (opts.actions || []).map((a, i) => `<button class="btn" data-action="${i}">${esc(a.label)}</button>`).join("");
  return `<header class="topbar">
    <h1>${home}<span id="world-title">OpenWorld Viewer</span></h1>
    <nav class="modes" aria-label="${t("View")}">
      <button data-mode="map" aria-pressed="true" title="${t("The places, room by room")}">${t("Map")}</button>
      <button data-mode="scenario" aria-pressed="false" title="${t("The quests, their scenes and the clues between them")}">${t("Scenario")}</button>
    </nav>
    <input id="jump" list="jump-list" placeholder="${t("Go to a place…")}" autocomplete="off">
    <datalist id="jump-list"></datalist>
    ${opts.gameToggle === false ? `<input id="game" type="checkbox" hidden>` : `<label class="toggle" title="${t("In game mode, every place you go to is marked as visited")}">
      <input id="game" type="checkbox"> ${t("Game mode")}
    </label>`}
    ${opts.onOpenFile ? `<label class="btn">${t("Open a file")}<input data-file type="file" accept=".owf,.json,application/json" hidden></label>` : ""}
    <details class="menu tree-menu">
      <summary class="btn" title="${t("Every place, and the places inside it")}">${t("Places")}</summary>
      <div class="menu-list tree-list"><nav id="tree" aria-label="${t("Places")}"></nav></div>
    </details>
    <details class="menu">
      <summary class="btn">${t("Menu")}</summary>
      <div class="menu-list">
        <button class="btn" data-reset="visited">${t("Reset visited places")}</button>
        <button class="btn" data-reset="all">${t("Reset the whole game")}</button>
        ${actions ? `<hr>${actions}` : ""}
      </div>
    </details>
  </header>

  <div class="crumbbar">
    <nav id="breadcrumb" class="breadcrumb"></nav>
    <div class="turn">
      <button class="turn-btn" data-pzoom="-1" title="${t("Zoom out ( − or the mouse wheel)")}" aria-label="${t("Zoom out")}">−</button>
      <button class="turn-btn" data-pzoom="1" title="${t("Zoom in ( + or the mouse wheel)")}" aria-label="${t("Zoom in")}">+</button>
      <button class="turn-btn" data-recentre title="${t("Back to this place")}" aria-label="${t("Re-centre the view")}">${icon("recentre")}</button>
      <span class="turn-gap"></span>
      <button class="turn-btn" data-turn="1" title="${t("Turn the view 90° left ( [ )")}" aria-label="${t("Turn the view left")}">↺</button>
      <svg id="rose" class="rose" viewBox="0 0 40 40" width="40" height="40" role="img" aria-label="${t("Compass: {0} at the top", t("north"))}">
        <circle cx="20" cy="20" r="13" fill="none" stroke="currentColor" stroke-opacity=".35"/>
        <path d="M20 6 L24 20 L20 18 L16 20 Z" fill="var(--accent)"/>
        <path d="M20 34 L16 20 L20 22 L24 20 Z" fill="currentColor" fill-opacity=".45"/>
        <text x="20" y="5" text-anchor="middle" font-size="7" font-weight="700" fill="var(--accent)">N</text>
      </svg>
      <button class="turn-btn" data-turn="-1" title="${t("Turn the view 90° right ( ] )")}" aria-label="${t("Turn the view right")}">↻</button>
    </div>
  </div>

  <main id="stage" class="stage">
    <div class="edge nw" data-dir="nw"></div>
    <div class="edge n"><div data-dir="up"></div><div data-dir="n"></div></div>
    <div class="edge ne" data-dir="ne"></div>
    <div class="edge w" data-dir="w"></div>
    <article id="room" class="room"></article>
    <aside id="side" class="side" aria-label="${t("Description and notes")}"></aside>
    <div id="plan" class="plan-area"></div>
    <aside id="detail" class="detail" aria-live="polite" aria-label="${t("Card")}"></aside>
    <details id="legend" class="legend">
      <summary>${t("Legend")}</summary>
      <div class="legend-body">
        <ul class="legend-types">
          <li><span class="sw t-trap"></span> ${t("Trap")}</li>
          <li><span class="sw t-mob"></span> ${t("Creatures")}</li>
          <li><span class="sw t-loot"></span> ${t("Loot")}</li>
          <li><span class="sw t-clue"></span> ${t("Clue")}</li>
          <li><span class="sw t-document"></span> ${t("Document")}</li>
          <li><span class="sw t-npc"></span> ${t("NPC")}</li>
          <li><span class="sw t-event"></span> ${t("Event")}</li>
          <li><span class="sw t-fixture"></span> ${t("Feature")}</li>
          <li><span class="sw t-passage"></span> ${t("Door, passage")}</li>
        </ul>
        <ul class="legend-states">
          <li><span class="mk-demo"></span> ${t("in plain sight")}</li>
          <li><span class="mk-demo check"></span> ${t("to discover (a roll; DC on hover)")}</li>
          <li><span class="mk-demo done"></span> ${t("dealt with: taken, defeated, disarmed…")}</li>
          <li><span class="xi-demo">→</span> ${t("way out; where it leads on hover")}</li>
          <li><span class="xi-demo hidden">→</span> ${t("passage hidden on this side")}</li>
          <li><span class="xi-demo" data-icon="stairs-up"></span><span class="xi-demo" data-icon="ladder"></span><span class="xi-demo" data-icon="lift-up"></span><span class="xi-demo" data-icon="trapdoor-down"></span> ${t("stairs, ladder, dumbwaiter, trapdoor")}</li>
          <li><span class="xi-demo" data-icon="door"></span> ${t("in, out")}</li>
          <li><span class="wall-demo"></span> ${t("wall")} <span class="door-demo"></span> ${t("door")}</li>
          <li><span class="vis-demo">✓</span> ${t("place visited (game mode)")}</li>
          ${opts.pins ? `<li><span class="pin-demo">${icon("pin")}</span> ${t("marked by the page (the party…)")}</li>` : ""}
        </ul>
        <p id="legend-scale" class="legend-scale"></p>
      </div>
    </details>
    <div class="edge e" data-dir="e"></div>
    <div class="edge sw" data-dir="sw"></div>
    <div class="edge s"><div data-dir="s"></div><div data-dir="down"></div><div data-dir="other"></div></div>
    <div class="edge se" data-dir="se"></div>
  </main>

  <main id="scenario" class="scenario" hidden>
    <aside id="sc-quests" class="sc-side" aria-label="${t("Quests")}"></aside>
    <div class="sc-mid">
      <div class="sc-zoom" role="group" aria-label="${t("Zoom")}">
        <button class="btn" data-zoom="-1" title="${t("Zoom out")}">−</button>
        <button class="btn" data-zoom="0" title="${t("Show everything")}">${t("Fit")}</button>
        <button class="btn" data-zoom="1" title="${t("Zoom in")}">+</button>
      </div>
      <div id="sc-graph" class="sc-graph" aria-label="${t("Scenes and clues")}"></div>
    </div>
    <aside id="sc-detail" class="sc-detail" aria-live="polite" aria-label="${t("Card")}"></aside>
  </main>

  <dialog id="handout" class="handout-dialog" aria-label="${t("Document for the players")}">
    <div class="handout-body"></div>
    <form method="dialog"><button class="btn" data-handout-close>${t("Close")}</button></form>
  </dialog>

  <dialog id="pass-warn" class="handout-dialog pass-dialog" aria-label="${t("Before going through")}">
    <div class="pass-body"></div>
    <form method="dialog"><button class="btn" data-pass="cancel">${t("Cancel")}</button> <button class="btn primary" data-pass="go">${t("Open and go through")}</button></form>
  </dialog>

  <!-- the hatching of difficult terrain, shared by every plan in the viewer -->
  <svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <pattern id="owv-hatch" patternUnits="userSpaceOnUse" width="3" height="3" patternTransform="rotate(45)"><rect width="3" height="3" class="hatch-bg"/><path d="M0 0V3" class="hatch-line"/></pattern>
  </defs></svg>`;
}

// ---------- mount ----------

let CURRENT = null; // the viewer on the page

/**
 * Shows a world in `element`.
 * @param {Element|string} element  the element to draw into (or a CSS selector); give it a height
 * @param {object} options
 *   world        the world: an .owf exchange object (SPEC.md §14.1), or its JSON text (required)
 *   state        the play state to start from: { visited: [ids], flags: { "<id>:done": true, … }, game, rot }
 *   onChange     (state) => {}: called with a copy of the play state after every change. When given,
 *                the host keeps the state and the viewer stores nothing.
 *   storageKey   without onChange, the localStorage key the state is kept under
 *                (default "openworld-viewer:play:<world title>"); false: keep nothing
 *   start        the location to open when the address has no place in it
 *   home         { href, label, title }: a link before the world's title, back to the host's page
 *   actions      [{ label, onSelect }]: more entries at the end of the Menu
 *   onOpenFile   (file) => {}: shows an "Open a file" button and accepts dropped files
 *   setTitle     false: leave document.title alone (default: the place or scene shown)
 * @returns {{ getState, setState, go, destroy, world }}
 */
export function mount(element, options = {}) {
  const ROOT = typeof element === "string" ? document.querySelector(element) : element;
  if (!ROOT) throw new Error("OpenWorldViewer.mount: no element to draw into.");
  if (CURRENT) CURRENT.destroy();
  const OPT = { ...options };
  setLocale(OPT.locale);
  const world = typeof OPT.world === "string" ? JSON.parse(OPT.world) : OPT.world;
  if (!world || !Array.isArray(world.objects)) throw new Error(t("This file is not a valid OpenWorld Format file."));

  ROOT.classList.add("owv");
  ROOT.lang = t("en");
  // the headings the stylesheet writes itself
  for (const [k, v] of [["read", "Read aloud"], ["notes", "DM notes"], ["then", "Then appears"]]) ROOT.style.setProperty(`--owv-t-${k}`, JSON.stringify(t(v)));
  ROOT.innerHTML = template(OPT);
  ROOT.querySelectorAll("[data-icon]").forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
  const byId = (id) => ROOT.querySelector(`#${id}`);
  const setTitle = (t) => { if (OPT.setTitle !== false) document.title = t; };
  const CLEANUP = [];
  const on = (target, type, fn, opts) => { target.addEventListener(type, fn, opts); CLEANUP.push(() => target.removeEventListener(type, fn, opts)); };

  // ---------- world index ----------

  let W = null; // { info, byId, children, passages, clueTargets, keys, root }
  const SHAPES = new Map(); // location id -> parsed shape
  const shapeOf = (o) => {
    if (!o?.shape) return null;
    if (!SHAPES.has(o.id)) SHAPES.set(o.id, DMShape.parse(o.shape));
    return SHAPES.get(o.id);
  };
  // settles a corner door by the other end's cell, when both rooms are placed on one grid
  function acrossOf(byId, p, end) {
    const here = byId.get(p[end]), there = byId.get(p[end === "a" ? "b" : "a"]);
    if (!here?.origin || !there?.origin || !there.shape || here.parent !== there.parent) return null;
    return DMShape.acrossFn(shapeOf(here), here.origin, shapeOf(there), there.origin, DMShape.glyphFor(there.legend, p.id));
  }

  function indexWorld(world) {
    SHAPES.clear();
    const byId = new Map();
    for (const o of world.objects) byId.set(o.id, o);
    // resolve template instances: template fields, then the instance's own fields
    for (const o of world.objects) {
      if (o.from && byId.has(o.from)) {
        const { template, id, ...base } = byId.get(o.from);
        byId.set(o.id, { ...base, ...o });
      }
    }
    const info = world.world || {};
    const inheritFrom = (id, key) => { for (let o = byId.get(id); o; o = o.parent ? byId.get(o.parent) : null) if (o[key]) return o[key]; return info[key]; };
    const children = new Map();
    const passages = [];
    const clueTargets = new Map();
    const keys = new Map();
    for (const o of [...byId.values()]) {
      if (o.template) continue;
      if (o.type === "passage") {
        // a side without direction takes the one its location's shape gives (§8.7)
        const p = { ...o };
        for (const end of ["a", "b"]) {
          const side = p[`side_${end}`] || {};
          const loc = byId.get(p[end]);
          if (side.direction || !loc?.shape) continue;
          const d = DMShape.derive(DMShape.parse(loc.shape), loc.legend, p.id, inheritFrom(loc.id, "orientation")?.up, acrossOf(byId, p, end));
          if (d.direction) p[`side_${end}`] = { ...side, direction: d.direction };
        }
        byId.set(p.id, p);
        passages.push(p);
        for (const k of p.key || []) { if (!keys.has(k)) keys.set(k, []); keys.get(k).push(p); }
      }
      if (o.parent) {
        if (!children.has(o.parent)) children.set(o.parent, []);
        children.get(o.parent).push(byId.get(o.id));
      }
      if (o.type === "clue") for (const t of o.targets || []) {
        if (!clueTargets.has(t)) clueTargets.set(t, []);
        clueTargets.get(t).push(o);
      }
    }
    const root = [...byId.values()].find((o) => o.type === "location" && !o.parent && !o.template);
    return { info, version: String(world.version || "0.1"), byId, children, passages, clueTargets, keys, root, inherit: inheritFrom, sc: DMScenario.index(byId) };
  }

  const get = (id) => W.byId.get(id);
  const kids = (id) => W.children.get(id) || [];
  const COINS = { pp: "pp", gp: "gp", ep: "ep", sp: "sp", cp: "cp" };

  // display name; unnamed objects get a readable stand-in instead of their id
  function nameOf(o) {
    if (!o) return "?";
    if (o.name) return o.name;
    if (o.type === "passage") {
      const a = get(o.a), b = get(o.b);
      return `${NATURES[o.nature] || o.nature || "passage"} ${a?.name || o.a} ↔ ${b?.name || o.b}`;
    }
    if (o.type === "clue" && o.content) {
      const t = o.content.replace(/\s+/g, " ").trim();
      return tr("Clue “{0}”", t.length > 48 ? `${t.slice(0, 46)}…` : t);
    }
    if (o.type === "document" && (o.form || o.text)) {
      if (o.form) return o.form[0].toUpperCase() + o.form.slice(1);
      const t = o.text.replace(/\s+/g, " ").trim();
      return tr("Document “{0}”", t.length > 48 ? `${t.slice(0, 46)}…` : t);
    }
    return TYPE_LABELS[o.type] || o.id;
  }

  function ancestors(id) {
    const out = [];
    let o = get(id);
    while (o && o.parent) { o = get(o.parent); if (o) out.unshift(o); }
    return out;
  }
  function isWithin(id, ancestorId) {
    let o = get(id);
    while (o) { if (o.id === ancestorId) return true; o = o.parent ? get(o.parent) : null; }
    return false;
  }
  // the location an object sits in (passages: their a end)
  function locationOf(id) {
    let o = get(id);
    while (o) {
      if (o.type === "location") return o.id;
      if (o.type === "passage") return o.a;
      o = o.parent ? get(o.parent) : null;
    }
    return null;
  }

  // ---------- text helpers ----------


  function inline(s) {
    return esc(s)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>");
  }

  // Minimal Markdown: paragraphs, line breaks, lists, blockquotes, [!read] callouts, bold/italic/code.
  function md(text) {
    if (!text) return "";
    const blocks = String(text).trim().split(/\n\s*\n/);
    return `<div class="md">${blocks.map((b) => {
      const lines = b.split("\n");
      if (lines.every((l) => l.startsWith(">"))) {
        const inner = lines.map((l) => l.replace(/^>\s?/, ""));
        let cls = "";
        const m = inner[0].match(/^\[!(\w+)\]\s*(.*)$/);
        if (m) { cls = m[1].toLowerCase(); inner[0] = m[2]; }
        const body = inner.filter((l, i) => i > 0 || l).map(inline).join("<br>");
        return `<blockquote class="${esc(cls)}">${body}</blockquote>`;
      }
      // a list: every item starts with "- "; other lines continue the item before them
      if (/^[-*] /.test(lines[0])) {
        const its = [];
        for (const l of lines) if (/^[-*] /.test(l)) its.push(l.slice(2)); else its[its.length - 1] += ` ${l.trim()}`;
        return `<ul>${its.map((t) => `<li>${inline(t)}</li>`).join("")}</ul>`;
      }
      return `<p>${lines.map(inline).join("<br>")}</p>`;
    }).join("")}</div>`;
  }

  function check(c) {
    if (!c) return "";
    if (typeof c === "string") return esc(c);
    return `${t("{0} DC {1}", esc(c.skill), esc(c.dc))}${c.note ? ` (${esc(c.note)})` : ""}`;
  }

  function visibilityChips(o, { visibility = o.visibility, discovery = o.discovery } = {}) {
    const out = [];
    if (visibility === "hidden") out.push(`<span class="chip hidden">${t("hidden")}${discovery ? ` · ${check(discovery)}` : ""}</span>`);
    else if (discovery) out.push(`<span class="chip">${check(discovery)}</span>`);
    if (visibility === "dm-only") out.push(`<span class="chip dm">${t("DM only")}</span>`);
    if (o.presence) out.push(`<span class="chip presence">${esc(o.presence)}</span>`);
    return out.join("");
  }

  // a shell you can only be inside one of: access: passages, with locations inside
  const isHub = (o) => o?.access === "passages" && kids(o.id).some((c) => c.type === "location");
  const goLink = (id, label) => `<button class="link" data-go="${esc(id)}">${esc(label ?? nameOf(get(id)))}</button>`;

  // ---------- play state ----------
  // Kept by the host page (options.state and onChange), or else in this browser (localStorage), per
  // world. Keys as in SPEC.md Appendix A: "<id>:done", "<passage>:<a|b>:found", "<passage>:open"…

  const freshPlay = (s) => {
    const p = { game: false, visited: [], flags: {}, rot: 0, ...(s ? JSON.parse(JSON.stringify(s)) : {}) };
    if (!Array.isArray(p.visited)) p.visited = [];
    if (!p.flags || typeof p.flags !== "object") p.flags = {};
    return p;
  };
  let PLAY = freshPlay();
  let VISITED = new Set();
  let HERE = null;
  const storageKey = () => (OPT.onChange || OPT.storageKey === false ? null : OPT.storageKey || `openworld-viewer:play:${W.info.title || "world"}`);
  function loadPlay() {
    let saved = OPT.state;
    if (!saved && storageKey()) { try { saved = JSON.parse(localStorage.getItem(storageKey()) || "null"); } catch { /* private mode etc. */ } }
    PLAY = freshPlay(saved);
    VISITED = new Set(PLAY.visited);
    byId("game").checked = !!PLAY.game;
  }
  const snapshot = () => { PLAY.visited = [...VISITED]; return JSON.parse(JSON.stringify(PLAY)); };
  function savePlay() {
    const state = snapshot();
    if (OPT.onChange) { try { OPT.onChange(state); } catch (err) { console.error(err); } return; }
    if (storageKey()) try { localStorage.setItem(storageKey(), JSON.stringify(state)); } catch { /* not saved, still works */ }
  }

  const flagged = (key) => !!PLAY.flags[key];
  const DONE_LABELS = { trap: "triggered", clue: "seen", loot: "taken", mob: "defeated", event: "happened", document: "given" };
  // needs a check to be noticed: hidden, or a trap with a way to spot it
  const needsCheck = (o) => o.visibility === "hidden" || (o.type === "trap" && !!o.detect);
  const checkOf = (o) => (o.visibility === "hidden" ? o.discovery : o.type === "trap" ? o.detect : null);
  function objectFlags(o) {
    const out = [];
    if (needsCheck(o)) out.push({ key: `${o.id}:found`, label: t(o.type === "trap" ? "spotted" : "found") });
    if (DONE_LABELS[o.type] && !(o.type === "event" && o.repeat === "each")) out.push({ key: `${o.id}:done`, label: t(DONE_LABELS[o.type]) });
    if (o.type === "trap") out.push({ key: `${o.id}:disarmed`, label: t("disarmed") });
    return out;
  }
  // dealt with: nothing left to do about it
  // a clue inside a document counts as seen once the players have the document (§10.10)
  const inGivenDocument = (o) => o.type === "clue" && get(o.parent)?.type === "document" && flagged(`${o.parent}:done`);
  const isDone = (o) => flagged(`${o.id}:done`) || (o.type === "trap" && flagged(`${o.id}:disarmed`)) || inGivenDocument(o);
  const flagBoxes = (list) => (list.length ? `<span class="flags">${list.map((f) =>
    `<label class="flag"><input type="checkbox" data-flag="${esc(f.key)}"${flagged(f.key) ? " checked" : ""}>${esc(f.label)}</label>`).join("")}</span>` : "");
  const sideKey = (p, end) => `${p.id}:${end}:found`;

  // ---------- passages: openings, doors, hidden sides (SPEC.md §8.9, §9.4) ----------
  const DOOR_NATURES = new Set(["door", "gate", "trapdoor"]);
  const isDoor = (p) => DOOR_NATURES.has(p.nature);
  const versionAtLeast = (v) => { const [a, b] = W.version.split(".").map(Number), [c, d] = v.split(".").map(Number); return a > c || (a === c && b >= d); };
  // the closure a passage starts with: from 0.4 a door without one starts closed (§9.1)
  const authoredClosure = (p) => p.closure || (isDoor(p) && versionAtLeast("0.4") ? "closed" : "open");
  const openKey = (p) => `${p.id}:open`;
  // open now: the DM's last word, else its closure
  const isOpen = (p) => (openKey(p) in PLAY.flags ? !!PLAY.flags[openKey(p)] : authoredClosure(p) === "open");
  // a side is out of sight until found from either end, or revealed by its event
  const sideRevealed = (side) => !!side?.revealed_by && side.revealed_by !== "other-side" && flagged(`${side.revealed_by}:done`);
  const stillHidden = (p) => ["a", "b"].some((e) => p[`side_${e}`]?.visibility === "hidden" && !sideRevealed(p[`side_${e}`]))
    && !["a", "b"].some((e) => flagged(sideKey(p, e)));
  // how a passage in a wall is drawn
  function passageLook(p) {
    if (stillHidden(p)) return "secret";
    if (p.nature === "opening") return "opening";
    if (isDoor(p)) return isOpen(p) ? "door-open" : "door-closed";
    return "other";
  }
  const doorToggle = (p) => (isDoor(p) ? `<label class="flag door-flag"><input type="checkbox" data-door="${esc(p.id)}"${isOpen(p) ? " checked" : ""}>${t("open")}</label>` : "");

  // reflect flags on the page without re-rendering (keeps hover cards and scroll)
  function refreshFlags() {
    ROOT.querySelectorAll(".obj[data-id]").forEach((el) => {
      const o = get(el.dataset.id);
      el.classList.toggle("done", !!o && isDone(o));
      el.classList.toggle("found", flagged(`${el.dataset.id}:found`));
    });
    ROOT.querySelectorAll("[data-side]").forEach((el) => el.classList.toggle("is-found", flagged(el.dataset.side)));
    ROOT.querySelectorAll(".xi[data-passage]").forEach((el) => {
      el.querySelector(".badges").innerHTML = contentBadges(get(el.dataset.passage));
    });
    ROOT.querySelectorAll("[data-mk-id]").forEach((el) => {
      const o = get(el.dataset.mkId);
      el.classList.toggle("done", !!o && isDone(o));
      el.classList.toggle("found", flagged(`${el.dataset.mkId}:found`));
    });
    ROOT.querySelectorAll(".item[data-item]").forEach((el) => {
      el.querySelector(".item-state").innerHTML = itemState(el.dataset.item);
      const o = el.dataset.item.startsWith("obj:") ? get(el.dataset.item.slice(4)) : null;
      el.classList.toggle("done", !!o && isDone(o));
    });
    ROOT.querySelectorAll("ol.seq").forEach(markNext);
  }
  const markNext = (ol) => {
    let next = true;
    ol.querySelectorAll("li").forEach((li) => {
      const done = li.querySelector("input").checked;
      li.classList.toggle("next", !done && next);
      if (!done) next = false;
    });
  };

  // ---------- orientation ----------
  // The data keeps true compass directions; the view turns. A location's `orientation` (inherited)
  // says what is at the top of its drawings; the DM's own turns (PLAY.rot) add to it.

  const orientQ = (id) => DMShape.quarter(W.inherit(id, "orientation")?.up);
  const viewQ = (id) => orientQ(id) + (PLAY.rot || 0);
  const gridOf = (id) => W.inherit(id, "grid");

  function setRose(id) {
    const q = viewQ(id);
    const rose = byId("rose");
    rose.style.transform = `rotate(${-90 * q}deg)`;
    rose.setAttribute("aria-label", t("Compass: {0} at the top", t({ n: "north", e: "east", s: "south", w: "west" }[DMShape.COMPASS4[mod(q, 4)]])));
  }

  // Turns an SVG drawing: groups marked data-spin rotate about their centre, data-upright ones
  // turn back so text stays level. The viewBox fits the drawing at the final angle.
  function applyAngle(svg, a) {
    svg.querySelectorAll("[data-spin]").forEach((g) => g.setAttribute("transform", `rotate(${a} ${g.dataset.cx} ${g.dataset.cy})`));
    svg.querySelectorAll("[data-upright]").forEach((g) => g.setAttribute("transform", `rotate(${-a} ${g.dataset.cx} ${g.dataset.cy})`));
  }
  function fitBox({ cx, cy, w, h }, a, minW = 0, minH = 0) {
    const odd = mod(Math.round(a / 90), 2) === 1;
    const W2 = Math.max(odd ? h : w, minW), H2 = Math.max(odd ? w : h, minH);
    return [cx - W2 / 2, cy - H2 / 2, W2, H2];
  }
  function spin(svg, from, to, onFrame) {
    const frame = (a) => { applyAngle(svg, a); if (onFrame) onFrame(); };
    if (from === to || matchMedia("(prefers-reduced-motion: reduce)").matches) return frame(to);
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 300);
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      frame(from + (to - from) * e);
      if (k < 1) requestAnimationFrame(step);
    };
    frame(from);
    requestAnimationFrame(step);
  }

  // ---------- objects ----------

  function renderObject(o) {
    const hidden = o.visibility === "hidden";
    const parts = [];
    const kv = (k, v) => (v ? `<div class="kv">${t(k)}${t(":")} <b>${v}</b></div>` : "");

    switch (o.type) {
      case "mob":
        parts.push(`<ul>${(o.creatures || []).map((c) =>
          `<li>${c.count && c.count > 1 ? `${c.count} × ` : ""}${esc(c.name)}${c.catalog ? ` <span class="kv">${esc(c.catalog)}</span>` : ""}</li>`).join("")}</ul>`);
        parts.push(md(o.behavior));
        if (o.from) parts.push(`<div class="kv">${t("template:")} ${esc(nameOf(get(o.from)))}</div>`);
        if (kids(o.id).length) parts.push(`<div class="kv">${t("They carry what is listed below: it is the party's once they are defeated.")}</div>`);
        break;
      case "loot": {
        const coins = o.coins ? Object.entries(o.coins).filter(([, v]) => v).map(([k, v]) => `${v} ${t(COINS[k] || k)}`).join(", ") : "";
        parts.push(`<ul>${(o.items || []).map((i) =>
          `<li>${i.quantity && i.quantity > 1 ? `${i.quantity} × ` : ""}${esc(i.name)}${i.rarity ? ` <span class="chip">${esc(RARITIES[i.rarity] || i.rarity)}</span>` : ""}${i.value ? ` <span class="kv">${esc(i.value)}</span>` : ""}${i.notes ? `<div class="item-note">${inline(i.notes)}</div>` : ""}</li>`).join("")}${coins ? `<li>${esc(coins)}</li>` : ""}</ul>`);
        parts.push(kv("container", esc(o.container)));
        break;
      }
      case "clue":
        parts.push(md(o.content));
        if (o.targets?.length) parts.push(`<div class="kv">${t("points to:")} ${o.targets.map((t) => goTarget(t)).join(", ")}</div>`);
        if (o.leads_to?.length || W.sc.clueNode.get(o.id)?.node) {
          const from = W.sc.clueNode.get(o.id)?.node;
          parts.push(`<div class="kv sc-line">${from ? `${t("scene:")} ${nodeLink(from)}` : ""}${from && o.leads_to?.length ? " · " : ""}${o.leads_to?.length ? `${t("leads to:")} ${o.leads_to.map((t) => nodeLink(t)).join(", ")}` : ""}</div>`);
        }
        break;
      case "npc":
        parts.push(kv("role", esc(o.role)), kv("attitude", esc(ATTITUDES[o.attitude] || o.attitude)));
        if (o.personality) parts.push(`<div class="kv">${t("personality:")}</div>${md(o.personality)}`);
        if (o.goals) parts.push(`<div class="kv">${t("goals:")}</div>${md(o.goals)}`);
        break;
      case "trap":
        parts.push(kv("trigger", esc(o.trigger)), kv("detect", check(o.detect)), kv("disarm", check(o.disarm)), kv("save", check(o.save)));
        parts.push(md(o.effect));
        const dmg = o.ext?.dnd5e?.damage || o.ext?.["dnd5e-2024"]?.damage;
        if (dmg) parts.push(kv("damage", esc(dmg)));
        if (o.armed === false) parts.push(`<div class="kv">${t("not armed at the start")}</div>`);
        if (o.resets) parts.push(`<div class="kv">${t("resets")}</div>`);
        break;
      case "fixture":
        parts.push(md(o.interactions));
        break;
      case "event":
        parts.push(kv("when", esc(o.trigger)), md(o.effect));
        if (o.repeat === "each") parts.push(`<div class="kv">${t("repeats")}</div>`);
        break;
      case "encounter-table":
        if (o.mode === "sequence") {
          parts.push(`<div class="kv">${t("in order, one entry each time")}${o.when ? `: <b>${esc(o.when)}</b>` : ""}</div>`);
          parts.push(`<ol class="seq">${(o.entries || []).map((e, i) => {
            const key = `${o.id}:seq:${i}`;
            return `<li><label class="flag"><input type="checkbox" data-flag="${esc(key)}"${flagged(key) ? " checked" : ""}></label> ${entryText(e)}</li>`;
          }).join("")}</ol>`);
        } else {
          parts.push(kv("die", esc(o.die)), kv("when", esc(o.when)));
          parts.push(`<ul>${(o.entries || []).map((e) => `<li><b>${esc(e.range)}</b> — ${entryText(e)}</li>`).join("")}</ul>`);
        }
        break;
      case "document":
        parts.push(kv("form", esc(o.form)));
        if (o.text) parts.push(`<div class="handout">${md(o.text)}</div>`);
        parts.push(`<button class="btn show-players" data-show="${esc(o.id)}">${t("Show to the players")}</button>`);
        if (kids(o.id).some((c) => c.type === "clue")) parts.push(`<div class="kv">${t("Giving it to the players marks the clues it holds as seen.")}</div>`);
        break;
      case "service":
        parts.push(`<ul>${(o.offers || []).map((s) => `<li>${esc(s.name)}${s.price ? ` — ${esc(s.price)}` : ""}</li>`).join("")}</ul>`);
        parts.push(kv("hours", esc(o.hours)));
        break;
    }
    if (o.type !== "clue") parts.unshift(md(o.description));
    if (o.where) parts.unshift(kv("where", esc(o.where)));
    const opens = W.keys.get(o.id);
    if (opens) parts.push(`<div class="kv">${t("opens:")} ${opens.map((p) => goTarget(p.id)).join(", ")}</div>`);
    if (o.notes) parts.push(`<div class="notes">${md(o.notes)}</div>`);

    const nested = kids(o.id).filter((c) => c.type !== "location" && c.type !== "passage");
    if (nested.length) parts.push(`<div class="nested${o.type === "event" ? " summoned" : ""}">${sortObjects(nested).map(renderObject).join("")}</div>`);

    const cls = ["obj", `t-${o.type}`, hidden ? "is-hidden" : "", isDone(o) ? "done" : "", flagged(`${o.id}:found`) ? "found" : ""].filter(Boolean).join(" ");
    return `<div class="${cls}" id="obj-${esc(o.id)}" data-id="${esc(o.id)}">
      <div class="obj-head">${typeIcon(o.type)}<span class="obj-type">${esc(TYPE_LABELS[o.type] || o.type)}</span>
        ${o.name ? `<span class="obj-name">${esc(o.name)}</span>` : ""}${visibilityChips(o)}${flagBoxes(objectFlags(o))}</div>
      ${parts.join("")}
    </div>`;
  }

  // a document as the players see it: its name, what it looks like and what it says, never the DM's part
  function showToPlayers(o) {
    if (!o) return;
    const dlg = byId("handout");
    dlg.querySelector(".handout-body").innerHTML = `
      <h2>${esc(o.name || nameOf(o))}</h2>
      ${o.description ? `<div class="handout-look">${md(o.description)}</div>` : ""}
      ${o.text ? `<div class="handout handout-text">${md(o.text)}</div>` : ""}`;
    dlg.showModal();
  }

  function entryText(e) {
    const mob = e.mob ? get(e.mob) : null;
    const mobText = mob ? `${esc(nameOf(mob))} (${(mob.creatures || []).map((c) => `${c.count || 1} × ${esc(c.name)}`).join(", ")})` : "";
    return [mobText, e.text ? inline(e.text) : ""].filter(Boolean).join(" · ");
  }

  function sortObjects(list) {
    return [...list].sort((a, b) => OBJECT_ORDER.indexOf(a.type) - OBJECT_ORDER.indexOf(b.type));
  }

  // a link to any object: locations directly, others via the location that holds them
  function goTarget(id) {
    const o = get(id);
    if (!o) return `<span class="chip">${esc(id)} ?</span>`;
    const loc = locationOf(id);
    if (!loc) return esc(nameOf(o));
    return `<button class="link" data-go="${esc(loc)}"${o.type !== "location" ? ` data-focus="${esc(id)}"` : ""}>${esc(nameOf(o))}</button>`;
  }

  // ---------- exits ----------

  function exitsOf(locId) {
    return W.passages.filter((p) => p.a === locId || p.b === locId).map((p) => {
      const here = p.a === locId ? "a" : "b";
      const side = (here === "a" ? p.side_a : p.side_b) || {};
      const otherSide = (here === "a" ? p.side_b : p.side_a) || {};
      const flow = p.flow || "both";
      const canGo = flow === "both" || flow === `${here}-to-${here === "a" ? "b" : "a"}`;
      return { p, here, side, otherSide, other: here === "a" ? p.b : p.a, canGo, from: locId };
    });
  }

  // passages leaving a location's descendants for somewhere outside it
  function derivedExits(locId) {
    return W.passages.filter((p) => p.a !== locId && p.b !== locId).flatMap((p) => {
      const aIn = isWithin(p.a, locId), bIn = isWithin(p.b, locId);
      if (aIn === bIn) return [];
      return [{ p, from: aIn ? p.a : p.b, to: aIn ? p.b : p.a, side: (aIn ? p.side_a : p.side_b) || {} }];
    });
  }

  // the path from just below `topId` down to `id`, e.g. "Auberge du Pendu › Cave"
  function pathBelow(id, topId) {
    const chain = [...ancestors(id), get(id)];
    const i = chain.findIndex((o) => o.id === topId);
    return chain.slice(i + 1);
  }

  // how to get into a hub (access: passages) from where the DM stands:
  // passages crossing its boundary whose outer end is within the current location
  function entrancesFrom(hubId, hereId) {
    return derivedExits(hubId).filter((x) => isWithin(x.to, hereId));
  }

  function renderDerived(x, locId) {
    const hidden = x.side.visibility === "hidden";
    const path = pathBelow(x.from, locId).map((o) => goLink(o.id)).join('<span class="sep">›</span>');
    const nature = NATURES[x.p.nature] || x.p.nature || "passage";
    return `<li class="${hidden ? "is-hidden" : ""}">${path} <span class="via">—${esc(nature)}→</span> ${goLink(x.to)}
      ${hidden ? visibilityChips({}, x.side) : ""}</li>`;
  }

  // destination name, prefixed with its parent when going into a parent we are not already inside
  function destLabel(id, fromId) {
    const o = get(id);
    const parent = o?.parent ? get(o.parent) : null;
    if (parent && !isWithin(fromId, parent.id)) return `${nameOf(parent)}: ${nameOf(o)}`;
    return nameOf(o);
  }

  // which containers a move leaves and enters: cave -> crypte leaves the village (and the auberge in it)
  function transition(fromId, toId) {
    const a = [...ancestors(fromId), get(fromId)], b = [...ancestors(toId), get(toId)];
    let i = 0;
    while (i < a.length && i < b.length && a[i].id === b[i].id) i++;
    const left = a.slice(i, -1), entered = b.slice(i, -1);
    return {
      left: left[0] || null, entered,
      text: [left.length ? t("You leave {0}", nameOf(left[0])) : "", entered.length ? t("You enter {0}", entered.map(nameOf).join(" › ")) : ""].filter(Boolean).join(" · "),
    };
  }

  function revealChips(side) {
    const out = [];
    if (side.visibility === "hidden" && !side.discovery && side.revealed_by) out.push(`<span class="chip hidden">${t("cannot be found from here")}</span>`);
    if (side.revealed_by === "other-side") out.push(`<span class="chip">${t("revealed once opened from the other side")}</span>`);
    else if (side.revealed_by) out.push(`<span class="chip">${t("revealed by:")} ${goTarget(side.revealed_by)}</span>`);
    return out.join("");
  }

  function renderExit(x, cell) {
    const { p, side, other, canGo } = x;
    const dir = DIRS[side.direction];
    const hidden = side.visibility === "hidden";
    const meta = [
      NATURES[p.nature] || p.nature,
      dir ? dir.label : null,
      CLOSURES[p.closure],
      p.lock ? t("lock: {0}", check(p.lock)) : null,
      !canGo ? t("one way — cannot be taken from here") : (p.flow && p.flow !== "both" ? t("one way") : null),
    ].filter(Boolean);
    const contents = kids(p.id).filter((c) => c.type !== "location");
    const tr = transition(x.from, other).text;
    return `<div class="exit${hidden ? " is-hidden" : ""}${canGo ? "" : " blocked"}">
      <div class="exit-head">
        <span class="arrow" title="${esc(dir ? dir.label : t("no direction"))}">${exitMark(side.direction, cell, p.nature)}</span>
        <div>
          <button class="link" data-go="${esc(other)}" data-via="${esc(`${p.id}:${x.here}`)}">${esc(destLabel(other, x.from))}</button>
          ${side.label ? `<div class="meta">${esc(side.label)}</div>` : ""}
          ${meta.length ? `<div class="meta">${meta.join(" · ")}</div>` : ""}
          ${p.key?.length ? `<div class="meta">${t("key:")} ${p.key.map(goTarget).join(", ")}</div>` : ""}
          ${isDoor(p) ? `<div class="meta">${doorToggle(p)}</div>` : ""}
        </div>
      </div>
      ${tr ? `<div class="transition">⇥ ${esc(tr)}</div>` : ""}
      ${hidden || side.revealed_by ? `<div class="chips">${hidden ? visibilityChips({}, side) : ""}${revealChips(side)}${hidden ? flagBoxes([{ key: sideKey(p, x.here), label: t("found") }]) : ""}</div>` : ""}
      ${side.description ? `<div class="side-desc">${md(side.description)}</div>` : ""}
      ${p.description ? `<div class="meta">${md(p.description)}</div>` : ""}
      ${contents.length ? `<details class="sub"><summary>${esc(sortObjects(contents).map((c) => `${TYPE_LABELS[c.type]}${c.visibility === "hidden" ? t(" (hidden)") : ""}`).join(", "))}</summary>
        ${sortObjects(contents).map(renderObject).join("")}</details>` : ""}
    </div>`;
  }

  // where the hover card opens, by the screen area the icon sits in
  const CARD_POS = {
    up: "below", n: "below", nw: "below-right", ne: "below-left",
    w: "right", e: "left",
    sw: "above-right", se: "above-left", s: "above", down: "above", other: "above",
  };

  // one badge per kind of thing on the passage that is not dealt with yet
  function contentBadges(p) {
    const open = new Map();
    for (const c of kids(p.id)) {
      if (!PASSAGE_MARKS[c.type] || isDone(c)) continue;
      if (!open.has(c.type)) open.set(c.type, []);
      open.get(c.type).push(c);
    }
    return [...open].map(([type, list]) =>
      `<span class="badge mark mark-${type}" title="${esc(`${PASSAGE_MARKS[type]}: ${list.map(nameOf).join(", ")}`)}">${icon(type)}</span>`).join("");
  }

  // `anchor`: attributes placing it on the plan; its card then shows in the right column, not on hover
  function exitIcon(x, cell, anchor) {
    const { p, side, canGo } = x;
    const dir = DIRS[side.direction];
    const hidden = side.visibility === "hidden";
    const found = hidden && flagged(sideKey(p, x.here));
    const closed = p.lock || p.closure === "locked" || p.closure === "barred";
    const lockTip = [CLOSURES[p.closure] ? CLOSURES[p.closure][0].toUpperCase() + CLOSURES[p.closure].slice(1) : t("Lock"),
      p.key?.length ? `${t("key:")} ${p.key.map((k) => nameOf(get(k))).join(", ")}` : ""].filter(Boolean).join(" — ");
    const label = `${dir ? dir.label : t("no direction")}: ${destLabel(x.other, x.from)}`;
    const tip = hidden ? `${t("Passage hidden on this side")}${side.discovery ? ` (${typeof side.discovery === "string" ? side.discovery : t("{0} DC {1}", side.discovery.skill, side.discovery.dc)})` : ""}` : "";
    return `<div class="xi pos-${CARD_POS[cell]}${hidden ? " is-hidden" : ""}${found ? " is-found" : ""}${canGo ? "" : " blocked"}${anchor ? " on-plan" : ""}" data-key="${esc(`${p.id}:${x.here}`)}" data-passage="${esc(p.id)}"${hidden ? ` data-side="${esc(sideKey(p, x.here))}"` : ""} ${anchor || ""}>
      <button class="xi-btn" data-go="${esc(x.other)}" data-via="${esc(`${p.id}:${x.here}`)}" aria-label="${esc(label)}"${anchor ? ` title="${esc(`→ ${destLabel(x.other, x.from)}`)}"` : ""}>${exitMark(side.direction, cell, p.nature)}
        <span class="badges">${contentBadges(p)}</span>
        ${closed ? `<span class="badge lock" title="${esc(lockTip)}">${icon("lock")}</span>` : ""}
        ${hidden ? `<span class="badge eye" title="${esc(tip)}">?</span>` : ""}
      </button>
      ${anchor ? "" : `<div class="xi-card">${renderExit(x, cell)}</div>`}
    </div>`;
  }

  // exit icons on the edges, by where each direction is on screen; when the view turns,
  // each icon slides from its old place to its new one
  function placeExits(locId, animate) {
    const before = animate ? new Map([...ROOT.querySelectorAll("#stage .xi")].map((el) => [el.dataset.key, el.getBoundingClientRect()])) : null;
    ROOT.querySelectorAll("#stage [data-dir]").forEach((c) => (c.innerHTML = ""));
    const q = viewQ(locId);
    for (const x of exitsOf(locId)) {
      const cell = screenCell(x.side.direction, q);
      ROOT.querySelector(`#stage [data-dir="${cell}"]`).insertAdjacentHTML("beforeend", exitIcon(x, cell));
    }
    if (!before || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    ROOT.querySelectorAll("#stage .xi").forEach((el) => {
      const b = before.get(el.dataset.key);
      if (!b) return;
      const a = el.getBoundingClientRect();
      const dx = b.left - a.left, dy = b.top - a.top;
      if (dx || dy) el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: 300, easing: "ease-in-out" });
    });
  }

  // ---------- floor plans (SPEC.md §8) ----------
  // Walls are borders: each room is its cells, with a line on every edge to a cell that is not
  // part of it, except where a door is. Shared by the room view and the mini-map.

  // the edge of a room's cells that holds a passage's door (a grid direction), or null for an
  // opening in the floor (stairs, trapdoor) or a passage the plan does not place
  function doorEdge(room, p) {
    const end = p.a === room.id ? "a" : "b";
    const sh = shapeOf(room), up = W.inherit(room.id, "orientation")?.up;
    // from 0.6, stairs and the like going up or down are in the floor, even against a wall (§8.7)
    if (versionAtLeast("0.6") && FLOOR_NATURES.has(p.nature) && ["up", "down"].includes(p[`side_${end}`]?.direction)) return null;
    const r = DMShape.derive(sh, room.legend, p.id, up, acrossOf(W.byId, p, end));
    if (r.gridDir || r.reason !== "ambiguous") return r.gridDir;
    // a corner: the wall its written direction names (§9.3), not both
    const cells = DMShape.cells(sh, DMShape.glyphFor(room.legend, p.id));
    const w = p[`side_${end}`]?.direction;
    return sh.dirs.find((d) => cells.every(([x, y]) => DMShape.outward(sh, x, y).includes(d)) && DMShape.toCompass(d, up) === w) || null;
  }

  // a door's edges joined end to end: [{ edges, from, to }], from and to being the run's two free ends
  function doorRuns(edges) {
    const key = ([x, y]) => `${Math.round(x * 100)},${Math.round(y * 100)}`;
    const left = new Set(edges), runs = [];
    while (left.size) {
      const first = left.values().next().value;
      left.delete(first);
      const run = [first];
      let from = first.a, to = first.b;
      for (let grew = true; grew;) {
        grew = false;
        for (const e of left) {
          const ka = key(e.a), kb = key(e.b);
          if (ka === key(to)) to = e.b; else if (kb === key(to)) to = e.a;
          else if (kb === key(from)) from = e.a; else if (ka === key(from)) from = e.b;
          else continue;
          left.delete(e); run.push(e); grew = true;
        }
      }
      runs.push({ edges: run, from, to });
    }
    return runs;
  }

  // SVG pieces for one room, in units of `C` per cell, placed by its origin; squares or hexes
  function roomGeometry(room, C) {
    const sh = shapeOf(room);
    const o = room.origin || { x: 0, y: 0 };
    const P = ([x, y]) => [(x + o.x) * C, (y + o.y * sh.rowH) * C];
    const legend = room.legend || {};
    const terrain = room.terrain || {};
    const doorOf = new Map(); // glyph -> door edge
    const lookOf = new Map(); // glyph -> how the passage is drawn
    const leafOf = new Map(); // glyph -> draws the opened door's leaf (one end only, when both are on one plan)
    for (const [g, id] of Object.entries(legend)) {
      const p = get(id);
      if (p?.type !== "passage") continue;
      doorOf.set(g, doorEdge(room, p));
      lookOf.set(g, passageLook(p));
      const other = get(p.a === room.id ? p.b : p.a);
      leafOf.set(g, p.a === room.id || !(other?.origin && room.origin && other.parent === room.parent && DMShape.glyphFor(other.legend, p.id)));
    }
    // what a cell's ground is: a terrain kind, or a road (from 0.5, "_", §8.2)
    const road = versionAtLeast("0.5");
    const groundOf = (g) => terrain[g] || (road && g === DMShape.ROAD && !(g in legend) ? "road" : null);
    // a cell holding a door or an object has no ground of its own: drawn like most of its neighbours
    const groundAround = (x, y) => {
      const n = new Map();
      let plain = 0; // neighbours in the room that are plain floor or ground
      for (const dir of sh.dirs) {
        const c = sh.at(...sh.step(x, y, dir));
        if (!sh.inside(...sh.step(x, y, dir)) || c in legend) continue;
        plain++;
        const k = groundOf(c);
        if (k) n.set(k, (n.get(k) || 0) + 1);
      }
      const [best] = [...n].sort((p, q) => q[1] - p[1]);
      return best && best[1] * 2 >= plain ? best[0] : null;
    };
    const floor = [], solid = [], walls = [], doors = [], fl = [];
    const closedDoors = [], leaves = [], secrets = [];
    const cellsOf = new Map(); // glyph -> [[cx, cy]] centres
    const edgesOf = new Map(); // glyph -> [[mx, my]] door edge midpoints
    const doorEdges = new Map(); // glyph -> [{ a, b, c }] its door edges, and the centre of each one's cell
    const push = (m, g, v) => { if (!m.has(g)) m.set(g, []); m.get(g).push(v); };
    const mean = (pts) => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    sh.rows.forEach((r, y) => [...r].forEach((g, x) => {
      if (g === " ") return;
      const pts = sh.corners(x, y).map(P);
      const d = `M${pts.map((q) => q.join(" ")).join("L")}Z`;
      if (g === "#") return solid.push(d);
      for (const [px, py] of pts) { x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py); }
      floor.push(`<path class="c-floor" d="${d}"/>`);
      const look = groundOf(g) || (g in legend ? groundAround(x, y) : null);
      if (look) floor.push(`<path class="c-t c-t-${look}" d="${d}"/>`);
      const c = P(sh.centre(x, y));
      fl.push(c);
      if (g !== "." && !terrain[g] && g in legend) push(cellsOf, g, c);
      for (const dir of sh.dirs) {
        if (sh.inside(...sh.step(x, y, dir))) continue;
        const e = sh.edge(x, y, dir);
        const [ax, ay] = P([e[0], e[1]]), [bx, by] = P([e[2], e[3]]);
        if (doorOf.get(g) !== dir) { walls.push(`M${ax} ${ay}L${bx} ${by}`); continue; }
        push(edgesOf, g, [(ax + bx) / 2, (ay + by) / 2]);
        const look = lookOf.get(g);
        if (look === "opening") continue;
        if (look === "secret") { walls.push(`M${ax} ${ay}L${bx} ${by}`); secrets.push(`M${ax} ${ay}L${bx} ${by}`); continue; }
        if (look === "other") { doors.push(`M${ax} ${ay}L${bx} ${by}`); continue; }
        // a door fills its whole edge; the edges of one door are joined into openings below
        push(doorEdges, g, { a: [ax, ay], b: [bx, by], c });
      }
    }));
    // doors: one opening per run of joined edges. Closed, a line across it; opened, one leaf
    // for a one-cell door, or two leaves hinged at the two ends of a wider one (§8.9)
    for (const [g, edges] of doorEdges) {
      const look = lookOf.get(g);
      for (const run of doorRuns(edges)) {
        if (look === "door-closed") { closedDoors.push(...run.edges.map((e) => `M${e.a[0]} ${e.a[1]}L${e.b[0]} ${e.b[1]}`)); continue; }
        if (!leafOf.get(g)) continue;
        const [hx, hy] = run.from, [ex, ey] = run.to, len = Math.hypot(ex - hx, ey - hy);
        if (!len) continue;
        // the leaves swing into this room, square to the opening
        const [cx, cy] = mean(run.edges.map((e) => e.c));
        let nx = -(ey - hy) / len, ny = (ex - hx) / len;
        if ((cx - hx) * nx + (cy - hy) * ny < 0) { nx = -nx; ny = -ny; }
        const leaf = run.edges.length > 1 ? len / 2 : len;
        leaves.push(`M${hx} ${hy}L${hx + nx * leaf} ${hy + ny * leaf}`);
        if (run.edges.length > 1) leaves.push(`M${ex} ${ey}L${ex + nx * leaf} ${ey + ny * leaf}`);
      }
    }
    return {
      body: `${floor.join("")}<path class="c-solid" d="${solid.join("")}"/><path class="c-wall" d="${walls.join("")}"/><path class="c-door" d="${doors.join("")}"/>`
        + `<path class="c-door-closed" d="${closedDoors.join("")}"/><path class="c-door-leaf" d="${leaves.join("")}"/><path class="c-secret" d="${secrets.join("")}"/>`,
      // the label goes on the room's own cell nearest its middle (a ring's middle is not in it)
      centre: fl.length ? (() => { const [mx, my] = mean(fl); return fl.reduce((b, p) => ((p[0] - mx) ** 2 + (p[1] - my) ** 2 < (b[0] - mx) ** 2 + (b[1] - my) ** 2 ? p : b)); })() : [0, 0],
      box: fl.length ? { x0, y0, x1, y1 } : { x0: 0, y0: 0, x1: C, y1: C },
      cellsOf, edgesOf, legend, mean,
    };
  }

  // the other places under the same parent that have a plan and a position: drawn around this one
  function neighbours(room) {
    if (!room.origin || !room.parent) return [];
    return kids(room.parent).filter((o) => o.type === "location" && o.id !== room.id && !o.template && o.shape && o.origin);
  }

  const SCENE_C = 10;          // svg units per cell
  const MAX_CELL_PX = 40;      // a small room is never enlarged past this
  const FAR_MIN_PX = 16;       // below this cell size, the other rooms' markers are hidden
  // what the plan area shows: a floor plan ("plan") or the graph of the level ("graph").
  // box: the view a place opens with (also the closest zoom); full: everything drawn (the farthest
  // zoom); zoom: 1 at the opening view, less when zoomed out; pan: the view's shift, in plan units
  const SCENE = { kind: null, loc: null, level: null, box: null, full: null, angle: 0, maxPx: Infinity, zoom: 1, pan: [0, 0], scale: 0 };
  const boxOf = ({ x0, y0, x1, y1 }) => ({ cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 });
  const unionOf = (boxes) => ({ x0: Math.min(...boxes.map((b) => b.x0)), y0: Math.min(...boxes.map((b) => b.y0)), x1: Math.max(...boxes.map((b) => b.x1)), y1: Math.max(...boxes.map((b) => b.y1)) });

  // a new view: another place opens centred on it, at its opening zoom; the same place keeps its view
  function setScene(s) {
    const same = SCENE.loc === s.loc && SCENE.kind === s.kind;
    Object.assign(SCENE, { level: null, maxPx: Infinity }, s);
    if (!same) { SCENE.zoom = 1; SCENE.pan = [0, 0]; }
    fitScene();
  }

  // the room in the centre of the screen, the other rooms of its parent around it, markers on the
  // cells and exit icons on its doors; hovering a marker shows its card on the right
  function renderScene(loc) {
    const C = SCENE_C;
    const here = roomGeometry(loc, C);
    const around = neighbours(loc).map((r) => ({ r, g: roomGeometry(r, C) }));
    const angle = -90 * (PLAY.rot || 0);
    const box = boxOf(here.box);
    const showSeen = PLAY.game || VISITED.size > 0;
    const seen = (r) => [...VISITED].some((v) => isWithin(v, r.id));
    const label = (r, [x, y]) => `<g data-upright data-cx="${x}" data-cy="${y}"><text class="nb-label" x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle">${showSeen && seen(r) ? "✓ " : ""}${esc(short(nameOf(r), 28))}</text></g>`;
    byId("plan").innerHTML = `<svg class="scene-svg" preserveAspectRatio="xMidYMid meet">
      <g data-spin data-cx="${box.cx}" data-cy="${box.cy}">
        ${around.map(({ r, g }) => `<g class="nb${showSeen ? (seen(r) ? " visited" : " unvisited") : ""}" data-go="${esc(r.id)}" data-nb="${esc(r.id)}">${g.body}${label(r, g.centre)}</g>`).join("")}
        <g class="here-room">${here.body}</g>
      </g></svg>
      <div class="marks">${around.map(({ r, g }) => farMarks(r, g, loc.parent) + pinMarks(r, g.centre)).join("")}${sceneMarks(loc, here)}${pinMarks(loc, here.centre)}</div>
      <div class="plan-tip" hidden></div>`;
    setScene({ kind: "plan", loc: loc.id, box, full: boxOf(unionOf([here.box, ...around.map((a) => a.g.box)])), angle, maxPx: MAX_CELL_PX / SCENE_C });
  }

  // the places inside a place without a plan, when every one of them has a plan and a position:
  // their plans assembled (the vale's sectors, a keep's floors…)
  function placedInside(loc) {
    const rooms = kids(loc.id).filter((o) => o.type === "location" && !o.template);
    return rooms.length && rooms.every((r) => r.shape && r.origin) ? rooms : null;
  }
  function renderInside(loc, rooms) {
    const parts = rooms.map((r) => ({ r, g: roomGeometry(r, SCENE_C) }));
    const full = boxOf(unionOf(parts.map((p) => p.g.box)));
    const showSeen = PLAY.game || VISITED.size > 0;
    const seen = (r) => [...VISITED].some((v) => isWithin(v, r.id));
    const label = (r, [x, y]) => `<g data-upright data-cx="${x}" data-cy="${y}"><text class="nb-label" x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle">${showSeen && seen(r) ? "✓ " : ""}${esc(short(nameOf(r), 28))}</text></g>`;
    byId("plan").innerHTML = `<svg class="scene-svg inside-svg" preserveAspectRatio="xMidYMid meet">
      <g data-spin data-cx="${full.cx}" data-cy="${full.cy}">
        ${parts.map(({ r, g }) => `<g class="nb${showSeen ? (seen(r) ? " visited" : " unvisited") : ""}" data-go="${esc(r.id)}" data-nb="${esc(r.id)}">${g.body}${label(r, g.centre)}</g>`).join("")}
      </g></svg>
      <div class="marks">${parts.map(({ r, g }) => farMarks(r, g, loc.id) + pinMarks(r, g.centre)).join("")}${pinMarks(loc, full ? [full.cx, full.cy] : [0, 0], true)}</div>
      <div class="plan-tip" hidden></div>`;
    // it opens on the whole of it: the closest view is the farthest
    setScene({ kind: "inside", loc: loc.id, box: full, full, angle: -90 * (PLAY.rot || 0), maxPx: MAX_CELL_PX / SCENE_C });
  }

  // a place without a plan: the graph of its level, from the passages, centred on it
  function renderGraph(loc) {
    // a place holding places shows them; any other, the places around it
    const level = get(hasPlaces(loc.id) ? loc.id : defaultLevel(loc.id));
    const focus = loc.id === level.id ? null : loc.id;
    const d = graphSvg(level, focus);
    if (!d) {
      byId("plan").innerHTML = `<p class="map-empty">${t("No map for this place.")}</p>`;
      Object.assign(SCENE, { kind: null, loc: null, box: null });
      return updateViewButtons();
    }
    // a small level opens on all of it; a large one on the place and the ones next to it
    const small = d.box.w <= 1100 && d.box.h <= 620;
    const [cx, cy] = small ? [d.box.cx, d.box.cy] : d.focusAt;
    byId("plan").innerHTML = `<svg class="scene-svg map-svg graph-svg" preserveAspectRatio="xMidYMid meet">
      <g data-spin data-cx="${cx}" data-cy="${cy}">${d.body}</g></svg>
      <div class="marks">${d.pins}</div>
      <div class="plan-tip" hidden></div>`;
    // it opens on the place and the ones next to it; zooming out shows the whole level
    setScene({ kind: "graph", loc: loc.id, level: level.id, box: small ? d.box : { cx, cy, w: 640, h: 330 }, full: d.box, angle: d.angle, maxPx: 1.3 });
  }

  // after a door opens or closes, or a hidden passage is found: the plan redraws, keeping its view
  function redrawPlans() {
    ROOT.querySelectorAll("[data-door]").forEach((b) => { const p = get(b.dataset.door); if (p) b.checked = isOpen(p); });
    if (SCENE.kind === "plan" && ROOT.querySelector("#plan .scene-svg")) renderScene(get(SCENE.loc));
    else if (SCENE.kind === "inside") renderInside(get(SCENE.loc), placedInside(get(SCENE.loc)));
    else if (SCENE.kind === "graph") renderGraph(get(SCENE.loc));
  }

  // the page's pins (options.pins): on each drawn place that is, or holds, the pinned location
  const pinsIn = (r, exact) => (OPT.pins || []).filter((p) => p && p.location && get(p.location) && (exact ? p.location === r.id : isWithin(p.location, r.id)));
  const pinMarks = (r, [x, y], exact) => pinsIn(r, exact).map((p) => `<button class="pin" data-ax="${x}" data-ay="${y}" data-go="${esc(p.location)}" title="${esc(p.title || `${p.label ? `${p.label}: ` : ""}${nameOf(get(p.location))}`)}">${icon("pin")}${p.label ? `<span>${esc(p.label)}</span>` : ""}</button>`).join("");

  // HTML markers anchored to plan coordinates (they stay level when the plan turns)
  function sceneMarks(loc, geo) {
    const out = [];
    const q = viewQ(loc.id);
    for (const [g, pts] of geo.cellsOf) {
      const o = get(geo.legend[g]);
      if (!o || o.type === "passage") continue;
      const check = needsCheck(o) ? checkOf(o) : null;
      const tip = `${TYPE_LABELS[o.type]}: ${nameOf(o)}${needsCheck(o) ? ` — ${t("to be discovered")}${check ? ` (${typeof check === "string" ? check : t("{0} DC {1}", check.skill, check.dc)})` : ""}` : ""}`;
      for (const [x, y] of pts) {
        out.push(`<button class="mk t-${esc(o.type)}${needsCheck(o) ? " check" : ""}${flagged(`${o.id}:found`) ? " found" : ""}${isDone(o) ? " done" : ""}" data-ax="${x}" data-ay="${y}" data-mark="obj:${esc(o.id)}" data-mk-id="${esc(o.id)}" title="${esc(tip)}" aria-label="${esc(tip)}">${icon(ICONS[o.type] ? o.type : "fixture")}</button>`);
      }
    }
    const drawnNext = new Set(neighbours(loc).map((r) => r.id));
    for (const x of exitsOf(loc.id)) {
      const g = DMShape.glyphFor(geo.legend, x.p.id);
      if (!g) continue;
      // an opening onto a room drawn next to this one is just open floor: no mark (§8.9)
      if (x.p.nature === "opening" && drawnNext.has(x.other) && !stillHidden(x.p)) continue;
      const edges = geo.edgesOf.get(g);
      const [ax, ay] = geo.mean(edges?.length ? edges : geo.cellsOf.get(g) || [[0, 0]]);
      const cell = screenCell(x.side.direction, q);
      out.push(exitIcon(x, cell, `data-ax="${ax}" data-ay="${ay}" data-mark="exit:${esc(x.p.id)}:${x.here}"`));
    }
    return out.join("");
  }

  // the other rooms' contents, faded: clicking one goes to its room, with it shown. Their passages
  // that leave `parentId` (the place drawn around) show too, faded: clicking one goes where it leads
  function farMarks(room, geo, parentId) {
    const out = [];
    const q = viewQ(room.id);
    for (const x of parentId ? exitsOf(room.id) : []) {
      if (isWithin(x.other, parentId)) continue; // between siblings: the plan shows it
      const g = DMShape.glyphFor(geo.legend, x.p.id);
      if (!g) continue;
      const edges = geo.edgesOf.get(g);
      const [ax, ay] = geo.mean(edges?.length ? edges : geo.cellsOf.get(g) || [[0, 0]]);
      const tr = transition(x.from, x.other).text;
      const tip = `→ ${destLabel(x.other, x.from)}${tr ? ` — ${tr}` : ""}`;
      out.push(`<button class="mk far xo t-passage${x.side.visibility === "hidden" ? " check" : ""}" data-ax="${ax}" data-ay="${ay}" data-go="${esc(x.other)}" title="${esc(tip)}" aria-label="${esc(tip)}">${exitMark(x.side.direction, screenCell(x.side.direction, q), x.p.nature)}</button>`);
    }
    if (hasPlaces(room.id)) return out.join(""); // a place with places inside: its outline and name only
    for (const [g, pts] of geo.cellsOf) {
      const o = get(geo.legend[g]);
      if (!o || o.type === "passage") continue;
      const tip = `${nameOf(room)} — ${TYPE_LABELS[o.type]}: ${nameOf(o)}`;
      for (const [x, y] of pts) {
        out.push(`<button class="mk far t-${esc(o.type)}${isDone(o) ? " done" : ""}" data-ax="${x}" data-ay="${y}" data-go="${esc(room.id)}" data-focus="${esc(o.id)}" title="${esc(tip)}" aria-label="${esc(tip)}">${icon(ICONS[o.type] ? o.type : "fixture")}</button>`);
      }
    }
    return out.join("");
  }

  // hovering another room: what is in it, titles only
  function roomTip(r) {
    const name = `<b>${esc(nameOf(r))}</b>`;
    if (hasPlaces(r.id)) return name;
    const things = sortObjects(kids(r.id).filter((o) => o.type !== "location" && o.type !== "passage" && !o.template));
    return things.length
      ? `${name}<ul>${things.map((o) => `<li class="${isDone(o) ? "done" : ""}">${typeIcon(o.type)}<span>${esc(nameOf(o))}</span></li>`).join("")}</ul>`
      : name;
  }
  function showTip(ev) {
    const tip = ROOT.querySelector("#plan .plan-tip");
    if (!tip) return;
    const nb = !DRAG && ev.target.closest?.("#plan [data-nb]");
    if (!nb) { tip.hidden = true; tip.dataset.for = ""; return; }
    if (tip.dataset.for !== nb.dataset.nb) { tip.innerHTML = roomTip(get(nb.dataset.nb)); tip.dataset.for = nb.dataset.nb; }
    tip.hidden = false;
    const area = byId("plan").getBoundingClientRect();
    const x = ev.clientX - area.left, y = ev.clientY - area.top;
    // beside the pointer, on the side with room
    tip.style.left = `${x + 16 + tip.offsetWidth > area.width ? Math.max(4, x - 16 - tip.offsetWidth) : x + 16}px`;
    tip.style.top = `${Math.max(4, Math.min(y + 12, area.height - tip.offsetHeight - 4))}px`;
  }

  // the scale of the opening view, and the smallest zoom: when everything drawn fits
  function sceneScales(r) {
    const [, , rw, rh] = fitBox(SCENE.box, SCENE.angle);
    const base = Math.min((r.width * 0.86) / rw, (r.height * 0.86) / rh, SCENE.maxPx);
    const [, , fw, fh] = fitBox(SCENE.full || SCENE.box, SCENE.angle);
    const all = Math.min((r.width * 0.94) / fw, (r.height * 0.94) / fh);
    return { base, min: Math.min(1, all / base) };
  }

  // draws the view: centred on the place, moved by the pan, at the zoom
  function fitScene(from) {
    const svg = ROOT.querySelector("#plan .scene-svg");
    if (!svg || !SCENE.box) return updateViewButtons();
    const r = byId("plan").getBoundingClientRect();
    if (!r.width || !r.height) return;
    const { base, min } = sceneScales(r);
    SCENE.zoom = Math.max(min, Math.min(1, SCENE.zoom));
    const scale = (SCENE.scale = base * SCENE.zoom);
    const w = r.width / scale, h = r.height / scale;
    const cx = SCENE.box.cx + SCENE.pan[0], cy = SCENE.box.cy + SCENE.pan[1];
    svg.setAttribute("viewBox", `${cx - w / 2} ${cy - h / 2} ${w} ${h}`);
    svg.style.setProperty("--px", `${1 / scale}`); // one screen pixel, in plan units
    byId("plan").classList.toggle("far-small", SCENE.kind !== "graph" && scale * SCENE_C < FAR_MIN_PX);
    updateViewButtons(min);
    if (from !== undefined) spin(svg, from, SCENE.angle, placeMarks); else { applyAngle(svg, SCENE.angle); placeMarks(); }
  }

  // zoom in (f > 1) or out (f < 1); about the pointer when given, else about the middle of the view
  function zoomBy(f, at) {
    if (!SCENE.box || !SCENE.scale) return;
    const r = byId("plan").getBoundingClientRect();
    const { base, min } = sceneScales(r);
    const z = Math.max(min, Math.min(1, SCENE.zoom * f));
    if (Math.abs(z - SCENE.zoom) < 1e-9) return;
    if (at) {
      // the point under the pointer stays under it
      const s0 = base * SCENE.zoom, s1 = base * z;
      const dx = at.x - (r.left + r.width / 2), dy = at.y - (r.top + r.height / 2);
      SCENE.pan = [SCENE.pan[0] + dx / s0 - dx / s1, SCENE.pan[1] + dy / s0 - dy / s1];
    }
    SCENE.zoom = z;
    fitScene();
  }
  function recentre() { SCENE.pan = [0, 0]; fitScene(); }

  function updateViewButtons(min = 1) {
    const live = !!SCENE.box && !!ROOT.querySelector("#plan .scene-svg");
    const set = (sel, off) => ROOT.querySelectorAll(sel).forEach((b) => (b.disabled = off));
    set('[data-pzoom="1"]', !live || SCENE.zoom >= 1 - 1e-6);
    set('[data-pzoom="-1"]', !live || SCENE.zoom <= min + 1e-6);
    set("[data-recentre]", !live || (Math.abs(SCENE.pan[0]) < 1e-6 && Math.abs(SCENE.pan[1]) < 1e-6));
  }

  // dragging the plan moves the view; a drag is not a click
  let DRAG = null, NO_CLICK = false;
  function dragStart(ev) {
    if (ev.button !== 0 || !SCENE.box || !ev.target.closest("#plan") || ev.target.closest(".plan-tip")) return;
    DRAG = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, pan: [...SCENE.pan], moved: false };
  }
  function dragMove(ev) {
    if (!DRAG || ev.pointerId !== DRAG.id) return;
    const dx = ev.clientX - DRAG.x, dy = ev.clientY - DRAG.y;
    if (!DRAG.moved) {
      if (Math.hypot(dx, dy) < 5) return;
      DRAG.moved = true;
      byId("plan").classList.add("panning");
      showTip(ev);
    }
    SCENE.pan = [DRAG.pan[0] - dx / SCENE.scale, DRAG.pan[1] - dy / SCENE.scale];
    fitScene();
  }
  function dragEnd(ev) {
    if (!DRAG || ev.pointerId !== DRAG.id) return;
    if (DRAG.moved) { NO_CLICK = true; setTimeout(() => (NO_CLICK = false), 0); }
    byId("plan").classList.remove("panning");
    DRAG = null;
  }

  function placeMarks() {
    const g = ROOT.querySelector("#plan [data-spin]");
    const layer = ROOT.querySelector("#plan .marks");
    if (!g || !layer) return;
    const m = g.getScreenCTM();
    const base = layer.getBoundingClientRect();
    layer.querySelectorAll("[data-ax]").forEach((el) => {
      const pt = new DOMPoint(Number(el.dataset.ax), Number(el.dataset.ay)).matrixTransform(m);
      el.style.left = `${pt.x - base.left}px`;
      el.style.top = `${pt.y - base.top}px`;
    });
  }

  // ---------- accordions ----------
  // Both side columns list things as groups by type; each thing is an item that opens to its card.
  // The right column holds what the plan places, the left one what it does not.

  const GROUPS = [
    ["passage", "Passages"], ["npc", "NPCs"], ["mob", "Creatures"], ["trap", "Traps"], ["loot", "Loot"], ["document", "Documents"], ["clue", "Clues"],
    ["fixture", "Features"], ["event", "Events"], ["encounter-table", "Encounters"], ["service", "Services"],
  ];
  // item keys: "obj:<id>" or "exit:<passage>:<end>"
  const exitOfKey = (key) => { const [, id, end] = key.split(":"); return exitsOf(HERE).find((e) => e.p.id === id && e.here === end); };

  function itemState(key) {
    const check = `<span class="st check">${t("to discover")}</span>`;
    if (key.startsWith("obj:")) {
      const o = get(key.slice(4));
      if (!o) return "";
      if (isDone(o)) return `<span class="st done">${t("dealt with")}</span>`;
      return needsCheck(o) && !flagged(`${o.id}:found`) ? check : "";
    }
    const x = exitOfKey(key);
    return x && x.side.visibility === "hidden" && !flagged(sideKey(x.p, x.here)) ? check : "";
  }
  function itemBody(key) {
    if (key.startsWith("obj:")) return get(key.slice(4)) ? renderObject(get(key.slice(4))) : "";
    const x = exitOfKey(key);
    return x ? renderExit(x, screenCell(x.side.direction, viewQ(HERE))) : "";
  }
  function item(key, type, name, flags, lead, extra = "") {
    return `<div class="item t-${esc(type)}${extra}" data-item="${esc(key)}">
      <div class="item-head"><button class="item-toggle" aria-expanded="false">${lead}<span class="item-name">${esc(name)}</span><span class="item-state">${itemState(key)}</span></button>${flagBoxes(flags)}</div>
      <div class="item-body" hidden></div></div>`;
  }
  const objItem = (o) => ({ type: o.type, html: item(`obj:${o.id}`, o.type, nameOf(o), objectFlags(o), typeIcon(o.type), isDone(o) ? " done" : "") });
  const exitLead = (x) => `<span class="ticon t-passage">${exitMark(x.side.direction, screenCell(x.side.direction, viewQ(HERE)), x.p.nature)}</span>`;
  const exitItem = (x) => ({ type: "passage", html: item(`exit:${x.p.id}:${x.here}`, "passage", destLabel(x.other, x.from),
    x.side.visibility === "hidden" ? [{ key: sideKey(x.p, x.here), label: t("found") }] : [], exitLead(x)) });

  function groups(entries) {
    return GROUPS.filter(([ty]) => entries.some((e) => e.type === ty)).map(([ty, label]) => {
      const list = entries.filter((e) => e.type === ty);
      return `<details class="grp t-${ty}" open><summary>${typeIcon(ty)}<span class="grp-name">${t(label)}</span><span class="count">${list.length}</span></summary>
        <div class="grp-body">${list.map((e) => e.html).join("")}</div></details>`;
    }).join("");
  }

  function setItem(el, open) {
    const body = el.querySelector(".item-body");
    if (open && !body.innerHTML) { body.innerHTML = itemBody(el.dataset.item); body.querySelectorAll("ol.seq").forEach(markNext); }
    body.hidden = !open;
    el.classList.toggle("open", open);
    el.querySelector(".item-toggle").setAttribute("aria-expanded", String(open));
  }
  // opens an item and its group, scrolls to it and focuses it
  function openItem(key, flash) {
    const el = ROOT.querySelector(`.item[data-item="${CSS.escape(key)}"]`);
    if (!el) return null;
    const grp = el.closest("details.grp");
    if (grp) grp.open = true;
    setItem(el, true);
    el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    el.querySelector(".item-toggle").focus({ preventScroll: true });
    if (flash) { el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash"); }
    return el;
  }
  // hovering a marker lights its item (or its closed group) and the other way round; nothing opens
  let HL = null;
  function highlight(key, fromPlan) {
    if (key === HL) return;
    HL = key;
    ROOT.querySelectorAll(".hl").forEach((e) => e.classList.remove("hl"));
    if (!key) return;
    const sel = CSS.escape(key);
    ROOT.querySelectorAll(`.item[data-item="${sel}"], [data-mark="${sel}"]`).forEach((e) => e.classList.add("hl"));
    if (!fromPlan) return;
    const el = ROOT.querySelector(`#detail .item[data-item="${sel}"]`);
    const grp = el?.closest("details.grp");
    (grp && !grp.open ? grp.querySelector("summary") : el)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  // ---------- page ----------

  let NAVIGATED = null; // the last place told to onNavigate
  function render(locId, focusId) {
    setMode("map");
    const loc = get(locId);
    if (!loc || loc.type !== "location") return render(W.root.id);
    HERE = locId;
    markTree(locId);
    if (NAVIGATED !== locId) { NAVIGATED = locId; try { OPT.onNavigate?.(locId); } catch (err) { console.error(err); } }

    setTitle(`${nameOf(loc)} — OpenWorld Viewer`);
    if (PLAY.game && !isHub(loc) && !VISITED.has(locId)) { VISITED.add(locId); savePlay(); }
    byId("breadcrumb").innerHTML = [...ancestors(locId), loc]
      .map((a, i, arr) => (i === arr.length - 1 ? `<b>${esc(nameOf(a))}</b>` : goLink(a.id)))
      .join('<span class="sep">›</span>');

    const hub = isHub(loc);
    const planned = !!shapeOf(loc);
    const stage = byId("stage");
    stage.classList.toggle("hub", hub);
    stage.classList.add("planned"); // every place has the plan area now: its plan, or the graph
    stage.classList.toggle("graph", !planned);
    setRose(locId);
    const grid = gridOf(locId);
    byId("legend-scale").textContent = grid ? t(shapeOf(loc)?.hex ? "1 hex = {0} {1}" : "1 square = {0} {1}", grid.size, grid.unit) : "";

    // the room itself
    const all = kids(locId);
    const inside = all.filter((o) => o.type === "location");
    const objects = sortObjects(all.filter((o) => o.type !== "location" && o.type !== "passage"));
    const derived = derivedExits(locId);
    const clueIn = [locId, ...all.map((o) => o.id)].flatMap((t) => (W.clueTargets.get(t) || []).map((c) => ({ c, t })));
    const tags = (loc.tags || []).map((t) => `<span class="chip">${esc(t)}</span>`).join("");
    const conds = (loc.conditions || []).map((t) => `<span class="chip cond">${esc(t)}</span>`).join("");
    const head = `<h2>${esc(nameOf(loc))}</h2>
      ${tags || conds || loc.visibility || VISITED.has(locId) ? `<div class="chips">${VISITED.has(locId) ? `<span class="chip visited">${t("visited")}</span>` : ""}${conds}${tags}${visibilityChips(loc)}</div>` : ""}
      ${scenesHere(locId)}
      ${md(loc.description)}
      ${loc.notes ? `<div class="notes">${md(loc.notes)}</div>` : ""}`;
    const backlinks = clueIn.length ? `<h3>${t("Clues pointing here")}</h3><ul class="backlinks">${clueIn.map(({ c, t }) =>
      `<li>${goTarget(c.id)} <span class="kv">(${esc(nameOf(get(c.parent)))})</span>${t !== locId ? ` → ${esc(nameOf(get(t)))}` : ""}</li>`).join("")}</ul>` : "";

    // every place: on the left its text and what the plan does not place, in the middle its plan
    // (or, without one, the graph of its level), on the right what the plan places
    ROOT.querySelectorAll("#stage [data-dir]").forEach((c) => (c.innerHTML = ""));
    const exits = exitsOf(locId);
    let onPlan, offPlan, rest = "";
    if (planned) {
      const legendIds = Object.values(loc.legend || {});
      const drawn = new Set(legendIds);
      onPlan = [...exits.filter((x) => drawn.has(x.p.id)).map(exitItem),
        ...sortObjects(legendIds.map(get).filter((o) => o && o.type !== "passage")).map(objItem)];
      offPlan = [...exits.filter((x) => !drawn.has(x.p.id)).map(exitItem), ...objects.filter((o) => !drawn.has(o.id)).map(objItem)];
    } else {
      // no plan: everything goes on the right; the places inside and the ways through stay on the left
      onPlan = [...exits.map(exitItem), ...objects.map(objItem)];
      offPlan = [];
      const child = (c) => {
        if (!isHub(c)) return `<button class="child" data-go="${esc(c.id)}">${esc(nameOf(c))}${c.where ? `<span class="where">${esc(c.where)}</span>` : ""}</button>`;
        // a hub: clicking it walks in through its entrance, not into an in-between space
        const ways = entrancesFrom(c.id, locId);
        const label = `${esc(nameOf(c))}${c.where ? `<span class="where">${esc(c.where)}</span>` : ""}`;
        const way = (x) => `${esc(NATURES[x.p.nature] || x.p.nature || "passage")} → ${esc(nameOf(get(x.from)))}${x.side.visibility === "hidden" ? t(" (hidden)") : ""}`;
        if (ways.length === 1) return `<button class="child" data-go="${esc(ways[0].from)}">${label}<span class="where">${way(ways[0])}</span></button>`;
        return `<div class="child hub-child">${ways.length ? label : `<button class="link" data-go="${esc(c.id)}">${label}</button>`}
          ${ways.map((x) => `<button class="link entry" data-go="${esc(x.from)}">${way(x)}</button>`).join("")}
          ${ways.length ? `<button class="link overview" data-go="${esc(c.id)}">${t("overview")}</button>` : ""}</div>`;
      };
      rest = `${inside.length ? `<h3>${t(hub ? "Places" : "Inside")}</h3><div class="children">${inside.map(child).join("")}</div>` : ""}
        ${derived.length ? `<h3>${t(hub ? "Ways in and out" : "Ways out")}</h3><ul class="derived">${derived.map((x) => renderDerived(x, locId)).join("")}</ul>` : ""}`;
    }
    const side = byId("side");
    side.innerHTML = `${hub ? `<div class="hub-banner">${t("Overview — you are never here as such: you enter through a passage.")}</div>` : ""}${head}${rest}${offPlan.length ? `<h3>${t("Not on the plan")}</h3>${groups(offPlan)}` : ""}${backlinks}`;
    side.querySelectorAll("ol.seq").forEach(markNext);
    byId("detail").innerHTML = onPlan.length
      ? `<h3>${t(planned ? "On the plan" : "Here")}</h3><p class="detail-hint">${t(planned ? "Click a marker to open its card." : "Click a line to open its card.")}</p>${groups(onPlan)}`
      : `<p class="detail-hint">${t(planned ? "Nothing is placed on this plan." : "Nothing here.")}</p>`;
    HL = null;
    const placed = !planned && placedInside(loc);
    if (planned) renderScene(loc); else if (placed) renderInside(loc, placed); else renderGraph(loc);
    side.scrollTop = 0;
    byId("detail").scrollTop = 0;
    if (focusId) {
      // the item of the object, or of what holds it
      let el = null;
      for (let o = get(focusId); o && !el && o.id !== locId; o = o.parent ? get(o.parent) : null) el = openItem(`obj:${o.id}`, true);
      if (el && !el.dataset.item.endsWith(`:${focusId}`)) el.querySelector(`#obj-${CSS.escape(focusId)}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
      ROOT.querySelectorAll(`#plan [data-mk-id="${CSS.escape(focusId)}"]`).forEach((m) => m.classList.add("flash"));
    }
  }

  // turn the whole view a quarter turn: +1 counter-clockwise (↺), -1 clockwise (↻)
  function turn(by) {
    if (!HERE) return;
    PLAY.rot = (PLAY.rot || 0) + by;
    savePlay();
    setRose(HERE);
    if (SCENE.loc === HERE && SCENE.box) {
      const from = SCENE.angle;
      SCENE.angle = SCENE.kind === "graph" ? -90 * viewQ(SCENE.level) : -90 * PLAY.rot;
      const t = ((SCENE.angle - from) * Math.PI) / 180, [px, py] = SCENE.pan;
      SCENE.pan = [Math.round((px * Math.cos(t) - py * Math.sin(t)) * 1e6) / 1e6, Math.round((px * Math.sin(t) + py * Math.cos(t)) * 1e6) / 1e6];
      // the arrows on the doors point where the doors now are on screen
      const q = viewQ(HERE);
      ROOT.querySelectorAll("#plan .xi[data-passage]").forEach((el) => {
        const [pid, end] = el.dataset.key.split(":");
        const x = exitsOf(HERE).find((e) => e.p.id === pid && e.here === end);
        if (x) el.querySelector(".xi-btn").firstChild.replaceWith(document.createRange().createContextualFragment(exitMark(x.side.direction, screenCell(x.side.direction, q), x.p.nature)));
      });
      ROOT.querySelectorAll('.item[data-item^="exit:"]').forEach((el) => {
        const x = exitOfKey(el.dataset.item);
        if (x) el.querySelector(".item-toggle > .ticon").outerHTML = exitLead(x);
      });
      fitScene(from);
    } else placeExits(HERE, true);
  }

  function route() {
    if (!W) return;
    const h = decodeURIComponent(location.hash.slice(1));
    if (h.startsWith(SC_PREFIX)) { LAST.scenario = location.hash; return renderScenario(...h.slice(SC_PREFIX.length).split("/")); }
    LAST.map = location.hash;
    const [locId, focusId] = h.split("/");
    render(locId || W.root.id, focusId);
  }

  function go(locId, focusId) {
    const hash = `#${encodeURIComponent(locId)}${focusId ? `/${encodeURIComponent(focusId)}` : ""}`;
    if (location.hash === hash) route(); else location.hash = hash;
  }

  // ---------- going through a passage (game mode) ----------
  // A closed door opens as the party goes through. A locked or barred one, a side not found yet or
  // a trap not dealt with asks first; « Open and go through » marks them dealt with.

  function obstacles(p, end) {
    const out = [];
    const shut = !isOpen(p) && ["locked", "barred"].includes(authoredClosure(p));
    if (shut) out.push({ text: t(authoredClosure(p) === "locked" ? "Locked: {0}." : "Barred: {0}.", nameOf(p)), flags: [openKey(p)] });
    const side = p[`side_${end}`];
    if (side?.visibility === "hidden" && !flagged(sideKey(p, end)) && !sideRevealed(side))
      out.push({ text: t("Not found yet from this side: {0}.", nameOf(p)), flags: [sideKey(p, end)] });
    for (const c of kids(p.id)) if (c.type === "trap" && c.armed !== false && !isDone(c))
      out.push({ text: t("Trap not dealt with: {0}.", nameOf(c)), flags: [`${c.id}:disarmed`] });
    return out;
  }

  function goThrough(via, toId, focusId) {
    const [pid, end] = via.split(":");
    const p = get(pid);
    if (!PLAY.game || !p || p.type !== "passage") return go(toId, focusId);
    const pass = (flags) => {
      for (const f of flags) PLAY.flags[f] = true;
      if (isDoor(p) && !isOpen(p)) PLAY.flags[openKey(p)] = true; // a closed door opens on passing
      savePlay();
      go(toId, focusId);
    };
    const list = obstacles(p, end);
    if (!list.length) return pass([]);
    const dlg = byId("pass-warn");
    dlg.querySelector(".pass-body").innerHTML = `<h2>${esc(t("Before going through"))}</h2>
      <ul>${list.map((o) => `<li>${esc(o.text)}</li>`).join("")}</ul>`;
    PENDING = () => pass(list.flatMap((o) => o.flags));
    dlg.showModal();
  }
  let PENDING = null;

  // ---------- the graph of a level ----------
  // For a place without a plan: the places under its parent ("level"), laid out from the compass
  // directions of their passages, drawn in the plan area. Clicking a place goes there.

  const VEC = { n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0], nw: [-1, -1] };
  // layout only: stairs and ladders read naturally as above / below
  const LAYOUT_VEC = { up: [0, -1], down: [0, 1] };
  const hasPlaces = (id) => kids(id).some((c) => c.type === "location");
  const defaultLevel = (id) => get(id).parent || id;

  // the child of `level` that is, or contains, `id`
  function childUnder(level, id) {
    const chain = [...ancestors(id), get(id)];
    const i = chain.findIndex((o) => o.id === level);
    return i >= 0 && chain[i + 1] ? chain[i + 1] : null;
  }

  // Lines only for passages whose two ends are both on the map. A passage with one end
  // on the map and the other elsewhere (deeper inside, or outside this level) is a stub.
  // The level itself is on the map when you can stand in it (an open place with passages).
  function mapGraph(level) {
    const nodes = kids(level).filter((o) => o.type === "location");
    const lvl = get(level);
    if (!isHub(lvl) && lvl.parent && W.passages.some((p) => p.a === level || p.b === level)) nodes.unshift(lvl);
    const onMap = new Set(nodes.map((n) => n.id));
    // the place on the map that is, or holds, `id`
    const nodeOf = (id) => [get(id), ...ancestors(id).reverse()].find((o) => o && onMap.has(o.id))?.id || null;
    const edges = [], stubs = [];
    for (const p of W.passages) {
      const hidden = p.side_a?.visibility === "hidden" && p.side_b?.visibility === "hidden";
      const na = nodeOf(p.a), nb = nodeOf(p.b);
      if (na && nb && na !== nb) edges.push({ p, a: na, b: nb, da: p.side_a?.direction, db: p.side_b?.direction, hidden });
      else if (na === nb ? na && (p.a === na || p.b === na) : na || nb) {
        // one end on the map (or inside a place on it), the other elsewhere: a stub to it
        const aOn = na === nb ? p.a === na : !!na;
        const node = aOn ? na : nb, to = aOn ? p.b : p.a;
        const side = (aOn ? p.side_a : p.side_b) || {};
        stubs.push({ p, node, to, dir: side.direction, hidden: side.visibility === "hidden", end: aOn ? "a" : "b" });
      }
    }
    return { nodes, edges, stubs };
  }

  // grid positions from the compass directions of the passages. A taken cell is resolved
  // close by: one more step the same way, then either side, before going further out.
  function mapLayout({ nodes, edges, stubs }, focusId) {
    const pos = new Map(), taken = new Set();
    const key = (x, y) => `${x},${y}`;
    const put = (id, x, y) => { pos.set(id, [x, y]); taken.add(key(x, y)); };
    const free = (x, y, v) => {
      if (!taken.has(key(x, y))) return [x, y];
      if (v) {
        const p = [-v[1], v[0]];
        for (let k = 1; k < 30; k++) {
          for (const c of [[x + v[0] * k, y + v[1] * k], [x + p[0] * k, y + p[1] * k], [x - p[0] * k, y - p[1] * k]])
            if (!taken.has(key(...c))) return c;
        }
      }
      for (let r = 1; r < 50; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++)
        if (!taken.has(key(x + dx, y + dy))) return [x + dx, y + dy];
      return [x, y];
    };
    const order = [...nodes].sort((a, b) => (b.id === focusId) - (a.id === focusId));
    for (const start of order) {
      if (pos.has(start.id)) continue;
      if (pos.size) { const xs = [...pos.values()].map((p) => p[0]); put(start.id, ...free(Math.max(...xs) + 2, 0)); }
      else put(start.id, 0, 0);
      const queue = [start.id];
      while (queue.length) {
        const id = queue.shift();
        const [x, y] = pos.get(id);
        for (const e of edges) {
          if (e.a !== id && e.b !== id) continue;
          const other = e.a === id ? e.b : e.a;
          if (pos.has(other)) continue;
          const mine = e.a === id ? e.da : e.db, theirs = e.a === id ? e.db : e.da;
          const vec = (d) => VEC[d] || LAYOUT_VEC[d];
          const v = vec(mine) || (vec(theirs) && vec(theirs).map((n) => -n)) || null;
          put(other, ...(v ? free(x + v[0], y + v[1], v) : free(x, y)));
          queue.push(other);
        }
      }
    }
    // each stub gets a free cell in its direction whose line crosses no other location:
    // straight out first, then one cell to either side, then further out
    const nodeCells = [...pos.values()];
    const crosses = ([x, y], [sx, sy]) => nodeCells.some(([nx, ny]) => {
      for (let t = 0.1; t < 0.95; t += 0.05) if (Math.abs(x + (sx - x) * t - nx) < 0.45 && Math.abs(y + (sy - y) * t - ny) < 0.45) return !(nx === x && ny === y);
      return false;
    });
    const stubAt = new Map();
    for (const st of stubs) {
      const [x, y] = pos.get(st.node);
      const v = VEC[st.dir] || LAYOUT_VEC[st.dir] || [0, 1];
      const p = [-v[1], v[0]];
      let cell = null;
      for (let k = 1; k < 6 && !cell; k++) {
        for (const c of [[x + v[0] * k, y + v[1] * k], [x + v[0] * k + p[0], y + v[1] * k + p[1]], [x + v[0] * k - p[0], y + v[1] * k - p[1]]])
          if (!taken.has(key(...c)) && !crosses([x, y], c)) { cell = c; break; }
      }
      cell = cell || free(x + v[0], y + v[1], v);
      taken.add(key(...cell));
      stubAt.set(st, cell);
    }
    return { pos, stubAt };
  }

  // a line from a to b that does not cross a box: straight if it can, else an elbow
  function route2(a, b, boxes) {
    const hits = (p, q) => boxes.some((r) => {
      for (let t = 0.04; t < 0.96; t += 0.04) {
        const x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t;
        if (x > r[0] && x < r[2] && y > r[1] && y < r[3]) return true;
      }
      return false;
    });
    if (!hits(a, b)) return [a, b];
    for (const m of [[b[0], a[1]], [a[0], b[1]]]) if (!hits(a, m) && !hits(m, b)) return [a, m, b];
    return [a, b];
  }

  const short = (t, n) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
  // a name on at most two lines
  function twoLines(t, n) {
    if (t.length <= n) return [t];
    const words = t.split(" ");
    let first = "";
    while (words.length && (first + " " + words[0]).trim().length <= n) first = `${first} ${words.shift()}`.trim();
    if (!first) first = words.shift();
    return [first, short(words.join(" "), n)].filter(Boolean);
  }

  function graphSvg(level, focus) {
    const graph = mapGraph(level.id);
    const { pos, stubAt } = mapLayout(graph, focus);
    const UX = 190, UY = 100, NW = 150, NH = 46;
    const at = (id) => { const [x, y] = pos.get(id); return [x * UX, y * UY]; };
    const showSeen = PLAY.game || VISITED.size > 0;
    const boxesExcept = (...ids) => graph.nodes.filter((n) => !ids.includes(n.id)).map((n) => { const [x, y] = at(n.id); return [x - NW / 2 - 6, y - NH / 2 - 6, x + NW / 2 + 6, y + NH / 2 + 6]; });

    const lines = graph.edges.map((e) => {
      const pts = route2(at(e.a), at(e.b), boxesExcept(e.a, e.b));
      return `<polyline class="edge${e.hidden ? " hidden" : ""}" points="${pts.map((p) => p.join(",")).join(" ")}"/>`;
    });
    const stubs = graph.stubs.map((st) => {
      const [x, y] = at(st.node);
      const [sx, sy] = stubAt.get(st);
      const ex = sx * UX, ey = sy * UY;
      const tr = transition(st.node, st.to);
      const sub = tr.left ? t("leaves {0}", nameOf(tr.left)) : tr.entered.length ? t("enters {0}", nameOf(tr.entered[0])) : "";
      const lines2 = twoLines(nameOf(get(st.to)), 24);
      const h = 16 + 16 * lines2.length + (sub ? 15 : 0);
      const top = ey - h / 2;
      return `<g class="stub${st.hidden ? " hidden" : ""}${sub ? " crossing" : ""}" data-go="${esc(st.to)}"><title>${esc(destLabel(st.to, st.node))}${tr.text ? ` — ${esc(tr.text)}` : ""}</title>
        <line x1="${x}" y1="${y}" x2="${ex}" y2="${ey}"/>
        <g data-upright data-cx="${ex}" data-cy="${ey}">
          <rect x="${ex - 100}" y="${top}" width="200" height="${h}" rx="14"/>
          ${lines2.map((l, i) => `<text x="${ex}" y="${top + 21 + 16 * i}" text-anchor="middle">${i ? "" : "→ "}${esc(l)}</text>`).join("")}
          ${sub ? `<text class="sub" x="${ex}" y="${top + 21 + 16 * lines2.length}" text-anchor="middle">⇥ ${esc(short(sub, 30))}</text>` : ""}
        </g></g>`;
    });
    const nodes = graph.nodes.map((n) => {
      const [x, y] = at(n.id);
      const seen = [...VISITED].some((v) => isWithin(v, n.id));
      const cls = ["node", n.id === focus || n.id === HERE ? "here" : "", isHub(n) ? "shell" : "", n.id === level.id ? "level" : "",
        showSeen ? (seen ? "visited" : "unvisited") : "", n.visibility === "hidden" ? "hidden" : ""].filter(Boolean).join(" ");
      return `<g class="${cls}" data-go="${esc(n.id)}"${n.id === HERE ? "" : ` data-nb="${esc(n.id)}"`}><g data-upright data-cx="${x}" data-cy="${y}">
        <rect x="${x - NW / 2}" y="${y - NH / 2}" width="${NW}" height="${NH}" rx="8"/>
        <text x="${x}" y="${y + 5}" text-anchor="middle">${showSeen && seen ? "✓ " : ""}${esc(short(nameOf(n), 20))}</text>
        ${hasPlaces(n.id) && n.id !== level.id ? `<g class="down"><title>${t("Has places inside")}</title><circle cx="${x + NW / 2}" cy="${y - NH / 2}" r="11"/><text x="${x + NW / 2}" y="${y - NH / 2 + 5}" text-anchor="middle">+</text></g>` : ""}</g></g>`;
    });
    const pts = [...pos.values(), ...stubAt.values()].map(([x, y]) => [x * UX, y * UY]);
    if (!pts.length) return null;
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const x0 = Math.min(...xs) - 120, x1 = Math.max(...xs) + 120, y0 = Math.min(...ys) - 70, y1 = Math.max(...ys) + 70;
    return {
      box: { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 },
      focusAt: focus && pos.has(focus) ? at(focus) : [(x0 + x1) / 2, (y0 + y1) / 2],
      angle: -90 * viewQ(level.id),
      body: `${lines.join("")}${stubs.join("")}${nodes.join("")}`,
      pins: graph.nodes.map((n) => { const [x, y] = at(n.id); return pinMarks(n, [x, y - NH / 2], n.id === level.id); }).join(""),
    };
  }

  // ---------- scenario (SPEC.md §12) ----------
  // Quests on the left, the scenes (nodes) of the chosen quest as a graph in the middle, joined by
  // the clues that lead from one to the next, and the chosen scene's card on the right.
  // Address: #scenario:<quest>/<node>; no quest shows them all.

  const SC_PREFIX = "scenario:";
  const SC = { quest: "", node: null, edge: null, zoom: 1 };
  const LAST = { map: "", scenario: `#${SC_PREFIX}` };
  const scHash = (quest, node) => `#${SC_PREFIX}${encodeURIComponent(quest || "")}${node ? `/${encodeURIComponent(node)}` : ""}`;
  const reached = (id) => flagged(`${id}:reached`);
  const clueFound = (c) => isDone(c) || flagged(`${c.id}:found`);
  const scSeen = () => PLAY.game || W.sc.nodes.some((n) => reached(n.id)) || W.sc.clues.some(clueFound);
  const nodeLink = (id, label) => `<button class="link" data-scene="${esc(id)}">${esc(label ?? nameOf(get(id)))}</button>`;
  const questLink = (id) => `<button class="link" data-quest="${esc(id)}">${esc(nameOf(get(id)))}</button>`;

  function setMode(mode) {
    ROOT.dataset.view = mode;
    byId("stage").hidden = mode !== "map";
    byId("scenario").hidden = mode !== "scenario";
    ROOT.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
  }

  // keeps the quest shown when the node is part of it
  function goScene(nodeId) {
    const n = get(nodeId);
    const keep = SC.quest && n && W.sc.questTree(SC.quest).includes(n.parent);
    location.hash = scHash(keep ? SC.quest : "", nodeId);
  }

  // the scenes shown, the scenes of other quests they are linked to, and one arrow per pair of
  // scenes, carrying every clue that leads from the first to the second
  function scenarioGraph(questId) {
    const sc = W.sc;
    const inQuest = questId ? new Set(sc.questTree(questId)) : null;
    const shown = sc.nodes.filter((n) => !inQuest || inQuest.has(n.parent)).map((n) => n.id);
    const isShown = new Set(shown);
    const ghosts = new Set();
    const pairs = new Map();
    for (const c of sc.clues) {
      const from = sc.clueNode.get(c.id)?.node;
      if (!from || !get(from)) continue;
      for (const to of c.leads_to || []) {
        if (!get(to) || to === from || (!isShown.has(from) && !isShown.has(to))) continue;
        if (!isShown.has(from)) ghosts.add(from);
        if (!isShown.has(to)) ghosts.add(to);
        const k = `${from}>${to}`;
        if (!pairs.has(k)) pairs.set(k, { key: k, from, to, clues: [] });
        pairs.get(k).clues.push(c);
      }
    }
    return { shown, ghosts: [...ghosts], edges: [...pairs.values()] };
  }

  // layered left to right from the quest starts: each scene one column after the scenes that lead
  // to it (arrows that loop back are left out of the layering); rows ordered to keep arrows short;
  // with every quest shown, one band per top-level quest
  function scenarioLayout({ shown, ghosts, edges }, questId) {
    const ids = [...shown, ...ghosts];
    const out = new Map(ids.map((i) => [i, []])), inn = new Map(ids.map((i) => [i, []]));
    for (const e of edges) { out.get(e.from).push(e.to); inn.get(e.to).push(e.from); }
    const rank = (id) => { const n = get(id); return n.start ? 0 : n.proactive ? 1 : inn.get(id).length ? 3 : 2; };
    const order = [...ids].sort((a, b) => rank(a) - rank(b));
    const state = new Map(), back = new Set();
    const dfs = (id) => {
      state.set(id, 1);
      for (const t of out.get(id)) { if (state.get(t) === 1) back.add(`${id}>${t}`); else if (!state.has(t)) dfs(t); }
      state.set(id, 2);
    };
    order.forEach((id) => { if (!state.has(id)) dfs(id); });
    const layer = new Map(ids.map((i) => [i, 0])), indeg = new Map(ids.map((i) => [i, 0]));
    for (const e of edges) if (!back.has(e.key)) indeg.set(e.to, indeg.get(e.to) + 1);
    const queue = order.filter((i) => !indeg.get(i));
    while (queue.length) {
      const id = queue.shift();
      for (const t of out.get(id)) {
        if (back.has(`${id}>${t}`)) continue;
        layer.set(t, Math.max(layer.get(t), layer.get(id) + 1));
        indeg.set(t, indeg.get(t) - 1);
        if (!indeg.get(t)) queue.push(t);
      }
    }
    // one band per quest that has scenes shown, in the order the story reaches them; scenes of other
    // quests (ghosts) go with the band they are linked to
    const isGhost = new Set(ghosts);
    const bandOf = (id) => {
      if (!isGhost.has(id)) return get(id).parent;
      const near = [...inn.get(id), ...out.get(id)].find((x) => !isGhost.has(x));
      return near ? get(near).parent : get(id).parent;
    };
    const minLayer = (b) => Math.min(...ids.filter((id) => bandOf(id) === b).map((id) => layer.get(id)));
    const bands = [...new Set(order.map(bandOf))].sort((x, y) => minLayer(x) - minLayer(y));
    const single = bands.length === 1;
    const COLW = 250, ROWH = 96, NW = 190, NH = 60, HEAD = single ? 0 : 34, GAP = 30;
    const pos = new Map(), bandBoxes = [];
    let top = 30;
    for (const b of bands) {
      const mine = order.filter((id) => bandOf(id) === b);
      const cols = new Map();
      for (const id of mine) { const l = layer.get(id); if (!cols.has(l)) cols.set(l, []); cols.get(l).push(id); }
      const row = new Map();
      const keys = [...cols.keys()].sort((x, y) => x - y);
      keys.forEach((l) => cols.get(l).forEach((id, i) => row.set(id, i)));
      // two sweeps: each scene near the average row of the scenes leading to it
      for (let sweep = 0; sweep < 2; sweep++) for (const l of keys) {
        const bary = (id) => { const p = inn.get(id).filter((x) => row.has(x) && layer.get(x) < l); return p.length ? p.reduce((s, x) => s + row.get(x), 0) / p.length : row.get(id); };
        cols.get(l).sort((x, y) => bary(x) - bary(y)).forEach((id, i) => row.set(id, i));
      }
      const rows = Math.max(1, ...[...cols.values()].map((c) => c.length));
      for (const id of mine) pos.set(id, [30 + NW / 2 + layer.get(id) * COLW, top + HEAD + NH / 2 + 14 + row.get(id) * ROWH]);
      const h = HEAD + rows * ROWH + 10;
      if (!single) bandBoxes.push({ id: b, top, h });
      top += h + GAP;
    }
    const width = 60 + NW + Math.max(0, ...[...layer.values()]) * COLW;
    return { pos, back, bands: bandBoxes, width: Math.max(width, 400), height: top, NW, NH };
  }

  function scenarioSvg(questId) {
    const sc = W.sc;
    const g = scenarioGraph(questId);
    if (!g.shown.length) return `<p class="sc-empty">${t(sc.nodes.length ? "No scenes in this quest." : "This world has no scenario yet: no quest, no scene (SPEC §12).")}</p>`;
    const L = scenarioLayout(g, questId);
    const { NW, NH } = L;
    const seen = scSeen();
    const ghost = new Set(g.ghosts);
    const bands = L.bands.map((b) => b.id ? `<g class="sc-band"><rect x="8" y="${b.top}" width="${L.width - 16}" height="${b.h}" rx="12"/>
      <text x="22" y="${b.top + 22}" data-quest="${esc(b.id)}">${esc(nameOf(get(b.id)))}</text></g>` : "").join("");
    const mid = (a, b, c, d) => [(a[0] + 3 * b[0] + 3 * c[0] + d[0]) / 8, (a[1] + 3 * b[1] + 3 * c[1] + d[1]) / 8];
    const edges = g.edges.map((e) => {
      const [x1, y1] = L.pos.get(e.from), [x2, y2] = L.pos.get(e.to);
      let pts;
      if (!L.back.has(e.key) && x2 > x1) pts = [[x1 + NW / 2, y1], [x1 + NW / 2 + 70, y1], [x2 - NW / 2 - 70, y2], [x2 - NW / 2 - 6, y2]];
      else { const dy = 46 + Math.abs(x2 - x1) * 0.12; pts = [[x1, y1 + NH / 2], [x1, y1 + NH / 2 + dy], [x2, y2 + NH / 2 + dy], [x2, y2 + NH / 2 + 6]]; }
      const d = `M${pts[0]}C${pts[1]} ${pts[2]} ${pts[3]}`;
      const found = e.clues.some(clueFound);
      const cls = ["sc-edge", seen ? (found ? "found" : "unfound") : "", SC.edge === e.key ? "selected" : "", L.back.has(e.key) ? "loop" : ""].filter(Boolean).join(" ");
      const [mx, my] = mid(...pts);
      const tip = `${t(e.clues.length > 1 ? "{0} clues" : "{0} clue", e.clues.length)}: ${nameOf(get(e.from))} → ${nameOf(get(e.to))}`;
      return `<g class="${cls}" data-edge="${esc(e.key)}"><title>${esc(tip)}</title><path class="hit" d="${d}"/><path class="line" d="${d}" marker-end="url(#sc-arrow)"/>
        ${e.clues.length > 1 ? `<circle cx="${mx}" cy="${my}" r="10"/><text x="${mx}" y="${my + 4}" text-anchor="middle">${e.clues.length}</text>` : ""}</g>`;
    });
    const nodes = [...g.shown, ...g.ghosts].map((id) => {
      const n = get(id);
      const [x, y] = L.pos.get(id);
      const k = sc.incoming(id).length;
      const short = sc.short(n);
      const cls = ["sc-node", id === SC.node ? "selected" : "", ghost.has(id) ? "ghost" : "", seen ? (reached(id) ? "reached" : "unreached") : ""].filter(Boolean).join(" ");
      const lines = twoLines(nameOf(n), 26);
      const kinds = [n.start ? ["start", t("▶ start")] : null, n.end ? ["end", t("■ end")] : null, n.proactive ? ["proactive", t("⚡ proactive")] : null].filter(Boolean);
      let px = x - NW / 2 + 8;
      const pills = kinds.map(([c, t]) => { const w = 12 + t.length * 6.4; const s = `<g class="pill ${c}"><rect x="${px}" y="${y - NH / 2 - 9}" width="${w}" height="18" rx="9"/><text x="${px + w / 2}" y="${y - NH / 2 + 4}" text-anchor="middle">${t}</text></g>`; px += w + 4; return s; }).join("");
      const countText = short ? `⚠ ${k}/${sc.RULE}` : sc.exempt(n) && !k ? "" : t(k > 1 ? "{0} clues" : "{0} clue", k);
      const cw = 14 + countText.length * 6.6;
      const count = countText ? `<g class="pill count${short ? " short" : ""}"><title>${short ? t(k > 1 ? "Only {0} clues lead here: the Three Clue Rule asks for {1}." : "Only {0} clue leads here: the Three Clue Rule asks for {1}.", k, sc.RULE) : t(k > 1 ? "{0} clues lead here" : "{0} clue leads here", k)}</title><rect x="${x + NW / 2 - cw - 6}" y="${y + NH / 2 - 9}" width="${cw}" height="18" rx="9"/><text x="${x + NW / 2 - 6 - cw / 2}" y="${y + NH / 2 + 4}" text-anchor="middle">${countText}</text></g>` : "";
      const sub = ghost.has(id) && lines.length === 1 ? `<text class="sub" x="${x}" y="${y + 18}" text-anchor="middle">${esc(short2(nameOf(get(n.parent)), 30))}</text>` : "";
      const ty = y + 5 - (lines.length - 1) * 8 - (sub ? 6 : 0);
      return `<g class="${cls}" data-scene="${esc(id)}" tabindex="0" role="button" aria-label="${esc(nameOf(n))}"><title>${esc(nameOf(n))}${ghost.has(id) ? ` — ${esc(nameOf(get(n.parent)))}` : ""}</title>
        <rect x="${x - NW / 2}" y="${y - NH / 2}" width="${NW}" height="${NH}" rx="10"/>
        ${lines.map((l, i) => `<text x="${x}" y="${ty + i * 16}" text-anchor="middle">${i === 0 && seen && reached(id) ? "✓ " : ""}${esc(l)}</text>`).join("")}${sub}${pills}${count}</g>`;
    });
    return `<svg class="sc-svg" width="${L.width}" height="${L.height}" viewBox="0 0 ${L.width} ${L.height}">
      <defs><marker id="sc-arrow" class="sc-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerUnits="userSpaceOnUse" markerWidth="13" markerHeight="13" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z"/></marker></defs>
      ${bands}${edges.join("")}${nodes.join("")}</svg>`;
  }
  const short2 = (t, n) => short(t, n);

  // the quests, nested, with their scene counts and the scenes short of clues
  function questPane() {
    const sc = W.sc;
    const nodesIn = (qid) => { const t = new Set(sc.questTree(qid)); return sc.nodes.filter((n) => t.has(n.parent)); };
    const li = (q) => {
      const ns = nodesIn(q.id), warn = ns.filter(sc.short).length;
      const subs = sc.subQuests.get(q.id) || [];
      return `<li><button class="sc-q${SC.quest === q.id ? " on" : ""}" data-quest="${esc(q.id)}"><span class="sc-q-name">${esc(nameOf(q))}</span>
        ${warn ? `<span class="st warn" title="${t(warn > 1 ? "{0} scenes with fewer than {1} clues" : "{0} scene with fewer than {1} clues", warn, sc.RULE)}">⚠ ${warn}</span>` : ""}<span class="count">${ns.length}</span></button>
        ${subs.length ? `<ul>${subs.map(li).join("")}</ul>` : ""}</li>`;
    };
    const warnAll = sc.nodes.filter(sc.short).length;
    const orphans = sc.clues.filter((c) => c.leads_to?.length && !sc.clueNode.get(c.id)?.node);
    const seen = scSeen();
    return `<h2>${t("Scenario")}</h2>
      <button class="sc-q${SC.quest ? "" : " on"}" data-quest=""><span class="sc-q-name">${t("All quests")}</span>${warnAll ? `<span class="st warn">⚠ ${warnAll}</span>` : ""}<span class="count">${sc.nodes.length}</span></button>
      <ul class="sc-tree">${sc.topQuests.map(li).join("")}</ul>
      ${orphans.length ? `<h3>${t("Clues without a scene")}</h3><p class="detail-hint">${t("They lead to a scene, but it is not known in which scene they are found: give them a <code>node</code>.")}</p>
        <ul class="backlinks">${orphans.map((c) => `<li>${goTarget(c.id)} → ${(c.leads_to || []).map((t) => nodeLink(t)).join(", ")}</li>`).join("")}</ul>` : ""}
      <h3>${t("Legend")}</h3>
      <ul class="sc-key">
        <li><span class="pill-demo start">${t("▶ start")}</span><span class="pill-demo end">${t("■ end")}</span> ${t("of the quest")}</li>
        <li><span class="pill-demo proactive">${t("⚡ proactive")}</span> ${t("comes to the players, no clue needed")}</li>
        <li><span class="pill-demo">${t("{0} clues", 3)}</span> ${t("lead to the scene")}</li>
        <li><span class="pill-demo short">⚠ 1/3</span> ${t("fewer than three clues")}</li>
        <li><span class="edge-demo"></span> ${t("clue(s) from one scene to another")}</li>
        <li><span class="node-demo ghost"></span> ${t("scene of another quest")}</li>
        ${seen ? `<li><span class="node-demo reached">✓</span> ${t("scene reached")}</li><li><span class="edge-demo unfound"></span> ${t("clue not found yet")}</li>` : ""}
      </ul>
      ${PLAY.game || OPT.gameToggle === false ? "" : `<p class="map-hint">${t("Turn on game mode to track scenes reached and clues found.")}</p>`}`;
  }

  // a clue in a list: what it is, where it is found or where it leads; opens to its card
  function clueRow(c, lead) {
    const loc = locationOf(c.id);
    const found = scSeen() && clueFound(c);
    return `<details class="acc t-clue${found ? " found" : ""}"><summary>${typeIcon("clue")}<span class="acc-name">${found ? "✓ " : ""}${esc(nameOf(c))}</span><span class="acc-lead">${lead}</span></summary>
      ${renderObject(c)}${loc ? `<div class="acc-where">${t("where:")} ${goTarget(c.id)}${loc !== c.parent ? ` <span class="kv">(${esc(nameOf(get(loc)))})</span>` : ""}</div>` : ""}</details>`;
  }

  function nodeCard(n) {
    const sc = W.sc;
    const into = sc.incoming(n.id), here = sc.cluesIn.get(n.id) || [];
    const short = sc.short(n);
    const fromOf = (c) => sc.clueNode.get(c.id)?.node;
    const chips = [n.start ? `<span class="chip k-start">${t("▶ quest start")}</span>` : "", n.end ? `<span class="chip k-end">${t("■ quest end")}</span>` : "",
      n.proactive ? `<span class="chip k-proactive">${t("⚡ proactive")}</span>` : "", visibilityChips(n)].join("");
    const extra = kids(n.id).filter((o) => o.type !== "clue");
    return `<div class="sc-card">
      <div class="sc-crumb">${t("Scene")} · ${questLink(n.parent)}</div>
      <h2>${esc(nameOf(n))}</h2>
      <div class="chips">${chips}${flagBoxes([{ key: `${n.id}:reached`, label: t("reached") }])}</div>
      ${md(n.description)}
      ${n.notes ? `<div class="notes">${md(n.notes)}</div>` : ""}
      ${n.locations?.length ? `<h3>${t("Locations")}</h3><div class="children">${n.locations.map((l) => get(l) ? `<button class="child" data-go="${esc(l)}">${esc(nameOf(get(l)))}<span class="where">${esc(ancestors(l).slice(1).map(nameOf).join(" › "))}</span></button>` : "").join("")}</div>` : ""}
      <h3>${t("Clues leading here")} <span class="count${short ? " short" : ""}">${into.length}</span></h3>
      ${short ? `<p class="sc-warn">⚠ ${t("The Three Clue Rule asks for {0}: players will miss some clues, misread others and ignore the rest.", sc.RULE)}</p>` : ""}
      ${!into.length && sc.exempt(n) ? `<p class="detail-hint">${t(n.start ? "Quest start: it needs no clue." : "Proactive scene: it needs no clue.")}</p>` : ""}
      ${into.map((c) => clueRow(c, fromOf(c) ? t("from {0}", esc(nameOf(get(fromOf(c))))) : "")).join("")}
      ${here.length ? `<h3>${t("Clues found here")}</h3>${here.map((c) => clueRow(c, c.leads_to?.length ? `→ ${c.leads_to.map((t) => esc(nameOf(get(t)))).join(", ")}` : "")).join("")}` : ""}
      ${extra.length ? `<h3>${t("Also in the scene")}</h3><div class="objects">${sortObjects(extra).map(renderObject).join("")}</div>` : ""}
    </div>`;
  }

  function questCard(q) {
    const sc = W.sc;
    const tree = new Set(q ? sc.questTree(q.id) : sc.quests.map((x) => x.id));
    const ns = sc.nodes.filter((n) => tree.has(n.parent));
    const list = (arr) => `<ul class="backlinks">${arr.map((n) => `<li>${nodeLink(n.id)}${q && n.parent !== q.id ? ` <span class="kv">(${esc(nameOf(get(n.parent)))})</span>` : ""}</li>`).join("")}</ul>`;
    const starts = ns.filter((n) => n.start), ends = ns.filter((n) => n.end), shorts = ns.filter(sc.short);
    return `<div class="sc-card">
      ${q ? `<div class="sc-crumb">${t("Quest")}${q.parent ? ` · ${t("within")} ${questLink(q.parent)}` : ""}</div><h2>${esc(nameOf(q))}</h2>${md(q.description)}${q.notes ? `<div class="notes">${md(q.notes)}</div>` : ""}`
        : `<h2>${t("All quests")}</h2><p class="detail-hint">${t(sc.quests.length > 1 ? "{0} quests" : "{0} quest", sc.quests.length)}, ${t(ns.length > 1 ? "{0} scenes" : "{0} scene", ns.length)}, ${t("{0} clues that lead to a scene.", sc.clues.filter((c) => c.leads_to?.length).length)}</p>`}
      ${q && sc.subQuests.get(q.id)?.length ? `<h3>${t("Sub-quests")}</h3><ul class="backlinks">${sc.subQuests.get(q.id).map((s) => `<li>${questLink(s.id)}</li>`).join("")}</ul>` : ""}
      ${starts.length ? `<h3>${t("Starts")}</h3>${list(starts)}` : ""}
      ${ends.length ? `<h3>${t("Ends")}</h3>${list(ends)}` : ""}
      ${shorts.length ? `<h3>${t("Fewer than three clues")}</h3>${list(shorts)}` : ""}
      <p class="detail-hint">${t("Click a scene to open its card, an arrow to see its clues.")}</p>
    </div>`;
  }

  function edgeCard(key) {
    const [from, to] = key.split(">");
    const e = scenarioGraph(SC.quest).edges.find((x) => x.key === key);
    if (!e) return "";
    return `<div class="sc-card">
      <div class="sc-crumb">${t(e.clues.length > 1 ? "Clues" : "Clue")}</div>
      <h2>${nodeLink(from)} → ${nodeLink(to)}</h2>
      ${e.clues.map((c) => clueRow(c, "")).join("")}
    </div>`;
  }

  function scDetail() {
    const box = byId("sc-detail");
    box.innerHTML = SC.edge ? edgeCard(SC.edge) : SC.node && get(SC.node)?.type === "node" ? nodeCard(get(SC.node)) : questCard(SC.quest ? get(SC.quest) : null);
    box.querySelectorAll("ol.seq").forEach(markNext);
  }

  // keep: redraw the graph and the quests without moving the scroll or the card
  function renderScenario(questId, nodeId, keep) {
    setMode("scenario");
    if (questId && get(questId)?.type !== "quest") questId = "";
    SC.quest = questId || "";
    if (!keep) { SC.node = nodeId && get(nodeId)?.type === "node" ? nodeId : null; SC.edge = null; }
    setTitle(`${SC.node ? nameOf(get(SC.node)) : SC.quest ? nameOf(get(SC.quest)) : t("Scenario")} — OpenWorld Viewer`);
    const graph = byId("sc-graph");
    const sl = graph.scrollLeft, st = graph.scrollTop, qs = byId("sc-quests").scrollTop;
    byId("sc-quests").innerHTML = questPane();
    graph.innerHTML = scenarioSvg(SC.quest);
    applyZoom();
    if (keep) { graph.scrollLeft = sl; graph.scrollTop = st; byId("sc-quests").scrollTop = qs; return; }
    scDetail();
    byId("sc-detail").scrollTop = 0;
    const el = SC.node && graph.querySelector(`[data-scene="${CSS.escape(SC.node)}"]`);
    if (el) el.scrollIntoView({ block: "nearest", inline: "nearest" }); else { graph.scrollLeft = 0; graph.scrollTop = 0; }
  }

  // the graph at its natural size times SC.zoom; 0 fits it in the pane
  function applyZoom(step) {
    const svg = ROOT.querySelector("#sc-graph .sc-svg"), graph = byId("sc-graph");
    if (!svg) return;
    const [, , w, h] = svg.getAttribute("viewBox").split(" ").map(Number);
    const fit = Math.min(1, (graph.clientWidth - 16) / w, (graph.clientHeight - 16) / h);
    if (step === 0) SC.zoom = fit;
    else if (step) SC.zoom = Math.min(2, Math.max(Math.min(fit, 0.25), SC.zoom * (step > 0 ? 1.25 : 0.8)));
    svg.setAttribute("width", w * SC.zoom);
    svg.setAttribute("height", h * SC.zoom);
  }

  function selectEdge(key) {
    SC.edge = SC.edge === key ? null : key;
    ROOT.querySelectorAll("#sc-graph .sc-edge").forEach((e) => e.classList.toggle("selected", e.dataset.edge === SC.edge));
    scDetail();
    byId("sc-detail").scrollTop = 0;
  }

  // on the map: the scenes that take place in this location
  function scenesHere(locId) {
    const ns = W.sc.nodesAt.get(locId) || [];
    if (!ns.length) return "";
    return `<div class="scenes-here"><span class="kv">${t(ns.length > 1 ? "Scenes:" : "Scene:")}</span> ${ns.map((n) =>
      `<button class="scene-chip${scSeen() && reached(n.id) ? " reached" : ""}" data-scene="${esc(n.id)}" title="${esc(nameOf(get(n.parent)))}">${scSeen() && reached(n.id) ? "✓ " : ""}${esc(nameOf(n))}</button>`).join("")}</div>`;
  }


  // ---------- loading ----------

  // the tree of places (the Places menu): each place, its places inside, folded but for the way to here
  function treeHtml(id) {
    const sub = kids(id).filter((c) => c.type === "location" && !c.template);
    const link = `<button class="link" data-go="${esc(id)}" data-tree="${esc(id)}">${esc(nameOf(get(id)))}</button>`;
    return sub.length ? `<li><details data-tree-of="${esc(id)}"><summary>${link}</summary><ul>${sub.map((c) => treeHtml(c.id)).join("")}</ul></details></li>` : `<li>${link}</li>`;
  }
  function markTree(locId) {
    const tree = byId("tree");
    if (!tree) return;
    const way = new Set([...ancestors(locId), get(locId)].map((o) => o.id));
    tree.querySelectorAll("details[data-tree-of]").forEach((d) => (d.open = way.has(d.dataset.treeOf)));
    tree.querySelectorAll("[data-tree]").forEach((b) => b.classList.toggle("here", b.dataset.tree === locId));
  }

  function loadWorld(world) {
    const w = indexWorld(world);
    if (!w.root) throw new Error(t("No root location (a location without a parent)."));
    W = w;
    loadPlay();
    byId("world-title").textContent = W.info.title || "OpenWorld Viewer";
    LAST.map = ""; LAST.scenario = `#${SC_PREFIX}`;
    const locs = [...W.byId.values()].filter((o) => o.type === "location" && !o.template);
    byId("tree").innerHTML = `<ul>${treeHtml(W.root.id)}</ul>`;
    byId("jump-list").innerHTML = locs
      .map((l) => `<option value="${esc(nameOf(l))}" data-id="${esc(l.id)}">${esc(ancestors(l.id).map(nameOf).join(" › "))}</option>`).join("");
    // the place to open, unless the address names one
    if (OPT.start && !location.hash) history.replaceState(null, "", `${location.pathname}${location.search}#${encodeURIComponent(OPT.start)}`);
    route();
  }

  // ---------- events ----------

  on(ROOT, "click", (ev) => {
    const pz = ev.target.closest("[data-pzoom]");
    if (pz) return zoomBy(Number(pz.dataset.pzoom) > 0 ? 1.25 : 0.8);
    if (ev.target.closest("[data-recentre]")) return recentre();
    const sh = ev.target.closest("[data-show]");
    if (sh && W) return showToPlayers(get(sh.dataset.show));
    if (ev.target.closest("[data-handout-close]")) return byId("handout").close();
    const pw = ev.target.closest("[data-pass]");
    if (pw) { ev.preventDefault(); byId("pass-warn").close(); const f = PENDING; PENDING = null; if (pw.dataset.pass === "go" && f) f(); return; }
    const ac = ev.target.closest("[data-action]");
    if (ac) { ac.closest("details")?.removeAttribute("open"); return OPT.actions?.[Number(ac.dataset.action)]?.onSelect?.(); }
    const rs = ev.target.closest("[data-reset]");
    if (rs) {
      const all = rs.dataset.reset === "all";
      rs.closest("details").open = false;
      if (!confirm(t(all ? "Clear visited places and every mark (found, seen, taken…)?" : "Clear visited places?"))) return;
      VISITED.clear();
      if (all) PLAY.flags = {};
      savePlay();
      redrawPlans();
      return route();
    }
    const md_ = ev.target.closest("[data-mode]");
    if (md_ && W) { location.hash = md_.dataset.mode === "scenario" ? LAST.scenario : LAST.map || "#"; return; }
    const sq = ev.target.closest("[data-quest]");
    if (sq && W) { ev.preventDefault(); location.hash = scHash(sq.dataset.quest, null); return; }
    const sn = ev.target.closest("[data-scene]");
    if (sn && W) { ev.preventDefault(); return goScene(sn.dataset.scene); }
    const zb = ev.target.closest("[data-zoom]");
    if (zb && W) return applyZoom(Number(zb.dataset.zoom));
    const se = ev.target.closest("[data-edge]");
    if (se && W) return selectEdge(se.dataset.edge);
    const mk = ev.target.closest(".mk[data-mark]");
    if (mk) return openItem(mk.dataset.mark, true);
    const it = ev.target.closest(".item-toggle");
    if (it) { const el = it.closest(".item"); return setItem(el, !el.classList.contains("open")); }
    const tb = ev.target.closest("[data-turn]");
    if (tb) return turn(Number(tb.dataset.turn));
    const gt = ev.target.closest("[data-go]");
    if (gt) {
      ev.preventDefault();
      gt.closest(".tree-menu")?.removeAttribute("open");
      if (gt.dataset.via) goThrough(gt.dataset.via, gt.dataset.go, gt.dataset.focus); else go(gt.dataset.go, gt.dataset.focus);
    }
  });
  on(window, "hashchange", route);
  on(ROOT, "click", (ev) => { if (NO_CLICK) { NO_CLICK = false; ev.stopPropagation(); ev.preventDefault(); } }, { capture: true });
  on(ROOT, "pointerdown", dragStart);
  on(window, "pointermove", dragMove);
  on(window, "pointerup", dragEnd);
  on(window, "pointercancel", dragEnd);
  on(ROOT, "pointermove", showTip);
  on(ROOT, "pointerleave", showTip);
  on(ROOT, "wheel", (ev) => {
    if (!ev.target.closest("#plan") || !SCENE.box) return;
    ev.preventDefault();
    const dy = ev.deltaY * (ev.deltaMode === 1 ? 33 : ev.deltaMode === 2 ? 400 : 1);
    zoomBy(Math.exp(-dy * (ev.ctrlKey ? 0.01 : 0.0015)), { x: ev.clientX, y: ev.clientY });
  }, { passive: false });
  // hovering a marker or an exit on the plan lights its item, and hovering an item lights its marker
  on(ROOT, "mouseover", (ev) => {
    const m = ev.target.closest("[data-mark]");
    if (m) return highlight(m.dataset.mark, true);
    highlight(ev.target.closest(".item[data-item]")?.dataset.item || null, false);
  });
  let resizeTimer = null;
  on(window, "resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { fitScene(); }, 80); });
  CLEANUP.push(() => clearTimeout(resizeTimer));
  on(ROOT, "change", (ev) => {
    if (ev.target.id === "game") {
      PLAY.game = ev.target.checked;
      savePlay();
      return route();
    }
    if (ev.target.id === "jump") {
      const opt = [...byId("jump-list").options].find((o) => o.value === ev.target.value);
      if (opt) { go(opt.dataset.id); ev.target.value = ""; ev.target.blur(); }
      return;
    }
    const file = ev.target.closest("[data-file]");
    if (file) {
      const f = file.files[0];
      file.value = "";
      if (f) OPT.onOpenFile?.(f);
      return;
    }
    const door = ev.target.closest("[data-door]");
    if (door) {
      // the DM opens or closes a door: the plans redraw it (Appendix A: <passage>:open)
      PLAY.flags[`${door.dataset.door}:open`] = door.checked;
      savePlay();
      redrawPlans();
      return;
    }
    const box = ev.target.closest("[data-flag]");
    if (!box) return;
    if (box.checked) PLAY.flags[box.dataset.flag] = true; else delete PLAY.flags[box.dataset.flag];
    // the same flag can show twice (an item's head and its card)
    ROOT.querySelectorAll(`[data-flag="${CSS.escape(box.dataset.flag)}"]`).forEach((b) => (b.checked = box.checked));
    savePlay();
    refreshFlags();
    // finding a hidden side, or the event that reveals it, changes how its passage is drawn
    if (/:(a|b):found$|:done$/.test(box.dataset.flag)) redrawPlans();
    if (ROOT.dataset.view === "scenario") renderScenario(SC.quest, SC.node, true);
  });
  on(document, "keydown", (ev) => {
    if (!W || ev.target.closest("input:not([type=checkbox]), textarea, select, [contenteditable]") || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    // only when the page is about the viewer: nothing outside it has the focus
    if (ev.target !== document.body && !ROOT.contains(ev.target)) return;
    if (ev.key === "Enter" && ev.target.closest("[data-scene]")) goScene(ev.target.closest("[data-scene]").dataset.scene);
    else if (ROOT.dataset.view === "scenario") return;
    else if (ev.key === "+" || ev.key === "=") zoomBy(1.25);
    else if (ev.key === "-" || ev.key === "_") zoomBy(0.8);
    else if (ev.key === "[") turn(1);
    else if (ev.key === "]") turn(-1);
  });
  if (OPT.onOpenFile) {
    on(ROOT, "dragover", (ev) => { ev.preventDefault(); ROOT.classList.add("dragging"); });
    on(ROOT, "dragleave", (ev) => { if (!ev.relatedTarget || !ROOT.contains(ev.relatedTarget)) ROOT.classList.remove("dragging"); });
    on(ROOT, "drop", (ev) => {
      ev.preventDefault();
      ROOT.classList.remove("dragging");
      const f = ev.dataTransfer.files[0];
      if (f) OPT.onOpenFile(f);
    });
  }

  loadWorld(world);

  const api = {
    /** the world's own block (title, system, version…) */
    get world() { return W.info; },
    /** a copy of the play state */
    getState: snapshot,
    /** replaces the play state (for instance after another device changed it); does not call onChange */
    setState(state) {
      PLAY = freshPlay(state);
      VISITED = new Set(PLAY.visited);
      byId("game").checked = !!PLAY.game;
      redrawPlans();
      route();
    },
    /** replaces the pins: [{ location, label, title }] */
    setPins(pins) {
      OPT.pins = Array.isArray(pins) ? pins : [];
      redrawPlans();
    },
    /** shows a location, and optionally one thing in it */
    go: (locId, focusId) => go(locId, focusId),
    /** removes the viewer and its listeners */
    destroy() {
      CLEANUP.splice(0).forEach((f) => f());
      ROOT.innerHTML = "";
      ROOT.classList.remove("owv", "dragging");
      delete ROOT.dataset.view;
      if (CURRENT === api) CURRENT = null;
    },
  };
  CURRENT = api;
  return api;

}
