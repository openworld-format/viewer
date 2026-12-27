// The viewer's side of play (PLAY.md 0.1.0, openworld-core 0.13 `openworld-core/play`): starting a game from what the host gives, the old
// play state (SPEC Appendix A) as a view of a game, the action a box on a card stands for, and the small computations a viewer adds to
// what core gives (the host's inputs for sight and light, the dice of a journey). No DOM here.
import { replay, apply, convertOldState, worldHash, dayOf, isNight, timeOfDay, atLarge, defeated, canSee as coreCanSee, view as coreView, PLAY_VERSION } from "openworld-core/play";

export { replay, apply, atLarge, isNight, defeated };

/** core's `view` of a party, or null when the party is not in the game any more (it ended in a `join`, or its last character left) */
export function viewOf(game, party, options) {
  const id = typeof party === "string" ? party : party?.id;
  return Array.isArray(game?.parties) && game.parties.some((p) => p.id === id) ? coreView(game, id, options) : null;
}

const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const hexOf = (s) => typeof s === "string" && /^[0-9a-f]{64}$/.test(s);

/** the SHA-256 of a world as the host gives it: `sha256` (hex) or `bytes` (the .owf file); else null */
export function hashOf({ sha256, bytes } = {}) {
  if (hexOf(sha256)) return sha256;
  if (bytes instanceof Uint8Array || bytes instanceof ArrayBuffer) return worldHash(bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : bytes);
  if (typeof bytes === "string") return worldHash(new TextEncoder().encode(bytes));
  return null;
}

/** a play file as an object (a play file given as text is parsed), or null when it is none */
export function parsePlay(play) {
  if (typeof play === "string") { try { play = JSON.parse(play); } catch { return null; } }
  return isObj(play) && play.format === "openworld-play" && Array.isArray(play.log) ? play : null;
}

const NO_PARTY = (world, sha) => ({ format: "openworld-play", play: PLAY_VERSION, world: { title: world.world?.title ?? "", version: world.version, ...(sha ? { sha256: sha } : {}) }, log: [] });

/**
 * The game to start from. `given` is { play?, state?, sha256?, bytes?, here? }: the play file (an object or its text), or a state of play
 * that holds one (`state.play`), or an old state of play (Appendix A: converted once), or nothing (a party at the start).
 * Gives { game, play, from, converted, left, error }:
 *   from       "play", "state" (the play inside the state), "converted" (an old state, or none) or "none" (nothing could be built)
 *   converted  true when the viewer made the play file, so that the host has to keep it
 *   left       what the conversion left out (convertOldState's `left`)
 *   error      a PlayError when the play file could not be used: `index` is the action it stopped at (the game is as it stood before it),
 *              or null when the file is not for this world or not a play file (the game is then a fresh one that must not be written)
 */
export function startGame(world, given = {}) {
  const sha = hashOf(given);
  const options = { ...(sha ? { sha256: sha } : {}) };
  const own = parsePlay(given.play) ?? (isObj(given.state) ? parsePlay(given.state.play) : null);
  const bad = given.play !== undefined && given.play !== null && !own ? { code: "format", reason: "not a play file: `format` and `log` are needed", index: null } : null;
  if (own && !bad) {
    const game = replay(world, own, options);
    if (game.world) return { game, play: own, from: given.play ? "play" : "state", converted: false, left: [], error: game.error ?? null };
    return { ...fresh(world, sha, given), error: game.error, play: own, from: "none-bad" };
  }
  const made = fresh(world, sha, given);
  return bad ? { ...made, error: bad } : made;
}

let WARNED = false;
// a party at the start, or the old state converted. Without the hash of the world's file the play does not name one (and does not follow
// play.schema.json, which requires it): the host should pass `worldSha256` or `worldBytes`
function fresh(world, sha, given) {
  const state = isObj(given.state) ? given.state : {};
  if (!sha && !WARNED) { WARNED = true; console.warn("openworld-viewer: pass worldBytes or worldSha256 so the play can be checked"); }
  try {
    const { play, left } = convertOldState(world, state, { ...(sha ? { sha256: sha } : {}), here: typeof state.party === "string" ? state.party : given.here });
    return { game: replay(world, play, {}), play, from: "converted", converted: true, left, error: null };
  } catch {
    const play = NO_PARTY(world, sha), game = replay(world, play, {});
    return { game, play, from: "none", converted: true, left: [], error: null };
  }
}

/**
 * Appendix A's keys as a game says them, for the parts of the viewer that read them: `{ visited, flags, party, night, leftover }` for one
 * party (`party` is its place). Nothing is stored in it that the game does not say: a world as prepared has no flags.
 */
