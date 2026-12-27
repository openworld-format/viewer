// OpenWorld Viewer — an embeddable DM viewer for OpenWorld Format worlds (https://openworld.observer).
// Shows one location at a time: its contents in the centre, its exits around it by compass
// direction, its floor plan and a map of its level.
//
//   const viewer = OpenWorldViewer.mount(element, { world, state, onChange, … });
//
// The host page owns the world as prepared and the play (PLAY.md): a play file, the characters and the log of what the parties did. The
// viewer replays it into the game's copy of the world, shows that for one party, and applies everything the DM changes as an action
// (openworld-core/play), reported through onAction. The old play state (SPEC.md Appendix A, `state` and `onChange`) is still read, converted
// once, and still written. Without a host that keeps it, the play is kept in localStorage.
// One viewer per page: mounting again replaces the previous one.
import "openworld-core/shape";
import { readWorld } from "openworld-core";
import { gestures, groundPaths, groundPatterns, GROUNDS, TERRAIN_KINDS } from "openworld-map";
import { LOCALES } from "./locales.js";
import { project, middle, rolled, between, slack } from "./round.js";
import { STORAGE_KEY, PACE_UNITS, canMeasure, cleanTraveller, validPace, validSlow, lengthText, noRouteText, placesPassed, flatLine, pointsOf, lineSvg, uniqueLabels, HOURS_A_DAY,
  MAX_ROLLS, canRoll, cryptoRandom, cleanLeftover, clip, previewText, summaryText, travelWords, timeText, rollJourney, stopPlace, spotsAlong, shareOfStep, marksSvg } from "./travel.js";
import { fogImage, cloudTile, CLOUD_CELLS, rgbOf, keyOf } from "./fog.js";
import { LIGHT_STORAGE_KEY, LIGHT_UNITS, CARRIED, DEFAULT_LIGHT, canLight, cleanLight, lightHalf, lightWords, carriedLight, veilSvg } from "./light.js";
import * as PL from "openworld-core/play";
import { reasonText, startGame, stateOf, flagActions, encounterAction, describeAction, viewOf, defeated, hostTraits, hostInputs, rollsFor, rollsOf, clockOf, minutesUntil, atLargeOf, freshId, parsePlay } from "./play-bridge.js";

const DMShape = globalThis.DMShape;
const SHAREABLE = new Set(["npc", "mob", "loot", "document", "clue", "trap", "fixture", "service"]);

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
  lamp: '<path d="M12 3c2.2 3.2 5 5 5 9a5 5 0 0 1-10 0c0-2 1-3.3 2.2-4.5.2 1.8.9 2.6 1.8 3 .4-2.6.2-4.5 1-7.5z"/>',
  pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  route: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
  recentre: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 2v3"/><path d="M12 19v3"/><path d="M2 12h3"/><path d="M19 12h3"/>',
  "trapdoor-down": '<rect x="3" y="9" width="18" height="12" rx="1"/><path d="M6 9 8 3h8l2 6"/><path d="M12 12v6"/><path d="m9.5 15.5 2.5 2.5 2.5-2.5"/>',
  // sites (SPEC §7.4, from OWF 0.9)
  "site-village": '<path d="M3 21V11l5-4 5 4v10"/><path d="M13 21v-7l4-3 4 3v7"/><path d="M2 21h20"/><path d="M7 21v-4h2v4"/>',
  "site-town": '<path d="M3 21V9l4-3 4 3v12"/><path d="M11 21V5l5-3 5 3v16"/><path d="M2 21h20"/><path d="M15 10h2"/><path d="M15 14h2"/>',
  "site-city": '<path d="M3 21V10h5v11"/><path d="M8 21V4h7v17"/><path d="M15 21V8h6v13"/><path d="M2 21h20"/>',
  "site-castle": '<path d="M4 21V8h3v2h2V8h6v2h2V8h3v13"/><path d="M10 21v-5a2 2 0 0 1 4 0v5"/><path d="M2 21h20"/>',
  "site-tower": '<path d="M8 21V8h8v13"/><path d="M7 8V3h2v2h2V3h2v2h2V3h2v5"/><path d="M11 13h2"/><path d="M5 21h14"/>',
  "site-temple": '<path d="M3 9 12 3l9 6"/><path d="M5 9v10"/><path d="M9.5 9v10"/><path d="M14.5 9v10"/><path d="M19 9v10"/><path d="M3 21h18"/>',
  "site-ruin": '<path d="M4 21V9h3v3h2V6h3v15"/><path d="M15 21v-6h3v-2h2v8"/><path d="M2 21h20"/>',
  "site-cave": '<path d="M2 20 8 7l3 4 3-6 8 15z"/><path d="M9 20a3 3 0 0 1 6 0"/>',
  "site-mine": '<path d="M4 21 15 10"/><path d="M9 4c5-1 10 1 12 6-4-3-8-4-12-6z"/>',
  "site-camp": '<path d="M3 20 12 5l9 15z"/><path d="M9 20l3-5 3 5"/>',
  "site-farm": '<path d="M4 21V10l8-6 8 6v11"/><path d="M9 21v-6h6v6"/><path d="m9 15 6 6"/><path d="m15 15-6 6"/>',
  "site-port": '<circle cx="12" cy="5" r="2"/><path d="M12 7v14"/><path d="M5 13a7 7 0 0 0 14 0"/><path d="M8 11h8"/>',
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
  "encounter-table": "Random encounters", service: "Services", document: "Document",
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
const ATTITUDES = { allied: "allied", friendly: "friendly", neutral: "neutral", wary: "wary", hostile: "hostile" };
// passages that are in the floor or ceiling when they go up or down (§8.7, from 0.6)
const FLOOR_NATURES = new Set(["stairs", "ladder", "trapdoor", "dumbwaiter", "lift", "shaft"]);
// kinds of ground, each with its colour (SPEC §7.6, from OWF 0.10)
// the built-in kinds drawn as terrain over their location's ground (§8.8)
const HEX_COLOR = /^#[0-9a-f]{6}$/i;
// how a kind of ground moves (§7.6), as the side panel says it
// how a kind of ground is called: the world's name for it, else the built-in kind's, translated
const KIND_LABEL = { grassland: "Grassland", farmland: "Farmland", heath: "Heath", scrub: "Scrub", forest: "Forest", hills: "Hills", mountains: "Mountains",
  marsh: "Marsh", desert: "Desert", snow: "Snow", water: "Water", paved: "Paved", difficult: "Difficult ground", "shallow-water": "Shallow water", "deep-water": "Deep water", impassable: "Impassable" };
const MOVES_LABEL = { open: "open ground", difficult: "difficult ground", wade: "wading", swim: "swimming", impassable: "impassable" };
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
// why core refused: by its error code, in the viewer's language
const why = (e) => reasonText(e, t);

// escapes text for HTML
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// ---------- the viewer's markup ----------

function template(opts) {
  const home = opts.home && opts.home.href
    ? `<a class="home-link" href="${esc(opts.home.href)}" title="${esc(opts.home.title || "")}">${esc(opts.home.label || t("Home"))}</a>` : "";
  const actions = (opts.actions || []).map((a, i) => `<button class="btn" data-action="${i}">${esc(a.label)}</button>`).join("");
  return `<header class="topbar">
    <h1>${home}<span id="world-title">OpenWorld Viewer</span></h1>
    ${opts.browse === false ? "" : `<input id="jump" list="jump-list" placeholder="${t("Go to a place…")}" autocomplete="off">
    <datalist id="jump-list"></datalist>`}
    ${opts.gameToggle === false ? `<input id="game" type="checkbox" hidden>` : `<label class="toggle" title="${t("In game mode, every place you go to is marked as visited")}">
      <input id="game" type="checkbox"> ${t("Game mode")}
    </label>`}
    ${opts.onOpenFile ? `<label class="btn">${t("Open a file")}<input data-file type="file" accept=".owf,.json,application/json" hidden></label>` : ""}
    ${opts.browse === false ? "" : `<details class="menu tree-menu">
      <summary class="btn" title="${t("Every place, and the places inside it")}">${t("Places")}</summary>
      <div class="menu-list tree-list"><nav id="tree" aria-label="${t("Places")}"></nav></div>
    </details>`}
    ${opts.player ? "" : `<button class="btn undo-btn" type="button" data-undo hidden></button>`}
    ${opts.player ? "" : `<button class="btn party-open" type="button" data-party-open title="${t("Characters, parties, the clock, and who is where")}">${t("Party")}<span class="party-count" hidden></span></button>`}
    ${opts.player && !actions ? "" : `<details class="menu">
      <summary class="btn">${t("Menu")}</summary>
      <div class="menu-list">
        ${opts.player ? actions : `<button class="btn" data-reset="all">${t("Reset the whole game")}</button>
        ${actions ? `<hr>${actions}` : ""}`}
      </div>
    </details>`}
  </header>

  <div id="play-msg" class="play-msg" role="alert" hidden><span></span><button type="button" class="travel-x" data-msg-close aria-label="${t("Close")}">×</button></div>

  <div class="crumbbar">
    <nav id="breadcrumb" class="breadcrumb"></nav>
    <p id="share-note" class="share-note" hidden>${t("Sharing is on, so game mode is on: the party goes where you go.")}</p>
    <button id="to-party" class="to-party" type="button" data-to-party hidden>${icon("pin")}<span>${t("Back to the party")}</span></button>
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
    <nav id="levels" class="levels" aria-label="${t("Levels")}" hidden></nav>
    <aside id="detail" class="detail" aria-live="polite" aria-label="${t("Card")}"></aside>
    <button id="light-btn" class="light-btn" type="button" hidden aria-expanded="false" aria-controls="light" title="${t("Light: shading, time of day, what the party carries")}">${icon("lamp")}<span>${t("Light")}</span></button>
    <section id="light" class="light" aria-label="${t("Light")}" hidden>
      <div class="travel-head"><h2>${t("Light")}</h2><button class="travel-x" type="button" data-light-close aria-label="${t("Close")}" title="${t("Close ( Esc )")}">×</button></div>
      <label class="travel-check"${opts.player ? " hidden" : ""}><input id="light-shade" type="checkbox"> ${t("Shade the plan by how lit it is")}</label>
      <div class="travel-field light-clock"${opts.player ? " hidden" : ""}><span>${t("Time of day")}</span><b id="light-clock"></b></div>
      <div class="travel-row light-wait"${opts.player ? " hidden" : ""}><button class="btn" type="button" data-wait="60">${t("Wait 1 hour")}</button><button class="btn" type="button" data-wait="480">${t("Rest 8 hours")}</button><button class="btn" type="button" data-wait="dawn">${t("Until dawn")}</button><button class="btn" type="button" data-wait="dusk">${t("Until dusk")}</button></div>
      <fieldset class="travel-who"><legend>${t(opts.player ? "You carry" : "The party carries")}</legend>
        <select id="light-carry" aria-label="${t("The party carries")}">${Object.keys(CARRIED).map((k) => `<option value="${k}">${t({ none: "nothing", candle: "a candle", torch: "a torch", lamp: "a lamp", lantern: "a lantern", own: "own distances" }[k])}</option>`).join("")}</select>
        <div class="travel-row" id="light-own" hidden><label for="light-bright">${t("Bright to")}</label><input id="light-bright" type="number" min="0" step="any" inputmode="decimal"></div>
        <div class="travel-row" id="light-own2" hidden><label for="light-dim">${t("Dim to")}</label><input id="light-dim" type="number" min="0" step="any" inputmode="decimal">
          <select id="light-unit" aria-label="${t("Unit of the distances")}">${LIGHT_UNITS.map((u) => `<option value="${u}">${u}</option>`).join("")}</select></div>
      </fieldset>
      <fieldset class="travel-who"><legend>${t("Darkvision")}</legend>
        <div class="travel-row"><label for="light-vision">${t("Sees to (0: none)")}</label><input id="light-vision" type="number" min="0" step="any" inputmode="decimal">
          <select id="light-vunit" aria-label="${t("Unit of the distances")}">${LIGHT_UNITS.map((u) => `<option value="${u}">${u}</option>`).join("")}</select></div>
      </fieldset>
      <p id="light-trunc" class="travel-note" hidden>${t("This plan has too many lights to spread them all: some are left out.")}</p>
    </section>
    <button id="travel-btn" class="travel-btn" type="button" hidden aria-expanded="false" aria-controls="travel" title="${t("Travel to a place and see how far and how long it is")}">${icon("route")}<span>${t("Travel to…")}</span></button>
    <section id="travel" class="travel" aria-label="${t("Travel to…")}" hidden>
      <div class="travel-head"><h2>${t("Travel to…")}</h2><button class="travel-x" type="button" data-travel-close aria-label="${t("Close")}" title="${t("Close ( Esc )")}">×</button></div>
      <label class="travel-field" id="travel-map-row" hidden><span>${t("On the map of:")}</span><select id="travel-map"></select></label>
      <label class="travel-field"><span>${t("Destination")}</span>
        <input id="travel-to" list="travel-list" placeholder="${t("Find a place…")}" autocomplete="off"></label>
      <datalist id="travel-list"></datalist>
      <fieldset class="travel-who"><legend>${t("The traveller")}</legend>
        <div class="travel-row"><label for="travel-pace">${t("Pace per day")}</label>
          <input id="travel-pace" type="number" min="0" step="any" inputmode="decimal">
          <select id="travel-unit" aria-label="${t("Unit of the pace")}">${PACE_UNITS.map((u) => `<option value="${u}">${u}</option>`).join("")}</select></div>
        <div class="travel-row"><label for="travel-slow">${t("Slow ground: ×")}</label>
          <input id="travel-slow" type="number" min="1" step="any" inputmode="decimal"></div>
        <label class="travel-check"><input id="travel-swim" type="checkbox"> ${t("Can cross deep water")}</label>
        <p class="travel-note">${t("A day of travel is {0} hours.", HOURS_A_DAY)}</p>
      </fieldset>
      <div id="travel-result" class="travel-result" role="status" aria-live="polite"></div>
      <div id="travel-journey" class="travel-journey" hidden></div>
      <div class="travel-actions"><button id="travel-go" class="btn primary" type="button" data-travel-go disabled>${t("Go there")}</button> <button class="btn" type="button" data-travel-close>${t("Close")}</button></div>
    </section>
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
          <li><span class="here-demo"></span> ${t("where you are")}</li>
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

  <dialog id="handout" class="handout-dialog" aria-label="${t("Document for the players")}">
    <div class="handout-body"></div>
    <form method="dialog"><button class="btn" data-handout-close>${t("Close")}</button></form>
  </dialog>

  <dialog id="party-dlg" class="handout-dialog party-dialog" aria-label="${t("Party")}">
    <div class="party-body"></div>
    <form method="dialog"><button class="btn" data-party-close>${t("Close")}</button></form>
  </dialog>

  <dialog id="way-pick" class="handout-dialog pass-dialog" aria-label="${t("Which way?")}">
    <div class="pass-body"></div>
    <form method="dialog"><button class="btn" value="cancel">${t("Cancel")}</button></form>
  </dialog>

  <dialog id="pass-warn" class="handout-dialog pass-dialog" aria-label="${t("Before going through")}">
    <div class="pass-body"></div>
    <form method="dialog"><button class="btn" data-pass="cancel">${t("Cancel")}</button> <button class="btn primary" data-pass="go">${t("Open and go through")}</button></form>
  </dialog>

  <!-- the hatching of difficult terrain and the cross-hatching of impassable ground, shared by every plan in the viewer -->
  <svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    ${groundPatterns(3)}
  </defs></svg>`;
}

// ---------- mount ----------

let CURRENT = null; // the viewer on the page
const MOUNTED = new WeakMap(); // element -> the viewer in it

/**
 * Shows a world in `element`.
 * @param {Element|string} element  the element to draw into (or a CSS selector); give it a height
 * @param {object} options
 *   world        the world as prepared: an .owf exchange object (SPEC.md §14.1), or its JSON text (required)
 *   play         the play file to show (PLAY.md §3): an object, or its JSON text. It must be for `world`
 *   party        the id of the party the view follows (default: the first)
 *   worldSha256  the SHA-256 (64 hex digits) of the bytes of the world's .owf file, or `worldBytes` (those bytes): the play's hash is checked against it
 *   pins         [{ location, label, title, marker? }]: places the page marks (the party…). With `marker: true` a pin is a plain icon
 *                (the label) centred on the place, not interactive; its title is read aloud, not shown
 *   onSelect     ({ id, type }) => {}: the DM clicked an object on a card or its marker on the plan (the world's own id and OWF type; every
 *                type that has a card item or a marker). Not with `player: true`. The click does what it did; the page is only told
 *   onAction     (action, play) => {}: called after every action the DM's changes made, with the action and the whole updated play file to keep.
 *                With `action` null: the viewer made or converted the play (no `play` was given) and the host should keep it. When given
 *                (or `onChange`), the host keeps the play and the viewer stores nothing
 *   partyTraits  (party, characters) => { pace?, darkvision? }: what the party travels and sees with, when it is not the pace of its slowest
 *                character and the darkvision of its best
 *   carried      (party) => [{ source?, bright?, dim?, unit? }]: the lights the party carries (default: what the Light panel says)
 *   state        an old play state to start from (SPEC.md Appendix A: { visited, flags, game, rot… }): converted once into a play
 *   onChange     (state) => {}: called with a copy of the old play state (with the play in `state.play`) after every change. When given,
 *                the host keeps the state and the viewer stores nothing.
 *   storageKey   without onAction and onChange, the localStorage key the state (with the play in it) is kept under
 *                (default "openworld-viewer:play:<world title>"); false: keep nothing
 *   start        the location to open when the address has no place in it
 *   home         { href, label, title }: a link before the world's title, back to the host's page
 *   actions      [{ label, onSelect }]: more entries at the end of the Menu
 *   onOpenFile   (file) => {}: shows an "Open a file" button and accepts dropped files
 *   player       true: a player's screen (see the README)
 *   browse       false (only with player: true): the players' view stays on `here`; they look around it but cannot go to another place
 *                (default true). `update({ world, visited, night, here })` (or `update({ play, party })`) still moves it when the party moves
 *   setTitle     false: leave document.title alone (default: the place or scene shown)
 *   random       () => number in [0, 1): the dice for the random encounters of a journey ("Set out"). Default: the
 *                browser's crypto.getRandomValues. Give your own to roll the same dice every time (tests)
 * @returns {{ getState, setState, getPlay, setPlay, apply, party, parties, go, destroy, world }}
 */