export function stateOf(game, party) {
  const flags = {};
  for (const o of game.world.objects) {
    const id = o.id;
    if ((o.type === "mob" || o.type === "npc") && defeated(o)) flags[`${id}:done`] = true; // dead, knocked out or captured: dealt with
    else if (o.type === "loot" && o.taken === true) flags[`${id}:done`] = true;
    else if (o.type === "trap" && o.armed === false) flags[`${id}:disarmed`] = true;
    else if (o.type === "event" && o.happened === true) flags[`${id}:done`] = true;
    else if (o.type === "encounter-table" && Array.isArray(o.used)) for (const i of o.used) flags[`${id}:seq:${i}`] = true;
  }
  if (!party) return { visited: [], flags, party: null, night: false, leftover: 0 };
  const kind = new Map(game.world.objects.map((o) => [o.id, o.type]));
  for (const k of party.found) flags[`${k}:found`] = true;
  for (const id of party.seen) if (kind.get(id) === "clue") { flags[`${id}:found`] = true; flags[`${id}:done`] = true; }
  for (const id of party.given) flags[`${id}:done`] = true;
  return { visited: [...party.visited], flags, party: party.place, night: isNight(game, party), leftover: party.leftover || 0 };
}

/** an id for something new: `base`, then `base-2`, `base-3`… the first no object, character or party has (ids are never reused) */
export function freshId(game, base) {
  const taken = new Set([...game.world.objects.map((o) => o.id), ...game.characters.map((c) => c.id), ...game.parties.map((p) => p.id), ...game.ended]);
  const slug = String(base || "x").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-");
  let from = 0, to = slug.length;
  while (from < to && slug[from] === "-") from++;
  while (to > from && slug[to - 1] === "-") to--;
  const root = slug.slice(from, to) || "x";
  if (!taken.has(root)) return root;
  for (let n = 2; ; n++) if (!taken.has(`${root}-${n}`)) return `${root}-${n}`;
}

/** the `encounter` action for an entry of a table: a template the entry brings is made an instance with an id of its own; null when the table has no such entry */
export function encounterAction(game, table, index) {
  const t = game.world.objects.find((o) => o.id === table), entry = t?.entries?.[index];
  if (!entry) return null;
  const mob = typeof entry.mob === "string" ? game.world.objects.find((o) => o.id === entry.mob) : null;
  return { do: "encounter", table, entry: index, ...(mob?.template === true ? { add: freshId(game, `${mob.id}-1`) } : {}) };
}

/** what a box (a key of the old state) stands for, as the action that sets it: { actions } or { error } (nothing to write when it is so already: { actions: [] }) */
export function flagActions(key, checked, game) {
  const parts = key.split(":");
  const obj = (id) => game.world.objects.find((o) => o.id === id);
  const one = (...a) => ({ actions: a });
  const never = (words) => ({ error: words });
  if (parts.length === 3 && parts[2] === "found" && (parts[1] === "a" || parts[1] === "b")) return checked ? one({ do: "find", target: parts[0], side: parts[1] }) : never("what a party found stays found: use Forget");
  if (parts.length === 3 && parts[1] === "seq") {
    if (!checked) return never("an entry that happened stays used");
    const a = encounterAction(game, parts[0], Number(parts[2]));
    return a ? one(a) : never(`${parts[0]} has no entry ${parts[2]}`);
  }
  if (parts.length !== 2) return never(`no action for ${key}`);
  const [id, what] = parts, o = obj(id);
  if (!o) return never(`${id} is not in the game`);
  switch (what) {
    case "found": return checked ? one(o.type === "clue" ? { do: "see", target: id } : { do: "find", target: id }) : never("what a party found stays found: use Forget");
    case "armed": return one({ do: checked ? "arm" : "disarm", trap: id });
    case "lit": return one({ do: checked ? "light" : "put-out", source: id });
    case "shown": {
      if (!checked) return never("what the players have been shown stays shown: use Undo");
      if (o.type === "clue") return one({ do: "see", target: id });
      if (o.type === "document") return one({ do: "give", document: id });
      if (o.visibility === "hidden" || (o.type === "trap" && o.detect)) return one({ do: "find", target: id });
      return never("the players see this when the party is there: there is nothing to write");
    }
    case "out": return one({ do: checked ? "knock-out" : "wake", target: id });
    case "captured": return one({ do: checked ? "capture" : "release", target: id });
    case "alive": return one({ do: checked ? "revive" : "kill", target: id });
    case "done":
      switch (o.type) {
        case "mob": case "npc": return one({ do: checked ? "kill" : "revive", target: id });
        case "loot":
          if (checked) return one({ do: "take", loot: id });
          return o.parent ? one({ do: "place", object: id, parent: o.parent }) : never("this loot has no place to go back to");
        case "clue": return checked ? one({ do: "see", target: id }) : never("what a party has seen stays seen: use Forget");
        case "document": return checked ? one({ do: "give", document: id }) : never("a document that was given stays given: use Forget");
        case "event": return checked ? one({ do: "happen", event: id }) : never("an event that happened stays happened");
        case "trap": return one({ do: checked ? "trigger" : "arm", trap: id });
        default: return never(`nothing of type ${o.type} is done`);
      }
    default: return never(`no action for ${key}`);
  }
}

// ---------- what the host gives: traits, lights, sight ----------
// The format keeps no darkvision, pace or lights (OWF 0.19): `characteristics` on a character is kept but never read, here or in core.
// All of it comes from the host's mount options, and without them there is nothing.
const callHost = (fn, ...args) => { try { return fn(...JSON.parse(JSON.stringify(args))); } catch (err) { console.error(err); return undefined; } };

/** what a party travels and sees with, as the host says (`partyTraits(party, characters)`): `{ pace?, darkvision? }`, each a distance `{ size, unit }`; `{}` without it */
export function hostTraits(options, party, characters) {
  if (!party || typeof options?.partyTraits !== "function") return {};
  const r = callHost(options.partyTraits, party, characters ?? []);
  return isObj(r) ? r : {};
}

/**
 * The host inputs of core's `view` and `holds` (PLAY §8.4, §9) from the mount options: `darkvision` (true for a party whose `partyTraits` gives
 * a darkvision), `carried(party)` (the host's `carried`), `canSee(party, place)` (the host's `canSee`; left out without one, so core's fallback
 * counts). `extra` is what the page itself knows of the party it follows, `{ party, carried, darkvision }`, used when the host says nothing.
 */
export function hostInputs(game, options, extra = {}) {
  const mine = (p) => !!extra.party && p?.id === extra.party;
  // asked once for each party for as long as these inputs live (one `view`, one render): a variant's condition asks for them again and again
  const once = (fn) => { const seen = new Map(); return (p) => { const k = p?.id; if (!seen.has(k)) seen.set(k, fn(p)); return seen.get(k); }; };
  const out = {
    darkvision: once((p) => isDistance(hostTraits(options, p, game?.characters).darkvision) || (mine(p) && !!extra.darkvision?.())),
    carried: once((p) => {
      if (typeof options?.carried === "function") { const r = callHost(options.carried, p); if (Array.isArray(r)) return r; }
      return mine(p) && extra.carried ? extra.carried() : [];
    }),
  };
  // a host that throws has no word: core's own rule (darkvision, then the light and the lights carried) decides, never "cannot see"
  if (typeof options?.canSee === "function") {
    out.canSee = (p, place) => {
      try { return !!options.canSee(...JSON.parse(JSON.stringify([p, place]))); } catch (err) { console.error(err); }
      return out.darkvision(p) || coreCanSee(game, p, { carried: out.carried });
    };
  }
  return out;
}

const METRES = { ft: 0.3048, m: 1, km: 1000, mi: 1609.344 };
const isDistance = (d) => isObj(d) && Number.isFinite(d.size) && d.size > 0 && typeof d.unit === "string" && d.unit in METRES;

// ---------- dice ----------
const die = (random, sides) => 1 + Math.min(sides - 1, Math.floor(random() * sides));

/** the dice a journey asks for (core's `journey().rolls`), rolled: the `rolls` of a `go` with `travel` */
export function rollsFor(asks, random) {
  return asks.map((ask) => {
    const chance = ask.chance ? die(random, ask.chance.of) : undefined;
    const brings = !ask.chance || chance <= ask.chance.on;
    const d = ask.die && brings ? die(random, ask.die) : undefined;
    return { table: ask.table, ...(chance !== undefined ? { chance } : {}), ...(d !== undefined ? { die: d } : {}) };
  });
}

/** the `rolls` of a `go` for what the viewer rolled itself: [{ roll: { table }, result }] as `rollTable` gave them */
export function rollsOf(results) {
  return results.map(({ roll, result }) => ({ table: roll.table.id, ...(result.chance ? { chance: result.chance.roll } : {}), ...(Number.isInteger(result.roll) ? { die: result.roll } : {}) }));
}

// ---------- time ----------
const minutesOf = (hhmm) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm ?? "")); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
const pad = (n) => String(n).padStart(2, "0");