export function mount(element, options = {}) {
  const ROOT = typeof element === "string" ? document.querySelector(element) : element;
  if (!ROOT) throw new Error("OpenWorldViewer.mount: no element to draw into.");
  // a player's own screen (OPT.player): it reads what core's playerView gives, changes nothing, and stands beside any other viewer
  const PLAYER = options.player === true;
  // a player's screen that stays on the party's place: nothing the players do takes the view elsewhere (only `update` does)
  const STAY = PLAYER && options.browse === false;
  if (CURRENT && !PLAYER) CURRENT.destroy();
  const OPT = { ...options };
  if (PLAYER) { OPT.gameToggle = false; OPT.onOpenFile = null; OPT.onChange = null; OPT.storageKey = false; }
  setLocale(OPT.locale);
  let world = typeof OPT.world === "string" ? JSON.parse(OPT.world) : OPT.world;
  if (!world || !Array.isArray(world.objects)) throw new Error(t("This file is not a valid OpenWorld Format file."));

  MOUNTED.get(ROOT)?.destroy(); // the same element mounted again: the viewer in it goes first (a player's screen is not the page's one viewer)
  ROOT.classList.add("owv", "owm");
  ROOT.classList.toggle("player", PLAYER);
  ROOT.classList.toggle("stay", STAY);
  ROOT.lang = t("en");
  // the headings the stylesheet writes itself
  for (const [k, v] of [["read", "Read aloud"], ["notes", "DM notes"], ["then", "Then appears"]]) ROOT.style.setProperty(`--owv-t-${k}`, JSON.stringify(t(v)));
  ROOT.innerHTML = template({ ...OPT, player: PLAYER, browse: !STAY });
  ROOT.querySelectorAll("[data-icon]").forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
  const byId = (id) => ROOT.querySelector(`#${id}`);
  const setTitle = (t) => { if (OPT.setTitle !== false && !STAY) document.title = t; };
  const CLEANUP = [];
  const on = (target, type, fn, opts) => { target.addEventListener(type, fn, opts); CLEANUP.push(() => target.removeEventListener(type, fn, opts)); };

  // ---------- world index ----------

  let W = null; // { info, byId, children, passages, clueTargets, keys, root }
  let CORE = null; // the world as openworld-core reads it: unbounded places and their neighbours (OWF 0.10)
  const SHAPES = new Map(); // location id -> parsed shape
  // a site with an origin and no shape stands on one cell of its parent's grid (SPEC §7.4, OWF 0.9)
  const isSiteMark = (o) => !!o && o.type === "location" && !o.shape && !!o.site && !!o.origin;
  let BYID = null; // the index being read, for shapes asked while it is built
  // a group's places are parts of it, placed on its parent's map (SPEC §7.7, OWF 0.12)
  const isGroupRaw = (o) => !!o && o.type === "location" && o.group === true;
  // the place whose grid a placed location's origin is on: its parent, or through groups the nearest
  // ancestor that is not a group
  function mapIdOf(o) {
    const all = BYID || W?.byId;
    let p = all?.get(o?.parent);
    for (let n = 0; isGroupRaw(p) && n < 50; n++) p = all.get(p.parent);
    return p?.id ?? null;
  }
  function gridHex(pid) {
    const all = BYID || W?.byId;
    const P = all?.get(pid);
    if (P?.shape) return DMShape.parse(P.shape).hex;
    for (const o of all?.values() || []) if (o.origin && (o.shape || o.footprint) && mapIdOf(o) === pid) return DMShape.parse(o.shape ?? o.footprint).hex;
    return false;
  }
  // a site covers its footprint (OWF 0.12), else one cell
  const shapeOf = (o) => {
    if (!o?.shape && !isSiteMark(o)) return null;
    if (CORE?.surfaceOf(o.origin ? mapIdOf(o) : o.id)) return CORE.shapeOf(o.id);
    if (!SHAPES.has(o.id)) SHAPES.set(o.id, DMShape.parse(o.shape ?? o.footprint ?? DMShape.siteText(gridHex(mapIdOf(o)), o.origin.y)));
    return SHAPES.get(o.id);
  };
  // settles a corner door by the other end's cell, when both rooms are placed on one grid; a passage
  // into a site on one cell beside the room, by the edge they share
  function acrossOf(byId, p, end) {
    const here = byId.get(p[end]), there = byId.get(p[end === "a" ? "b" : "a"]);
    const map = here?.origin ? mapIdOf(here) : null;
    if (here?.origin && there && !(there.origin && mapIdOf(there) === map))
      for (let o = there, n = 0; o && n < 50; o = byId.get(o.parent), n++) if (o.origin && mapIdOf(o) === map && isSiteMark(o)) return DMShape.acrossFn(shapeOf(here), here.origin, shapeOf(o), o.origin, ".");
    if (!here?.origin || !there?.origin || !there.shape || mapIdOf(there) !== map || (here.level ?? null) !== (there.level ?? null)) return null;
    return DMShape.acrossFn(shapeOf(here), here.origin, shapeOf(there), there.origin, DMShape.glyphsFor(there.legend, p.id));
  }

  function indexWorld(world) {
    SHAPES.clear();
    const byId = new Map();
    BYID = byId;
    // the scenario is not part of a world since OWF 0.7 (SPEC §12): an older world's quests and
    // nodes, and what sits in them, are left out
    const all = new Map(world.objects.map((o) => [o.id, o]));
    const story = (o) => { for (const seen = new Set(); o && !seen.has(o.id); seen.add(o.id), o = all.get(o.parent)) if (o.type === "quest" || o.type === "node") return true; return false; };
    for (const o of world.objects) if (!story(o)) byId.set(o.id, o);
    // resolve template instances: template fields, then the instance's own fields
    for (const o of world.objects) {
      if (byId.has(o.id) && o.from && byId.has(o.from)) {
        const { template, id, ...base } = byId.get(o.from);
        byId.set(o.id, { ...base, ...o });
      }
    }
    const info = world.world || {};
    const inheritFrom = (id, key) => { const seen = new Set(); for (let o = byId.get(id); o && !seen.has(o.id); seen.add(o.id), o = o.parent ? byId.get(o.parent) : null) if (o[key]) return o[key]; return info[key]; };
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
          const d = CORE?.surfaceOf(loc.origin ? mapIdOf(loc) : loc.id) ? CORE.derive(p, end) : DMShape.derive(DMShape.parse(loc.shape), loc.legend, p.id, inheritFrom(loc.id, "orientation")?.up, acrossOf(byId, p, end));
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
    return { info, version: String(world.version || "0.1"), byId, children, passages, clueTargets, keys, root, inherit: inheritFrom };
  }

  // a loot with no parent is gone (sold, lost, used up: SPEC §5.3, only in a game's copy): drawn and listed nowhere
  const get = (id) => { const o = W.byId.get(id); return o?.type === "loot" && !o.parent && !o.template ? undefined : o; };
  // a place the party does not know is a stand-in with no name (`unknown: true`): never listed, searched or walked into
  const isUnknown = (id) => !!PLAYER && get(id)?.unknown === true;
  const kids = PLAYER ? (id) => (W.children.get(id) || []).filter((c) => c.unknown !== true) : (id) => W.children.get(id) || [];
  const COINS = { pp: "pp", gp: "gp", ep: "ep", sp: "sp", cp: "cp" };

  // display name; unnamed objects get a readable stand-in instead of their id
  function nameOf(o) {
    if (!o) return "?";
    if (PLAYER && o.unknown === true) return t("Unexplored");
    if (o.name) return o.name;
    if (o.type === "passage") {
      const a = get(o.a), b = get(o.b), end = (x, id) => (PLAYER && x?.unknown === true ? t("Unexplored") : x?.name || id);
      return `${NATURES[o.nature] || o.nature || "passage"} ${end(a, o.a)} ↔ ${end(b, o.b)}`;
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
    if (o.type === "location") { const g = namedGroup(o); if (g) return g.name; }
    return TYPE_LABELS[o.type] || o.id;
  }
  // groups and their parts (SPEC §7.7, OWF 0.12)
  const isGroup = (o) => isGroupRaw(o) && versionAtLeast("0.12");
  const groupOf = (o) => { const p = o?.parent ? get(o.parent) : null; return isGroup(p) ? p : null; };
  const groupsOf = (o) => { const out = []; for (let g = groupOf(o); g && out.length < 50; g = groupOf(g)) out.push(g); return out; };
  const namedGroup = (o) => groupsOf(o).find((g) => g.name) || null;
  /** a part with no name of its own: it goes by its group's name */
  const isPart = (o) => !!o && o.type === "location" && !o.name && !!namedGroup(o);
  // the centres of a placed location's cells, on its map
  function cellsOnMap(o) {
    const sh = shapeOf(o), out = [];
    if (!sh || !o.origin) return out;
    for (let y = 0; y < sh.h; y++) for (let x = 0; x < sh.rows[y].length; x++) if (sh.inside(x, y)) { const [cx, cy] = sh.centre(x, y); out.push([cx + o.origin.x, cy + o.origin.y * sh.rowH]); }
    return out;
  }
  // where a part lies in its group (§13.9): a compass direction from the group's middle, and when
  // another part of it lies the same way, the named place beside it ("north-west, by Fernside")
  const WHERE = new Map();
  function compassIn(o) {
    const g = namedGroup(o), all = g ? placedKids(g.id).flatMap(cellsOnMap) : [], mine = cellsOnMap(o);
    if (!all.length || !mine.length) return "";
    const m = (pts) => [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
    const [[ax, ay], [bx, by]] = [m(all), m(mine)], dx = bx - ax, dy = by - ay;
    if (Math.hypot(dx, dy) < 1) return t("middle");
    const deg = (Math.atan2(dx, -dy) * 180) / Math.PI + 90 * orientQ(o.id);
    return t(DIRS[COMPASS[mod(Math.round(deg / 45), 8)]].label);
  }
  function whereIn(o) {
    if (WHERE.has(o.id)) return WHERE.get(o.id);
    const g = namedGroup(o);
    if (!g) return "";
    // every part of the group at once, so that no two get the same words
    const parts = placedKids(g.id).filter((p) => isPart(p) && namedGroup(p) === g);
    const compass = new Map(parts.map((p) => [p.id, compassIn(p)]));
    const taken = new Set();
    for (const p of parts) {
      const c = compass.get(p.id);
      if (!parts.some((q) => q !== p && compass.get(q.id) === c)) { WHERE.set(p.id, c); taken.add(c); continue; }
      // the places beside it, outside the group or of note in it, the longest shared edge first
      const by = [...new Set((CORE?.neighbours(p.id) || []).map((n) => ({ n, q: get(n.id) }))
        .filter(({ q }) => q && !(isPart(q) && namedGroup(q) === g)).sort((x, y) => y.n.edges.length - x.n.edges.length).map(({ q }) => nameOf(q)))];
      let label = by.map((name) => t("{0}, by {1}", c, name)).find((l) => !taken.has(l));
      for (let i = 2; !label; i++) if (!taken.has(`${c} (${i})`)) label = `${c} (${i})`;
      WHERE.set(p.id, label);
      taken.add(label);
    }
    return WHERE.get(o.id) ?? compassIn(o);
  }
  /** a name that tells a part apart from the other parts of its group: "The Greywood · north-east" */
  const partLabel = (o) => (isPart(o) ? `${nameOf(o)} · ${whereIn(o)}` : nameOf(o));

  function ancestors(id) {
    // a world whose parents run in a loop (a.parent = b, b.parent = a) is read as far as the loop: never walked for ever
    const out = [], seen = new Set([id]);
    let o = get(id);
    while (o && o.parent && !seen.has(o.parent)) { seen.add(o.parent); o = get(o.parent); if (o) out.unshift(o); }
    return out;
  }
  function isWithin(id, ancestorId) {
    const seen = new Set();
    let o = get(id);
    while (o && !seen.has(o.id)) { if (o.id === ancestorId) return true; seen.add(o.id); o = o.parent ? get(o.parent) : null; }
    return false;
  }
  // the location an object sits in (passages: their a end)
  function locationOf(id) {
    const seen = new Set();
    let o = get(id);
    while (o && !seen.has(o.id)) {
      if (o.type === "location") return o.id;
      if (o.type === "passage") return o.a;
      seen.add(o.id);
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
        const m = inner[0].match(/^\[!(\w+)\]/);
        if (m) { cls = m[1].toLowerCase(); inner[0] = inner[0].slice(m[0].length).trimStart(); }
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
    if (PLAYER) return ""; // the DM's words: hidden, DCs, DM only
    if (visibility === "hidden") out.push(`<span class="chip hidden">${t("hidden")}${discovery ? ` · ${check(discovery)}` : ""}</span>`);
    else if (discovery) out.push(`<span class="chip">${check(discovery)}</span>`);
    if (visibility === "dm-only") out.push(`<span class="chip dm">${t("DM only")}</span>`);
    if (o.presence) out.push(`<span class="chip presence">${esc(o.presence)}</span>`);
    return out.join("");
  }

  // a shell you can only be inside one of: access: passages, with locations inside
  const isHub = (o) => o?.access === "passages" && kids(o.id).some((c) => c.type === "location");
  const goLink = (id, label) => (STAY ? `<span class="link">${esc(label ?? partLabel(get(id)))}</span>` : `<button class="link" data-go="${esc(id)}">${esc(label ?? partLabel(get(id)))}</button>`);
  // a screen that stays on the party's place: the buttons that would go to another place become plain text (those on the plan stay
  // buttons, they show their hover box, and a click on them goes nowhere)
  function plainLinks(el) {
    if (!STAY || !el) return;
    el.querySelectorAll("button[data-go]").forEach((b) => {
      if (b.dataset.focus && b.dataset.go === HERE) return; // a thing in the place shown: its card opens
      const s = document.createElement("span");
      s.className = b.className;
      s.innerHTML = b.innerHTML;
      b.replaceWith(s);
    });
  }

  // ---------- play ----------
  // The game is core's (openworld-core/play): the game's copy of the world, the characters and the parties, rebuilt from the play file (the log)
  // and moved on one action at a time (`act`). The viewer's own reading of Appendix A's keys (`PLAY`: visited, flags, party, night, leftover)
  // is a view of the game for the party it follows, made again after every action; `game` and `rot` (game mode, the DM's turn of the view)
  // are the viewer's own. The host keeps the play (onAction), or the old state (onChange, with the play in `state.play`), or else the browser does.

  const freshPlay = (s) => {
    const p = { game: false, visited: [], flags: {}, rot: 0, ...(s ? JSON.parse(JSON.stringify(s)) : {}) };
    delete p.play;
    if (!Array.isArray(p.visited)) p.visited = [];
    if (!p.flags || typeof p.flags !== "object") p.flags = {};
    // what is left of the progress to the next random encounter of a journey (SPEC §13.11): 0 ≤ leftover < 1, kept when above 0
    p.leftover = cleanLeftover(p.leftover);
    if (!p.leftover) delete p.leftover;
    if (p.night !== true) delete p.night; // it is day, unless the game says it is night
    return p;
  };
  let PLAY = freshPlay();
  let VISITED = new Set();
  let HERE = null, CAME_FROM = null; // where the DM is looking, and where it was before
  let GAME = null, LOG = null; // the game, and the play file it comes from (a new object after every action)
  let PID = null; // the party the view follows
  let LOCKED = null; // why nothing can be written: the log stops at an action that does not apply, or is for another world
  const hostKeeps = () => !!(OPT.onChange || OPT.onAction);
  const storageKey = () => (PLAYER || hostKeeps() || OPT.storageKey === false ? null : OPT.storageKey || `openworld-viewer:play:${W.info.title || "world"}`);
  const party = (id = PID) => (GAME ? GAME.parties.find((p) => p.id === id) ?? null : null);
  // what the host says the party travels and sees with (`partyTraits`); nothing is read from the characters
  const traits = () => hostTraits(OPT, party(), GAME?.characters);
  // the host's inputs for core's `view` (darkvision, lights carried, canSee): the host's own, then what the Light panel says for the party followed
  const hostFor = (game) => hostInputs(game, OPT, { party: PID, carried: carriedList, darkvision: () => !!visionNow() });
  // the game as the viewer reads it: the world index, then the old keys for the party followed
  function readGame() {
    const s = stateOf(GAME, party());
    PLAY = { ...PLAY, visited: s.visited, flags: s.flags, night: s.night, leftover: s.leftover };
    if (s.party) PLAY.party = s.party; else delete PLAY.party;
    if (!PLAY.night) delete PLAY.night;
    if (!PLAY.leftover) delete PLAY.leftover;
    VISITED = new Set(PLAY.visited);
    SEE = null;
  }
  // the game and the party to follow, from what the host gave: a play, a state that holds one, an old state (converted), or nothing
  function beginGame(base, saved, { play, party: wanted } = {}) {
    const g = startGame(base, { play, state: saved, sha256: OPT.worldSha256, bytes: OPT.worldBytes, here: OPT.start });
    GAME = g.game; LOG = g.play; LOCKED = null;
    if (g.error) LOCKED = g.error.index === null || g.error.index === undefined ? t("This play is not for this world: {0}", why(g.error)) : t("The play stops at action {0}: {1}", g.error.index + 1, why(g.error));
    PID = party(wanted)?.id ?? GAME.parties[0]?.id ?? null;
    return g;
  }
  function loadPlay() {
    let saved = OPT.state;
    if (!saved && storageKey()) { try { saved = JSON.parse(localStorage.getItem(storageKey()) || "null"); } catch { /* private mode etc. */ } }
    PLAY = freshPlay(saved);
    byId("game").checked = !!PLAY.game;
    const g = beginGame(world, saved, { play: OPT.play, party: OPT.party });
    indexGame();
    readGame();
    if (g.error) say(LOCKED, true);
    // an old state, or none, was turned into a play: the host keeps it from now on
    if (g.converted) setTimeout(() => { if (LOG === g.play) report(null); }, 0);
    return g;
  }
  const snapshot = () => { PLAY.visited = [...VISITED]; const s = JSON.parse(JSON.stringify(PLAY)); if (LOG && !PLAYER) s.play = JSON.parse(JSON.stringify(LOG)); return s; };
  function savePlay() {
    if (PLAYER) return; // a player's screen writes nothing: not to the host, not to the browser
    SEE = null;
    const state = snapshot();
    if (OPT.onChange) { try { OPT.onChange(state); } catch (err) { console.error(err); } }
    else if (storageKey()) try { localStorage.setItem(storageKey(), JSON.stringify(state)); } catch { /* not saved, still works */ }
    notifyPlay(state);
  }
  // onAction(action, play): after an action applied (action null: the viewer made the play, or began it afresh)
  function report(action) {
    if (PLAYER) return;
    savePlay();
    if (OPT.onAction) { try { OPT.onAction(action ? JSON.parse(JSON.stringify(action)) : null, LOG); } catch (err) { console.error(err); } }
  }
  // onPlay({ state, here, play, party }): after mounting and after every change of the state or of the party's place; it does not take the storage away from the viewer
  function notifyPlay(state = snapshot()) {
    if (!OPT.onPlay || PLAYER) return;
    try { OPT.onPlay({ state, here: partyId(), play: LOG, party: PID }); } catch (err) { console.error(err); }
  }
  const partyOf = () => (PLAYER ? PARTY : partyId());
  // the party's place in the state of play, when it is a place of this world
  const partyId = () => (PLAY.party && get(PLAY.party)?.type === "location" ? PLAY.party : null);

  // A message for the DM: an action that did not apply, a play that cannot be used
  let SAY_TIMER = null;
  function say(text, stay) {
    const box = byId("play-msg");
    if (!box) return;
    clearTimeout(SAY_TIMER);
    box.firstElementChild.textContent = text || "";
    box.hidden = !text;
    if (text && !stay) SAY_TIMER = setTimeout(() => { box.hidden = true; }, 9000);
  }
  CLEANUP.push(() => clearTimeout(SAY_TIMER));
  const NO_PARTY_ACTIONS = new Set(["add-character", "remove-character"]);
  // One action, for the party followed unless it names one: applied by core, kept in the log, reported to the host. Where it does not apply
  // nothing changes and the DM is told why. `draw: false` leaves the page as it is (a move that is part of drawing it). Gives core's result, or null.
  function act(action, { draw = true } = {}) {
    if (PLAYER) return null;
    if (LOCKED) { say(LOCKED, true); if (draw) redrawGame(); return null; }
    const full = NO_PARTY_ACTIONS.has(action.do) || action.party ? action : { ...action, party: PID };
    if (!NO_PARTY_ACTIONS.has(action.do) && !full.party) { say(t("There is no party yet: form one in the Party window.")); return null; }
    const r = PL.apply(GAME, full);
    if (r.error) { say(t("Not done: {0}", why(r.error))); if (draw) redrawGame(); return null; }
    say("");
    GAME = r.game;
    LOG = { ...LOG, log: [...LOG.log, full] };
    if (PID === null || (full.do === "form" && !party())) PID = party(full.party)?.id ?? PID;
    if (!party()) PID = GAME.parties[0]?.id ?? null; // the party followed ended: another, or none
    indexGame();
    readGame();
    report(full);
    if (draw) redrawGame();
    return r;
  }
  // after an action: the page again from the game, keeping what the DM has open (cards, scroll, the focus)
  function redrawGame() {
    if (!HERE || !W) return;
    const focus = document.activeElement?.closest?.("[data-flag], [data-door]");
    const key = focus ? (focus.dataset.flag ? `[data-flag="${CSS.escape(focus.dataset.flag)}"]` : `[data-door="${CSS.escape(focus.dataset.door)}"]`) : null;
    const open = [...ROOT.querySelectorAll(".item.open[data-item]")].map((el) => el.dataset.item);
    const scrolls = ["side", "detail"].map((id) => byId(id).scrollTop);
    if (GLIDE) { const G = GLIDE; GLIDE = null; cancelAnimationFrame(G.raf); endGlide(G); }
    snapshotPlan();
    PREV = null; // the same place: no zoom through
    quiet(() => render(HERE));
    for (const k of open) { const el = ROOT.querySelector(`.item[data-item="${CSS.escape(k)}"]`); if (el) setItem(el, true); }
    ["side", "detail"].forEach((id, i) => { byId(id).scrollTop = scrolls[i]; });
    if (key) ROOT.querySelector(key)?.focus({ preventScroll: true });
    if (TRAVEL) refreshTravel(false);
    if (!byId("light").hidden) syncLightForm();
    refreshParty();
  }
  // A move that is not the DM walking there (opening the page, replacing the state, a reset, switching sharing on) marks nothing as
  // visited and never moves the party: what the players see changes only when the DM goes somewhere in game mode.
  let PASSIVE = false;
  const quiet = (fn) => { PASSIVE = true; try { return fn(); } finally { PASSIVE = false; } };
  // goes to a place without marking it, keeping the address in line (replaceState gives no hashchange)
  const quietGo = (id) => { SET_HASH = `#${encodeURIComponent(id)}`; try { history.replaceState(null, "", SET_HASH); } catch { /* no history here */ } quiet(() => view(id)); };

  const flagged = (key) => !!PLAY.flags[key];
  // sharing with the players (OPT.sharing, setSharing): a line on each thing says whether the players of the party followed see it, as core's `view` has it
  let SHARING = false, SEE = null;
  // { things, blocked }: the ids the players of the party followed see now
  const seeNow = () => {
    let ids = [];
    try { const v = GAME && PID ? viewOf(GAME, PID, hostFor(GAME)) : null; if (v) ids = v.world.objects.map((o) => o.id); } catch (err) { console.error(err); }
    return { things: new Set(ids), blocked: new Set() };
  };
  const playersSee = (id) => (SEE ??= seeNow()).things.has(id);
  const DONE_LABELS = { clue: "seen", loot: "taken", mob: "defeated", npc: "dead", event: "happened", document: "given" };
  const ATTITUDE_LIST = ["hostile", "wary", "neutral", "friendly", "allied"];
  // needs a check to be noticed: hidden, or a trap with a way to spot it
  const needsCheck = (o) => o.visibility === "hidden" || (o.type === "trap" && !!o.detect);
  const checkOf = (o) => (o.visibility === "hidden" ? o.discovery : o.type === "trap" ? o.detect : null);
  // a group that can part: more than one member, in one entry or several
  const members = (o) => (o.creatures || []).reduce((n, c) => n + (c.count || 1), 0);
  // "forget", for the DM: what the followed party knows of a place, a thing or a hidden side, taken out again (PLAY §6.5). Never for its current place
  function forgetFlags(target, side, label = "Forget") {
    const p = !PLAYER && GAME ? party() : null, key = side ? `${target}:${side}` : target;
    if (!p || key === p.place || !["visited", "found", "seen", "given"].some((l) => p[l].includes(key))) return [];
    return [{ forget: key, target, side, label: t(label), title: t("The party stops knowing this: it is written in the log (Undo takes it back)") }];
  }
  function objectFlags(o) {
    const out = [];
    if (needsCheck(o) && o.type !== "clue") out.push({ key: `${o.id}:found`, label: t(o.type === "trap" ? "spotted" : "found"), once: true });
    if (DONE_LABELS[o.type] && !(o.type === "event" && o.repeat === "each")) out.push({ key: `${o.id}:done`, label: t(DONE_LABELS[o.type]), once: o.type === "clue" || o.type === "document" || o.type === "event" });
    if (o.type === "trap") out.push({ key: `${o.id}:armed`, label: t("armed"), on: o.armed !== false }, { button: "trigger", id: o.id, label: t("Trigger"), title: t("The trap goes off") });
    if (o.type === "mob" || o.type === "npc") {
      out.push({ key: `${o.id}:out`, label: t("knocked out"), on: o.conscious === false }, { key: `${o.id}:captured`, label: t("captured"), on: o.captured === true }, { attitude: o });
      if (o.parent) out.push({ button: "remove", id: o.id, label: t("Gone"), title: t("It has left: nobody knows where it is") });
      if (o.type === "mob" && members(o) > 1) out.push({ split: o });
    }
    const src = sourceOf(o);
    // "Players see this": what core's `view` says for the party followed; `dm-only` things can never go out
    const holder = get(o.parent);
    if (SHARING && SHAREABLE.has(o.type) && o.visibility !== "dm-only") {
      if (holder?.type === "location" && (isHub(holder) || isGroup(holder))) out.push({ words: t("Players never see what is noted on a place that holds others.") });
      else out.push({ key: `${o.id}:shown`, label: t("Players see this"), on: playersSee(o.id), once: true });
    }
    if (src) out.push(src.fixed ? { words: t(src.lit ? "always lit" : "never lit") } : { key: `${o.id}:lit`, label: t("lit"), on: isLit(o), dead: o.type === "loot" && flagged(`${o.id}:done`) });
    out.push(...forgetFlags(o.id));
    return out;
  }
  // dealt with: nothing left to do about it
  // a clue inside a document counts as seen once the players have the document (§10.10)
  const inGivenDocument = (o) => o.type === "clue" && get(o.parent)?.type === "document" && flagged(`${o.parent}:done`);
  const isDone = (o) => flagged(`${o.id}:done`) || (o.type === "trap" && flagged(`${o.id}:disarmed`)) || inGivenDocument(o);
  // what a box shows, as the game has it now
  function boxValue(k) {
    const o = get(k.slice(0, k.lastIndexOf(":")));
    if (/:lit$/.test(k)) return !!o && isLit(o);
    if (/:shown$/.test(k)) return !!o && playersSee(o.id);
    if (/:armed$/.test(k)) return o?.armed !== false;
    if (/:out$/.test(k)) return o?.conscious === false;
    if (/:done$/.test(k) && (o?.type === "mob" || o?.type === "npc")) return o.alive === false; // the box says dead; the card is done also when knocked out or captured
    if (/:captured$/.test(k)) return o?.captured === true;
    return flagged(k);
  }
  function splitHtml(o) {
    const entries = (o.creatures || []).map((c, i) => `<label>${esc(c.name)} <input type="number" min="0" max="${esc(c.count || 1)}" step="1" value="0" data-entry="${i}"></label>`).join(" ");
    return `<details class="flag flag-split"><summary>${esc(t("Some leave…"))}</summary><div data-split="${esc(o.id)}">${entries}
      <label><input type="checkbox" data-away checked> ${esc(t("Gone: nobody knows where"))}</label>
      <button type="button" class="btn" data-split-go="${esc(o.id)}">${esc(t("Split off"))}</button></div></details>`;
  }
  function flagHtml(f) {
    if (f.words) return `<span class="flag flag-words">${esc(f.words)}</span>`;
    if (f.forget) return `<button type="button" class="flag flag-btn flag-forget" data-forget="${esc(f.target)}"${f.side ? ` data-fside="${esc(f.side)}"` : ""} title="${esc(f.title)}">${esc(f.label)}</button>`;
    if (f.button) return `<button type="button" class="flag flag-btn" data-act="${esc(f.button)}" data-id="${esc(f.id)}"${f.title ? ` title="${esc(f.title)}"` : ""}>${esc(f.label)}</button>`;
    if (f.attitude) {
      const o = f.attitude;
      return `<label class="flag">${esc(t("attitude"))} <select data-attitude="${esc(o.id)}">${o.attitude ? "" : `<option value="" selected>–</option>`}${ATTITUDE_LIST.map((a) => `<option value="${a}"${o.attitude === a ? " selected" : ""}>${esc(ATTITUDES[a] || a)}</option>`).join("")}</select></label>`;
    }
    if (f.split) return splitHtml(f.split);
    const on = f.on ?? flagged(f.key);
    return `<label class="flag"><input type="checkbox" data-flag="${esc(f.key)}"${on ? " checked" : ""}${(f.once && on) || f.dead ? ` disabled title="${esc(f.dead ? "" : t("What happened stays in the log"))}"` : ""}>${esc(f.label)}</label>`;
  }
  const flagBoxes = (list) => (!PLAYER && list.length ? `<span class="flags">${list.map(flagHtml).join("")}</span>` : "");
  const sideKey = (p, end) => `${p.id}:${end}:found`;

  // what is so of a creature, a loot, an event, a trap now, for its card and its marker (0.17 states)
  function stateChips(o) {
    const out = []; // [words, only the DM's]
    const creature = o.type === "mob" || o.type === "npc";
    if (creature && o.alive === false) out.push([t(o.type === "mob" ? "defeated" : "dead")]);
    if (creature && o.alive !== false && o.conscious === false) out.push([t("knocked out")]);
    if (creature && o.captured === true) out.push([t("captured")]);
    // the players are told a creature's attitude only once it is defeated (core's view)
    if (creature && o.attitude) out.push([ATTITUDES[o.attitude] || o.attitude, !defeated(o)]);
    if (o.type === "loot" && o.taken === true) out.push([t("taken")]);
    if (o.type === "event" && o.happened === true) out.push([t("happened"), true]);
    if (o.type === "trap" && o.armed === false) out.push([t("not armed"), true]);
    if (creature && !o.parent) out.push([t("whereabouts unknown"), true]);
    return out.filter(([, dm]) => !(PLAYER && dm)).map(([x]) => `<span class="chip state">${esc(x)}</span>`).join("");
  }

  // ---------- passages: openings, doors, hidden sides (SPEC.md §8.9, §9.4) ----------
  const DOOR_NATURES = new Set(["door", "gate", "trapdoor"]);
  const isDoor = (p) => DOOR_NATURES.has(p.nature);
  const versionAtLeast = (v) => { const [a, b] = W.version.split(".").map(Number), [c, d] = v.split(".").map(Number); return a > c || (a === c && b >= d); };
  // the paths that draw one cell of a kind of ground (§7.6): its colour (the world's, else the theme's
  // for a built-in kind), then from OWF 0.11 how it moves: hatched, water, cross-hatched
  const kindPaths = (key, d, asGround) => groundPaths(key, d, { kind: versionAtLeast("0.11") ? CORE?.kind(key) : null, asGround });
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
  const doorToggle = (p) => {
    if (PLAYER || !isDoor(p)) return "";
    const shut = ["locked", "barred"].includes(authoredClosure(p)), open = isOpen(p);
    return `<label class="flag door-flag"><input type="checkbox" data-door="${esc(p.id)}"${open ? " checked" : ""}>${t("open")}</label>`
      + (shut ? `<button type="button" class="flag flag-btn" data-act="unlock" data-id="${esc(p.id)}" title="${esc(t(authoredClosure(p) === "locked" ? "Locked" : "Barred"))}">${t(authoredClosure(p) === "locked" ? "Unlock" : "Lift the bar")}</button>`
        : !open ? `<button type="button" class="flag flag-btn" data-act="lock" data-id="${esc(p.id)}">${t("Lock the door")}</button>` : "");
  };

  // reflect flags on the page without re-rendering (keeps hover cards and scroll)
  // the boxes as the state of play has them (a card left open while a trip ticked entries, a loot taken that no longer burns)
  function afterFlags() {
    ROOT.querySelectorAll("[data-flag]").forEach((b) => {
      const k = b.dataset.flag;
      SEE = null;
      b.checked = boxValue(k);
      if (/:lit$/.test(k)) { const o = get(k.slice(0, -4)); b.disabled = o?.type === "loot" && flagged(`${o.id}:done`); } // a loot taken gives no light: the box is dead
    });
    ROOT.querySelectorAll("ol.seq").forEach(markNext);
    refreshFlags();
  }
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
  // the current room's own name, on its plan: along its top edge, inside, so it stays clear of the
  // markers in the middle
  function hereLabel(loc, g, C) {
    const [x, y] = CORE?.surfaceOf(drawnOn(loc)) ? g.centre : [(g.box.x0 + g.box.x1) / 2, g.box.y0 + C * 0.5];
    return `<g data-upright data-cx="${x}" data-cy="${y}"><text class="nb-label here-label" x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle">${flag(loc.id)}${esc(short(nameOf(loc), 28))}</text></g>`;
  }
  function fitBox({ cx, cy, w, h }, a, minW = 0, minH = 0) {
    const odd = mod(Math.round(a / 90), 2) === 1;
    const W2 = Math.max(odd ? h : w, minW), H2 = Math.max(odd ? w : h, minH);
    return [cx - W2 / 2, cy - H2 / 2, W2, H2];
  }
  // `frame(e)` draws the turn at e, from 0 to 1, eased in and out; a later turn or view stops it
  let TURN = null;
  function spin(frame) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return frame(1);
    const T = (TURN = { e: 0 }), t0 = performance.now();
    const step = (t) => {
      if (TURN !== T) return;
      const k = Math.max(0, Math.min(1, (t - t0) / 300));
      T.e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      if (k === 1) TURN = null;
      frame(T.e);
      if (k < 1) requestAnimationFrame(step);
    };
    frame(0);
    requestAnimationFrame(step);
    // where frames are not drawn (a page in the background), it still ends turned
    setTimeout(() => { if (TURN === T) { TURN = null; frame(1); } }, 500);
  }

  // ---------- what a host can act on (SPEC §10.12 to §10.19), read-only ----------
  // A condition in a few words, for the DM; nothing is run here, that is the host's (PLAY.md §6.6)
  function condWords(c, depth = 0) {
    if (!c || typeof c !== "object" || Array.isArray(c) || depth > 6) return "";
    const [k, v] = Object.entries(c)[0] ?? [];
    const nm = (id) => nameOf(get(id)) || id, list = (x) => (Array.isArray(x) ? x : [x]).join("/");
    if (k === "all" || k === "any") return Array.isArray(v) ? v.map((x) => condWords(x, depth + 1)).filter(Boolean).join(t(k === "all" ? " and " : " or ")) : "";
    if (k === "not") return `${t("not")} ${condWords(v, depth + 1)}`;
    if (k === "has") return t("holds {0}", nm(v));
    if (k === "known") return t("knows {0}", nm(v));
    if (k === "first_visit") return t("first visit to {0}", nm(v));
    if (k === "at") return t("in {0}", nm(v));
    if (k === "light") return `${t("light")} ${list(v)}`;
    if (k === "can_see") return v === false ? t("cannot see") : t("can see");
    if (k === "night") return v === false ? t("day") : t("night");
    if (k === "object") { const { object, ...attrs } = c; return `${nm(object)}: ${Object.entries(attrs).map(([a, x]) => `${a} ${list(x)}`).join(", ")}`; }
    return "";
  }
  const condChip = (c) => { const w = condWords(c); return w ? `<span class="chip cond">${esc(short(w, 80))}</span> ` : ""; };
  // the variants of a place or of a side: each text, with when it applies
  function variantsList(o) {
    const vs = (Array.isArray(o?.variants) ? o.variants : []).filter((v) => v && typeof v.text === "string");
    return vs.length ? `<div class="kv">${t("text by state")}${t(":")}</div><ul>${vs.map((v) => `<li>${condChip(v.if)}${v.append ? `<span class="kv">${t("adds")}</span> ` : ""}${inline(short(v.text.replace(/^(?:>[ \t]*(?:\[!\w+\][ \t]*)?)+/gm, "").replace(/\s+/g, " ").trim(), 140))}</li>`).join("")}</ul>` : "";
  }
  const namedList = (label, list) => (Array.isArray(list) && list.length
    ? `<div class="kv">${t(label)}${t(":")}</div><ul>${list.filter((a) => a && typeof a.name === "string").map((a) => `<li><b>${esc(a.name)}</b>${a.about ? ` <span class="kv">${inline(short(String(a.about).replace(/\s+/g, " ").trim(), 120))}</span>` : ""}${a.if ? ` ${condChip(a.if)}` : ""}</li>`).join("")}</ul>` : "");
  // a fixture's actions, a place's `on`, an npc's knows and may, the variants: all the DM's eyes need, no buttons
  function hostCard(o, own = o) {
    if (PLAYER || !o) return "";
    const parts = [];
    if (o.type === "fixture") parts.push(namedList("actions", o.actions));
    if (o.type === "location" && o.on && typeof o.on === "object") {
      const keys = ["search", "listen", "rest", "look"].filter((k) => Array.isArray(o.on[k]) && o.on[k].length);
      if (keys.length) parts.push(`<div class="kv">${t("answers")}${t(":")} <b>${keys.map((k) => esc(t(k))).join(", ")}</b></div>`);
    }
    if (o.type === "npc") {
      const knows = (Array.isArray(o.knows) ? o.knows : []).filter((e) => e && (typeof e.fact === "string" || typeof e.clue === "string"));
      if (knows.length) parts.push(`<div class="kv">${t("knows")}${t(":")}</div><ul>${knows.map((e) => `<li>${condChip(e.if)}${e.clue ? goTarget(e.clue) : inline(short(e.fact.replace(/\s+/g, " ").trim(), 120))}</li>`).join("")}</ul>`);
      parts.push(namedList("may", o.may));
    }
    parts.push(variantsList(own));
    const body = parts.filter(Boolean).join("");
    return body ? `<details class="host-card"><summary>${t("What the host can act on")}</summary>${body}</details>` : "";
  }

  // ---------- objects ----------

  function renderObject(o) {
    const hidden = o.visibility === "hidden";
    const parts = [];
    const kv = (k, v) => (v ? `<div class="kv">${t(k)}${t(":")} <b>${v}</b></div>` : "");

    switch (o.type) {
      case "mob":
        parts.push(`<ul>${(o.creatures || []).map((c) =>
          `<li>${esc(c.count || 1)} × ${esc(c.name)}${c.catalog ? ` <span class="kv">${esc(c.catalog)}</span>` : ""}</li>`).join("")}</ul>`);
        parts.push(md(o.behavior));
        if (o.from) parts.push(`<div class="kv">${t("template:")} ${esc(nameOf(get(o.from)))}</div>`);
        if (kids(o.id).length) parts.push(`<div class="kv">${t("They carry what is listed below: it is the party's once they are defeated.")}</div>`);
        break;
      case "loot": {
        const coins = o.coins ? Object.entries(o.coins).filter(([, v]) => v).map(([k, v]) => `${v} ${t(COINS[k] || k)}`).join(", ") : "";
        parts.push(`<ul>${(o.items || []).map((i) =>
          `<li>${esc(i.quantity || 1)} × ${esc(i.name)}${i.rarity ? ` <span class="chip">${esc(RARITIES[i.rarity] || i.rarity)}</span>` : ""}${i.value ? ` <span class="kv">${esc(i.value)}</span>` : ""}${i.notes ? `<div class="item-note">${inline(i.notes)}</div>` : ""}</li>`).join("")}${coins ? `<li>${esc(coins)}</li>` : ""}</ul>`);
        parts.push(kv("container", esc(o.container)));
        parts.push(sourceCard(o));
        break;
      }
      case "clue":
        parts.push(md(o.content));
        if (o.targets?.length) parts.push(`<div class="kv">${t("points to:")} ${o.targets.map((t) => goTarget(t)).join(", ")}</div>`);
        break;
      case "npc":
        parts.push(kv("role", esc(o.role)), kv("attitude", esc(ATTITUDES[o.attitude] || o.attitude)), kv("stat block", esc(o.catalog)));
        if (o.personality) parts.push(`<div class="kv">${t("personality:")}</div>${md(o.personality)}`);
        if (o.goals) parts.push(`<div class="kv">${t("goals:")}</div>${md(o.goals)}`);
        break;
      case "trap":
        parts.push(kv("trigger", esc(o.trigger)), kv("detect", check(o.detect)), kv("disarm", check(o.disarm)), kv("save", check(o.save)));
        parts.push(md(o.effect));
        const dmg = o.ext?.dnd5e?.damage || o.ext?.["dnd5e-2024"]?.damage;
        if (dmg) parts.push(kv("damage", esc(dmg)));
        if (o.resets) parts.push(`<div class="kv">${t("resets")}</div>`);
        break;
      case "fixture":
        parts.push(md(o.interactions));
        parts.push(sourceCard(o));
        break;
      case "event":
        parts.push(kv("when", esc(o.trigger)), md(o.effect));
        if (o.repeat === "each") parts.push(`<div class="kv">${t("repeats")}</div>`);
        break;
      case "encounter-table":
        if (o.mode === "sequence") {
          parts.push(`<div class="kv">${t("in order, one entry each time")}${o.when ? `: <b>${esc(o.when)}</b>` : ""}</div>`);
          parts.push(kv("travel", esc(travelWords(o, t, ROOT.lang))));
          parts.push(`<ol class="seq">${(o.entries || []).map((e, i) => {
            const key = `${o.id}:seq:${i}`;
            return `<li><label class="flag"><input type="checkbox" data-flag="${esc(key)}"${flagged(key) ? " checked disabled" : ""}></label> ${entryText(e)}</li>`;
          }).join("")}</ol>`);
        } else {
          parts.push(kv("die", esc(o.die)), kv("when", esc(o.when)), kv("travel", esc(travelWords(o, t, ROOT.lang))));
          parts.push(`<ul>${(o.entries || []).map((e) => `<li><b>${esc(e.range)}</b> — ${entryText(e)}</li>`).join("")}</ul>`);
        }
        break;
      case "document":
        parts.push(kv("form", esc(o.form)));
        if (o.text) parts.push(`<div class="handout">${md(o.text)}</div>`);
        if (!PLAYER) parts.push(`<button class="btn show-players" data-show="${esc(o.id)}">${t("Show to the players")}</button>`);
        if (!PLAYER && kids(o.id).some((c) => c.type === "clue")) parts.push(`<div class="kv">${t("Giving it to the players marks the clues it holds as seen.")}</div>`);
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
    if (o.notes && !PLAYER) parts.push(`<div class="notes">${md(o.notes)}</div>`);
    parts.push(hostCard(o));

    const nested = kids(o.id).filter((c) => c.type !== "location" && c.type !== "passage");
    if (nested.length) parts.push(`<div class="nested${o.type === "event" ? " summoned" : ""}">${sortObjects(nested).map(renderObject).join("")}</div>`);

    const cls = ["obj", `t-${o.type}`, hidden ? "is-hidden" : "", isDone(o) ? "done" : "", flagged(`${o.id}:found`) ? "found" : ""].filter(Boolean).join(" ");
    return `<div class="${esc(cls)}" id="obj-${esc(o.id)}" data-id="${esc(o.id)}">
      <div class="obj-head">${typeIcon(o.type)}<span class="obj-type">${esc(TYPE_LABELS[o.type] || o.type)}</span>
        ${o.name ? `<span class="obj-name">${esc(o.name)}</span>` : ""}${stateChips(o)}${visibilityChips(o)}${flagBoxes(objectFlags(o))}</div>
      ${parts.join("")}
    </div>`;
  }

  // a document as the players see it: its name, what it looks like and what it says, never the DM's part
  function showToPlayers(o) {
    if (!o) return;
    const dlg = byId("handout");
    dlg.setAttribute("aria-label", t("Document for the players"));
    dlg.querySelector(".handout-body").innerHTML = `
      <h2>${esc(o.name || nameOf(o))}</h2>
      ${o.description ? `<div class="handout-look">${md(o.description)}</div>` : ""}
      ${o.text ? `<div class="handout handout-text">${md(o.text)}</div>` : ""}`;
    dlg.showModal();
  }

  function entryText(e) {
    const mob = e.mob ? get(e.mob) : null;
    const mobText = mob ? `${esc(nameOf(mob))} (${(mob.creatures || []).map((c) => `${esc(c.count || 1)} × ${esc(c.name)}`).join(", ")})` : "";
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
    return `<li class="${hidden ? "is-hidden" : ""}">${path} <span class="via">—${esc(nature)}→</span> ${goLink(x.to, destLabel(x.to, locId))}
      ${hidden ? visibilityChips({}, x.side) : ""}</li>`;
  }

  // destination name, prefixed with its parent when going into a parent we are not already inside
  function destLabel(id, fromId) {
    const o = get(id);
    const parent = o?.parent ? get(o.parent) : null;
    if (parent && !isGroup(parent) && !isWithin(fromId, parent.id)) return `${nameOf(parent)}: ${partLabel(o)}`;
    return partLabel(o);
  }

  // which containers a move leaves and enters: cave -> crypte leaves the village (and the auberge in it)
  function transition(fromId, toId) {
    if (isUnknown(fromId) || isUnknown(toId)) return { left: null, entered: [], text: "" };
    const a = [...ancestors(fromId), get(fromId)], b = [...ancestors(toId), get(toId)];
    let i = 0;
    while (i < a.length && i < b.length && a[i].id === b[i].id) i++;
    const left = a.slice(i, -1), entered = b.slice(i, -1), into = b.slice(i);
    return {
      left: left[0] || null, entered,
      text: [left.length ? t("You leave {0}", nameOf(left[0])) : "", into.length ? t("You enter {0}", into.map(nameOf).join(" › ")) : ""].filter(Boolean).join(" · "),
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
      esc(NATURES[p.nature] || p.nature),
      typeof p.length === "string" && p.length ? esc(p.length) : null,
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
      ${hidden || side.revealed_by ? `<div class="chips">${hidden ? visibilityChips({}, side) : ""}${revealChips(side)}${hidden ? flagBoxes([{ key: sideKey(p, x.here), label: t("found") }, ...forgetFlags(p.id, x.here)]) : ""}</div>` : ""}
      ${side.description ? `<div class="side-desc">${md(side.description)}</div>` : ""}
      ${p.description ? `<div class="meta">${md(p.description)}</div>` : ""}
      ${hostCard({ type: "side" }, side)}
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
      `<span class="badge mark mark-${esc(type)}" title="${esc(`${PASSAGE_MARKS[type]}: ${list.map(nameOf).join(", ")}`)}">${icon(type)}</span>`).join("");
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
      <button class="xi-btn" data-go="${esc(x.other)}" data-via="${esc(`${p.id}:${x.here}`)}" aria-label="${esc(label)}"${anchor ? ` data-tip="${esc(`<b>${esc(nameOf(p))}</b><br>→ ${esc(destLabel(x.other, x.from))}${tip ? `<br><i>${esc(tip)}</i>` : ""}`)}"` : ""}><span class="xm">${exitMark(side.direction, cell, p.nature)}</span>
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
    const cp = CORE?.get(p.id);
    if (cp?.type === "passage") return CORE.wallEdge(cp, end);
    const sh = shapeOf(room), up = W.inherit(room.id, "orientation")?.up;
    // from 0.6, stairs and the like going up or down are in the floor, even against a wall (§8.7)
    if (versionAtLeast("0.6") && FLOOR_NATURES.has(p.nature) && ["up", "down"].includes(p[`side_${end}`]?.direction)) return null;
    const r = DMShape.derive(sh, room.legend, p.id, up, acrossOf(W.byId, p, end));
    if (r.gridDir || r.reason !== "ambiguous") return r.gridDir;
    // a corner: the wall its written direction names (§9.3), not both
    const cells = DMShape.cellsOfId(sh, room.legend, p.id);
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

  // ---------- maps that join up with themselves (SPEC §8.10, OWF 0.14) ----------
  let PROJ = null; // how the map being drawn is projected, when it is a cylinder or a sphere: { map, sf, centre, at }
  // the map a place is drawn on: that of its parent, or its own for a place with a plan and no origin
  const drawnOn = (o) => (o.origin ? mapIdOf(o) : o.id);
  const middleOf = (sf, places) => {
    const out = [];
    for (const sh of places.map(shapeOf)) sh.rows.forEach((r, y) => [...r].forEach((g, x) => { const c = sh.inside(x, y) && sh.mapCell(x, y); if (c) out.push(c); }));
    return out.length ? middle(sf, out) : null;
  };
  // what a view of such a map keeps: its centre, the one it opens on, and how to draw it again
  // around another; null on a flat map
  function roundView(map, kind, loc, on) {
    const sf = CORE?.surfaceOf(map);
    if (!sf) { PROJ = null; return null; }
    const was = SCENE.round, same = was && was.map === map && SCENE.loc === loc && SCENE.kind === kind;
    const home = middleOf(sf, on) || (sf.form === "sphere" ? { lon: 0, lat: 0 } : { x: sf.width / 2 });
    const centre = same ? was.centre : home;
    PROJ = { map, ...project(sf, SCENE_C, centre) };
    return { map, sf, home: same ? was.home : home, centre, drawn: centre, globe: sf.form === "sphere", draw: null };
  }
  function drawAround(rd, centre) {
    if (Object.keys(centre).every((k) => Math.abs(centre[k] - rd.drawn[k]) < 1e-6)) return;
    const svg = ROOT.querySelector("#plan .scene-svg"), layer = ROOT.querySelector("#plan .marks");
    if (!svg || !layer) return;
    PROJ = { map: rd.map, ...project(rd.sf, SCENE_C, centre) };
    rd.drawn = centre;
    const d = rd.draw();
    svg.querySelector("[data-spin]").innerHTML = d.body;
    layer.innerHTML = d.marks;
    applyAngle(svg, SCENE.angle);
  }
  const GLOBE_LIGHT = `<defs><radialGradient id="owv-globe"><stop offset=".62" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".32"/></radialGradient></defs>`;
  // the names of places, over all of them: on a round map they touch on every side
  const namesOver = (list, seenClass, label) => list.filter(({ r, g }) => !g.hidden && !r.site && !isPart(r))
    .map(({ r, g }) => `<g class="nb${seenClass(r)}" data-go="${esc(r.id)}" data-nb="${esc(r.id)}">${label(r, g)}</g>`).join("");
  const globeBox = (sf) => { const r = sf.radius * SCENE_C; return { x0: -r, y0: -r, x1: r, y1: r }; };
  const globeDisc = (rd, cls) => (rd?.globe ? `<circle class="${cls}" r="${rd.sf.radius * SCENE_C}"/>` : "");

  // ---------- fog of war on a player's plan (fog.js) ----------
  // What has no known cell is covered by one pre-rendered image of fog (a soft, ragged edge round the known cells), in the plan's own
  // units, so that moving, zooming and turning the plan only move a picture. It is made again only when the known cells change; the
  // new fog then fades in over the old one. On a globe the cover is the disc less the cells, blurred by a filter: the view is turned
  // by hand there and the cells are drawn again at each step, so a bitmap would be made over and over.
  const FOGS = new Map(); // the last images made, by what they were made of
  const CLOUDS = new Map(); // the tile of clouds, by colour
  let FOG_SHOWN = null; // what the last plan drew: { group, key, img }, for the fade to the next
  let FOG_N = 0;
  const fogColour = () => rgbOf(getComputedStyle(ROOT).getPropertyValue("--fog"), matchMedia("(prefers-color-scheme: dark)").matches ? [46, 44, 54] : [214, 218, 222]);
  function fogLayer(group, geos, full, round) {
    const d = geos.map((g) => g.known || "").join("");
    const openAll = new Map();
    for (const g of geos) for (const [k, v] of g.open || []) openAll.set(k, (openAll.get(k) || "") + v);
    const openD = [...openAll.values()].join("");
    const centres = geos.flatMap((g) => g.openC || []);
    if (!d && !openD) return "";
    const rgb = fogColour(), css = `rgb(${rgb.join(" ")})`;
    if (round?.globe) {
      const r = round.sf.radius * SCENE_C, id = `owv-fog-${++FOG_N}`;
      return `<g class="fog" pointer-events="none"><defs><clipPath id="${id}-c"><circle r="${r}"/></clipPath>
        <filter id="${id}-f" x="-10%" y="-10%" width="120%" height="120%"><feMorphology operator="dilate" radius="${0.1 * SCENE_C}"/><feGaussianBlur stdDeviation="${0.25 * SCENE_C}"/></filter></defs>
        <g clip-path="url(#${id}-c)"><path d="M${-r - 20} ${-r - 20}h${2 * r + 40}v${2 * r + 40}h${-2 * r - 40}Z${d}${[...openAll.values()].join("")}" fill-rule="evenodd" fill="${css}" filter="url(#${id}-f)"/></g></g>`;
    }
    const pad = 3.2 * SCENE_C;
    const box = { x0: full.cx - full.w / 2 - pad, y0: full.cy - full.h / 2 - pad, x1: full.cx + full.w / 2 + pad, y1: full.cy + full.h / 2 + pad };
    const key = `${keyOf(d)}|${keyOf(openD)}|${centres.length}|${rgb}|${[box.x0, box.y0, box.x1, box.y1].map(Math.round)}`;
    let img = FOGS.get(key);
    if (!img) {
      img = { ...fogImage({ walled: d, open: openD, centres, box, cell: SCENE_C, rgb }), css, rgb };
      FOGS.set(key, img);
      if (FOGS.size > 6) FOGS.delete(FOGS.keys().next().value);
    }
    // a place became known: the new fog comes up over the old one (not on a round map, which is drawn again as it is moved)
    const was = FOG_SHOWN;
    const fade = !round && !!was && was.group === group && was.key !== key && !reducedMotion();
    FOG_SHOWN = { group, key, img };
    // the plain colour beyond the image, and the image: it is a hair larger than the hole in the plain colour, so that no seam shows
    // the clouds beyond the image: one tile, repeated over everything (the image carries the same shading, so none of it shows an edge)
    const pid = `owv-cloud-${rgb.join("-")}`, side = CLOUD_CELLS * SCENE_C;
    if (!CLOUDS.has(pid)) CLOUDS.set(pid, cloudTile(rgb));
    const pattern = `<pattern id="${pid}" patternUnits="userSpaceOnUse" x="0" y="0" width="${side}" height="${side}"><image href="${CLOUDS.get(pid)}" width="${side}" height="${side}" preserveAspectRatio="none"/></pattern>`;
    const outside = (m) => `<path d="M-1e5 -1e5H1e5V1e5H-1e5ZM${m.x + 1} ${m.y + 1}h${m.width - 2}v${m.height - 2}h${2 - m.width}Z" fill-rule="evenodd" fill="url(#owv-cloud-${m.rgb.join("-")})"/>`;
    const picture = (m, cls) => `<image${cls} href="${m.url}" x="${m.x}" y="${m.y}" width="${m.width}" height="${m.height}" preserveAspectRatio="none"/>`;
    if (fade) setTimeout(() => ROOT.querySelectorAll(".fog-old").forEach((e) => e.remove()), 900);
    return `<g class="fog" pointer-events="none"><defs>${pattern}</defs>${fade ? `<g class="fog-old">${outside(was.img)}${picture(was.img, "")}</g>` : ""}${outside(img)}${picture(img, fade ? ' class="fog-in"' : "")}</g>`;
  }

  // ---------- light on a plan (SPEC §7.8, §10.11, §13.12, openworld-core 0.10) ----------
  // The plan is shaded where the world says it is dim or dark (a place's `light`, the sources that burn); the party's settings
  // (shading, what it carries, darkvision) belong to this browser like the traveller's; day or night is the game's (PLAY.night).
  let HAS_LIGHT = null; // whether the world says anything about light: a place with a `light`, or a source
  const worldHasLight = () => {
    if (HAS_LIGHT === null) HAS_LIGHT = !!W && canLight(CORE) && [...W.byId.values()].some((o) => (o.type === "location" ? !!CORE.lightOf(o.id) : !!CORE.lightSource(o.id)));
    return HAS_LIGHT;
  };
  const lightKept = () => !PLAYER && !OPT.onChange && OPT.storageKey !== false;
  function readLight() {
    if (!lightKept()) return cleanLight(null);
    try { return cleanLight(JSON.parse(localStorage.getItem(LIGHT_STORAGE_KEY) || "null")); } catch { return cleanLight(null); }
  }
  let LITE = readLight();
  let VUNIT = null; // the unit chosen for darkvision while its distance is 0 (nothing kept then)
  function keepLight() {
    if (lightKept()) try { localStorage.setItem(LIGHT_STORAGE_KEY, JSON.stringify(LITE)); } catch { /* not saved, still works */ }
  }
  const sourceOf = (o) => (o && (o.type === "fixture" || o.type === "loot") && W && canLight(CORE) ? CORE.lightSource(o.id) : null);
  // whether a source burns now: `<id>:lit` if the game says, else its `lit`; a fixed one goes by `lit` alone; loot taken gives none
  function isLit(o) {
    const src = sourceOf(o);
    if (!src || (o.type === "loot" && flagged(`${o.id}:done`))) return false;
    return src.fixed || !(`${o.id}:lit` in PLAY.flags) ? src.lit : !!PLAY.flags[`${o.id}:lit`];
  }
  const sourceTip = (o) => (sourceOf(o) ? ` — ${t(isLit(o) ? "lit" : "put out")}` : "");
  const reachText = (n, unit) => `${n.toLocaleString(ROOT.lang, { maximumFractionDigits: 1 })} ${unit}`;
  // the card of a source: how far it lights
  function sourceCard(o) {
    const src = sourceOf(o);
    if (!src) return "";
    const words = src.bright > 0 ? (src.dim > src.bright ? t("bright to {0}, dim to {1}", reachText(src.bright, src.unit), reachText(src.dim, src.unit)) : t("bright to {0}", reachText(src.bright, src.unit)))
      : t("dim to {0}", reachText(src.dim, src.unit));
    return `<div class="kv">${t("light")}${t(":")} <b>${esc(words)}</b></div>`;
  }
  // the shading of a plan: the level of light of each cell where it is dim or dark; null when nothing is shaded
  // the lights the party carries: the host's (options.carried) or what the Light panel says
  function carriedList() {
    const p = party();
    if (!p) return [];
    if (typeof OPT.carried === "function") { try { const r = OPT.carried(JSON.parse(JSON.stringify(p))); if (Array.isArray(r)) return r; } catch (err) { console.error(err); } }
    const c = carriedLight(LITE.carry, t);
    return c ? [{ bright: c.bright, dim: c.dim, unit: c.unit }] : [];
  }
  // how lit a plan is for the party followed (core's lightOf, PLAY.md §8.4); `off`: a source taken as put out, to see what it lights
  function litOn(map, level, off) {
    if (!GAME || PLAYER || !PID) return CORE.lightOnMap(map, levelKey(map, level), { day: PLAY.night !== true, flags: PLAY.flags });
    if (!off) return PL.lightOf(GAME, PID, carriedList(), { map, level: levelKey(map, level) });
    const place = party().place;
    return CORE.lightOnMap(map, levelKey(map, level), { day: PLAY.night !== true, flags: { ...PLAY.flags, [`${off}:lit`]: false }, carried: carriedList().map((c) => ({ ...c, place })) });
  }
  const visionNow = () => LITE.vision ?? (() => { const d = traits().darkvision; return d && LIGHT_UNITS.includes(d.unit) ? d : null; })();
  function lightLayer(map, level) {
    if (!LITE.shade || !worldHasLight()) return null;
    const day = PLAY.night !== true;
    if (PROJ?.map === map) return { round: true, day }; // round maps: the levels of the places alone
    const res = litOn(map, level);
    if (!res) return null;
    const at = new Map();
    for (const c of res.cells) if (c.light === "dim" || c.light === "dark") at.set(`${c.x},${c.y}`, c.light);
    return { at: (x, y) => at.get(`${x},${y}`), truncated: !!res.truncated };
  }
  // the light a place says for the party's time: `{ day, night }` (SPEC §7.8) is the half of the time of day, each half inherited on its own
  const ownLight = (id, day) => lightHalf(CORE.lightOf(id), day);
  function veilOf(L, r, g) {
    if (!L) return "";
    if (!L.round) return veilSvg(g.lightCells, L.at);
    const own = ownLight(r.id, L.day), lv = own === "daylight" ? (L.day ? "bright" : "dark") : own;
    return (lv === "dim" || lv === "dark") && g.lightD ? `<g class="light-veil" aria-hidden="true"><path class="veil-${lv}" d="${g.lightD}"/></g>` : "";
  }
  // how lit the place where the party is, in words: its own light, what lights it, and what the party sees by
  function placeLight() {
    const loc = HERE && get(HERE);
    if (!loc || !worldHasLight()) return "";
    const day = PLAY.night !== true, own = ownLight(HERE, day), RANKS = { dark: 0, dim: 1, bright: 2 };
    let level = null;
    const by = [];
    const map = loc.shape || loc.origin ? drawnOn(loc) : null;
    const res = map && !CORE.surfaceOf(map) ? litOn(map, loc.level ?? null) : null;
    if (res) {
      const mine = res.cells.filter((c) => c.light && (c.id === HERE || isWithin(c.id, HERE)));
      for (const c of mine) if (level === null || RANKS[c.light] > RANKS[level]) level = c.light;
      // what lights the place: the sources that stand in it, and the near ones whose going out makes it darker (a fixed one
      // cannot be put out in the test, so only its place counts). Plain loops and at most 3 more runs, in 120 ms
      if (level && own !== "bright" && !(own === "daylight" && day)) {
        const score = (r) => { let n = 0; for (const c of r.cells) if (c.light && (c.id === HERE || isWithin(c.id, HERE))) n += 1 + RANKS[c.light]; return n; };
        const size = gridOf(map)?.size ?? 1, hex = !!shapeOf(loc)?.hex, k = hex ? 0.866 : 1, base = score(res), t0 = performance.now();
        const cand = [];
        for (const src of res.sources) {
          let d = Infinity;
          for (const a of src.cells) for (const c of mine) { const e = Math.hypot(a.x - c.x, (a.y - c.y) * k) * size; if (e < d) d = e; }
          if (d <= src.dim + size * 0.6) cand.push({ src, d });
        }
        cand.sort((p, q) => p.d - q.d);
        let runs = 0;
        for (const { src } of cand) {
          if (by.length >= 4) break;
          const o = get(src.id), at = locationOf(src.id), inside = at === HERE || isWithin(at, HERE);
          let lights = inside;
          if (!inside && !sourceOf(o)?.fixed && runs < 3 && performance.now() - t0 < 120) {
            runs++;
            const without = litOn(map, loc.level ?? null, src.id);
            lights = !!without && score(without) < base;
          }
          if (lights) by.push(short(nameOf(o), 40));
        }
      }
    }
    return lightWords({ own, level, by, day, carry: LITE.carry, vision: visionNow() }, t, ROOT.lang);
  }
  function updateLight() {
    const known = !!HERE && worldHasLight(), btn = byId("light-btn");
    btn.hidden = !known;
    if (!known && !byId("light").hidden) closeLight();
    const el = byId("light-note");
    const words = el ? placeLight() : "";
    if (el && el.textContent !== words) el.textContent = words;
  }
  // the form as the settings and the game have them
  function syncLightForm() {
    byId("light-shade").checked = LITE.shade;
    const c = party() ? clockOf(GAME, party()) : null;
    byId("light-clock").textContent = c ? t("day {0}, {1} ({2})", c.day, c.time, t(c.night ? "night" : "day")) : "";
    byId("light-carry").value = LITE.carry.kind;
    byId("light-bright").value = LITE.carry.bright;
    byId("light-dim").value = LITE.carry.dim;
    byId("light-unit").value = LITE.carry.unit;
    const vis = visionNow();
    byId("light-vision").value = vis ? vis.size : 0;
    byId("light-vunit").value = vis?.unit ?? VUNIT ?? LITE.carry.unit;
    byId("light-own").hidden = byId("light-own2").hidden = LITE.carry.kind !== "own";
  }
  function openLight() {
    syncLightForm();
    byId("light").hidden = false;
    byId("light-btn").setAttribute("aria-expanded", "true");
    ROOT.classList.add("lighting");
    byId("light-shade").focus({ preventScroll: true });
  }
  function closeLight() {
    const inside = byId("light").contains(document.activeElement);
    byId("light").hidden = true;
    byId("light-btn").setAttribute("aria-expanded", "false");
    ROOT.classList.remove("lighting");
    if (inside) byId("light-btn").focus({ preventScroll: true });
  }
  // the control as it stands: the party's settings are kept in this browser, day or night in the game
  function readLightForm(field) {
    const num = (id, d) => { const v = Number(byId(id).value); return byId(id).value !== "" && Number.isFinite(v) && v >= 0 ? v : d; };
    if (field === "light-vunit") VUNIT = byId("light-vunit").value;
    const size = num("light-vision", 0);
    SEE = null; // what the players see depends on what the party carries
    LITE = cleanLight({ shade: byId("light-shade").checked, carry: { kind: byId("light-carry").value, bright: num("light-bright", 20), dim: num("light-dim", 40), unit: byId("light-unit").value },
      vision: size > 0 ? { size, unit: byId("light-vunit").value } : null });
    keepLight();
    syncLightForm(); // what was typed as it was taken (a dim below the bright one)
    redrawPlans();
  }

  // ---------- travelling on a hex map (SPEC §13.10, openworld-core 0.9) ----------
  // "Travel to…": the quickest way from the place the party is in to another place of the same map,
  // drawn as a line and measured. The pace is the traveller's, not the world's (the format has no
  // field for it): the viewer keeps it in this browser, for every world.
  // TRAVEL, while the panel is open: { entries (core's routeMaps), map, level, from, places: [{ id, label, where }], to,
  //   native (what the party's own plan draws), borrowed (the plan area shows the route's map instead),
  //   saved (the view to put back), levelView }
  let TRAVEL = null;
  let ROUTE = null; // the route drawn, as openworld-core gives it
  // the journey rolled with "Set out", while the panel shows it: { route, results: [{ roll, result, n }], leftover, hours, total,
  //   capped, hoursOf (of each step), used (Map: table id -> Set of the entries of a sequence used so far) }
  let JOURNEY = null;
  // what a trip changes in the state of play (the clock, the entries used), kept only when the party really moves: set before
  // `arrive`, which may ask "Which way?", run by `render` when the party is in its new place, dropped by a cancel or by closing
  let COMMIT = null; // { apply, moving }: `moving` once the trip's own move has been made (tripGo); any other change of place drops it
  // the trip's own move; where it goes nowhere (the place it resolves to is where the party is) the trip is kept at once
  const tripGo = (id, focus) => {
    if (COMMIT && id === HERE) { const c = COMMIT; COMMIT = null; runTrip(c.trip, false); return closeTravel(); }
    if (COMMIT) COMMIT.moving = true;
    go(id, focus);
  };
  // a question asked on the way ("Which way?", an obstacle) is dropped, and the trip with it
  function dropQuestion() {
    COMMIT = null; PENDING = null; WAYS = [];
    for (const id of ["way-pick", "pass-warn"]) { const d = byId(id); if (d) { delete d.dataset.chosen; if (d.open) d.close(); } }
  }
  // kept as the play state is: not when the page keeps that itself (onChange), nor with storageKey: false
  const travelKept = () => !PLAYER && !OPT.onChange && OPT.storageKey !== false;
  function readTraveller() {
    if (!travelKept()) return cleanTraveller(null);
    try { return cleanTraveller(JSON.parse(localStorage.getItem(STORAGE_KEY) || "null")); } catch { return cleanTraveller(null); }
  }
  let TRAV = readTraveller();
  function keepTraveller() {
    if (travelKept()) try { localStorage.setItem(STORAGE_KEY, JSON.stringify(TRAV)); } catch { /* not saved, still works */ }
  }
  // the level of a map as core says it: a map that declares one level has it, for the places on it that name none
  const levelKey = (map, level) => { const ls = get(map)?.levels; return level ?? (Array.isArray(ls) && ls.length === 1 ? ls[0].key : null); };
  const isRouted = (map, level) => !!ROUTE && ROUTE.map === map && levelKey(map, ROUTE.level) === levelKey(map, level);
  // the line, in the drawing about to be made (PROJ is the one of a round map), as SVG; nothing when no route is on this map
  const routeSvg = (map, level) => (isRouted(map, level) ? lineSvg(routeLine(PROJ?.map === map ? PROJ : null)) : "");
  // the numbers of the encounters of the journey, over the line and the names
  const routeMarks = (map, level) => (isRouted(map, level) && JOURNEY ? journeyMarks(PROJ?.map === map ? PROJ : null) : "");
  const routeCells = () => ROUTE.cells.map((c) => [c.x, c.y, c.shifted]);
  const routeLine = (proj) => (proj ? proj.line(routeCells()) : flatLine(routeCells(), SCENE_C));

  // the maps the party can travel from where it is, nearest first (core: one entry for each level of a hex map)
  const travelEntries = () => (!PLAYER && HERE && W && canMeasure(CORE) ? CORE.routeMaps(HERE) : []);
  function updateTravelButton() {
    const any = travelEntries().length > 0;
    byId("travel-btn").hidden = !any;
    if (!any && TRAVEL) dropTravel();
  }
  // the entry a map opens on: the level the plan area shows, when it is that map's own, else the first
  function entryFor(entries, map) {
    const of = entries.filter((e) => e.map === map), shown = SCENE.kind === "inside" && SCENE.loc === map && levelsOf(map) ? LEVEL_VIEW.inside.get(map) ?? startLevel(map) : null;
    return of.find((e) => e.level === shown) || of[0];
  }
  // the places that can be a destination, each with a text of its own: the name, and where it lies when names are alike
  function travelPlaces(entry) {
    const list = CORE.routePlaces(entry.map, entry.level, TRAV).filter((p) => p.id !== entry.place && get(p.id) && !(p.group && isWithin(HERE, p.id)));
    const labels = uniqueLabels(list.map((p) => ({ label: partLabel(get(p.id)), where: ancestors(p.id).map(nameOf) })));
    return list.map((p, i) => ({ id: p.id, label: labels[i], where: ancestors(p.id).map(nameOf).join(" › ") }))
      .sort((a, b) => a.label.localeCompare(b.label, ROOT.lang));
  }
  const snapshotView = () => ({ zoom: SCENE.zoom, zoom0: SCENE.zoom0, pan: [...SCENE.pan], home: SCENE.home, angle: SCENE.angle, map: SCENE.round?.map ?? null,
    centre: SCENE.round ? { ...SCENE.round.centre } : null });
  function openTravel() {
    const entries = travelEntries();
    if (!entries.length) return;
    TRAVEL = { entries, native: SCENE.drawn ? { ...SCENE.drawn } : null, borrowed: false, saved: null, levelView: new Map(LEVEL_VIEW.inside), to: null };
    const maps = [...new Set(entries.map((e) => e.map))];
    byId("travel-map").innerHTML = maps.map((m) => `<option value="${esc(m)}">${esc(nameOf(get(m)))}</option>`).join("");
    byId("travel-map-row").hidden = maps.length < 2;
    // the pace of the party: its slowest character's (or the host's partyTraits); the DM may type another
    const pace = traits().pace, km = { ft: 0.0003048, m: 0.001 }[pace?.unit];
    if (pace) TRAV = { ...TRAV, pace: PACE_UNITS.includes(pace.unit) ? { size: pace.size, unit: pace.unit } : km ? { size: Math.round(pace.size * km * 1000) / 1000, unit: "km" } : TRAV.pace };
    byId("travel-pace").value = TRAV.pace.size;
    byId("travel-unit").value = TRAV.pace.unit;
    byId("travel-slow").value = TRAV.slow;
    byId("travel-swim").checked = TRAV.swim;
    byId("travel").hidden = false;
    byId("travel-btn").setAttribute("aria-expanded", "true");
    ROOT.classList.add("travelling");
    useEntry(entryFor(entries, maps[0]));
    byId("travel-to").focus({ preventScroll: true });
  }
  // the map, level and place the panel measures from; nothing chosen yet
  function useEntry(entry) {
    Object.assign(TRAVEL, { map: entry.map, level: entry.level, from: entry.place, to: null, places: travelPlaces(entry) });
    byId("travel-map").value = entry.map;
    byId("travel-list").innerHTML = TRAVEL.places.map((p) => `<option value="${esc(p.label)}">${esc(p.where)}</option>`).join("");
    byId("travel-to").value = "";
    ROUTE = null;
    showTravelMap();
    refreshTravel(false);
    fitScene();
  }
  // the plan area shows the route's map: the party's own plan when that is on it, else the map itself
  // (the party does not move). Whatever happens, the plan on screen ends as the panel says; `saved` only
  // ever holds the room's own view
  function showTravelMap() {
    if (needsTravelMap()) {
      const was = TRAVEL.borrowed;
      if (!was) TRAVEL.saved = snapshotView();
      TRAVEL.borrowed = renderTravelMap();
      if (TRAVEL.borrowed) return;
      // a map that cannot be drawn: the room's plan is back if it was gone, else the plan is drawn again (without the old line)
      if (was) restoreRoom(TRAVEL.saved); else redrawPlans();
      return;
    }
    // the party's own plan is on this map, at this level
    if (levelsOf(TRAVEL.map)) LEVEL_VIEW.inside.set(TRAVEL.map, TRAVEL.level);
    if (TRAVEL.borrowed) { TRAVEL.borrowed = false; restoreRoom(TRAVEL.saved); } else redrawPlans();
  }
  const needsTravelMap = () => {
    const d = TRAVEL.native;
    return !(d && d.map === TRAVEL.map && levelKey(d.map, d.level) === levelKey(TRAVEL.map, TRAVEL.level));
  };
  // the route's map, drawn as the places inside a place are, opening on the place the party travels from
  function renderTravelMap() {
    const M = get(TRAVEL.map), placed = M && placedInside(M);
    if (!placed) return false;
    if (TRAVEL.level !== null && levelsOf(M.id)) LEVEL_VIEW.inside.set(M.id, TRAVEL.level);
    const came = CAME_FROM;
    CAME_FROM = TRAVEL.from;
    renderInside(M, placed);
    CAME_FROM = came;
    return true;
  }
  // the plan of the place the party is in, with the zoom and pan it had (turned if the view was turned since)
  function restoreRoom(saved) {
    renderPlan(get(HERE));
    if (!SCENE.box || !saved) return;
    SCENE.zoom = saved.zoom;
    if (saved.zoom0 !== undefined) SCENE.zoom0 = saved.zoom0;
    SCENE.pan = turned(saved.pan, SCENE.angle - saved.angle);
    SCENE.home = saved.home;
    if (SCENE.round && saved.centre && SCENE.round.map === saved.map) SCENE.round.centre = saved.centre;
    fitScene();
  }
  // a level button while the panel is open and the map shown is the one it measures: it changes what is offered and measured
  function travelLevel(key) {
    const entry = TRAVEL.entries.find((e) => e.map === TRAVEL.map && e.level === key);
    if (entry && entry.level !== TRAVEL.level) useEntry(entry);
  }
  // the panel and the line go: closed, or the party moved away
  function dropTravel() {
    if (TRAVEL) LEVEL_VIEW.inside = TRAVEL.levelView; // what the panel changed to show its map goes back, before the party moves
    TRAVEL = null;
    ROUTE = null;
    JOURNEY = null;
    COMMIT = null;
    ROOT.classList.remove("travelling");
    const panel = byId("travel");
    if (panel) panel.hidden = true;
    const journey = byId("travel-journey");
    if (journey) { journey.hidden = true; journey.innerHTML = ""; }
    byId("travel-btn")?.setAttribute("aria-expanded", "false");
  }
  function closeTravel() {
    if (!TRAVEL) return;
    const { borrowed, saved, levelView } = TRAVEL, had = !!ROUTE, inside = byId("travel").contains(document.activeElement);
    const levels = JSON.stringify([...LEVEL_VIEW.inside]) !== JSON.stringify([...levelView]);
    dropTravel();
    if (borrowed) restoreRoom(saved); else if (had || levels) redrawPlans(); else fitScene();
    if (inside) byId("travel-btn").focus({ preventScroll: true });
  }
  // the traveller as typed, or the sentence that says what is wrong (the field is marked)
  function typedTraveller() {
    const field = (id, ok) => { const el = byId(id); if (ok) el.removeAttribute("aria-invalid"); else el.setAttribute("aria-invalid", "true"); return ok; };
    const number = (id) => (byId(id).value.trim() === "" ? Number.NaN : Number(byId(id).value));
    const size = number("travel-pace"), factor = number("travel-slow");
    const paceOk = field("travel-pace", validPace(size)), slowOk = field("travel-slow", validSlow(factor));
    if (!paceOk) return { error: t("The pace must be more than 0.") };
    if (!slowOk) return { error: t("Slow ground must be 1 or more.") };
    const unit = byId("travel-unit").value;
    return { traveller: { pace: { size, unit: PACE_UNITS.includes(unit) ? unit : TRAV.pace.unit }, slow: factor, swim: byId("travel-swim").checked } };
  }
  // measures the way to the destination with the traveller as it stands, and says it; `fit`: the
  // destination is new, so all of the route is brought into view
  function refreshTravel(fit) {
    if (!TRAVEL) return;
    // a journey rolled is dropped by anything that changes: the destination, map, level or traveller
    const had = !!JOURNEY;
    JOURNEY = null;
    TRAVEL.plan = null;
    byId("travel-journey").hidden = true;
    byId("travel-journey").innerHTML = "";
    const typed = typedTraveller();
    let route = null, html = "";
    if (typed.error) html = `<p class="travel-note travel-error">${esc(typed.error)}</p>`;
    else {
      TRAV = typed.traveller;
      keepTraveller();
      if (!TRAVEL.to) html = `<p class="travel-note">${esc(t("From {0}. Choose a place, or click one on the map.", nameOf(get(TRAVEL.from))))}</p>`;
      else {
        const r = CORE.routeResult(TRAVEL.from, TRAVEL.to, TRAV), ends = `${esc(nameOf(get(TRAVEL.from)))} → ${esc(nameOf(get(TRAVEL.to)))}`;
        route = r.route;
        if (!route) html = `<p class="travel-sub">${ends}</p><p class="travel-note travel-none">${esc(noRouteText(r.reason, t))}</p>`;
        else {
          const passed = placesPassed(route, (id) => { const o = get(id); return o && o.type === "location" && id !== route.map ? nameOf(o) : ""; });
          html = `<p class="travel-sub">${ends}</p><p class="travel-len">${esc(lengthText(route, t, ROOT.lang))}</p>`
            + (passed.length ? `<p class="travel-via">${esc(t("Passing: {0}", passed.slice(0, 12).join(", ") + (passed.length > 12 ? "…" : "")))}</p>` : "");
          TRAVEL.plan = planOf(route);
          html += encounterPlanHtml(TRAVEL.plan);
        }
      }
    }
    byId("travel-result").innerHTML = html;
    byId("travel-go").disabled = !route;
    byId("travel-go").textContent = t(TRAVEL.plan?.rolls.length ? "Set out" : "Go there");
    setRoute(route, fit, had);
  }
  // ---------- encounters on the way (SPEC §10.8 `travel`, §13.11, openworld-core 0.10) ----------
  // The rolls a trip makes are known before it starts; "Set out" makes them (with the dice of options.random, else the
  // browser's), and the panel and the line show the encounters. "Arrive" and "Stop" keep what happened in the state
  // of play: the leftover of the clock, and the entries of a sequence that were used. Closing keeps nothing.
  const planOf = (route) => {
    if (!canRoll(CORE)) return null;
    const e = CORE.encounterRolls(route, { hoursADay: HOURS_A_DAY, leftover: PLAY.leftover || 0 });
    return e ? { ...e, tabled: route.cells.slice(1).some((c) => CORE.travelTable(c.id)) } : null;
  };
  const cappedText = () => t("Only the first {0} rolls are shown.", MAX_ROLLS.toLocaleString(ROOT.lang));
  // what the trip brings, under its length: nothing when no place on the way has a table
  function encounterPlanHtml(plan) {
    if (!plan?.tabled) return "";
    const text = plan.total ? previewText(plan.rolls, plan.total, nameOf, t, ROOT.lang) : t("No encounter roll on this trip");
    return `<p class="travel-odds">${esc(text)}</p>${plan.capped ? `<p class="travel-note">${esc(cappedText())}</p>` : ""}`;
  }
  const seqUsed = (table) => (table.entries || []).flatMap((e, i) => (flagged(`${table.id}:seq:${i}`) ? [i] : []));
  function setOut() {
    const plan = TRAVEL?.plan;
    if (!plan?.rolls.length || !ROUTE) return;
    const used = new Map(), random = typeof OPT.random === "function" ? OPT.random : cryptoRandom;
    // the entries of a sequence used so far: those ticked, then those this journey has given
    const usedOf = (table) => { if (!used.has(table.id ?? table)) used.set(table.id ?? table, new Set(seqUsed(table))); return used.get(table.id ?? table); };
    const results = rollJourney(plan.rolls, CORE.rollTable, random, usedOf);
    JOURNEY = { at: performance.now(), route: ROUTE, results, leftover: plan.leftover, total: plan.total, capped: plan.capped, hoursOf: ROUTE.cells.map((c) => c.days * HOURS_A_DAY),
      happened: results.reduce((n, r) => n + (r.n ? 1 : 0), 0) };
    const box = byId("travel-journey");
    box.hidden = false;
    box.innerHTML = journeyHtml();
    byId("travel-go").textContent = t("Arrive");
    redrawPlans();
    // the outcome is read where the focus goes; the buttons that were there have changed meaning
    byId("travel-summary").focus();
  }
  const placeOf = (r) => { const h = get(r.location); return nameOf(h && r.location !== JOURNEY.route.map ? h : get(r.table.parent) ?? get(JOURNEY.route.map)); };
  function journeyEntry(e) {
    const mob = e?.mob ? get(e.mob) : null;
    const creatures = mob ? (mob.creatures || []).slice(0, 6).map((c) => `${esc(c.count || 1)} × ${esc(clip(c.name, 40))}`).join(", ") : "";
    const link = mob ? `<button type="button" class="link" data-creature="${esc(mob.id)}">${esc(clip(nameOf(mob), 80))}</button>${creatures ? ` (${creatures})` : ""}` : "";
    return [link, e?.text ? inline(clip(e.text)) : ""].filter(Boolean).join(" · ");
  }
  // where "Stop" leaves the party: at the place of the encounter, or, on the start of the route, where it is
  function stopText(roll) {
    const place = stopPlace(JOURNEY.route, roll.step, (id) => get(id)?.type === "location" && id !== JOURNEY.route.map);
    return place === JOURNEY.route.from ? t("Stop: stay in {0}", clip(nameOf(get(HERE)), 40)) : t("Stop at {0}", clip(nameOf(get(place)), 40));
  }
  function journeyHtml() {
    const J = JOURNEY, items = J.results.flatMap(({ roll, result, n }, i) => (n ? [`<li class="enc">
      <div class="enc-head"><span class="enc-n">${n}</span> ${esc(t("after {0}", timeText(roll.hour / HOURS_A_DAY, t, ROOT.lang)))} · ${esc(clip(placeOf(roll), 80))} · <i>${esc(clip(nameOf(roll.table), 80))}</i></div>
      <div class="enc-text">${journeyEntry(result.entry)}</div>
      <button class="btn enc-stop" type="button" data-travel-stop="${i}">${esc(stopText(roll))}</button></li>`] : []));
    return `<p id="travel-summary" class="travel-len" tabindex="-1">${esc(summaryText(J.results.length, J.happened, ROOT.lang, t))}</p>${J.capped ? `<p class="travel-note">${esc(cappedText())}</p>` : ""}
      ${items.length ? `<ul class="travel-enc" aria-label="${esc(t("Encounters"))}">${items.join("")}</ul>` : ""}`;
  }
  // the numbers of the encounters, over the line: where the journey was at the hour of each
  function journeyMarks(proj) {
    const cells = routeCells(), whole = proj?.sf.form === "sphere" ? 7 : 2, marks = [];
    const lineOf = (pair) => (proj ? proj.line(pair) : flatLine(pair, SCENE_C));
    for (const { roll, n } of JOURNEY.results) {
      if (!n) continue;
      const share = shareOfStep(JOURNEY.hoursOf, roll.step, roll.hour);
      for (const spot of spotsAlong(lineOf([cells[roll.step - 1], cells[roll.step]]), share, whole)) marks.push({ n, ...spot });
    }
    // the two ends of the line, in sight: [point, -1 for the start, 1 for the end]
    const ends = routeLine(proj).flatMap((c) => [c.start && [c.start, -1], c.end && [c.end, 1]]).filter(Boolean);
    return marksSvg(marks, ends);
  }
  // the party goes, and what happened is kept in the state of play once it has moved; `index`: the encounter it stops at, or -1 to arrive
  let TRIP_END = -1e9; // when a trip last ended (performance.now)
  // the traveller of a `go`: the panel's pace, slow ground and swimming, and the hours of a day of travel
  const travelOf = () => ({ pace: { size: TRAV.pace.size, unit: TRAV.pace.unit }, day: HOURS_A_DAY, slow: TRAV.slow, swim: TRAV.swim });
  function finishJourney(index) {
    const J = JOURNEY, T = TRAVEL;
    if (!J || !T || !T.to) return;
    TRIP_END = performance.now();
    const upTo = index < 0 ? J.results.length - 1 : index;
    const done = J.results.slice(0, upTo + 1);
    const steps = index < 0 ? J.route.cells.length - 1 : J.results[index].roll.step;
    const trip = { from: T.from, travel: travelOf(), rolls: rollsOf(done), minutes: J.hoursOf.slice(0, steps + 1).reduce((a, b) => a + b, 0) * 60,
      encounters: done.flatMap(({ result, n, roll }) => (n ? [{ table: roll.table.id, entry: result.index }] : [])) };
    const place = index < 0 ? T.to : stopPlace(J.route, J.results[index].roll.step, (id) => get(id)?.type === "location" && id !== J.route.map);
    // a stop on the start of the route is a stop where the party is: it does not move
    settle(place, trip, index >= 0 && place === J.route.from);
  }
  // the party goes to a place, and the trip is written when it has gone; where it already is, the panel closes and only what the trip
  // brought is written. Cancelled (the question "Which way?"), nothing is written and the journey stays
  function settle(to, trip, stay) {
    if (stay || to === HERE) { runTrip(trip, false); return closeTravel(); }
    COMMIT = { trip, moving: false };
    arrive(to);
  }
  // the dice for a `go`: those the panel rolled where they fit the journey core makes, else new ones
  function rollsMatching(asks, rolled) {
    const random = typeof OPT.random === "function" ? OPT.random : cryptoRandom;
    return asks.map((ask, i) => {
      const r = rolled[i], c = ask.chance, brings = c && r?.chance >= 1 && r.chance <= c.of ? r.chance <= c.on : !c;
      const fits = r && r.table === ask.table && (c ? r.chance >= 1 && r.chance <= c.of : r.chance === undefined)
        && (ask.die && brings ? r.die >= 1 && r.die <= ask.die : r.die === undefined);
      return fits ? r : rollsFor([ask], random)[0];
    });
  }
  // the party moves to `to` (a `go`, of no time unless it is a trip: then with its route, its pace and its dice), and what a trip brought is written
  function moveParty(to, trip) {
    const p = party();
    if (!p) return;
    if (!trip) { if (p.place !== to) act({ do: "go", to, minutes: 0 }, { draw: false }); return; }
    if (p.place !== trip.from && p.place !== to) act({ do: "go", to: trip.from, minutes: 0 }, { draw: false });
    const j = PL.journey(GAME, { party: PID, to, travel: trip.travel });
    const go = j.error ? { do: "go", to, minutes: Math.round(trip.minutes * 1e6) / 1e6 } : { do: "go", to, travel: trip.travel, rolls: rollsMatching(j.rolls, trip.rolls) };
    if (act(go, { draw: false })) runTrip(trip, true);
  }
  // what a trip brought happens: an `encounter` for each entry that came up (the party's place is where it is now)
  function runTrip(trip, moved) {
    if (!trip) return;
    for (const e of trip.encounters || []) { const a = encounterAction(GAME, e.table, e.entry); if (a && !act(a, { draw: false })) break; }
    if (!moved) redrawGame();
  }
  function showCreature(id) {
    const o = get(id);
    if (!o) return;
    const dlg = byId("handout");
    dlg.setAttribute("aria-label", nameOf(o));
    dlg.querySelector(".handout-body").innerHTML = `<div class="creature-card">${renderObject(o)}</div>`;
    plainLinks(dlg.querySelector(".handout-body"));
    dlg.showModal();
  }
  // the line follows the route; it is drawn again only when the cells it goes through change (or `again`: a journey was dropped)
  function setRoute(route, fit, again) {
    const key = (r) => (r ? `${r.map}|${r.level}|${r.cells.map((c) => `${c.x},${c.y}`).join(";")}` : "");
    const same = key(route) === key(ROUTE);
    ROUTE = route;
    if (!same || again) redrawPlans();
    if (route && (fit || !same)) showRoute();
  }
  // all of the route in view when the map allows: the view moves, and zooms out, only as far as it must
  function showRoute() {
    const r = planArea(), d = SCENE.drawn;
    if (!ROUTE || !d || !isRouted(d.map, d.level) || !SCENE.box || !SCENE.scale || !r.width || !r.height) return;
    const rd = SCENE.round, cells = routeCells(), { base, min, max } = sceneScales(r);
    const seen = () => {
      const main = (rd ? project(rd.sf, SCENE_C, rd.centre).line(cells) : flatLine(cells, SCENE_C)).filter((c) => c.main);
      // the points as the screen has them, from the middle of the plan; whole: none is behind the globe
      return { pts: pointsOf(main).map(([x, y]) => turned([x - SCENE.box.cx, y - SCENE.box.cy], SCENE.angle)),
        whole: main.every((c) => c.start && c.end && c.pts.length === 1) };
    };
    let { pts, whole } = seen();
    const pan = rd?.globe ? [0, 0] : SCENE.pan, margin = 32 / SCENE.scale, hw = r.width / SCENE.scale / 2 - margin, hh = r.height / SCENE.scale / 2 - margin;
    if (whole && pts.every(([x, y]) => Math.abs(x - pan[0]) <= hw && Math.abs(y - pan[1]) <= hh)) return;
    if (rd?.globe) {
      // turn the globe to the middle of the route
      rd.centre = middle(rd.sf, cells);
      ({ pts, whole } = seen());
    }
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), globe = !!rd?.globe;
    const w = globe ? 2 * Math.max(...xs.map(Math.abs)) : Math.max(...xs) - Math.min(...xs);
    const h = globe ? 2 * Math.max(...ys.map(Math.abs)) : Math.max(...ys) - Math.min(...ys);
    // room round the route for the ring at each end
    const room = (n) => Math.max(n * 0.5, n - 64);
    const fits = Math.min(w ? room(r.width) / w : Infinity, h ? room(r.height) / h : Infinity) / base;
    SCENE.zoom = Math.max(min, Math.min(max, SCENE.zoom, fits));
    SCENE.pan = globe ? [0, 0] : [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    SCENE.home = false;
    fitScene();
  }
  // the main button: with rolls on the way, "Set out", then "Arrive"; else "Go there", which keeps the clock as it ends
  function goTravel() {
    if (!TRAVEL?.to) return;
    if (JOURNEY) return performance.now() - JOURNEY.at < 500 ? undefined : finishJourney(-1); // a double click on "Set out" is not "Arrive"
    if (TRAVEL.plan?.rolls.length) return setOut();
    TRIP_END = performance.now();
    const days = (ROUTE?.cells || []).reduce((a, c) => a + (c.days || 0), 0);
    COMMIT = { trip: { from: TRAVEL.from, travel: travelOf(), rolls: [], encounters: [], minutes: days * HOURS_A_DAY * 60 }, moving: false };
    arrive(TRAVEL.to);
  }
  // a place picked on the map: the one of the destinations it is, or is in
  function travelTarget(id) {
    for (let o = get(id); o; o = o.parent ? get(o.parent) : null) {
      if (o.id === TRAVEL.from) return null;
      if (TRAVEL.places.some((p) => p.id === o.id)) return o.id;
    }
    return null;
  }
  function chooseTravel(id) {
    if (!TRAVEL || !id) return;
    TRAVEL.to = id;
    byId("travel-to").value = TRAVEL.places.find((p) => p.id === id)?.label ?? "";
    refreshTravel(true);
  }
  // what is typed in the destination field: the place of that text, and none at once when it is no place's
  function typedDestination() {
    if (!TRAVEL) return;
    const place = TRAVEL.places.find((p) => p.label === byId("travel-to").value);
    if (place) { if (place.id !== TRAVEL.to) chooseTravel(place.id); } else if (TRAVEL.to) { TRAVEL.to = null; refreshTravel(false); }
  }

  // SVG pieces for one room, in units of `C` per cell, placed by its origin; squares or hexes
  function roomGeometry(room, C) {
    const sh = shapeOf(room);
    const round = PROJ && sh.surface && PROJ.map === drawnOn(room) ? PROJ : null;
    const o = room.origin || { x: 0, y: 0 };
    const P = ([x, y]) => [(x + o.x) * C, (y + o.y * sh.rowH) * C];
    const legend = room.legend || {};
    const terrain = room.terrain || {};
    const push = (m, g, v) => { if (!m.has(g)) m.set(g, []); m.get(g).push(v); };
    // edges shared with an unbounded neighbour, both sides unbounded: boundaries, not walls (§8.3, OWF 0.10)
    const nbAt = new Map();
    for (const n of CORE?.neighbours(room.id) || []) for (const e of n.edges) nbAt.set(`${e.x},${e.y},${e.dir}`, n.id);
    // between two parts of one group the boundary is fainter (§7.7, OWF 0.12)
    const myGroup = groupOf(room)?.id;
    // what the ground is (§7.6): its colour from OWF 0.10, and from 0.11 how it moves, drawn over it;
    // a part without one has its group's
    const ground = versionAtLeast("0.10") ? (CORE?.groundOf(room.id) ?? room.ground ?? null) : null;
    // the passages of each character (several from OWF 0.16, §8.2): glyph -> [{ id, edge, look, leaf }]
    // leaf: draws the opened door's leaf (one end only, when both are on one plan)
    const passesOf = new Map();
    const lookOf = new Map(), leafOf = new Map(); // passage id -> how it is drawn, whether it draws its leaf
    for (const [g, value] of Object.entries(legend)) {
      for (const id of DMShape.legendIds(value)) {
        const p = get(id);
        if (p?.type !== "passage") continue;
        const other = get(p.a === room.id ? p.b : p.a);
        push(passesOf, g, { id, edge: doorEdge(room, p) });
        lookOf.set(id, passageLook(p));
        leafOf.set(id, p.a === room.id || !(other?.origin && room.origin && mapIdOf(other) === mapIdOf(room) && DMShape.glyphsFor(other.legend, p.id).length > 0));
      }
    }
    // what a cell's ground is: a terrain kind, or a road (from 0.5, "_", §8.2)
    const road = versionAtLeast("0.5");
    // a cell holding a road passage is road too, so a short section of road still reads as one
    const groundOf = (g) => terrain[g] || (road && ((g === DMShape.ROAD && !(g in legend)) || DMShape.idsAt(legend, g).some((id) => get(id)?.nature === "road")) ? "road" : null);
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
    const floor = [], solid = [], walls = [], bounds = [], inner = [], doors = [], fl = [], lightCells = [];
    const closedDoors = [], leaves = [], secrets = [], knownD = []; // knownD: the cells of walled places, openD those of open ground by kind (colour), for the fog of a player's plan
    const openRoom = PLAYER && !!CORE && !CORE.bounded(room.id), openD = new Map(), openC = []; // openC: the centres of the open cells, which the fog never covers
    const cellsOf = new Map(); // glyph -> [[cx, cy]] centres
    const awayOf = new Map(); // "cx,cy" -> [dx, dy]: where the things of a cell that also has a passage in a wall stand, away from that wall
    const edgesOf = new Map(); // passage id -> [[mx, my]] door edge midpoints
    const doorEdges = new Map(); // passage id -> [{ a, b, c }] its door edges, and the centre of each one's cell
    const mean = (pts) => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    // all the cells of one kind are one path (a hex map of thousands of cells has a few dozen shapes, not
    // thousands of them); on a round map the path is drawn again at each move
    const grounds = new Map();
    const paint = (kind, d, asGround) => { const k = `${asGround ? 0 : 1}|${kind}`; grounds.set(k, (grounds.get(k) || "") + d); };
    let floorD = "";
    const flat = (x, y) => [{ pts: sh.corners(x, y).map(P), c: P(sh.centre(x, y)), near: true, twin: false }];
    const onRound = (x, y) => { const c = sh.mapCell(x, y); return c ? round.at(...c) : []; };
    sh.rows.forEach((r, y) => [...r].forEach((g, x) => { if (g !== " ") for (const { pts, c, near, twin } of round ? onRound(x, y) : flat(x, y)) {
      const d = `M${pts.map((q) => q.join(" ")).join("L")}Z`;
      if (PLAYER && (!openRoom || g === "#")) knownD.push(d);
      if (openRoom && g !== "#" && !twin) openC.push(c);
      if (g === "#") { solid.push(d); continue; }
      if (!twin) for (const [px, py] of pts) { x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py); }
      floorD += d;
      if (!round) lightCells.push([x + o.x, y + o.y, d]);
      const look = groundOf(g) || (g in legend ? groundAround(x, y) : null);
      if (openRoom) { const k = look && look !== "road" && look !== "difficult" ? look : ground; openD.set(k, (openD.get(k) || "") + d); }
      // a cell of another kind than its location's ground is drawn as that kind alone
      if (ground && (!look || look === "road" || look === "difficult")) paint(ground, d, true);
      if (look) paint(look, d, false);
      if (near && !twin) fl.push(c);
      if (near && !twin && g !== "." && !terrain[g] && g in legend) push(cellsOf, g, c);
      for (const dir of sh.dirs) {
        // a passage can be on an inner side, when its written direction puts it there (OWF 0.12)
        const here = (passesOf.get(g) || []).filter((q) => q.edge === dir);
        if (sh.inside(...sh.step(x, y, dir)) && !here.length) continue;
        if (round && !sh.mapStep(x, y, dir)) continue; // the side a pentagon does not have
        const side = sh.dirs.indexOf(dir), e = round ? [...pts[side], ...pts[(side + 1) % pts.length]] : null, f = round ? null : sh.edge(x, y, dir);
        const [ax, ay] = e ? [e[0], e[1]] : P([f[0], f[1]]), [bx, by] = e ? [e[2], e[3]] : P([f[2], f[3]]);
        // a player's plan: where open ground ends in what the party does not know, the edge is where the fog begins, not a wall
        const nb = nbAt.get(`${x},${y},${dir}`), open = !!nb || (PLAYER && !!CORE && !CORE.bounded(room.id));
        if (!here.length) { (!open ? walls : myGroup && groupOf(get(nb))?.id === myGroup ? inner : bounds).push(`M${ax} ${ay}L${bx} ${by}`); continue; }
        if (near && !twin) { const k = `${c[0]},${c[1]}`, a = awayOf.get(k) || [0, 0]; awayOf.set(k, [a[0] - ((ax + bx) / 2 - c[0]) / 2, a[1] - ((ay + by) / 2 - c[1]) / 2]); }
        // two passages on one side of a cell share the edge, side by side
        here.forEach((q, i) => {
          const k = (u) => (i + u) / here.length;
          const [sx, sy, ex, ey] = [ax + (bx - ax) * k(0), ay + (by - ay) * k(0), ax + (bx - ax) * k(1), ay + (by - ay) * k(1)];
          if (near && !twin) push(edgesOf, q.id, [(sx + ex) / 2, (sy + ey) / 2]);
          const look = lookOf.get(q.id), line = `M${sx} ${sy}L${ex} ${ey}`;
          // an opening on a boundary is the boundary itself (§8.9)
          if (look === "opening") { if (open) bounds.push(line); return; }
          if (look === "secret") { walls.push(line); secrets.push(line); return; }
          if (look === "other") { doors.push(line); return; }
          // a door fills its whole edge; the edges of one door are joined into openings below
          push(doorEdges, q.id, { a: [sx, sy], b: [ex, ey], c });
        });
      }
    } }));
    if (floorD) floor.push(`<path class="c-floor" d="${floorD}"/>`, ...[...grounds].sort(([a], [b]) => a.localeCompare(b)).flatMap(([k, d]) => kindPaths(k.slice(2), d, k[0] === "0")));
    // on a flat plan the lines between cells are drawn a second time, over the ground: each cell used to draw its own, so a
    // line between two cells was drawn twice and showed through a neighbour's ground
    if (floorD && !round) floor.push(`<path class="c-edges" d="${floorD}"/>`);
    // doors: one opening per run of joined edges. Closed, a line across it; opened, one leaf
    // for a one-cell door, or two leaves hinged at the two ends of a wider one (§8.9)
    for (const [id, edges] of doorEdges) {
      const look = lookOf.get(id);
      for (const run of doorRuns(edges)) {
        if (look === "door-closed") { closedDoors.push(...run.edges.map((e) => `M${e.a[0]} ${e.a[1]}L${e.b[0]} ${e.b[1]}`)); continue; }
        if (!leafOf.get(id)) continue;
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
      lightCells, lightD: round ? floorD : "", // the cells with their paths, for the shading by light (flat maps), and a round room's floor
      body: floor.join("") + [["c-solid", solid], ["c-bound c-inner", inner], ["c-bound", bounds], ["c-wall", walls], ["c-door", doors],
        ["c-door-closed", closedDoors], ["c-door-leaf", leaves], ["c-secret", secrets]].filter(([, d]) => d.length).map(([cls, d]) => `<path class="${cls}" d="${d.join("")}"/>`).join(""),
      // the label goes at the room's middle, or on its own cell nearest to it when that is not in it
      // (a ring, a crescent); a site's icon too, from OWF 0.13 (§7.4): before, always on a cell
      centre: fl.length ? (() => {
        const [mx, my] = mean(fl);
        const near = fl.reduce((b, p) => ((p[0] - mx) ** 2 + (p[1] - my) ** 2 < (b[0] - mx) ** 2 + (b[1] - my) ** 2 ? p : b), fl[0]);
        if (room.site && room.footprint && !room.shape && !versionAtLeast("0.13")) return near;
        const inCell = ([px, py]) => (sh.hex ? Math.hypot(px - mx, py - my) <= C / Math.sqrt(3) + C * 1e-3 : Math.abs(px - mx) <= C / 2 + 1e-6 && Math.abs(py - my) <= C / 2 + 1e-6);
        if (fl.some(inCell)) return [mx, my];
        if (!round) return near;
        // a sea round the world or a continent: where there is most of it, not at its edge
        const about = ([px, py]) => fl.filter(([qx, qy]) => Math.hypot(px - qx, py - qy) < 3.2 * C).length;
        return fl.map((q) => [q, about(q) - Math.hypot(q[0] - mx, q[1] - my) / (4 * C)]).reduce((b, q) => (q[1] > b[1] ? q : b), [near, -Infinity])[0];
      })() : [0, 0],
      drawn: x0 < x1,
      hidden: !!round && !fl.length, // behind the globe, or too near its rim to write on
      box: x0 < x1 ? { x0, y0, x1, y1 } : { x0: 0, y0: 0, x1: C, y1: C },
      cellsOf, edgesOf, awayOf, legend, mean, cells: fl, known: knownD.join(""), open: openD, openC,
    };
  }

  // the other places under the same parent that have a plan and a position, on the same level:
  // drawn around this one
  const placedKids = (P, way = []) => way.length > 50 || way.includes(P) ? [] : kids(P).flatMap((o) => (o.type !== "location" || o.template ? [] : isGroup(o) ? placedKids(o.id, [...way, P]) : (o.shape || isSiteMark(o)) && o.origin ? [o] : []));
  const sameLevel = (a, b) => (a.level ?? null) === (b.level ?? null);
  function neighbours(room) {
    if (!room.origin || !room.parent) return [];
    return placedKids(mapIdOf(room)).filter((o) => o.id !== room.id && sameLevel(o, room));
  }
  // what lies around the building a room is in: the places beside it on its own parent's plan, in
  // the building's frame (so they line up with its rooms)
  function surroundings(room) {
    const P = get(room.parent);
    // a site on one cell has its own grid, not its parent's: nothing lines up around it
    if (!room.origin || !P?.origin || !P.parent || isSiteMark(P) || CORE?.surfaceOf(mapIdOf(P))) return [];
    return placedKids(mapIdOf(P)).filter((o) => o.id !== P.id && sameLevel(o, P))
      .map((o) => ({ ...o, origin: { x: o.origin.x - P.origin.x, y: o.origin.y - P.origin.y } }));
  }
  // a site's icon over its cells (SPEC §7.4)
  const siteMark = (r, { centre: [x, y], hidden }) => r.site && !hidden ? `<button class="site-mk" data-ax="${x}" data-ay="${y}" data-go="${esc(r.id)}" data-tip="${esc(`<b>${esc(nameOf(r))}</b>`)}" aria-label="${esc(nameOf(r))}">${icon(ICONS[`site-${r.site}`] ? `site-${r.site}` : "site-village")}</button>` : "";

  // a group's name once over each stretch of its unnamed parts (SPEC §7.7, OWF 0.12): [{ G, at }]
  function groupLabels(list) {
    const byGroup = new Map();
    for (const it of list) if (isPart(it.r)) { const G = namedGroup(it.r); if (!byGroup.has(G.id)) byGroup.set(G.id, []); byGroup.get(G.id).push(it); }
    const out = [];
    for (const [gid, items] of byGroup) {
      const of = new Map(items.map((i) => [i.r.id, i])), seen = new Set();
      for (const it of items) {
        if (seen.has(it.r.id)) continue;
        const run = [], queue = [it];
        seen.add(it.r.id);
        while (queue.length) {
          const x = queue.pop();
          run.push(x);
          for (const n of CORE.neighbours(x.r.id)) if (of.has(n.id) && !seen.has(n.id)) { seen.add(n.id); queue.push(of.get(n.id)); }
        }
        const pts = run.flatMap((x) => x.g.cells);
        if (!pts.length) continue;
        const mx = pts.reduce((a, p) => a + p[0], 0) / pts.length, my = pts.reduce((a, p) => a + p[1], 0) / pts.length;
        // its cells from the middle out: the first is where the name goes, the others where it may
        // move to when another name is in the way (declutter)
        const byNear = [...pts].sort((p, q) => (p[0] - mx) ** 2 + (p[1] - my) ** 2 - ((q[0] - mx) ** 2 + (q[1] - my) ** 2));
        const step = Math.max(1, Math.floor(byNear.length / 8));
        out.push({ G: get(gid), at: byNear[0], alts: byNear.filter((_, i) => i && i % step === 0).slice(0, 8) });
      }
    }
    return out;
  }
  const groupLabelSvg = (list) => `<g class="grp-labels">${groupLabels(list).map(({ G, at: [x, y], alts }) => `<g data-upright data-cx="${x}" data-cy="${y}"><text class="nb-label grp-label" x="${x}" y="${y}" data-at="${x},${y}" data-alts="${alts.map((p) => p.join(",")).join(";")}" text-anchor="middle" dominant-baseline="middle">${esc(short(nameOf(G), 28))}</text></g>`).join("")}</g>`;

  // ---------- levels stacked on one grid (SPEC §8.6, from OWF 0.8) ----------
  // A place's levels, from the bottom up, when it declares them; the rooms of the other levels are
  // drawn faded behind the level shown, or not at all with "only this level".
  const levelsOf = (P) => { const ls = get(P)?.levels; return Array.isArray(ls) && ls.length > 1 ? ls : null; };
  const LEVEL_VIEW = { only: true, inside: new Map() }; // inside: place id -> the level key shown
  function otherLevels(room, P = mapIdOf(room)) {
    if (!levelsOf(P) || LEVEL_VIEW.only) return [];
    return placedKids(P).filter((o) => o.id !== room?.id && room && !sameLevel(o, room));
  }
  // the level a place holding stacked rooms opens on: the one with a way out of it, else the lowest
  function startLevel(P) {
    const ls = levelsOf(P), rooms = placedKids(P);
    const out = rooms.find((r) => W.passages.some((p) => (p.a === r.id && !isWithin(p.b, P)) || (p.b === r.id && !isWithin(p.a, P))));
    return out?.level ?? ls[0].key;
  }
  // the room of level `key` under room's centre cell, else that level's first room
  function roomOnLevel(P, key, from) {
    const rooms = placedKids(P).filter((o) => o.level === key);
    if (!rooms.length) return null;
    const sh = from && shapeOf(from);
    if (sh) {
      const cells = [];
      sh.rows.forEach((r, y) => [...r].forEach((g, x) => { if (sh.inside(x, y)) cells.push([x + from.origin.x, y + from.origin.y]); }));
      const [cx, cy] = cells.length ? cells[Math.floor(cells.length / 2)] : [from.origin.x, from.origin.y];
      const under = rooms.find((r) => { const rs = shapeOf(r); const [x, y] = [cx - r.origin.x, cy - r.origin.y]; return rs && rs.inside(x, y); });
      if (under) return under;
    }
    return rooms[0];
  }
  // the levels control, on a plan of stacked rooms
  function renderLevels() {
    const nav = byId("levels");
    let P = null, current = null;
    if (SCENE.kind === "plan") { const r = get(SCENE.loc); if (r?.origin && levelsOf(mapIdOf(r))) { P = mapIdOf(r); current = r.level; } }
    else if (SCENE.kind === "inside" && levelsOf(SCENE.loc)) { P = SCENE.loc; current = LEVEL_VIEW.inside.get(P) ?? startLevel(P); }
    if (!P || (STAY && SCENE.kind === "plan")) { nav.hidden = true; nav.innerHTML = ""; return; } // on a plan a level is another room
    nav.hidden = false;
    nav.dataset.place = P;
    nav.innerHTML = `<div class="levels-title">${t("Levels")}</div>
      <ol>${[...levelsOf(P)].reverse().map((l) => `<li><button type="button" data-level="${esc(l.key)}"${l.key === current ? ' aria-current="true"' : ""}>${esc(l.name || l.key)}</button></li>`).join("")}</ol>
      <label class="levels-only" title="${t("Hide the rooms of the other levels")}"><input type="checkbox" data-level-only${LEVEL_VIEW.only ? " checked" : ""}> ${t("Only this level")}</label>`;
  }
  function pickLevel(key) {
    const P = byId("levels").dataset.place;
    if (!P) return;
    if (SCENE.kind === "plan") {
      const here = get(SCENE.loc);
      if (here?.level === key) return;
      const r = roomOnLevel(P, key, here);
      if (r) go(r.id);
    } else {
      LEVEL_VIEW.inside.set(P, key);
      renderInside(get(P), placedInside(get(P)));
    }
  }

  const SCENE_C = 10;          // svg units per cell
  const MAX_CELL_PX = 40;      // a small room never opens larger than this
  const MAX_MAP_CELL_PX = 80;  // nor do the places inside a place, which open filling the plan area
  const ZOOM_CELL_PX = 120;    // the closest zoom of a plan
  const FAR_MIN_PX = 16;       // below this cell size, the other rooms' markers are hidden
  // what the plan area shows: a floor plan ("plan") or the graph of the level ("graph").
  // box: the view a place opens with; full: everything drawn (the farthest zoom); fill: it opens
  // filling the plan area, not showing all of the box; focus: the point it opens on (else the middle);
  // zoom: 1 at the opening view; pan: the view's shift, in plan units; home: not moved by hand yet
  const SCENE = { kind: null, loc: null, level: null, box: null, full: null, fill: false, focus: null, angle: 0, maxPx: Infinity, zoom: 1, pan: [0, 0], home: true, scale: 0, round: null, drawn: null, inset: 0 };
  const boxOf = ({ x0, y0, x1, y1 }) => ({ cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 });
  const unionOf = (boxes) => ({ x0: Math.min(...boxes.map((b) => b.x0)), y0: Math.min(...boxes.map((b) => b.y0)), x1: Math.max(...boxes.map((b) => b.x1)), y1: Math.max(...boxes.map((b) => b.y1)) });

  // the real size of one cell of a place's grid, in metres; 0 when it has none that can be told
  const GRID_METRES = { ft: 0.3048, m: 1, mi: 1609.344, km: 1000 };
  function cellMetres(id) {
    const g = id && get(id) ? gridOf(id) : null;
    return g && g.size > 0 && Object.hasOwn(GRID_METRES, g.unit) ? g.size * GRID_METRES[g.unit] : 0;
  }
  // two places with the same parent: moving between them keeps the zoom
  const siblings = (a, b) => !!a?.parent && a.parent === b?.parent;
  const bothDrawn = (before) => !!before.scale && before.kind !== "graph" && SCENE.kind !== "graph";
  // the scale of the view before, for the place now opening: the same metres to a pixel when both
  // grids have a size, else the same pixels to a cell
  function keptScale(before, loc) {
    const was = cellMetres(before.loc), now = cellMetres(loc);
    return was && now ? before.scale * now / was : before.scale;
  }
  // between siblings the zoom is kept, and only lowered for a place that does not fit at it: never raised
  function siblingZoom(before, r) {
    if (SCENE.round?.globe || !bothDrawn(before) || !siblings(get(before.loc), get(SCENE.loc))) return null;
    const { base } = sceneScales(r);
    const [, , w, h] = fitBox(SCENE.box, SCENE.angle), share = SCENE.fill ? 0.94 : 0.86;
    const kept = keptScale(before, SCENE.loc), fits = kept <= (r.width * share) / w && kept <= (r.height * share) / h;
    // lost in the middle of the screen at that scale (cells of very different sizes): as for any other move
    if (fits && w * kept < r.width * 0.3 && h * kept < r.height * 0.3) return null;
    SCENE.low = (fits ? kept : Math.min(kept, base)) / base; // the farthest zoom of this place goes down to it
    return SCENE.low;
  }
  // the zoom a place opens at when it is not the same place: that of the siblings' rule, else the same
  // zoom as before when the place fits at it, and is not lost in the middle of the screen, on the same grid
  function openingZoom(before, r) {
    const kept = siblingZoom(before, r);
    if (kept !== null) return kept;
    const comparable = before.scale && before.grid !== null && before.kind && before.kind !== "graph" && SCENE.kind !== "graph"
      && before.grid === JSON.stringify(gridOf(SCENE.loc) ?? null);
    if (!comparable) return 1;
    const [, , w, h] = fitBox(SCENE.box, SCENE.angle);
    const fits = w * before.scale <= r.width * 0.94 && h * before.scale <= r.height * 0.94;
    const seen = w * before.scale >= r.width * 0.3 || h * before.scale >= r.height * 0.3;
    return fits && seen ? before.scale / sceneScales(r).base : 1;
  }
  // a new view: another place opens centred on it, at the zoom of the view before when it fits on
  // the screen at that zoom and is drawn on the same grid, else at its opening zoom; the same place
  // keeps its view
  function setScene(s) {
    const same = SCENE.loc === s.loc && SCENE.kind === s.kind;
    // moving to another place drawn on the same map: the view glides there from where it was
    const was = SCENE.loc && get(SCENE.loc), now = get(s.loc);
    let glide = !same && SCENE.kind === "plan" && s.kind === "plan" && SCENE.box && SCENE.scale && SCENE.angle === s.angle
      && was?.origin && now?.origin && mapIdOf(was) === mapIdOf(now) && (was.level ?? null) === (now.level ?? null)
      ? { cx: SCENE.box.cx + SCENE.pan[0], cy: SCENE.box.cy + SCENE.pan[1], scale: SCENE.scale } : null;
    // round the same cylinder or globe, whatever was shown of it: it turns, the short way
    const was0 = SCENE.round;
    if (!same && was0 && s.round?.map === was0.map && SCENE.box && SCENE.scale && SCENE.angle === s.angle) {
      const [px, py] = turned(SCENE.pan, -SCENE.angle);
      glide = { round: was0.centre, at: [SCENE.box.cx + px, SCENE.box.cy + py], scale: SCENE.scale };
    }
    const before = { kind: SCENE.kind, scale: SCENE.scale, loc: SCENE.loc, grid: SCENE.loc && get(SCENE.loc) ? JSON.stringify(gridOf(SCENE.loc) ?? null) : null };
    Object.assign(SCENE, { level: null, maxPx: Infinity, fill: false, focus: null, round: null, drawn: null }, s);
    if (!same) {
      SCENE.zoom = 1;
      SCENE.low = undefined;
      SCENE.home = true;
      const r = planArea(); // the part beside the travel panel, as fitScene draws in it
      if (r.width && r.height) SCENE.zoom = openingZoom(before, r);
      SCENE.zoom0 = SCENE.zoom;
    }
    // moving to a place on another map: a zoom through it, from the plan as it was (viewer 0.12.1)
    const through = !same && !glide && PREV && PREV.loc !== s.loc ? PREV : null;
    PREV = null;
    fitScene(undefined, glide, through);
  }

  // a passage whose two ends are on this plan but apart (a tunnel running a mile under the hills):
  // three dots on the line between them, with its length beside the middle one (§8.9, OWF 0.13).
  // They say the ends are joined, not where it goes
  function apartDots(drawn) {
    const geoOf = new Map(drawn.map(({ r, g }) => [r.id, { r, g }]));
    const done = new Set(), out = [];
    for (const { r, g } of drawn) {
      for (const [glyph, id] of Object.entries(r.legend || {}).flatMap(([k, v]) => DMShape.legendIds(v).map((i) => [k, i]))) {
        const p = get(id);
        if (p?.type !== "passage" || done.has(p.id)) continue;
        const o = geoOf.get(p.a === r.id ? p.b : p.a);
        const og = o ? DMShape.glyphsFor(o.r.legend, p.id) : [];
        if (!og.length) continue;
        done.add(p.id);
        const [ax, ay] = g.mean(DMShape.glyphsFor(r.legend, p.id).flatMap((k) => g.cellsOf.get(k) || [])), [bx, by] = o.g.mean(og.flatMap((k) => o.g.cellsOf.get(k) || []));
        if (!Number.isFinite(ax + ay + bx + by) || Math.hypot(bx - ax, by - ay) <= SCENE_C * 1.8) continue;
        const len = typeof p.length === "string" && p.length ? p.length : "";
        const tip = `<b>${esc(nameOf(p))}</b><br>${esc(nameOf(get(p.a)))} ↔ ${esc(nameOf(get(p.b)))}${len ? `<br>${esc(len)}` : ""}`;
        const hidden = stillHidden(p) ? " check" : "";
        for (const k of [0.25, 0.5, 0.75])
          out.push(`<span class="mk apart t-passage${hidden}" data-ax="${ax + (bx - ax) * k}" data-ay="${ay + (by - ay) * k}" data-tip="${esc(tip)}" aria-label="${esc(`${nameOf(p)}${len ? `, ${len}` : ""}`)}">${k === 0.5 && len ? `<span class="apart-len">${esc(len)}</span>` : ""}</span>`);
      }
    }
    return out.join("");
  }

  // the room in the centre of the screen, the other rooms of its parent around it, markers on the
  // cells and exit icons on its doors; hovering a marker shows its card on the right
  function renderScene(loc) {
    const C = SCENE_C;
    const map = drawnOn(loc), level = loc.level ?? null;
    const round = roundView(map, "plan", loc.id, [loc]);
    // with a route on this map the names go over its line, as on a round map
    const lined = !!round || isRouted(map, level);
    const geometry = () => {
      const of = (list) => list.map((r) => ({ r, g: roomGeometry(r, C) }));
      return { here: roomGeometry(loc, C), around: of(neighbours(loc)), others: of(otherLevels(loc)), outside: of(surroundings(loc)) };
    };
    let geo = geometry();
    const angle = -90 * (PLAY.rot || 0);
    // a globe is turned to have the place in its middle; kept by hand elsewhere, it may be out of sight
    const size = round?.globe ? globeSize([loc], round) : null;
    const box = size ?? boxOf(geo.here.box);
    const full = round?.globe ? boxOf(globeBox(round.sf)) : boxOf(unionOf([geo.here.box, ...[geo.around, geo.others, geo.outside].flat().map((a) => a.g.box)]));
    const showSeen = !PLAYER && (PLAY.game || VISITED.size > 0);
    const seen = (r) => !isHub(r) && !isGroup(r) && [...VISITED].some((v) => isWithin(v, r.id));
    // hubs and groups are never visited as such: neither ticked nor faded
    const seenClass = (r) => (!showSeen || isHub(r) || isGroup(r) ? "" : seen(r) ? " visited" : " unvisited");
    const label = (r, g) => { const [x, y] = g.centre; return g.hidden ? "" : `<g data-upright data-cx="${x}" data-cy="${y}"><text class="nb-label" x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle">${showSeen && seen(r) ? "✓ " : ""}${flag(r.id)}${esc(short(nameOf(r), 28))}</text></g>`; };
    const draw = () => {
      const { here, around, others, outside } = geo;
      const L = lightLayer(map, level), veil = (r, g) => veilOf(L, r, g);
      let OL = null;
      // the surroundings of a building lie on its parent's map, in the building's frame: they are shaded by the light of that map
      const B = outside.length ? get(loc.parent) : null;
      if (B) OL = lightLayer(mapIdOf(B), B.level ?? null);
      byId("light-trunc").hidden = !(L?.truncated || OL?.truncated); // the note shows when either plan was cut short, and goes otherwise
      const outVeil = (r, g) => veilOf(OL && !OL.round ? { at: (x, y) => OL.at(x + B.origin.x, y + B.origin.y) } : null, r, g);
      return {
        body: `${globeDisc(round, "globe-back")}${outside.map(({ r, g }) => `<g class="nb outside${r.site ? " site" : ""}${seenClass(r)}" data-go="${esc(r.id)}" data-nb="${esc(r.id)}">${g.body}${outVeil(r, g)}${lined || r.site || isPart(r) ? "" : label(r, g)}</g>`).join("")}
        ${others.map(({ r, g }) => `<g class="nb other-level" data-go="${esc(r.id)}" data-nb="${esc(r.id)}">${g.body}</g>`).join("")}
        ${around.map(({ r, g }) => `<g class="nb${r.site ? " site" : ""}${seenClass(r)}" data-go="${esc(r.id)}" data-nb="${esc(r.id)}">${g.body}${veil(r, g)}${lined || r.site || isPart(r) ? "" : label(r, g)}</g>`).join("")}
        <g class="here-room">${here.body}${veil(loc, here)}</g>${PLAYER ? fogLayer(`${map}|${level}`, [here, ...around, ...others, ...outside].map((a) => a.g || a), full, round) : ""}${globeDisc(round, "globe-shade")}${routeSvg(map, level)}${lined ? namesOver([...outside, ...around], seenClass, label) : ""}${routeMarks(map, level)}
        ${isPart(loc) || here.hidden ? "" : hereLabel(loc, here, C)}
        ${groupLabelSvg([...around, { r: loc, g: here }].filter((x) => !x.g.hidden))}`,
        marks: `${outside.map(({ r, g }) => siteMark(r, g)).join("")}${around.filter((x) => !x.g.hidden).map(({ r, g }) => siteMark(r, g) + farMarks(r, g, mapIdOf(loc)) + pinMarks(r, g.centre)).join("")}${here.hidden ? "" : sceneMarks(loc, here) + pinMarks(loc, here.centre)}${apartDots([{ r: loc, g: here }, ...around, ...outside].filter((x) => !x.g.hidden))}`,
      };
    };
    if (round) round.draw = () => { geo = geometry(); return draw(); };
    const first = draw();
    byId("plan").innerHTML = `<svg class="scene-svg${round ? " round" : ""}" preserveAspectRatio="xMidYMid meet">
      ${GLOBE_LIGHT}<g data-spin data-cx="${box.cx}" data-cy="${box.cy}">${first.body}</g></svg>
      <div class="marks">${first.marks}</div>
      <div class="plan-tip" hidden></div>`;
    setScene({ kind: "plan", loc: loc.id, box, full, angle, maxPx: MAX_CELL_PX / SCENE_C, round, drawn: { map, level } });
    renderLevels();
  }
  // the size of some places as a globe turned to them shows them, round the middle of the globe
  function globeSize(places, round) {
    const kept = PROJ;
    PROJ = { map: round.map, ...project(round.sf, SCENE_C, round.home) };
    const { x0, y0, x1, y1 } = unionOf(places.map((p) => roomGeometry(p, SCENE_C)).filter((g) => g.drawn).map((g) => g.box));
    PROJ = kept;
    const w = 2 * Math.max(Math.abs(x0), Math.abs(x1)), h = 2 * Math.max(Math.abs(y0), Math.abs(y1));
    return { cx: 0, cy: 0, w, h };
  }

  // the places inside a place without a plan, when every one of them has a plan and a position:
  // their plans assembled (the vale's sectors, a keep's floors…)
  // a place with levels shows them, over its own plan if it has one (SPEC §13.6)
  function placedInside(loc) {
    if (levelsOf(loc.id) && placedKids(loc.id).length) return placedKids(loc.id);
    const rooms = kids(loc.id).filter((o) => o.type === "location" && !o.template);
    if (!versionAtLeast("0.12")) return rooms.length && rooms.every((r) => (r.shape || isSiteMark(r)) && r.origin) ? rooms : null;
    // from OWF 0.12: through groups (§7.7); a place not on the map, entered from one that is (a cave
    // under a hill), is drawn as that entrance
    const placed = placedKids(loc.id);
    if (!placed.length) return null;
    const onMap = (id) => placed.some((r) => isWithin(id, r.id));
    const ok = rooms.every((r) => placed.includes(r) || (isGroup(r) && placedKids(r.id).length)
      || W.passages.some((p) => (isWithin(p.a, r.id) && onMap(p.b)) || (isWithin(p.b, r.id) && onMap(p.a))));
    return ok ? placed : null;
  }
  function renderInside(loc, rooms) {
    // stacked levels: the one shown, the others faded behind it
    const key = levelsOf(loc.id) ? LEVEL_VIEW.inside.get(loc.id) ?? startLevel(loc.id) : null;
    const shown = key === null ? rooms : rooms.filter((r) => r.level === key);
    const behind = key === null || LEVEL_VIEW.only ? [] : rooms.filter((r) => r.level !== key);
    // it opens on the place the party comes from; a round map, else on the place one enters it by
    const from = CAME_FROM && shown.find((r) => isWithin(CAME_FROM, r.id));
    // and a group on all of it, on the map it is a part of
    const map = isGroup(loc) ? drawnOn(shown[0]) : loc.id, part = map !== loc.id;
    const opens = from || shown.find((r) => loc.entry && isWithin(loc.entry, r.id)) || shown[0];
    const round = roundView(map, "inside", loc.id, part ? shown : [opens].filter(Boolean));
    const lined = !!round || isRouted(map, key);
    const geometry = () => {
      const of = (list) => list.map((r) => ({ r, g: roomGeometry(r, SCENE_C) }));
      // its own plan, under every level, at (0, 0) of its grid
      return { parts: of(shown), others: of(behind), base: loc.shape ? roomGeometry(round ? loc : { ...loc, origin: { x: 0, y: 0 } }, SCENE_C) : null };
    };
    let geo = geometry();
    const full = round?.globe && part ? globeSize(shown, round) : boxOf(round?.globe ? globeBox(round.sf) : unionOf([...geo.parts, ...geo.others, ...(geo.base ? [{ g: geo.base }] : [])].map((p) => p.g.box)));
    const showSeen = !PLAYER && (PLAY.game || VISITED.size > 0);
    const seen = (r) => !isHub(r) && !isGroup(r) && [...VISITED].some((v) => isWithin(v, r.id));
    // hubs and groups are never visited as such: neither ticked nor faded
    const seenClass = (r) => (!showSeen || isHub(r) || isGroup(r) ? "" : seen(r) ? " visited" : " unvisited");
    const label = (r, g) => { const [x, y] = g.centre; return g.hidden ? "" : `<g data-upright data-cx="${x}" data-cy="${y}"><text class="nb-label" x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle">${showSeen && seen(r) ? "✓ " : ""}${flag(r.id)}${esc(short(nameOf(r), 28))}</text></g>`; };
    const draw = () => {
      const { parts, others, base } = geo;
      const L = lightLayer(map, key), veil = (r, g) => veilOf(L, r, g);
      byId("light-trunc").hidden = !L?.truncated;
      return {
        body: `${globeDisc(round, "globe-back")}${base ? `<g class="inside-base">${base.body}${veil(loc, base)}</g>` : ""}
        ${others.map(({ r, g }) => `<g class="nb other-level" data-go="${esc(r.id)}" data-nb="${esc(r.id)}">${g.body}</g>`).join("")}
        ${parts.map(({ r, g }) => `<g class="nb${r.site ? " site" : ""}${seenClass(r)}" data-go="${esc(r.id)}" data-nb="${esc(r.id)}">${g.body}${veil(r, g)}${lined || r.site || isPart(r) ? "" : label(r, g)}</g>`).join("")}
        ${PLAYER ? fogLayer(`${map}|${key}`, [...parts, ...others].map((a) => a.g).concat(base ? [base] : []), full, round) : ""}${globeDisc(round, "globe-shade")}${routeSvg(map, key)}${lined ? namesOver(parts, seenClass, label) : ""}${routeMarks(map, key)}${groupLabelSvg(parts.filter((x) => !x.g.hidden))}`,
        marks: `${parts.filter((x) => !x.g.hidden).map(({ r, g }) => siteMark(r, g) + farMarks(r, g, loc.id) + pinMarks(r, g.centre)).join("")}${pinMarks(loc, full ? [full.cx, full.cy] : [0, 0], true)}${apartDots(parts.filter((x) => !x.g.hidden))}`,
      };
    };
    if (round) round.draw = () => { geo = geometry(); return draw(); };
    const first = draw(), focus = from && !round?.globe ? geo.parts.find(({ r }) => r === from).g.centre : null;
    byId("plan").innerHTML = `<svg class="scene-svg inside-svg${round ? " round" : ""}" preserveAspectRatio="xMidYMid meet">
      ${GLOBE_LIGHT}<g data-spin data-cx="${full.cx}" data-cy="${full.cy}">${first.body}</g></svg>
      <div class="marks">${first.marks}</div>
      <div class="plan-tip" hidden></div>`;
    // it opens filling the plan area, on the place the party comes from; zooming out shows all of it
    setScene({ kind: "inside", loc: loc.id, box: full, full: round?.globe ? boxOf(globeBox(round.sf)) : full, fill: !round?.globe && !(round && part), focus, angle: -90 * (PLAY.rot || 0), maxPx: MAX_MAP_CELL_PX / SCENE_C, round, drawn: { map, level: key } });
    renderLevels();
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
      renderLevels();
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
    renderLevels();
  }

  // a place's own plan: its plan, the places inside it, or the graph of its level
  function renderPlan(loc) {
    const planned = !!loc.shape;
    const onMap = !planned && isSiteMark(loc) && !hasPlaces(loc.id) && !!CORE.surfaceOf(mapIdOf(loc));
    const placed = (!planned || levelsOf(loc.id)) && placedInside(loc);
    if (placed) renderInside(loc, placed); else if (planned || onMap) renderScene(loc); else renderGraph(loc);
  }

  // after a door opens or closes, or a hidden passage is found: the plan redraws, keeping its view
  function redrawPlans() {
    ROOT.querySelectorAll("[data-door]").forEach((b) => { const p = get(b.dataset.door); if (p) b.checked = isOpen(p); });
    if (SCENE.kind === "plan" && ROOT.querySelector("#plan .scene-svg")) renderScene(get(SCENE.loc));
    else if (SCENE.kind === "inside") renderInside(get(SCENE.loc), placedInside(get(SCENE.loc)));
    else if (SCENE.kind === "graph") renderGraph(get(SCENE.loc));
    if (HERE) updateLight(); // the light changes with a door, a lamp, the time of day
  }

  // the page's pins (options.pins): on each drawn place that is, or holds, the pinned location
  const allPins = () => OPT.pins || [];
  const flag = (id) => (PLAYER && id === PARTY ? "⚑ " : ""); // the party's place is marked in its name
  const pinsIn = (r, exact) => allPins().filter((p) => p && p.location && get(p.location) && (exact ? p.location === r.id : isWithin(p.location, r.id)));
  // a pin with `marker: true` is a plain icon, centred on the place (`mid`, or the pin's point): no button, no tooltip (a title would
  // need the pointer), no click and no focus; its words are its aria-label. A click goes through to what is under it
  const pinMarks = (r, [x, y], exact, mid = [x, y]) => pinsIn(r, exact).map((p) => {
    const text = p.title || `${p.label ? `${p.label}: ` : ""}${nameOf(get(p.location))}`;
    if (p.marker === true) return `<span class="pin marker" role="img" data-ax="${mid[0]}" data-ay="${mid[1]}" aria-label="${esc(text)}">${p.label ? esc(p.label) : icon("pin")}</span>`;
    return `<button class="pin" data-ax="${x}" data-ay="${y}" data-go="${esc(p.location)}" title="${esc(text)}">${icon("pin")}${p.label ? `<span>${esc(p.label)}</span>` : ""}</button>`;
  }).join("");

  // what a marker is, in a few words, for the box shown on hover
  const ATTITUDE = { friendly: "friendly", neutral: "neutral", hostile: "hostile" };
  function markTip(o, check) {
    const name = `<b>${esc(nameOf(o))}</b>`;
    let what = "";
    if (o.type === "npc") what = t(ATTITUDE[o.attitude] || "neutral");
    else if (o.type === "mob") {
      const cs = o.creatures || [];
      const n = cs.reduce((a, c) => a + (c.count || 1), 0);
      if (cs.length === 1 && n > 1) what = `${n} × ${cs[0].name}`;
      else if (cs.length > 1) what = `${t("{0} creatures", n)}: ${cs.map((c) => `${c.count || 1} × ${c.name}`).join(", ")}`;
    } else if (o.type === "loot") {
      const it = o.items || [], coins = Object.entries(o.coins || {}).map(([k, v]) => `${v} ${k}`);
      const n = it.reduce((a, i) => a + (i.count || 1), 0);
      if (n > 1 || (it.length && coins.length) || (o.name && (it.length || coins.length)))
        what = [n ? (n === 1 ? it[0].name : t("{0} items", n)) : "", ...coins].filter(Boolean).join(", ");
    }
    if (!what && o.type !== "npc") what = TYPE_LABELS[o.type] || "";
    const hidden = check !== undefined ? `<br><i>${esc(t("to be discovered"))}${check ? ` (${esc(typeof check === "string" ? check : t("{0} DC {1}", check.skill, check.dc))})` : ""}</i>` : "";
    return `${name}${what ? `<br>${esc(what)}` : ""}${hidden}`;
  }

  // what one character of the legend puts in the middle of its cells: its objects, and its passages that
  // are not on a wall (stairs, a trapdoor). Several share the cell side by side (OWF 0.16, §8.2): `data-n`
  // of them, this one the `data-i`th, which placeMarks turns into a size and a shift
  function slotsOf(geo, g) {
    return DMShape.idsAt(geo.legend, g).filter((id) => { const o = get(id); return o && (o.type !== "passage" || !geo.edgesOf.get(id)?.length); });
  }
  // the middle of a cell for what stands in it: moved away from the wall where a passage of the cell is drawn
  const stand = (geo, [x, y]) => { const [dx, dy] = geo.awayOf.get(`${x},${y}`) || [0, 0]; return [x + dx, y + dy]; };
  const standing = (geo, glyphs) => { const cs = glyphs.flatMap((k) => geo.cellsOf.get(k) || []).map((c) => stand(geo, c)); return cs.length ? cs : [[0, 0]]; };
  // where an exit's marker goes: on its wall edges, else in the middle of the cells it stands in. An id under
  // several characters is drawn once per character, each with the slot it has among that character's own
  // things, so one single character gives one place, as before
  function exitSpots(geo, id) {
    const edges = geo.edgesOf.get(id);
    const glyphs = DMShape.glyphsFor(geo.legend, id);
    if (edges?.length) return glyphs.length ? [{ at: geo.mean(edges), slots: [] }] : [];
    return glyphs.map((g) => ({ at: geo.mean(standing(geo, [g])), slots: slotsOf(geo, g) }));
  }
  const slotAttr = (slots, id) => (slots.length > 1 && slots.includes(id) ? ` data-n="${slots.length}" data-i="${slots.indexOf(id)}"` : "");

  // HTML markers anchored to plan coordinates (they stay level when the plan turns)
  function sceneMarks(loc, geo) {
    const out = [];
    const q = viewQ(loc.id);
    for (const [g, pts] of geo.cellsOf) {
      const slots = slotsOf(geo, g);
      for (const o of DMShape.idsAt(geo.legend, g).map(get)) {
      if (!o || o.type === "passage") continue;
      const check = needsCheck(o) ? checkOf(o) : null;
      const tip = `${TYPE_LABELS[o.type]}: ${nameOf(o)}${sourceTip(o)}${needsCheck(o) ? ` — ${t("to be discovered")}${check ? ` (${typeof check === "string" ? check : t("{0} DC {1}", check.skill, check.dc)})` : ""}` : ""}`;
      for (const [x, y] of pts.map((c) => stand(geo, c))) {
        out.push(`<button class="mk t-${esc(o.type)}${needsCheck(o) ? " check" : ""}${flagged(`${o.id}:found`) ? " found" : ""}${isDone(o) ? " done" : ""}${sourceOf(o) ? (isLit(o) ? " src-lit" : " src-out") : ""}" data-ax="${x}" data-ay="${y}"${slotAttr(slots, o.id)} data-mark="obj:${esc(o.id)}" data-mk-id="${esc(o.id)}" data-tip="${esc(markTip(o, needsCheck(o) ? check : undefined))}" aria-label="${esc(tip)}">${icon(ICONS[o.type] ? o.type : "fixture")}</button>`);
      }
      }
    }
    const drawnNext = new Set(neighbours(loc).map((r) => r.id));
    for (const x of exitsOf(loc.id)) {
      // an opening onto a room drawn next to this one is just open floor: no mark (§8.9)
      if (x.p.nature === "opening" && drawnNext.has(x.other) && !stillHidden(x.p)) continue;
      const cell = screenCell(x.side.direction, q);
      for (const { at: [ax, ay], slots } of exitSpots(geo, x.p.id)) {
        out.push(exitIcon(x, cell, `data-ax="${ax}" data-ay="${ay}"${slotAttr(slots, x.p.id)} data-mark="exit:${esc(x.p.id)}:${x.here}"`));
      }
    }
    return out.join("");
  }

  // the other rooms' contents, faded: clicking one goes to its room, with it shown. Their passages
  // that leave `parentId` (the place drawn around) show too, faded: clicking one goes where it leads
  function farMarks(room, geo, parentId) {
    const out = [];
    const q = viewQ(room.id);
    const drawn = parentId ? placedKids(parentId) : [];
    for (const x of parentId ? exitsOf(room.id) : []) {
      if (drawn.some((r) => isWithin(x.other, r.id))) continue; // between places drawn here: the plan shows it
      const tr = transition(x.from, x.other).text;
      const tip = `→ ${destLabel(x.other, x.from)}${tr ? ` — ${tr}` : ""}`;
      // a way into a place that is not drawn on this map (a cave under the fells) says where it goes
      const into = isWithin(x.other, parentId) ? transition(x.from, x.other).entered[0] || get(x.other) : null;
      for (const { at: [ax, ay], slots } of exitSpots(geo, x.p.id)) {
      out.push(`<button class="mk far xo t-passage${x.side.visibility === "hidden" ? " check" : ""}${into ? " xo-in" : ""}" data-ax="${ax}" data-ay="${ay}"${slotAttr(slots, x.p.id)} data-go="${esc(x.other)}" data-tip="${esc(`<b>${esc(nameOf(x.p))}</b><br>${esc(tip)}`)}" aria-label="${esc(tip)}">${exitMark(x.side.direction, screenCell(x.side.direction, q), x.p.nature)}${into ? `<span class="xo-label">${esc(nameOf(into))}</span>` : ""}</button>`);
      }
    }
    if (hasPlaces(room.id)) return out.join(""); // a place with places inside: its outline and name only
    for (const [g, pts] of geo.cellsOf) {
      const slots = slotsOf(geo, g);
      for (const o of DMShape.idsAt(geo.legend, g).map(get)) {
      if (!o || o.type === "passage") continue;
      const tip = `${nameOf(room)} — ${TYPE_LABELS[o.type]}: ${nameOf(o)}${sourceTip(o)}`;
      for (const [x, y] of pts.map((c) => stand(geo, c))) {
        out.push(`<button class="mk far t-${esc(o.type)}${isDone(o) ? " done" : ""}${sourceOf(o) ? (isLit(o) ? " src-lit" : " src-out") : ""}" data-ax="${x}" data-ay="${y}"${slotAttr(slots, o.id)} data-go="${esc(room.id)}" data-focus="${esc(o.id)}" data-tip="${esc(`${markTip(o)}<br><span class="tip-where">${esc(nameOf(room))}</span>`)}" aria-label="${esc(tip)}">${icon(ICONS[o.type] ? o.type : "fixture")}</button>`);
      }
      }
    }
    return out.join("");
  }

  // hovering another room: what is in it, titles only
  // its kind of ground and how it moves, and the other kinds on some of its cells (OWF 0.11)
  function groundTip(r) {
    if (!versionAtLeast("0.11")) return "";
    const k = CORE.kind(CORE.groundOf(r.id));
    const label = (x) => (x.name === x.key && KIND_LABEL[x.key] ? t(KIND_LABEL[x.key]) : x.name);
    const sh = shapeOf(r), drawn = new Set(sh ? sh.rows.join("") : "");
    const partly = [...new Set(Object.entries(r.terrain || {}).filter(([g]) => drawn.has(g)).map(([, v]) => v))]
      .filter((v) => v !== k?.key && v !== "road").map((v) => CORE.kind(v)).filter(Boolean);
    if (!k && !partly.length) return "";
    const main = k ? `${label(k)} · ${t(MOVES_LABEL[k.moves])}` : "";
    const extra = partly.length ? t("partly {0}", partly.map((x) => label(x).toLowerCase()).join(", ")) : "";
    return `<div class="tip-kind kind-${esc(k?.moves || "open")}">${esc([main, extra].filter(Boolean).join(", "))}</div>`;
  }
  function roomTip(r) {
    const name = `<b>${esc(nameOf(r))}</b>${groundTip(r)}`;
    if (hasPlaces(r.id)) return name;
    const things = sortObjects(kids(r.id).filter((o) => o.type !== "location" && o.type !== "passage" && !o.template));
    return things.length
      ? `${name}<ul>${things.map((o) => `<li class="${isDone(o) ? "done" : ""}">${typeIcon(o.type)}<span>${esc(nameOf(o))}</span></li>`).join("")}</ul>`
      : name;
  }
  function showTip(ev) {
    const tip = ROOT.querySelector("#plan .plan-tip");
    if (!tip) return;
    // a marker says what it is; another room, what is in it
    const mk = !G?.moving && ev.target.closest?.("#plan [data-tip]");
    const nb = !G?.moving && !mk && ev.target.closest?.("#plan [data-nb]");
    if (!mk && !nb) { tip.hidden = true; tip.dataset.for = ""; return; }
    const key = mk ? `tip:${mk.dataset.tip}` : nb.dataset.nb;
    if (tip.dataset.for !== key) { tip.innerHTML = mk ? mk.dataset.tip : roomTip(get(nb.dataset.nb)); tip.dataset.for = key; }
    tip.hidden = false;
    const area = byId("plan").getBoundingClientRect();
    const x = ev.clientX - area.left, y = ev.clientY - area.top;
    // beside the pointer, on the side with room
    tip.style.left = `${x + 16 + tip.offsetWidth > area.width ? Math.max(4, x - 16 - tip.offsetWidth) : x + 16}px`;
    tip.style.top = `${Math.max(4, Math.min(y + 12, area.height - tip.offsetHeight - 4))}px`;
  }

  // the scale of the opening view, and the zooms allowed: from everything drawn in view, to cells of
  // ZOOM_CELL_PX on a plan (the graph opens at its closest)
  function sceneScales(r) {
    const [, , rw, rh] = fitBox(SCENE.box, SCENE.angle);
    // a cylinder is never seen from so far that it would have to show twice
    const once = SCENE.round && !SCENE.round.globe ? across(r) / (SCENE.round.sf.width * SCENE_C) : 0;
    const base = Math.max(once, SCENE.fill
      ? Math.min(Math.max((r.width * 0.94) / rw, (r.height * 0.94) / rh), SCENE.maxPx)
      : Math.min((r.width * 0.86) / rw, (r.height * 0.86) / rh, SCENE.maxPx));
    const [, , fw, fh] = fitBox(SCENE.full || SCENE.box, SCENE.angle);
    const all = Math.max(once, Math.min((r.width * 0.94) / fw, (r.height * 0.94) / fh));
    const max = SCENE.kind === "graph" ? 1 : Math.max(1, ZOOM_CELL_PX / SCENE_C / base);
    return { base, min: Math.min(1, all / base, SCENE.low ?? 1), max };
  }
  // the pixels of the screen a cylinder goes round in: its width, or its height when the plan is turned
  const across = (r) => (Math.round(SCENE.angle / 90) % 2 ? r.height : r.width);
  // a pan kept where the view has no empty space it could avoid: none at all when everything fits
  function clampPan([x, y], r, scale) {
    const [, , w, h] = fitBox(SCENE.box, SCENE.angle);
    const lx = Math.max(0, w / 0.94 - r.width / scale) / 2, ly = Math.max(0, h / 0.94 - r.height / scale) / 2;
    return [Math.max(-lx, Math.min(lx, x)), Math.max(-ly, Math.min(ly, y))];
  }
  // the view kept on what is drawn: all of it in the middle when it fits on the screen, else no
  // empty space past its edges (zooming out of a room ends on the whole plan, centred)
  function keepOnFull([x, y], r, scale) {
    if (SCENE.round && !SCENE.round.globe) {
      // round a cylinder there is no edge; from its top to its bottom there are two
      const p = turned([x, y], -SCENE.angle), d = SCENE.full.cy - SCENE.box.cy, size = SCENE.full.h / 0.94;
      const view = (r.width + r.height - across(r)) / scale, free = Math.max(0, size - view) / 2;
      return turned([p[0], Math.max(d - free, Math.min(d + free, p[1]))], SCENE.angle);
    }
    if (SCENE.kind !== "plan" || !SCENE.full) return [x, y];
    const a = (SCENE.angle * Math.PI) / 180, fx = SCENE.full.cx - SCENE.box.cx, fy = SCENE.full.cy - SCENE.box.cy;
    const dx = fx * Math.cos(a) - fy * Math.sin(a), dy = fx * Math.sin(a) + fy * Math.cos(a);
    const [, , fw, fh] = fitBox(SCENE.full, SCENE.angle);
    const keep = (v, d, size, view) => (size <= view ? d : Math.max(d - (size - view) / 2, Math.min(d + (size - view) / 2, v)));
    return [keep(x, dx, fw / 0.94, r.width / scale), keep(y, dy, fh / 0.94, r.height / scale)];
  }
  // where the view opens, at this scale: on the focus as it is turned, else on the middle
  function homePan(r, scale) {
    if (!SCENE.focus) return [0, 0];
    const a = (SCENE.angle * Math.PI) / 180, x = SCENE.focus[0] - SCENE.box.cx, y = SCENE.focus[1] - SCENE.box.cy;
    const pan = [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
    return SCENE.round ? pan : clampPan(pan, r, scale);
  }
  // names that would overlap on screen: the later ones are hidden (they show on hover)
  function declutter() {
    const kept = [];
    const hits = (r) => kept.some((k) => r.left < k.right + 4 && r.right + 4 > k.left && r.top < k.bottom && r.bottom > k.top);
    // a group's name (OWF 0.12) may move to another of its cells, and goes before the names of places
    const moveTo = (el, x, y) => {
      el.setAttribute("x", x); el.setAttribute("y", y);
      const g = el.parentElement;
      g.dataset.cx = x; g.dataset.cy = y;
      const tf = g.getAttribute("transform");
      if (tf) g.setAttribute("transform", tf.replace(/rotate\(([^ )]+)(?: [^)]*)?\)/, (m, a) => `rotate(${a} ${x} ${y})`));
    };
    const labels = [...ROOT.querySelectorAll("#plan .nb-label")];
    labels.sort((a, b) => b.classList.contains("grp-label") - a.classList.contains("grp-label"));
    for (const el of labels) {
      el.style.visibility = "";
      const spots = el.dataset.at ? [el.dataset.at, ...(el.dataset.alts ? el.dataset.alts.split(";") : [])].map((p) => p.split(",")) : [null];
      let placed = false;
      for (const at of spots) {
        if (at) moveTo(el, ...at);
        const r = el.getBoundingClientRect();
        if (!r.width) { placed = true; break; }
        if (!hits(r)) { kept.push(r); placed = true; break; }
      }
      if (!placed) { if (spots[0]) moveTo(el, ...spots[0]); el.style.visibility = "hidden"; }
    }
  }

  // draws the view: centred on the place, moved by the pan, at the zoom
  // the plan as it was before a move, kept to zoom through to the next one: { svg, loc }
  let PREV = null;
  function snapshotPlan() {
    const svg = ROOT.querySelector("#plan .scene-svg");
    const texts = () => TEXTS.map(byId).map((el) => ({ el, was: [...el.childNodes].map((n) => n.cloneNode(true)), top: el.scrollTop }));
    PREV = svg && SCENE.loc && SCENE.scale && svg.getAttribute("viewBox") ? { svg: svg.cloneNode(true), loc: SCENE.loc, texts: texts() } : null;
  }
  // what is written around the plan. Through black it waits too: the place left keeps its words until
  // it is gone, and the new one's come in with its plan
  const TEXTS = ["breadcrumb", "side", "detail"];
  function holdTexts(old) {
    for (const x of old.texts) { x.now = [...x.el.childNodes]; x.el.replaceChildren(...x.was); x.el.scrollTop = x.top; x.el.inert = true; }
    old.held = true;
  }
  function releaseTexts(old) {
    if (!old.held) return;
    old.held = false;
    for (const x of old.texts) { x.el.replaceChildren(...x.now); x.el.scrollTop = 0; x.el.inert = false; }
    for (const x of old.texts) x.el.querySelector(".flash")?.scrollIntoView({ block: "center" }); // the thing the link names
  }
  const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const easeInOut = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
  const lerpView = (a, b, e) => ({ cx: a.cx + (b.cx - a.cx) * e, cy: a.cy + (b.cy - a.cy) * e, scale: Math.exp(Math.log(a.scale) + (Math.log(b.scale) - Math.log(a.scale)) * e) });
  // the box of a drawn place in its svg's own frame (its viewBox units), turned as the plan is
  function boxIn(svg, el) {
    const b = el.getBBox(), m = svg.getScreenCTM()?.inverse().multiply(el.getScreenCTM());
    if (!m || !b.width) return null;
    const pts = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    return { cx: (Math.min(...xs) + Math.max(...xs)) / 2, cy: (Math.min(...ys) + Math.max(...ys)) / 2, w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  }
  // the drawn place in `svg` that holds `id` (or is it): the inn on the village's map holds its common room
  function holderIn(svg, id, hereId) {
    const els = [...svg.querySelectorAll("[data-nb]")].map((el) => [el.dataset.nb, el]);
    const here = svg.querySelector(".here-room");
    if (here && hereId) els.push([hereId, here]);
    const fits = els.filter(([nb]) => nb === id || isWithin(id, nb));
    // the closest one: the room itself before the building around it
    fits.sort(([a], [b]) => (isWithin(a, b) ? -1 : isWithin(b, a) ? 1 : 0));
    return fits[0]?.[1] || null;
  }

  // how the plan in svg `A` (at place `a`) lines up with the one in svg `B` (at place `b`), both in
  // their viewBox units and turned the same way: B = k·A + (dx, dy), or null when they do not.
  // Through the places both draw, the largest first, if a second one agrees; else through the
  // outline of one place on the other's plan, matched to everything the other plan draws.
  function lineUp(A, a, B, b) {
    const drawn = (svg, here) => {
      const m = new Map([...svg.querySelectorAll("[data-nb]")].map((el) => [el.dataset.nb, el]));
      const h = svg.querySelector(".here-room");
      if (h && here) m.set(here, h);
      return m;
    };
    const inA = drawn(A, a), inB = drawn(B, b);
    const pairs = [...inA.keys()].filter((id) => inB.has(id))
      .map((id) => [boxIn(A, inA.get(id)), boxIn(B, inB.get(id))]).filter(([p, q]) => p && q && p.w > 0 && q.w > 0)
      .sort(([p], [q]) => q.w * q.h - p.w * p.h);
    const fit = (p, q) => {
      const k = Math.sqrt((q.w * q.h) / (p.w * p.h));
      return { k, dx: q.cx - k * p.cx, dy: q.cy - k * p.cy };
    };
    if (pairs.length) {
      const m = fit(...pairs[0]);
      const agrees = ([p, q]) => Math.hypot(m.k * p.cx + m.dx - q.cx, m.k * p.cy + m.dy - q.cy) < 0.05 * Math.max(q.w, q.h) + 1e-6;
      if (pairs.length === 1 || pairs.slice(1).some(agrees)) return m;
    }
    // the place entered, drawn on the map left (a village on the vale, a building on its street)
    const all = (svg) => boxIn(svg, svg.querySelector(":scope > g"));
    const into = holderIn(A, b, a), outOf = !into && holderIn(B, a, b);
    const p = into ? boxIn(A, into) : outOf ? all(A) : null, q = into ? all(B) : outOf ? boxIn(B, outOf) : null;
    if (!p || !q || !p.w || !q.w) return null;
    const k = Math.min(q.w / p.w, q.h / p.h);
    return { k, dx: q.cx - k * p.cx, dy: q.cy - k * p.cy };
  }

  let GLIDE = null; // the move under way: { raf, loc, from, to, t0, ms, view, old }
  // the plan left behind goes, and the black with it
  function dropOld(G) {
    if (!G.old) return;
    G.old.svg.remove();
    releaseTexts(G.old);
    for (const { el } of G.old.texts || []) el.style.opacity = "";
    byId("plan")?.classList.remove("moving", "through-black");
    byId("plan")?.style.removeProperty("--black");
  }
  // one step of a move through black: the place left goes dark, with its words; at the darkest the
  // two change places; the new one comes up. Never both at once.
  function throughBlack(old, svg, k) {
    const after = k >= 0.5, dark = Math.min(1, Math.min(k, 1 - k) / 0.42);
    old.svg.style.opacity = after ? "0" : "1";
    svg.style.opacity = after ? "" : "0";
    byId("plan").style.setProperty("--black", String(dark));
    if (after) releaseTexts(old);
    for (const { el } of old.texts) el.style.opacity = String(1 - dark);
  }
  function endGlide(G) {
    dropOld(G);
    if (G.globe && SCENE.round) drawAround(SCENE.round, G.globe.to);
    G.view(G.to.cx, G.to.cy, G.to.scale);
    const svg = ROOT.querySelector("#plan .scene-svg");
    if (svg) svg.style.opacity = "";
    placeMarks();
    declutter();
  }
  // a quarter turn: the angle, the point in the middle of the view and the scale go together from
  // what was on the screen to the new view. The plan turns about its box's middle, so that point
  // is followed on the plan itself, then turned with it.
  let SHOWN = null; // what is on the screen during a turn: { angle, pan, scale }
  const turned = ([x, y], deg) => { const a = (deg * Math.PI) / 180; return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; };
  function turnView(svg, view, from, to) {
    const p = turned(from.pan, -from.angle), q = turned(to.pan, -to.angle), { cx, cy } = SCENE.box;
    spin((e) => {
      const angle = from.angle + (to.angle - from.angle) * e, scale = Math.exp(Math.log(from.scale) + Math.log(to.scale / from.scale) * e);
      const pan = turned([p[0] + (q[0] - p[0]) * e, p[1] + (q[1] - p[1]) * e], angle);
      SHOWN = e < 1 ? { angle, pan, scale } : null;
      view(cx + pan[0] + (SCENE.inset || 0) / 2 / scale, cy + pan[1], scale);
      applyAngle(svg, angle);
      placeMarks();
      declutter();
    });
  }
  // the plan area as the view has it: with the travel panel over its right part, only the part beside the panel
  // (zoom, pan and their limits are of that part); `full` is the whole element, `inset` what the panel takes
  function planArea() {
    const r = byId("plan").getBoundingClientRect(), p = byId("travel");
    const inset = TRAVEL && p && !p.hidden && !matchMedia("(max-width: 900px)").matches ? Math.min(r.width * 0.7, p.offsetWidth + 20) : 0;
    return { left: r.left, top: r.top, width: r.width - inset, height: r.height, full: r.width, inset };
  }
  // a step of a zoom or a pan: the names that would overlap are sorted out when the steps pause, since
  // measuring them (a layout of the whole plan) at each step costs more than the step itself
  let LIVE = false, liveTimer = null;
  CLEANUP.push(() => clearTimeout(liveTimer));
  function fitLive() {
    LIVE = true;
    try { fitScene(); } finally { LIVE = false; }
  }
  function declutterSoon() {
    clearTimeout(liveTimer);
    liveTimer = setTimeout(declutter, 90);
  }
  function fitScene(from, glide, through) {
    // a move under way to this place goes on to where the view now is (the panel beside it may have
    // changed its size); anything else stops it
    const going = GLIDE && GLIDE.loc === SCENE.loc && from === undefined && !glide && !through ? GLIDE : null;
    if (GLIDE && !going) { const G = GLIDE; GLIDE = null; cancelAnimationFrame(G.raf); dropOld(G); }
    const svg = ROOT.querySelector("#plan .scene-svg");
    if (!svg || !SCENE.box) return updateViewButtons();
    svg.style.opacity = "";
    const R = byId("plan").getBoundingClientRect(), r = planArea();
    if (!R.width || !R.height) return;
    TURN = SHOWN = null;
    const { base, min, max } = sceneScales(r);
    SCENE.zoom = Math.max(min, Math.min(max, SCENE.zoom));
    if (SCENE.zoom0 !== undefined) SCENE.zoom0 = Math.max(min, Math.min(max, SCENE.zoom0));
    const scale = (SCENE.scale = base * SCENE.zoom);
    if (SCENE.home) SCENE.pan = homePan(r, scale);
    const rd = SCENE.round;
    if (rd?.globe) {
      // moving the view of a globe turns it
      rd.centre = SCENE.home ? rd.home : rolled(rd.sf, SCENE_C, rd.centre, turned(SCENE.pan, -SCENE.angle));
      SCENE.pan = [0, 0];
    } else SCENE.pan = keepOnFull(SCENE.pan, r, scale);
    // the middle of the free part is not the middle of the element: the view is moved by half of what the panel takes
    SCENE.inset = r.inset;
    const cx = SCENE.box.cx + SCENE.pan[0] + r.inset / 2 / scale, cy = SCENE.box.cy + SCENE.pan[1];
    const viewOf = (el) => (x, y, k) => {
      const w = R.width / k, h = R.height / k;
      el.setAttribute("viewBox", `${x - w / 2} ${y - h / 2} ${w} ${h}`);
      VIEWS.set(el, { x: x - w / 2, y: y - h / 2, k });
      el.style.setProperty("--px", `${1 / k}`); // one screen pixel, in plan units
    };
    const look = viewOf(svg);
    // a cylinder is drawn again around the middle of the view when its ends would come in sight
    const view = !rd || rd.globe ? look : (x, y, k) => {
      const [px] = turned([x - SCENE.box.cx, y - SCENE.box.cy], -SCENE.angle), at = (SCENE.box.cx + px) / SCENE_C;
      if (Math.abs(at - rd.drawn.x) > slack(rd.sf, across(R) / (k * SCENE_C))) drawAround(rd, { x: at });
      rd.centre = { x: at };
      look(x, y, k);
    };
    byId("plan").classList.toggle("far-small", SCENE.kind !== "graph" && scale * SCENE_C < FAR_MIN_PX);
    updateViewButtons(min, max);
    if (going) { going.to = { cx, cy, scale }; going.view = view; going.globe &&= { from: going.globe.from, to: rd.centre }; return; }
    if (rd?.globe && !glide?.round) drawAround(rd, rd.centre);
    view(cx, cy, scale);
    const to = { cx, cy, scale };
    let start = null, old = null;
    if (from === undefined && !reducedMotion()) {
      // another place on the same map: a glide, fast, eased in and out, with the scale eased in its
      // logarithm so that a zoom feels even
      if (glide?.round) {
        if (rd.globe) start = { cx, cy, scale: glide.scale, globe: { from: glide.round, to: rd.centre } };
        else {
          // the same point of the cylinder, on the side of the new place it is nearest to
          const W = rd.sf.width * SCENE_C, d = glide.at[0] - (SCENE.box.cx + turned(SCENE.pan, -SCENE.angle)[0]);
          const [x, y] = turned([glide.at[0] - Math.round(d / W) * W - SCENE.box.cx, glide.at[1] - SCENE.box.cy], SCENE.angle);
          start = { cx: SCENE.box.cx + x, cy: SCENE.box.cy + y, scale: glide.scale };
        }
      } else if (glide && (Math.hypot(glide.cx - cx, glide.cy - cy) * scale > 2 || Math.abs(glide.scale - scale) > 1e-6)) start = glide;
      // a place on another map. The two plans are lined up wherever they can be, so the move is one
      // camera: through the places both draw (the village around the chapel's nave), else the place
      // entered over its outline on the map left (or the place left over its outline on the new one).
      // The camera glides from where the old view looked to the new view, the old plan following it
      // and fading out. Plans with nothing in common fade through black: the party is somewhere else.
      if (through) {
        const oldSvg = through.svg;
        oldSvg.classList.add("plan-leaving");
        svg.after(oldSvg);
        applyAngle(svg, SCENE.angle);
        const [ox, oy, ow, oh] = oldSvg.getAttribute("viewBox").split(/\s+/).map(Number);
        const a = { cx: ox + ow / 2, cy: oy + oh / 2, scale: R.width / ow };
        const map = lineUp(oldSvg, through.loc, svg, SCENE.loc);
        if (map) {
          const { k, dx, dy } = map;
          start = { cx: k * a.cx + dx, cy: k * a.cy + dy, scale: a.scale / k };
          old = { svg: oldSvg, view: viewOf(oldSvg), follow: (v) => ({ cx: (v.cx - dx) / k, cy: (v.cy - dy) / k, scale: v.scale * k }) };
        } else {
          start = { cx, cy, scale };
          old = { svg: oldSvg, view: viewOf(oldSvg), follow: () => a, black: true, texts: through.texts };
          byId("plan").classList.add("through-black");
        }
        byId("plan").classList.add("moving");
      }
    }
    if (start) {
      applyAngle(svg, SCENE.angle);
      const dist = Math.hypot(start.cx - cx, start.cy - cy) * scale;
      const G = (GLIDE = { loc: SCENE.loc, from: start, to, t0: performance.now(), ms: old?.black ? 700 : old ? Math.max(420, Math.min(720, 380 + Math.abs(Math.log(start.scale / scale)) * 120 + dist / 6)) : Math.max(280, Math.min(560, 240 + dist / 4)), view, old, globe: start.globe });
      if (G.globe) G.ms = 700;
      const frame = (k) => {
        const e = easeInOut(k), v = lerpView(G.from, G.to, e);
        if (G.globe) drawAround(rd, between(G.globe.from, G.globe.to, e));
        G.view(v.cx, v.cy, v.scale);
        if (G.old) {
          const o = G.old.follow(v);
          G.old.view(o.cx, o.cy, o.scale);
          // the old plan, on top, fades out over the middle of the move and uncovers the new one,
          // drawn in full under it: what both draw does not flicker
          if (G.old.black) return throughBlack(G.old, svg, k);
          const f = Math.max(0, Math.min(1, (k - 0.1) / 0.65));
          G.old.svg.style.opacity = String(1 - f);
        } else placeMarks();
      };
      const step = (t) => {
        if (GLIDE !== G) return;
        const k = Math.min(1, (t - G.t0) / G.ms);
        frame(k);
        if (k < 1) G.raf = requestAnimationFrame(step); else { GLIDE = null; endGlide(G); }
      };
      frame(0);
      if (!old) declutter();
      // once the new place is written in full, and before anything is painted
      if (old?.black) queueMicrotask(() => { if (GLIDE === G) holdTexts(old); });
      G.raf = requestAnimationFrame(step);
      // where frames are not drawn (a page in the background), the view still ends where it should
      setTimeout(() => { if (GLIDE === G) { cancelAnimationFrame(G.raf); GLIDE = null; endGlide(G); } }, G.ms + 200);
      return;
    }
    if (through) through.svg.remove?.();
    if (rd?.globe) drawAround(rd, rd.centre);
    if (from !== undefined) turnView(svg, view, from, { angle: SCENE.angle, pan: SCENE.pan, scale }); else { applyAngle(svg, SCENE.angle); placeMarks(); if (LIVE) declutterSoon(); else declutter(); }
  }

  // zoom in (f > 1) or out (f < 1); about the pointer when given, else about the middle of the view
  function zoomBy(f, at) {
    if (!SCENE.box || !SCENE.scale) return;
    const r = planArea();
    const { base, min, max } = sceneScales(r);
    const z = Math.max(min, Math.min(max, SCENE.zoom * f));
    if (Math.abs(z - SCENE.zoom) < 1e-9) return;
    if (at) {
      // the point under the pointer stays under it
      const s0 = base * SCENE.zoom, s1 = base * z;
      const dx = at.x - (r.left + r.width / 2), dy = at.y - (r.top + r.height / 2);
      SCENE.pan = [SCENE.pan[0] + dx / s0 - dx / s1, SCENE.pan[1] + dy / s0 - dy / s1];
      SCENE.home = false;
    }
    // zooming out of a map brings all of it into view
    if (SCENE.fill && f < 1 && !SCENE.round) SCENE.pan = clampPan(SCENE.pan, r, base * z);
    SCENE.zoom = z;
    fitLive();
  }
  function recentre() { SCENE.home = true; SCENE.zoom = SCENE.zoom0 ?? 1; fitScene(); }

  function updateViewButtons(min = 1, max = 1) {
    const live = !!SCENE.box && !!ROOT.querySelector("#plan .scene-svg");
    const set = (sel, off) => ROOT.querySelectorAll(sel).forEach((b) => (b.disabled = off));
    set('[data-pzoom="1"]', !live || SCENE.zoom >= max - 1e-6);
    set('[data-pzoom="-1"]', !live || SCENE.zoom <= min + 1e-6);
    set("[data-recentre]", !live || (SCENE.home && Math.abs(SCENE.zoom - (SCENE.zoom0 ?? 1)) < 1e-6));
  }

  // dragging the plan moves the view; a drag is not a click. Two fingers zoom, and move it too
  let G = null;
  function handMoves() {
    G = gestures(byId("plan"), {
      canStart: (ev) => !!SCENE.box && !ev.target.closest(".plan-tip"),
      pan: (dx, dy) => {
        if (!SCENE.box) return;
        SCENE.pan = [SCENE.pan[0] - dx / SCENE.scale, SCENE.pan[1] - dy / SCENE.scale];
        SCENE.home = false;
        fitLive();
      },
      zoom: (f, at) => zoomBy(f, at),
      wheel: () => !!SCENE.box,
    });
    CLEANUP.push(() => G.destroy());
  }

  // where each svg's view is, as fitScene set it: { x, y, k } the top left in plan units and screen pixels to a unit
  const VIEWS = new WeakMap();
  // plan units to pixels from the top left of the plan, worked out from the view and the turn: asking the
  // browser (getScreenCTM) makes it restyle and lay out the whole plan, at every step of a zoom or a pan
  // (it takes the svg to fill the plan element exactly, as .scene-svg does: inset 0, no border or padding on #plan)
  function planMatrix(g) {
    const view = VIEWS.get(g.ownerSVGElement);
    if (!view) return null;
    const turn = /rotate\(\s*([^\s,)]+)[\s,]+([^\s,)]+)[\s,]+([^\s,)]+)/.exec(g.getAttribute("transform") || "");
    const m = new DOMMatrix().scaleSelf(view.k).translateSelf(-view.x, -view.y);
    return turn ? m.translateSelf(Number(turn[2]), Number(turn[3])).rotateSelf(Number(turn[1])).translateSelf(-Number(turn[2]), -Number(turn[3])) : m;
  }
  function placeMarks() {
    const g = ROOT.querySelector("#plan [data-spin]");
    const layer = ROOT.querySelector("#plan .marks");
    if (!g || !layer) return;
    const m = planMatrix(g);
    if (!m) return;
    layer.querySelectorAll("[data-ax]").forEach((el) => {
      const pt = new DOMPoint(Number(el.dataset.ax), Number(el.dataset.ay)).matrixTransform(m);
      el.style.left = `${pt.x}px`;
      el.style.top = `${pt.y}px`;
      // several things in one cell: side by side across the cell, each smaller so that all fit in it
      const n = Number(el.dataset.n || 1);
      if (n > 1) {
        const size = Math.max(12, Math.min(28, (Math.hypot(m.a, m.b) * SCENE_C * 0.9) / n));
        el.style.setProperty("--ms", `${size}px`);
        el.style.marginLeft = `${(Number(el.dataset.i) - (n - 1) / 2) * size}px`;
      }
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
    x.side.visibility === "hidden" ? [{ key: sideKey(x.p, x.here), label: t("found") }, ...forgetFlags(x.p.id, x.here)] : [], exitLead(x)) });

  function groups(entries) {
    return GROUPS.filter(([ty]) => entries.some((e) => e.type === ty)).map(([ty, label]) => {
      const list = entries.filter((e) => e.type === ty);
      return `<details class="grp t-${ty}" open><summary>${typeIcon(ty)}<span class="grp-name">${t(label)}</span><span class="count">${list.length}</span></summary>
        <div class="grp-body">${list.map((e) => e.html).join("")}</div></details>`;
    }).join("");
  }

  function setItem(el, open) {
    const body = el.querySelector(".item-body");
    if (open && !body.innerHTML) { body.innerHTML = itemBody(el.dataset.item); body.querySelectorAll("ol.seq").forEach(markNext); plainLinks(body); }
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
  // onSelect({ id, type }): the DM clicked an object on a card or its marker on the plan (never in a player's view, whose ids are opaque)
  function tellSelected(key) {
    if (PLAYER || !OPT.onSelect || !key.startsWith("obj:")) return;
    const o = get(key.slice(4));
    if (o) try { OPT.onSelect({ id: o.id, type: o.type }); } catch (err) { console.error(err); }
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
    const loc = get(locId);
    if (!loc || loc.type !== "location") return render(W.root.id);
    let trip = null;
    if (HERE !== locId) {
      CAME_FROM = HERE;
      // the trip is over, and what it brings is written, only if this move is the trip's own (not Back, nor `go`)
      trip = COMMIT?.moving ? COMMIT.trip : null;
      dropQuestion();
      dropTravel();
    } else if (COMMIT?.moving) COMMIT = null; // a trip's move that went nowhere never stays armed
    // the party moved away: the line goes
    HERE = locId;
    SEE = null; // what the players will see is as seen from the place shown
    // in game mode the party goes where the DM goes (a `go` of no time); a trip goes in any case, with its route and its dice
    if (!PLAYER && !PASSIVE && !isHub(loc) && !isGroup(loc) && (trip || PLAY.game)) moveParty(locId, trip);
    markTree(locId);
    if (NAVIGATED !== locId) { NAVIGATED = locId; try { OPT.onNavigate?.(locId); } catch (err) { console.error(err); } }

    setTitle(`${nameOf(loc)} — OpenWorld Viewer`);
    byId("breadcrumb").innerHTML = [...ancestors(locId), loc]
      .map((a, i, arr) => (i === arr.length - 1 ? `<b>${esc(partLabel(a))}</b>` : goLink(a.id)))
      .join('<span class="sep">›</span>');

    const hub = isHub(loc);
    const planned = !!loc.shape; // a site on one cell is drawn on its parent's plan, not as its own
    const stage = byId("stage");
    stage.classList.toggle("hub", hub);
    stage.classList.add("planned"); // every place has the plan area now: its plan, or the graph
    // on a cylinder or a globe, a place that stands on the map and holds no others is shown there
    const onMap = !planned && isSiteMark(loc) && !hasPlaces(loc.id) && !!CORE.surfaceOf(mapIdOf(loc));
    stage.classList.toggle("graph", !planned && !onMap);
    setRose(locId);
    const grid = gridOf(locId);
    byId("legend-scale").textContent = grid ? t(shapeOf(loc)?.hex ? "1 hex = {0} {1}" : "1 square = {0} {1}", grid.size, grid.unit) : "";

    // the room itself
    const all = kids(locId);
    const inside = all.filter((o) => o.type === "location");
    // a part also holds what its groups hold: the Greywood's encounter table, in every part of it
    const groups_ = groupsOf(loc);
    const objects = sortObjects([...all, ...groups_.flatMap((g) => kids(g.id))].filter((o) => o.type !== "location" && o.type !== "passage"));
    const derived = derivedExits(locId);
    const clueIn = [locId, ...all.map((o) => o.id)].flatMap((t) => (W.clueTargets.get(t) || []).map((c) => ({ c, t })));
    const tags = (loc.tags || []).map((t) => `<span class="chip">${esc(t)}</span>`).join("");
    // its kind of ground (OWF 0.11, §7.6): its name and how it moves, and what the world says of it
    const kind = versionAtLeast("0.11") && CORE.groundOf(locId) ? CORE.kind(CORE.groundOf(locId)) : null;
    // an unnamed part with no text of its own has its group's (OWF 0.12)
    const G = isPart(loc) && !loc.description ? namedGroup(loc) : null;
    const conds = (kind ? `<span class="chip kind kind-${esc(kind.moves)}">${esc(kind.name === kind.key && KIND_LABEL[kind.key] ? t(KIND_LABEL[kind.key]) : kind.name)} · ${t(MOVES_LABEL[kind.moves])}</span>` : "")
      + (loc.conditions || []).map((t) => `<span class="chip cond">${esc(t)}</span>`).join("");
    const head = `<h2>${esc(nameOf(loc))}${isPart(loc) ? ` <span class="h-where">· ${esc(whereIn(loc))}</span>` : ""}</h2><p id="light-note" class="light-note" aria-live="polite"></p>
      ${tags || conds || (!PLAYER && (loc.visibility || VISITED.has(locId))) ? `<div class="chips">${VISITED.has(locId) && !PLAYER ? `<span class="chip visited">${t("visited")}</span>` : ""}${conds}${tags}${visibilityChips(loc)}${flagBoxes(forgetFlags(locId, undefined, "Forget this place"))}</div>` : ""}
      ${md(loc.description || G?.description)}
      ${G?.notes && !PLAYER ? `<div class="notes">${md(G.notes)}</div>` : ""}
      ${kind?.description ? `<div class="kind-text">${md(kind.description)}</div>` : ""}
      ${loc.notes && !PLAYER ? `<div class="notes">${md(loc.notes)}</div>` : ""}
      ${kind?.notes && !PLAYER ? `<div class="notes kind-notes">${md(kind.notes)}</div>` : ""}
      ${hostCard(loc)}`;
    const backlinks = clueIn.length ? `<h3>${t("Clues pointing here")}</h3><ul class="backlinks">${clueIn.map(({ c, t }) =>
      `<li>${goTarget(c.id)} <span class="kv">(${esc(nameOf(get(c.parent)))})</span>${t !== locId ? ` → ${esc(nameOf(get(t)))}` : ""}</li>`).join("")}</ul>` : "";

    // every place: on the left its text and what the plan does not place, in the middle its plan
    // (or, without one, the graph of its level), on the right what the plan places
    ROOT.querySelectorAll("#stage [data-dir]").forEach((c) => (c.innerHTML = ""));
    const exits = exitsOf(locId);
    let onPlan, offPlan, rest = "";
    if (planned) {
      const legendIds = [...new Set(Object.values(loc.legend || {}).flatMap((v) => DMShape.legendIds(v)))]; // an id may stand under several characters
      const drawn = new Set(legendIds);
      onPlan = [...exits.filter((x) => drawn.has(x.p.id)).map(exitItem),
        ...sortObjects(legendIds.map(get).filter((o) => o && o.type !== "passage")).map(objItem)];
      offPlan = [...exits.filter((x) => !drawn.has(x.p.id)).map(exitItem), ...objects.filter((o) => !drawn.has(o.id)).map(objItem)];
    } else {
      // no plan: everything goes on the right; the places inside and the ways through stay on the left
      onPlan = [...exits.map(exitItem), ...objects.map(objItem)];
      offPlan = [];
      const child = (c) => {
        if (!isHub(c)) return `<button class="child" data-go="${esc(c.id)}">${esc(partLabel(c))}${c.where ? `<span class="where">${esc(c.where)}</span>` : ""}</button>`;
        // a hub: clicking it walks in through its entrance, not into an in-between space
        const ways = entrancesFrom(c.id, locId);
        const label = `${esc(nameOf(c))}${c.where ? `<span class="where">${esc(c.where)}</span>` : ""}`;
        // from another place in here (a portal from another station), that place is named
        const way = (x) => `${esc(NATURES[x.p.nature] || x.p.nature || "passage")}${x.to !== locId && childUnder(locId, x.to) ? ` ${t("from {0}", esc(nameOf(childUnder(locId, x.to))))}` : ""} → ${esc(nameOf(get(x.from)))}${x.side.visibility === "hidden" ? t(" (hidden)") : ""}`;
        if (ways.length === 1) return `<button class="child" data-go="${esc(ways[0].from)}">${label}<span class="where">${way(ways[0])}</span></button>`;
        return `<div class="child hub-child">${ways.length ? label : `<button class="link" data-go="${esc(c.id)}">${label}</button>`}
          ${ways.map((x) => `<button class="link entry" data-go="${esc(x.from)}">${way(x)}</button>`).join("")}
          ${ways.length ? `<button class="link overview" data-go="${esc(c.id)}">${t("overview")}</button>` : ""}</div>`;
      };
      rest = `${inside.length ? `<h3>${t(hub ? "Places" : "Inside")}</h3><div class="children">${inside.map(child).join("")}</div>` : ""}
        ${derived.length ? `<h3>${t(hub ? "Ways in and out" : "Ways out")}</h3><ul class="derived">${derived.map((x) => renderDerived(x, locId)).join("")}</ul>` : ""}`;
    }
    // open ground (OWF 0.10): the neighbours the party can walk into anywhere along the edge they share
    const q = viewQ(locId);
    // a neighbour whose ground is impassable (OWF 0.11) is listed, but the party cannot walk into it
    const around = CORE.neighbours(locId).map((n) => {
      const blocked = CORE.movesOn(n.id) === "impassable";
      return `<button class="child open-nb${blocked ? " nb-blocked" : ""}" data-go="${esc(n.id)}"><span class="nb-dirs">${n.directions.map((d) => exitMark(d, screenCell(d, q))).join("")}</span>${esc(partLabel(get(n.id)))}<span class="where">${esc(n.directions.map((d) => t(DIRS[d].label)).join(", "))}${blocked ? ` · ${t("impassable")}` : ""}</span></button>`;
    });
    rest += around.length ? `<h3>${t("Opens on to")}</h3><div class="children">${around.join("")}</div>` : "";
    const side = byId("side");
    side.innerHTML = `${hub ? `<div class="hub-banner">${t("Overview — you are never here as such: you enter through a passage.")}</div>` : ""}${isGroup(loc) ? `<div class="hub-banner">${t("A group of places: the party is always in one of its parts, and its parts without a name go by its name.")}</div>` : ""}${head}${rest}${offPlan.length ? `<h3>${t("Not on the plan")}</h3>${groups(offPlan)}` : ""}${backlinks}`;
    side.querySelectorAll("ol.seq").forEach(markNext);
    byId("detail").innerHTML = onPlan.length
      ? `<h3>${t(planned ? "On the plan" : "Here")}</h3><p class="detail-hint">${t(planned ? "Click a marker to open its card." : "Click a line to open its card.")}</p>${groups(onPlan)}`
      : `<p class="detail-hint">${t(planned ? "Nothing is placed on this plan." : "Nothing here.")}</p>`;
    plainLinks(side);
    plainLinks(byId("detail"));
    HL = null;
    // with the travel panel open on a map the party's place is not drawn on, the plan area keeps showing that map
    if (!(TRAVEL?.borrowed && renderTravelMap())) renderPlan(loc);
    updateTravelButton();
    updateLight();
    byId("to-party").hidden = STAY || !(partyOf() && locId !== partyOf());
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
    if ((SCENE.loc === HERE || TRAVEL?.borrowed) && SCENE.box) {
      const from = SCENE.angle, seen = SHOWN || { angle: from, pan: SCENE.pan, scale: SCENE.scale };
      SCENE.angle = SCENE.kind === "graph" ? -90 * viewQ(SCENE.level) : -90 * PLAY.rot;
      const t = ((SCENE.angle - from) * Math.PI) / 180, [px, py] = SCENE.pan;
      SCENE.pan = [Math.round((px * Math.cos(t) - py * Math.sin(t)) * 1e6) / 1e6, Math.round((px * Math.sin(t) + py * Math.cos(t)) * 1e6) / 1e6];
      // the arrows on the doors point where the doors now are on screen
      const q = viewQ(HERE);
      ROOT.querySelectorAll("#plan .xi[data-passage]").forEach((el) => {
        const [pid, end] = el.dataset.key.split(":");
        const x = exitsOf(HERE).find((e) => e.p.id === pid && e.here === end);
        if (x) el.querySelector(".xi-btn > .xm").innerHTML = exitMark(x.side.direction, screenCell(x.side.direction, q), x.p.nature);
      });
      ROOT.querySelectorAll('.item[data-item^="exit:"]').forEach((el) => {
        const x = exitOfKey(el.dataset.item);
        if (x) el.querySelector(".item-toggle > .ticon").outerHTML = exitLead(x);
      });
      fitScene(seen);
    } else placeExits(HERE, true);
  }

  function route() {
    if (!W || PLAYER) return;
    const h = decodeURIComponent(location.hash.slice(1));
    const [locId, focusId] = h.split("/");
    // while sharing in game mode, an address change the viewer did not make (Back, Forward, a typed address) may take the party
    // only to a place already visited; anywhere else the view goes to the party, and nothing is marked
    if (SHARING && PLAY.game && location.hash !== SET_HASH && !(get(locId)?.type === "location" && VISITED.has(locId))) {
      return partyId() ? quietGo(partyId()) : quiet(() => view(get(locId)?.type === "location" ? locId : W.root.id, focusId));
    }
    view(locId || W.root.id, focusId);
  }
  // a malformed world (a loop of parents, a place that cannot be drawn) shows a short message and what could be drawn, never a frozen or crashed tab
  function showError(err) {
    console.error(err);
    try { byId("side").innerHTML = `<p class="view-error" role="alert">${esc(t("This view could not be shown completely."))}</p>`; } catch { /* nothing more to do */ }
  }
  function view(locId, focusId) {
    if (PLAYER) { try { return viewNow(locId, focusId); } catch (err) { return showError(err); } }
    return viewNow(locId, focusId);
  }
  function viewNow(locId, focusId) {
    if (GLIDE?.old?.black) { const G = GLIDE; GLIDE = null; cancelAnimationFrame(G.raf); endGlide(G); } // the next move starts from a whole place
    snapshotPlan();
    render(locId, focusId);
    PREV = null;
  }

  // ---------- a player's screen ----------
  // The party's place (`here`) is where the players' view returns to; they look elsewhere among the known places as they please,
  // changing nothing. The browser's Back button walks their own views (history entries kept by this viewer, not the address).
  let PARTY = null;
  // a place the players may be shown: a known location with a name to give or not, never a stand-in
  const shownPlace = (id) => { const o = id && get(id); return o && o.type === "location" && !o.template && o.unknown !== true ? o.id : W.root.id; };
  function playerGo(locId, focusId) {
    const id = shownPlace(locId);
    if (id === HERE && !focusId) return;
    try { history.pushState({ owvPlayer: id }, "", location.href); } catch { /* no history here: the Back button just leaves the page */ }
    view(id, focusId);
  }
  // `update` waits for a move or a turn under way to end, and only the last word counts
  let LATER = null, LATER_TRIES = 0;
  function applyLater(next) {
    LATER = next;
    if (LATER_TRIES) return;
    const tick = () => {
      if ((GLIDE || TURN) && LATER_TRIES++ < 60) return void (LATER_TIMER = setTimeout(tick, 60));
      LATER_TRIES = 0;
      const n = LATER;
      LATER = null;
      if (n) { try { applyUpdate(n); } catch (err) { showError(err); } }
    };
    LATER_TRIES = 1;
    tick();
  }
  let LATER_TIMER = null;
  CLEANUP.push(() => clearTimeout(LATER_TIMER));
  function applyUpdate(next) {
    let { world: given, state, here } = next;
    if (next.play) {
      // the play and the party: the world's players are cut from the game here (`world` is the world as prepared; the one mounted when not given)
      const inp = playerInput({ ...OPT, ...next, world: given ?? world });
      ({ world: given, state, here } = inp);
    } else if (given || next.visited || next.night !== undefined) {
      const w = typeof given === "string" ? JSON.parse(given) : given;
      state = { ...(state ?? snapshot()), ...(next.visited ? { visited: next.visited } : {}), ...(next.night !== undefined ? { night: next.night === true } : {}),
        ...(w ? { flags: { ...stateOf({ world: w }, null).flags, ...((state ?? snapshot()).flags || {}) } } : {}) };
      if (state.night !== true) delete state.night;
    }
    if (given) {
      const w = typeof given === "string" ? JSON.parse(given) : given;
      if (w && Array.isArray(w.objects)) {
        // the tree keeps the folds the player chose
        const open = new Set([...ROOT.querySelectorAll("#tree details[data-tree-of][open]")].map((d) => d.dataset.treeOf));
        setWorld(w);
        ROOT.querySelectorAll("#tree details[data-tree-of]").forEach((d) => { if (open.has(d.dataset.treeOf)) d.open = true; });
      }
    }
    const rot = PLAY.rot || 0;
    PLAY = freshPlay(state ?? snapshot());
    PLAY.rot = rot;
    PLAY.game = false;
    VISITED = new Set(PLAY.visited);
    const before = PARTY;
    PARTY = shownPlace(here ?? PARTY);
    if (PARTY !== before || !HERE || shownPlace(HERE) !== HERE) return view(PARTY);
    // the party stayed where it was: the player stays where they look, with the text, the scroll and the open cards
    const open = [...ROOT.querySelectorAll(".item.open[data-item]")].map((el) => el.dataset.item);
    const scrolls = ["side", "detail"].map((id) => byId(id).scrollTop);
    if (GLIDE) { const G = GLIDE; GLIDE = null; cancelAnimationFrame(G.raf); endGlide(G); }
    snapshotPlan();
    PREV = null; // the same place: no zoom through
    render(HERE);
    for (const key of open) { const el = ROOT.querySelector(`.item[data-item="${CSS.escape(key)}"]`); if (el) setItem(el, true); }
    ["side", "detail"].forEach((id, i) => { byId(id).scrollTop = scrolls[i]; });
  }

  let SET_HASH = null; // the address as this viewer last set it
  function go(locId, focusId) {
    // staying on the party's place: a thing in this place may be shown (its card opens), nowhere else is gone to
    if (STAY) return void (locId === HERE && focusId && view(HERE, focusId));
    if (PLAYER) return playerGo(locId, focusId);
    const hash = `#${encodeURIComponent(locId)}${focusId ? `/${encodeURIComponent(focusId)}` : ""}`;
    SET_HASH = hash;
    if (location.hash === hash) route(); else location.hash = hash;
  }

  // ---------- going through a passage (game mode) ----------
  // A closed door opens as the party goes through. A locked or barred one, a side not found yet or
  // a trap not dealt with asks first; « Open and go through » marks them dealt with.

  function obstacles(p, end) {
    const out = [];
    const shut = !isOpen(p) && ["locked", "barred"].includes(authoredClosure(p));
    if (shut) out.push({ text: t(authoredClosure(p) === "locked" ? "Locked: {0}." : "Barred: {0}.", nameOf(p)), actions: [{ do: "unlock", passage: p.id }] });
    const side = p[`side_${end}`];
    if (side?.visibility === "hidden" && !flagged(sideKey(p, end)) && !sideRevealed(side))
      out.push({ text: t("Not found yet from this side: {0}.", nameOf(p)), actions: [{ do: "find", target: p.id, side: end }] });
    for (const c of kids(p.id)) if (c.type === "trap" && c.armed !== false && !isDone(c))
      out.push({ text: t("Trap not dealt with: {0}.", nameOf(c)), actions: [{ do: "disarm", trap: c.id }] });
    return out;
  }

  // ---------- going to a place by clicking it (SPEC §7.2, §13.4, OWF 0.9) ----------
  // A place entered only through passages puts the party in a room: the end of the passage from
  // where it is (asked when there are several), else its entry room. A place under another parent
  // that a passage joins to here is reached through that passage.
  const placesIn = (id) => kids(id).filter((c) => c.type === "location" && !c.template);
  function waysInto(id, from) {
    const out = [];
    if (!from || from === id || isWithin(from, id)) return out;
    for (const p of W.passages) for (const [e, o] of [["a", "b"], ["b", "a"]])
      if (p[o] === from && (p[e] === id || isWithin(p[e], id))) out.push({ p, end: e });
    return out;
  }
  function entryOf(id, seen = new Set()) {
    const L = get(id);
    if (!L || seen.has(id) || !placesIn(id).length) return L ? id : null;
    seen.add(id);
    let r = L.entry && get(L.entry) && L.entry !== id && isWithin(L.entry, id) ? L.entry : null;
    if (!r) for (const p of W.passages) {
      const ia = isWithin(p.a, id) && p.a !== id, ib = isWithin(p.b, id) && p.b !== id;
      if (ia !== ib) { r = ia ? p.a : p.b; break; }
    }
    return entryOf(r || placesIn(id)[0].id, seen);
  }
  const takeWay = ({ p, end }) => goThrough(`${p.id}:${end === "a" ? "b" : "a"}`, p[end]);
  let WAYS = [];
  function arrive(toId) {
    if (isGroup(get(toId))) { const to = CORE.arrive(toId, HERE); if (to && to !== toId) return arrive(to); }
    const Y = get(toId), F = get(HERE);
    if (!Y || !F || Y.type !== "location") return tripGo(toId);
    const hub = isHub(Y) || isSiteMark(Y);
    if (!hub && Y.parent === F.parent) return tripGo(toId);
    const ways = waysInto(toId, F.id);
    if (ways.length === 1) return takeWay(ways[0]);
    if (ways.length > 1) {
      WAYS = ways;
      const dlg = byId("way-pick");
      dlg.querySelector(".pass-body").innerHTML = `<h2>${esc(t("Which way?"))}</h2>
        <p>${esc(t("Several passages lead from {0} to {1}.", nameOf(F), nameOf(Y)))}</p>
        <ul class="ways">${ways.map((w, i) => `<li><button class="btn" data-way="${i}">${esc(nameOf(w.p))} → ${esc(nameOf(get(w.p[w.end])))}</button></li>`).join("")}</ul>`;
      return dlg.showModal();
    }
    return tripGo(hub ? entryOf(toId) : toId);
  }

  function goThrough(via, toId, focusId) {
    const [pid, end] = via.split(":");
    const p = get(pid);
    if (!PLAY.game || !p || p.type !== "passage") return tripGo(toId, focusId);
    const pass = (chosen) => {
      const todo = chosen.flatMap((o) => o.actions);
      // going through a secret door finds it from both sides: what the players are told of it needs both
      for (const e of ["a", "b"]) if (p[`side_${e}`]?.visibility === "hidden" && !flagged(sideKey(p, e)) && !todo.some((a) => a.do === "find" && a.side === e)) todo.push({ do: "find", target: p.id, side: e });
      if (isDoor(p) && !isOpen(p)) todo.push({ do: "open", passage: p.id }); // a closed door opens on passing
      for (const a of todo) if (!act(a, { draw: false })) { COMMIT = null; return redrawGame(); }
      tripGo(toId, focusId);
    };
    const list = obstacles(p, end);
    if (!list.length) return pass([]);
    const dlg = byId("pass-warn");
    dlg.querySelector(".pass-body").innerHTML = `<h2>${esc(t("Before going through"))}</h2>
      <ul>${list.map((o) => `<li>${esc(o.text)}</li>`).join("")}</ul>`;
    PENDING = () => pass(list);
    dlg.showModal();
  }
  let PENDING = null;

  // ---------- the graph of a level ----------
  // For a place without a plan: the places under its parent ("level"), laid out from the compass
  // directions of their passages, drawn in the plan area. Clicking a place goes there.

  const VEC = { n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0], nw: [-1, -1] };
  // layout only: stairs and ladders read naturally as above / below
  const LAYOUT_VEC = { up: [0, -1], down: [0, 1] };
  const GRAPH_X = 190, GRAPH_Y = 100; // one step of the layout, in the drawing's units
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
        // a way into the unknown is drawn only beside the place it starts from, not beside the places that hold it
        if (PLAYER && isUnknown(to) && (aOn ? p.a : p.b) !== node) continue;
        stubs.push({ p, node, to, dir: side.direction, hidden: side.visibility === "hidden", end: aOn ? "a" : "b" });
      }
    }
    return { nodes, edges, stubs };
  }

  // Places joined in loops by passages that say nothing of where they lie (portals, or no direction
  // given): no side is the right one, so they stand in a ring, in the world's order, and every line
  // between them shows. [[id, x, y]] in the layout's units, or null when they are not such places.
  function ringOf(startId, nodes, edges) {
    const group = new Set([startId]);
    for (const id of group) for (const e of edges) if (e.a === id) group.add(e.b); else if (e.b === id) group.add(e.a);
    const n = group.size, inside = edges.filter((e) => group.has(e.a));
    const links = new Set(inside.map((e) => [e.a, e.b].sort((a, b) => (a < b ? -1 : 1)).join(" ")));
    if (n < 3 || n > 12 || links.size < n || !inside.every((e) => e.p.nature === "portal" || (!e.da && !e.db))) return null;
    const R = 100 / Math.sin(Math.PI / n); // neighbours 200 apart, more across, where names are long
    return nodes.filter((o) => group.has(o.id)).map((o, i) => {
      const a = (2 * Math.PI * i) / n - Math.PI / 2;
      return [o.id, (1.3 * R * Math.cos(a)) / GRAPH_X, (R * Math.sin(a)) / GRAPH_Y];
    });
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
      const ring = ringOf(start.id, nodes, edges);
      if (ring) {
        const left = pos.size ? Math.max(...[...pos.values()].map((p) => p[0])) + 2 - Math.min(...ring.map(([, x]) => x)) : 0;
        for (const [id, x, y] of ring) {
          pos.set(id, [x + left, y]);
          for (const cx of [Math.floor(x + left), Math.ceil(x + left)]) for (const cy of [Math.floor(y), Math.ceil(y)]) taken.add(key(cx, cy));
        }
        continue;
      }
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
    const UX = GRAPH_X, UY = GRAPH_Y, NW = 150, NH = 46;
    const at = (id) => { const [x, y] = pos.get(id); return [x * UX, y * UY]; };
    const showSeen = !PLAYER && (PLAY.game || VISITED.size > 0);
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
      return `<g class="stub${st.hidden ? " hidden" : ""}${isUnknown(st.to) ? " unexplored" : ""}${sub ? " crossing" : ""}" data-go="${esc(st.to)}"><title>${esc(destLabel(st.to, st.node))}${tr.text ? ` — ${esc(tr.text)}` : ""}</title>
        <line x1="${x}" y1="${y}" x2="${ex}" y2="${ey}"/>
        <g data-upright data-cx="${ex}" data-cy="${ey}">
          <rect x="${ex - 100}" y="${top}" width="200" height="${h}" rx="14"/>
          ${lines2.map((l, i) => `<text x="${ex}" y="${top + 21 + 16 * i}" text-anchor="middle">${i ? "" : "→ "}${esc(l)}</text>`).join("")}
          ${sub ? `<text class="sub" x="${ex}" y="${top + 21 + 16 * lines2.length}" text-anchor="middle">⇥ ${esc(short(sub, 30))}</text>` : ""}
        </g></g>`;
    });
    const nodes = graph.nodes.map((n) => {
      const [x, y] = at(n.id);
      const seen = !isHub(n) && !isGroup(n) && [...VISITED].some((v) => isWithin(v, n.id));
      const cls = ["node", n.id === focus || n.id === HERE ? "here" : "", PLAYER && n.id === PARTY ? "party" : "", isHub(n) ? "shell" : "", n.id === level.id ? "level" : "",
        showSeen && !isHub(n) && !isGroup(n) ? (seen ? "visited" : "unvisited") : "", n.visibility === "hidden" ? "hidden" : ""].filter(Boolean).join(" ");
      return `<g class="${cls}" data-go="${esc(n.id)}"${n.id === HERE ? "" : ` data-nb="${esc(n.id)}"`}><g data-upright data-cx="${x}" data-cy="${y}">
        <rect x="${x - NW / 2}" y="${y - NH / 2}" width="${NW}" height="${NH}" rx="8"/>
        <text x="${x}" y="${y + 5}" text-anchor="middle">${showSeen && seen ? "✓ " : ""}${flag(n.id)}${esc(short(nameOf(n), 20))}</text>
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
      pins: graph.nodes.map((n) => { const [x, y] = at(n.id); return pinMarks(n, [x, y - NH / 2], n.id === level.id, [x, y]); }).join(""),
    };
  }

  // ---------- loading ----------

  // the tree of places (the Places menu): each place, its places inside, folded but for the way to here
  function treeHtml(id, way = new Set()) {
    if (way.has(id)) return ""; // a loop of places: not followed
    way = new Set(way).add(id);
    const sub = kids(id).filter((c) => c.type === "location" && !c.template);
    const link = `<button class="link" data-go="${esc(id)}" data-tree="${esc(id)}">${esc(partLabel(get(id)))}</button>`;
    return sub.length ? `<li><details data-tree-of="${esc(id)}"><summary>${link}</summary><ul>${sub.map((c) => treeHtml(c.id, way)).join("")}</ul></details></li>` : `<li>${link}</li>`;
  }
  function markTree(locId) {
    const tree = byId("tree");
    if (!tree) return;
    const way = new Set([...ancestors(locId), get(locId)].map((o) => o.id));
    tree.querySelectorAll("details[data-tree-of]").forEach((d) => (d.open = way.has(d.dataset.treeOf)));
    tree.querySelectorAll("[data-tree]").forEach((b) => b.classList.toggle("here", b.dataset.tree === locId));
  }

  // reads a world into the viewer's indexes and the lists around the plan; the state of play and the place shown are the caller's
  let JUMP_SHARED = new Set(); // the names more than one place has
  // the world as the viewer reads it, and as core does: the index, the places, their neighbours. After every action it is the game's copy that is read
  function indexGame(given = GAME.world) {
    // where a place is on its map: two whole numbers, or it is not placed (they go into the drawing as they are)
    const placed = (o) => Number.isInteger(o.origin?.x) && Number.isInteger(o.origin?.y);
    const read = { ...given, objects: given.objects.map((o) => (o?.origin && !placed(o) ? { ...o, origin: undefined } : o)) };
    const before = CORE;
    CORE = readWorld(read);
    const w = indexWorld(read);
    if (!w.root) { CORE = before; throw new Error(t("No root location (a location without a parent).")); }
    W = w;
    BYID = null;
    HAS_LIGHT = null;
    WHERE.clear();
  }
  function setWorld(given) {
    indexGame(given);
    byId("world-title").textContent = W.info.title || "OpenWorld Viewer";
    const locs = [...W.byId.values()].filter((o) => o.type === "location" && !o.template && !(PLAYER && o.unknown === true));
    if (!STAY) {
      byId("tree").innerHTML = `<ul>${treeHtml(W.root.id)}</ul>`;
      // each place can be chosen: a name shared by several places is offered with what contains it ("Cellar (The Inn)"), then with its
      // whole path, then with its id, until each is its own and clashes with no name a place really has ("Cellar (Inn)" included);
      // the plain shared name is not offered, so it never picks one of them
      const names = locs.map((l) => ({ l, path: ancestors(l.id).map(nameOf), value: partLabel(l) }));
      const count = new Map();
      for (const x of names) count.set(x.value, (count.get(x.value) || 0) + 1);
      const taken = new Set(names.filter((x) => count.get(x.value) === 1).map((x) => x.value));
      let pending = names.filter((x) => count.get(x.value) > 1);
      const stages = [(x) => `${partLabel(x.l)} (${x.path.at(-1) ?? x.l.id})`, (x) => `${partLabel(x.l)} (${[...x.path, x.l.id].join(" › ")})`, (x) => `${partLabel(x.l)} [${x.l.id}]`];
      for (const how of stages) {
        const tries = new Map();
        for (const x of pending) tries.set(how(x), (tries.get(how(x)) || 0) + 1);
        pending = pending.filter((x) => {
          const v = how(x);
          if (tries.get(v) > 1 || taken.has(v)) return true;
          taken.add(v);
          x.value = v;
          return false;
        });
      }
      JUMP_SHARED = new Set(locs.map(partLabel).filter((v, i, all) => all.indexOf(v) !== all.lastIndexOf(v)));
      byId("jump-list").innerHTML = names
        .map((x) => `<option value="${esc(x.value)}" data-id="${esc(x.l.id)}">${esc(x.path.join(" › "))}</option>`).join("");
    }
    // the place to open, unless the address names one. A world whose top place is only a shell
    // (access: passages) with an entry opens there: no one is ever in the shell itself (§7.2).
  }
  // what a player's screen shows, from what the host gives: the world a party's players see (core's `view` of a game, or what the host cut
  // itself), with `visited` and `night`, and `here`; or the play, the party and the world as prepared, and the viewer cuts it
  function playerInput(o) {
    const given = typeof o.world === "string" ? JSON.parse(o.world) : o.world;
    if (o.play) {
      const g = startGame(given, { play: o.play, sha256: o.worldSha256, bytes: o.worldBytes });
      const pid = o.party ? g.game.parties.find((p) => p.id === o.party)?.id : g.game.parties[0]?.id;
      // a party that ended (or none left) has no view: nothing of the world is shown, never another party's
      if (!pid) return { world: { format: "openworld", version: given.version, world: { title: given.world?.title || "" }, objects: [{ id: "ended", type: "location", name: t("This party has ended"), description: t("This party has ended") }] }, state: { visited: [], flags: {} }, here: "ended" };
      if (g.error) say(g.error.index === null || g.error.index === undefined ? t("This play is not for this world: {0}", why(g.error)) : t("The play stops at action {0}: {1}", g.error.index + 1, why(g.error)), true);
      if (pid) {
        const v = viewOf(g.game, pid, hostInputs(g.game, o));
        if (v) return { world: v.world, state: { visited: v.visited, night: v.night, flags: stateOf({ world: v.world }, null).flags }, here: v.here };
      }
    }
    const fromWorld = stateOf({ world: given }, null).flags;
    return { world: given, state: { ...(o.state || {}), visited: o.visited ?? o.state?.visited ?? [], ...((o.night ?? o.state?.night) ? { night: true } : {}), flags: { ...fromWorld, ...(o.state?.flags || {}) } }, here: o.here ?? o.state?.party };
  }
  function loadWorld(given) {
    if (PLAYER) {
      const inp = playerInput({ ...OPT, world: given });
      setWorld(inp.world);
      PLAY = freshPlay(inp.state);
      VISITED = new Set(PLAY.visited);
      PARTY = shownPlace(inp.here);
      return view(PARTY);
    }
    setWorld(given);
    const g = loadPlay();
    refreshParty();
    // the page opens on the place of the party when a play says where it is (a new game opens where the world says)
    const start = OPT.start || (g.from === "play" || g.from === "state" ? partyId() : null) || (isHub(W.root) && W.root.entry ? entryOf(W.root.id) : null);
    if (start && !location.hash) history.replaceState(null, "", `${location.pathname}${location.search}#${encodeURIComponent(start)}`);
    // a share resumed (sharing: true): game mode stays as it was saved. In game mode the page opens on the party's place, whatever the
    // address says; either way nothing is marked and the party does not move
    if (SHARING) { const p = PLAY.game ? partyId() : null; return p ? quietGo(p) : quiet(() => route()); }
    route();
  }

  // Undo: the last action of the log is dropped and the log replayed; the host is told the play was replaced (onAction(null, play))
  const lastAction = () => (LOG && !PLAYER && !LOCKED ? LOG.log.at(-1) ?? null : null);
  function updateUndo() {
    const b = ROOT.querySelector("[data-undo]"), a = lastAction();
    if (!b) return;
    b.hidden = !a;
    if (a) { b.textContent = t("Undo"); b.title = t("Undo: {0}", describeAction(a, (id) => { const o = get(id); return o ? nameOf(o) : id; })); }
  }
  function undoLast() {
    const a = lastAction();
    if (!a) return;
    const keep = PID;
    dropQuestion();
    beginGame(world, null, { play: { ...LOG, log: LOG.log.slice(0, -1) }, party: keep });
    indexGame();
    readGame();
    say(t("Undone: {0}", describeAction(a)));
    report(null);
    redrawPlans();
    redrawGame();
  }
  // a character leaves the game (PLAY.md §6.1); when it was the last of the party followed, that party ends and the view follows another
  function leaveGame(id) {
    const c = GAME.characters.find((x) => x.id === id);
    if (!c || !confirm(t("{0} leaves the game? This is written in the log (Undo takes it back).", c.name))) return;
    const before = PID;
    if (!act({ do: "remove-character", character: id })) return;
    if (PID !== before && party()) followParty(PID);
    refreshParty();
  }
  // the view follows another party
  function followParty(id) {
    if (!party(id)) return;
    PID = id;
    readGame();
    SEE = null;
    savePlay();
    const at = partyId();
    if (at && HERE !== at) quietGo(at); else redrawGame();
  }
  // another play replaces this one (setState, setPlay): nothing is reported to the host, which gave it
  function replaceGame(given) {
    dropQuestion();
    beginGame(world, given.state ?? null, { play: given.play, party: given.party });
    if (LOCKED) say(LOCKED, true); else say("");
    indexGame();
    readGame();
    byId("game").checked = !!PLAY.game;
    redrawPlans();
    if (TRAVEL) refreshTravel(false);
    if (!byId("light").hidden) syncLightForm();
    refreshParty();
    if (SHARING) quiet(() => route()); else route();
    return !LOCKED;
  }

  // ---------- the Party window: characters, parties, the clock, who is where ----------
  const placeName = (id) => nameOf(get(id));
  function partyHtml() {
    if (!GAME) return "";
    const cur = party(), chars = GAME.characters, inParty = new Set(GAME.parties.flatMap((p) => p.characters)), free = chars.filter((c) => !inParty.has(c.id));
    const nameOfChar = (id) => chars.find((c) => c.id === id)?.name ?? id;
    const clock = cur ? clockOf(GAME, cur) : null;
    const parts = [`<h2>${esc(t("Party"))}</h2>`];
    if (cur) parts.push(`<p class="party-clock"><b>${esc(cur.id)}</b> · ${esc(placeName(cur.place))} · ${esc(t("day {0}, {1} ({2})", clock.day, clock.time, t(clock.night ? "night" : "day")))}</p>
      <form class="party-row" data-party-form="wait"><label>${esc(t("Wait (minutes)"))} <input type="number" name="minutes" min="1" step="any" value="10"></label> <button class="btn" type="submit">${esc(t("Wait"))}</button></form>`);
    parts.push(`<h3>${esc(t("Parties"))}</h3><ul class="party-list">${GAME.parties.map((p) => {
      const mates = GAME.parties.filter((q) => q.id !== p.id && q.place === p.place), c = clockOf(GAME, p);
      return `<li><label><input type="radio" name="follow" value="${esc(p.id)}" data-follow${p.id === PID ? " checked" : ""}> <b>${esc(p.id)}</b></label>
        ${esc(p.characters.map(nameOfChar).join(", "))} · ${esc(placeName(p.place))} · ${esc(c.time)}
        ${p.characters.length > 1 ? `<details><summary>${esc(t("Split…"))}</summary><form data-party-form="split" data-party="${esc(p.id)}">${p.characters.map((id) => `<label><input type="checkbox" name="c" value="${esc(id)}"> ${esc(nameOfChar(id))}</label>`).join(" ")}
          <input name="name" placeholder="${esc(t("Name of the new party"))}" required> <button class="btn" type="submit">${esc(t("Split off"))}</button></form></details>` : ""}
        ${mates.length ? `<form class="party-row" data-party-form="join" data-party="${esc(p.id)}"><select name="with">${mates.map((q) => `<option value="${esc(q.id)}">${esc(q.id)}</option>`).join("")}</select> <button class="btn" type="submit">${esc(t("Join"))}</button></form>` : ""}</li>`;
    }).join("") || `<li>${esc(t("No party yet."))}</li>`}</ul>`);
    if (free.length) parts.push(`<form class="party-row" data-party-form="form"><b>${esc(t("Form a party"))}</b> ${free.map((c) => `<label><input type="checkbox" name="c" value="${esc(c.id)}"> ${esc(c.name)}</label>`).join(" ")}
      <input name="name" placeholder="${esc(t("Name of the party"))}" required> <button class="btn" type="submit">${esc(t("Form"))}</button></form>`);
    parts.push(`<h3>${esc(t("Characters"))}</h3><ul class="party-list">${chars.map((c) => `<li><div class="party-row"><b>${esc(c.name)}</b>
      <button class="btn" type="button" data-leave="${esc(c.id)}" title="${esc(t("The character leaves the game"))}">${esc(t("Leaves the game"))}</button></div></li>`).join("")}</ul>
      <form class="party-row" data-party-form="character"><b>${esc(t("Add a character"))}</b> <input name="name" placeholder="${esc(t("Name"))}" required>
      <label>${esc(t("Joins"))} <select name="party"><option value="">${esc(t("no party"))}</option>${GAME.parties.map((p) => `<option value="${esc(p.id)}"${p.id === PID ? " selected" : ""}>${esc(p.id)}</option>`).join("")}</select></label> <button class="btn" type="submit">${esc(t("Add"))}</button></form>`);
    const far = atLargeOf(GAME);
    parts.push(`<h3>${esc(t("Whereabouts unknown"))}</h3>${far.length ? `<ul class="party-list">${far.map((o) => `<li>${esc(o.name)} <button class="btn" type="button" data-act="place" data-id="${esc(o.id)}">${esc(t("Place in {0}", placeName(partyId() ?? HERE)))}</button></li>`).join("")}</ul>` : `<p class="travel-note">${esc(t("Nobody is missing."))}</p>`}`);
    return parts.join("");
  }
  function refreshParty() {
    if (PLAYER || !GAME) return;
    updateUndo();
    const far = atLargeOf(GAME).length, badge = ROOT.querySelector(".party-count");
    if (badge) { badge.hidden = !far; badge.textContent = far ? ` ${far}` : ""; badge.title = t("Whereabouts unknown"); }
    const dlg = byId("party-dlg");
    if (dlg?.open) dlg.querySelector(".party-body").innerHTML = partyHtml();
  }
  function openParty() {
    const dlg = byId("party-dlg");
    dlg.querySelector(".party-body").innerHTML = partyHtml();
    if (!dlg.open) dlg.showModal();
  }
  on(ROOT, "change", (ev) => { if (ev.target.matches("[data-follow]")) followParty(ev.target.value); });
  on(ROOT, "submit", (ev) => {
    const f = ev.target.closest("[data-party-form]");
    if (!f) return;
    ev.preventDefault();
    const kind = f.dataset.partyForm, picked = [...f.querySelectorAll("input[name=c]:checked")].map((i) => i.value), name = f.elements.name?.value.trim();
    if (kind === "wait") act({ do: "wait", minutes: Number(f.elements.minutes.value) });
    else if (kind === "split") { if (picked.length) act({ do: "split", party: f.dataset.party, new: freshId(GAME, name), characters: picked }); }
    else if (kind === "join") act({ do: "join", party: f.dataset.party, with: f.elements.with.value });
    else if (kind === "form") { const at = partyId() ?? HERE; if (picked.length) act({ do: "form", party: freshId(GAME, name), characters: picked, place: at }); }
    else if (kind === "character") act({ do: "add-character", character: freshId(GAME, name), name, ...(f.elements.party.value ? { party: f.elements.party.value } : {}) });
    refreshParty();
  });

  // a button on a card: the action it stands for
  function doAct(what, id) {
    const o = get(id);
    if (what === "lock") return act({ do: "lock", passage: id });
    if (what === "unlock") return act({ do: "unlock", passage: id });
    if (what === "trigger") return act({ do: "trigger", trap: id });
    if (what === "remove") return act({ do: "remove", object: id });
    if (what === "place") { const at = partyId() ?? HERE; return at && W.byId.has(id) ? act({ do: "place", object: id, parent: at }) : null; }
  }
  // some of a group part ways: a new object (PLAY.md §6.4), gone or in the same place
  function splitGroup(id, box) {
    const o = get(id), entries = [];
    box.querySelectorAll("[data-entry]").forEach((i) => { const n = Number(i.value); if (n >= 1) entries.push({ name: o.creatures[Number(i.dataset.entry)].name, n }); });
    if (!entries.length) return say(t("Say how many leave."));
    act({ do: "split-group", group: id, new: freshId(GAME, `${id}-2`), entries, away: box.querySelector("[data-away]").checked });
  }
  // the clock moves: minutes, or until the dawn or the dusk
  function waitFor(what) {
    const p = party();
    if (!p) return;
    const m = what === "dawn" || what === "dusk" ? minutesUntil(GAME, p, PL.dayOf(GAME.world)[what]) : Number(what);
    if (m > 0) act({ do: "wait", minutes: m });
  }

  // ---------- events ----------

  on(ROOT, "change", (ev) => {
    if (!ev.target.matches("[data-level-only]")) return;
    LEVEL_VIEW.only = ev.target.checked;
    redrawPlans();
  });
  on(ROOT, "click", (ev) => {
    // the second click of a double click on "Arrive" or "Stop" lands on the plan under the panel that just closed: not a move
    if (performance.now() - TRIP_END < 600 && ev.target.closest("#plan")) return;
    if (ev.target.closest("[data-travel-close]")) return closeTravel();
    if (ev.target.closest("#handout[open] .creature-card [data-go]")) byId("handout").close(); // a link in a creature's card leaves the card
    if (ev.target.closest("[data-light-close]")) return closeLight();
    if (ev.target.closest("#light-btn")) return byId("light").hidden ? openLight() : closeLight();
    if (ev.target.closest("[data-travel-go]")) return goTravel();
    const stop = ev.target.closest("[data-travel-stop]");
    if (stop) return finishJourney(Number(stop.dataset.travelStop));
    const cr = ev.target.closest("[data-creature]");
    if (cr) return showCreature(cr.dataset.creature);
    if (ev.target.closest("#travel-btn")) return TRAVEL ? closeTravel() : openTravel();
    // with the travel panel open, a place clicked on the map is the destination, and the party stays (a drag never gets here)
    const pick = TRAVEL && ev.target.closest("#plan [data-go]");
    if (pick) { ev.preventDefault(); return chooseTravel(travelTarget(pick.dataset.go)); }
    // on a map shown for the route, nothing else in the plan acts: its markers and levels are not the party's place
    if (TRAVEL?.borrowed && ev.target.closest("#plan")) return;
    const lv = ev.target.closest("[data-level]");
    if (lv && TRAVEL && (TRAVEL.borrowed || (SCENE.kind === "inside" && SCENE.loc === TRAVEL.map))) return travelLevel(lv.dataset.level);
    if (lv) return pickLevel(lv.dataset.level);
    const pz = ev.target.closest("[data-pzoom]");
    if (pz) return zoomBy(Number(pz.dataset.pzoom) > 0 ? 1.25 : 0.8);
    if (ev.target.closest("[data-recentre]")) return recentre();
    const fg = ev.target.closest("[data-forget]");
    if (fg) {
      const target = fg.dataset.forget, side = fg.dataset.fside, o = get(target);
      if (!confirm(t("The party forgets “{0}”? This is written in the log (Undo takes it back).", o ? nameOf(o) : target))) return;
      return void act({ do: "forget", target, ...(side ? { side } : {}) });
    }
    const sh = ev.target.closest("[data-show]");
    if (sh && W) return showToPlayers(get(sh.dataset.show));
    if (ev.target.closest("[data-handout-close]")) return byId("handout").close();
    const wy = ev.target.closest("[data-way]");
    if (wy) { const w = WAYS[Number(wy.dataset.way)]; byId("way-pick").dataset.chosen = "1"; byId("way-pick").close(); WAYS = []; if (w) takeWay(w); else COMMIT = null; return; }
    const pw = ev.target.closest("[data-pass]");
    if (pw) { ev.preventDefault(); if (pw.dataset.pass === "go") byId("pass-warn").dataset.chosen = "1"; byId("pass-warn").close(); const f = PENDING; PENDING = null; if (pw.dataset.pass === "go" && f) f(); else COMMIT = null; return; }
    const ac = ev.target.closest("[data-action]");
    if (ac) { ac.closest("details")?.removeAttribute("open"); return OPT.actions?.[Number(ac.dataset.action)]?.onSelect?.(); }
    if (ev.target.closest("[data-to-party]")) return partyOf() && go(partyOf());
    if (ev.target.closest("[data-msg-close]")) return say("");
    if (ev.target.closest("[data-undo]")) return undoLast();
    const lv2 = ev.target.closest("[data-leave]");
    if (lv2) return leaveGame(lv2.dataset.leave);
    if (ev.target.closest("[data-party-open]")) return openParty();
    if (ev.target.closest("[data-party-close]")) return;
    const ac2 = ev.target.closest("[data-act]");
    if (ac2) return doAct(ac2.dataset.act, ac2.dataset.id);
    const sp = ev.target.closest("[data-split-go]");
    if (sp) return splitGroup(sp.dataset.splitGo, sp.closest("[data-split]"));
    const wt = ev.target.closest("[data-wait]");
    if (wt) return waitFor(wt.dataset.wait);
    const rs = ev.target.closest("[data-reset]");
    if (rs) {
      rs.closest("details").open = false;
      if (!confirm(t("Start the game again? The log, the characters and the parties are cleared."))) return;
      dropQuestion();
      beginGame(world, null, {});
      LOCKED = null;
      PLAY = freshPlay({ game: PLAY.game, rot: PLAY.rot });
      indexGame();
      readGame();
      report(null);
      redrawPlans();
      if (TRAVEL) refreshTravel(false);
      if (!byId("light").hidden) syncLightForm();
      const at = partyId();
      return SHARING ? quiet(() => (at ? view(at) : route())) : route();
    }
    const mk = ev.target.closest(".mk[data-mark]");
    if (mk) { tellSelected(mk.dataset.mark); return openItem(mk.dataset.mark, true); }
    const it = ev.target.closest(".item-toggle");
    if (it) { const el = it.closest(".item"); tellSelected(el.dataset.item); return setItem(el, !el.classList.contains("open")); }
    const tb = ev.target.closest("[data-turn]");
    if (tb) return turn(Number(tb.dataset.turn));
    const gt = ev.target.closest("[data-go]");
    if (gt) {
      ev.preventDefault();
      if (STAY) return go(gt.dataset.go, gt.dataset.focus); // go() only lets a thing in the place shown through
      gt.closest(".tree-menu")?.removeAttribute("open");
      if (isUnknown(gt.dataset.go)) return; // unexplored: the way is shown, not taken
      if (gt.dataset.via) goThrough(gt.dataset.via, gt.dataset.go, gt.dataset.focus);
      else if (PLAYER) go(isHub(get(gt.dataset.go)) && entryOf(gt.dataset.go) || gt.dataset.go, gt.dataset.focus);
      else if (!gt.dataset.focus && gt.closest("#plan")) arrive(gt.dataset.go); // a place clicked on the map
      else go(gt.dataset.go, gt.dataset.focus);
    }
  });
  if (STAY) { /* the address and Back do not move the view */ } else if (PLAYER) on(window, "popstate", (ev) => { if (W) view(shownPlace(ev.state?.owvPlayer ?? PARTY)); });
  else on(window, "hashchange", route);
  // a question asked on the way ("Which way?", an obstacle) closed with Escape or Cancel: the trip did not happen
  for (const id of ["way-pick", "pass-warn"]) on(byId(id), "close", () => { if (!byId(id).dataset.chosen) COMMIT = null; delete byId(id).dataset.chosen; });
  on(ROOT, "input", (ev) => {
    if (!TRAVEL) return;
    if (ev.target.id === "travel-to") typedDestination();
    else if (ev.target.matches("#travel-pace, #travel-slow")) refreshTravel(false);
  });
  on(ROOT, "change", (ev) => {
    if (!TRAVEL) return;
    if (ev.target.id === "travel-to") typedDestination();
    else if (ev.target.id === "travel-map") useEntry(entryFor(TRAVEL.entries, ev.target.value));
    else if (ev.target.matches("#travel-unit, #travel-swim")) refreshTravel(false);
  });
  on(document, "keydown", (ev) => {
    if (ev.key !== "Escape" || ROOT.querySelector("dialog[open]")) return;
    if (TRAVEL) closeTravel(); else if (!byId("light").hidden) closeLight();
  });
  on(ROOT, "change", (ev) => { if (ev.target.id?.startsWith("light-") && ev.target.closest("#light")) readLightForm(ev.target.id); });
  handMoves();
  on(ROOT, "pointermove", showTip);
  on(ROOT, "pointerleave", showTip);
  // hovering a marker or an exit on the plan lights its item, and hovering an item lights its marker
  on(ROOT, "mouseover", (ev) => {
    const m = ev.target.closest("[data-mark]");
    if (m) return highlight(m.dataset.mark, true);
    highlight(ev.target.closest(".item[data-item]")?.dataset.item || null, false);
  });
  let resizeTimer = null;
  // the plan's own size: it changes with the window, and also when the page lays it out after the
  // viewer starts (in a preview opening, say), or changes the panels around it
  const refit = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { fitScene(); }, 80); };
  const planSize = typeof ResizeObserver === "function" ? new ResizeObserver(refit) : null;
  if (planSize) planSize.observe(byId("plan")); else on(window, "resize", refit);
  CLEANUP.push(() => { clearTimeout(resizeTimer); planSize?.disconnect(); });
  on(ROOT, "change", (ev) => {
    if (ev.target.id === "game") {
      PLAY.game = ev.target.checked;
      savePlay();
      // sharing: game mode back on with the DM elsewhere takes the view to the party, not the party to the DM
      // (with no party, only a walk makes the place shown the party's)
      if (SHARING && PLAY.game) return partyId() ? quietGo(partyId()) : quiet(() => route());
      return route();
    }
    if (ev.target.id === "jump") {
      const opt = [...byId("jump-list").options].find((o) => o.value === ev.target.value);
      if (opt) { ev.target.title = ""; go(opt.dataset.id); ev.target.value = ""; ev.target.blur(); }
      // a name several places share goes nowhere on its own: the list offers each with what contains it
      else ev.target.title = JUMP_SHARED.has(ev.target.value) ? t("Several places have this name: choose one from the list.") : "";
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
    if (door) { act({ do: door.checked ? "open" : "close", passage: door.dataset.door }); return; }
    const att = ev.target.closest("[data-attitude]");
    if (att) { if (att.value) act({ do: "set-attitude", target: att.dataset.attitude, attitude: att.value }); return; }
    const box = ev.target.closest("[data-flag]");
    if (!box) return;
    // a box is the action that sets what it says; where that does not apply the box goes back (the page is drawn again)
    const r = flagActions(box.dataset.flag, box.checked, GAME);
    if (r.error) { say(t("Not done: {0}", t(r.error))); return redrawGame(); }
    for (const a of r.actions) if (!act(a, { draw: false })) return redrawGame();
    redrawGame();
  });
  on(document, "keydown", (ev) => {
    if ((ev.metaKey || ev.ctrlKey) && !ev.shiftKey && !ev.altKey && ev.key.toLowerCase() === "z" && !PLAYER && !ev.target.closest("input:not([type=checkbox]), textarea, select, [contenteditable]") && (ev.target === document.body || ROOT.contains(ev.target))) {
      if (lastAction()) { ev.preventDefault(); undoLast(); }
      return;
    }
  });
  on(document, "keydown", (ev) => {
    if (!W || ev.target.closest("input:not([type=checkbox]), textarea, select, [contenteditable]") || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    // only when the page is about the viewer: nothing outside it has the focus
    if (ev.target !== document.body && !ROOT.contains(ev.target)) return;
    if (ev.key === "+" || ev.key === "=") zoomBy(1.25);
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

  // Turning sharing on turns game mode on. If the party has a place the view goes there and nothing is marked; only without any party
  // does the place shown become the party's. It never takes the party to where the DM happens to be looking.
  function setSharing(on) {
    on = !!on && !PLAYER;
    if (on === SHARING) return;
    SHARING = on;
    SEE = null;
    byId("share-note").hidden = !on;
    if (!on) return void (HERE && quiet(() => view(HERE)));
    PLAY.game = true;
    byId("game").checked = true;
    const p = partyId();
    if (p) { quietGo(p); savePlay(); } else if (HERE) { view(HERE); savePlay(); }
  }
  SHARING = !!OPT.sharing && !PLAYER;
  byId("share-note").hidden = !SHARING;
  loadWorld(world);

  const api = {
    /** the world's own block (title, system, version…) */
    get world() { return W.info; },
    /** a copy of the play state */
    getState: snapshot,
    /** the party's place (a location id kept in the state as `party`), or null */
    get party() { return partyOf(); },
    /** replaces the play state (for instance after another device changed it); does not call onChange. A state with `play` in it replaces the play; an old one is converted */
    setState(state) {
      if (PLAYER) return applyLater({ state });
      PLAY = freshPlay(state);
      replaceGame({ state });
    },
    /** the play file (a new object after every action) */
    getPlay: () => LOG,
    /** replaces the play (another device changed it); `party` is the one to follow. Does not call onAction. Gives false when it is not for this world */
    setPlay(play, partyId) { if (PLAYER) return applyLater({ play, party: partyId }); return replaceGame({ play, party: partyId }); },
    /** applies an action as the DM's changes do (kept in the log, reported by onAction): { ok: true, follows } or { error: { code, reason } } */
    apply(action) {
      if (PLAYER) return { error: { code: "player", reason: "a player's screen changes nothing" } };
      const r = act(action);
      return r ? { ok: true, follows: r.follows } : { error: { code: LOCKED ? "locked" : "action", reason: LOCKED || byId("play-msg").firstElementChild.textContent } };
    },
    /** the game as core has it (the game's copy, characters, parties), or null */
    get game() { return GAME; },
    /** the parties: [{ id, characters, place, clock… }] */
    get parties() { return GAME ? GAME.parties : []; },
    /** the id of the party the view follows; setting it follows another */
    get partyId() { return PID; },
    followParty(id) { followParty(id); },
    /** a player's screen: replaces the world, the state and the party's place in place, without a remount (see the README) */
    update(next) {
      if (!PLAYER) throw new Error("OpenWorldViewer: update() is for a player's view: mount it with { player: true }.");
      applyLater(next && typeof next === "object" ? next : {});
    },
    /** shows (or hides) the boxes "Players see this"; turning them on turns game mode on and takes the view to the party (only without a party does the place shown become the party's) */
    setSharing(on) { setSharing(on); },
    /** replaces the pins: [{ location, label, title, marker? }] */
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
      ROOT.classList.remove("owv", "player", "stay", "dragging", "lighting", "travelling");
      delete ROOT.dataset.view;
      if (CURRENT === api) CURRENT = null;
      if (MOUNTED.get(ROOT) === api) MOUNTED.delete(ROOT);
    },
  };
  notifyPlay();
  MOUNTED.set(ROOT, api);
  if (!PLAYER) CURRENT = api;
  return api;

}