/** a party's clock in words: { day (from 1), time ("14:30"), night } */
export function clockOf(game, party) {
  const start = minutesOf(game.start) ?? dayOf(game.world).dawnMinutes, total = start + party.clock;
  const t = timeOfDay(game, party);
  return { day: Math.floor(total / 1440) + 1, time: `${pad(Math.floor(t / 60))}:${pad(Math.floor(t % 60))}`, night: isNight(game, party) };
}

/** the minutes to wait for the time of day to be `hhmm`, or null: used by the quick buttons ("until dawn") */
export function minutesUntil(game, party, hhmm) {
  const to = minutesOf(hhmm);
  if (to === null) return null;
  const left = (to - timeOfDay(game, party) + 1440) % 1440;
  return left === 0 ? 1440 : left;
}

/** the mobs and npcs at large in a game's copy: [{ id, name, type }] */
/** what has no `parent` in a game's copy and is listed for the GM (SPEC §5.3): mobs and npcs whose whereabouts are unknown, and loot that is gone */
export const atLargeOf = (game) => [...atLarge(game.world), ...game.world.objects.filter((o) => o.type === "loot" && !o.parent && !o.template)].map((o) => ({ id: o.id, name: o.name ?? o.id, type: o.type }));

/** core's error codes (PLAY.md §3) as short sentences, keyed by the English text, so that a locale can translate them */
const CODE_TEXT = {
  action: "this action does not exist or is badly written",
  field: "a field of the action is missing, unknown or of the wrong kind",
  "unknown-id": "this is not in the game",
  "wrong-type": "this does not apply to that kind of thing",
  party: "this party has not been formed, or has ended",
  exists: "this id is already taken",
  precondition: "this cannot be done in the state the game is in",
  "no-route": "there is no route, or its time is unknown",
  rolls: "the dice do not match the journey",
  object: "what is added breaks the rules of the world",
  format: "this is not a play file that can be read",
  world: "this is not the same version of the world",
};
/**
 * Why core refused something, in the words of `tr` (a translator: English text in, text out): by the error's `code`. An English reading
 * (`tr` gives the key back) gives core's own detail alone; a translated sentence is followed by it in parentheses; a code with no sentence here gives the detail.
 */
export function reasonText(error, tr = (s) => s) {
  const key = CODE_TEXT[error?.code];
  const detail = error?.reason ?? error?.message ?? "";
  if (!key) return detail;
  const said = tr(key);
  return said === key || !detail ? detail || said : `${said} (${detail})`; // a translation keeps core's detail after it
}

/** a few words for an action, for "Undo: …": `name(id)` gives an object's name */
export function describeAction(a, name = (id) => id) {
  const target = a.passage ?? a.trap ?? a.loot ?? a.target ?? a.source ?? a.event ?? a.document ?? a.object ?? a.group ?? a.to ?? a.table ?? a.character ?? a.party;
  const id = typeof target === "string" ? name(target) : "";
  return `${a.do}${id ? ` ${id}` : ""}${a.do === "wait" ? ` ${a.minutes} min` : ""}`;
}

/**
 * A condition (SPEC §10.12) in a few words, for a person; "" when it says nothing that can be shown. `name(id)` gives what to call an id,
 * `t` translates. Nothing is run here.
 */
export function conditionWords(c, name, t, depth = 0) {
  if (!isObj(c) || depth > 6) return "";
  const list = (x) => (Array.isArray(x) ? x : [x]).join("/");
  const again = (x) => conditionWords(x, name, t, depth + 1);
  const KEYS = ["all", "any", "not", "has", "known", "first_visit", "at", "light", "can_see", "night"];
  const words = ([k, v]) => {
    if (k === "all" || k === "any") return Array.isArray(v) ? v.map(again).filter(Boolean).join(t(k === "all" ? " and " : " or ")) : "";
    if (k === "not") { const w = again(v); return w ? `${t("not")} ${w}` : ""; }
    if (k === "has") return t("holds {0}", name(v));
    if (k === "known") return t("knows {0}", name(v));
    if (k === "first_visit") return t("first visit to {0}", name(v));
    if (k === "at") return t("in {0}", name(v));
    if (k === "light") return `${t("light")} ${list(v)}`;
    if (k === "can_see") return v === false ? t("cannot see") : t("can see");
    if (k === "night") return v === false ? t("day") : t("night");
    return "";
  };
  // a condition has one key, but a program may read several: all of them must hold
  const out = [];
  if ("object" in c) {
    const said = Object.entries(c).filter(([k]) => k !== "object" && !KEYS.includes(k)).map(([a, x]) => `${a} ${list(x)}`).join(", ");
    if (said) out.push(`${name(c.object)}: ${said}`);
  }
  for (const e of Object.entries(c)) if (KEYS.includes(e[0])) out.push(words(e));
  return out.filter(Boolean).join(t(" and "));
}
