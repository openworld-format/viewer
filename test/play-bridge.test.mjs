// The pure part of the viewer's play layer. Run with `npm test` (openworld-core with `./play`, 0.13, must be installed).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readWorld } from "openworld-core";
import { lightHalf } from "../src/light.js";
import { startGame, stateOf, flagActions, hostTraits, hostInputs, conditionWords, viewOf, rollsFor, rollsOf, clockOf, freshId, minutesUntil, atLargeOf, apply } from "../src/play-bridge.js";

const world = {
  format: "openworld", version: "0.17", world: { title: "Test hall" },
  objects: [
    { id: "hall", type: "location", name: "Hall", shape: "...\n...", description: "A hall." },
    { id: "cell", type: "location", name: "Cell", shape: "..", parent: "hall" },
    { id: "rat", type: "mob", name: "Rats", parent: "cell", creatures: [{ name: "Rat", count: 3 }] },
    { id: "gem", type: "loot", name: "Gem", parent: "cell", items: [{ name: "Gem" }] },
    { id: "pit", type: "trap", parent: "cell" },
    { id: "note", type: "clue", parent: "cell", content: "A note." },
    { id: "king", type: "npc", name: "The king", parent: "hall" },
  ],
};
const SHA = "a".repeat(64);

test("a world with no play starts a party and asks the host to keep the play file", () => {
  const g = startGame(world, { sha256: SHA });
  assert.equal(g.converted, true);
  assert.equal(g.from, "converted");
  assert.equal(g.game.parties.length, 1);
  assert.equal(g.play.world.sha256, SHA);
});

test("an old state is converted once, and a play file replays", () => {
  const old = startGame(world, { sha256: SHA, state: { visited: ["hall", "cell"], flags: { "rat:done": true, "gem:done": true, "pit:disarmed": true }, party: "cell" } });
  assert.equal(old.converted, true);
  const party = old.game.parties[0];
  assert.equal(party.place, "cell");
  const s = stateOf(old.game, party);
  assert.deepEqual(s.visited, ["hall", "cell"]);
  assert.equal(s.flags["rat:done"], true);
  assert.equal(s.flags["gem:done"], true);
  assert.equal(s.flags["pit:disarmed"], true);
  const again = startGame(world, { sha256: SHA, play: old.play });
  assert.equal(again.converted, false);
  assert.equal(again.error, null);
  assert.deepEqual(stateOf(again.game, again.game.parties[0]), s);
  const inState = startGame(world, { sha256: SHA, state: { play: old.play } });
  assert.equal(inState.from, "state");
});

test("a play file for another world is refused and nothing is written into it", () => {
  const old = startGame(world, { sha256: SHA });
  const other = startGame(world, { sha256: "b".repeat(64), play: old.play });
  assert.equal(other.error.code, "world");
  assert.equal(other.error.index, null);
  const bad = startGame(world, { play: { nonsense: true } });
  assert.equal(bad.error.code, "format");
});

test("an action that does not apply stops the replay at its index", () => {
  const g = startGame(world, { sha256: SHA });
  const play = { ...g.play, log: [...g.play.log, { do: "disarm", party: "party", trap: "pit" }, { do: "disarm", party: "party", trap: "pit" }] };
  const r = startGame(world, { sha256: SHA, play });
  assert.equal(r.error.index, g.play.log.length + 1);
  assert.equal(r.error.code, "precondition");
});

test("boxes are actions", () => {
  const g = startGame(world, { sha256: SHA }).game;
  assert.deepEqual(flagActions("rat:done", true, g).actions, [{ do: "kill", target: "rat" }]);
  assert.deepEqual(flagActions("rat:done", false, g).actions, [{ do: "revive", target: "rat" }]);
  assert.deepEqual(flagActions("gem:done", true, g).actions, [{ do: "take", loot: "gem" }]);
  assert.deepEqual(flagActions("gem:done", false, g).actions, [{ do: "place", object: "gem", parent: "cell" }]);
  assert.deepEqual(flagActions("pit:armed", false, g).actions, [{ do: "disarm", trap: "pit" }]);
  assert.deepEqual(flagActions("note:done", true, g).actions, [{ do: "see", target: "note" }]);
  assert.ok(flagActions("note:done", false, g).error);
  assert.ok(flagActions("nothing:done", true, g).error);
  const r = apply(g, { ...flagActions("rat:done", true, g).actions[0], party: "party" });
  assert.equal(stateOf(r.game, r.game.parties[0]).flags["rat:done"], true);
});

test("sight and light come only from the host, never from the characters' characteristics", () => {
  const g = startGame(world, { sha256: SHA }).game;
  g.characters = [{ id: "a", name: "A", characteristics: { pace: { size: 24, unit: "mi" }, darkvision: { size: 60, unit: "ft" } } }];
  g.parties[0].characters = ["a"];
  const p = g.parties[0];
  assert.deepEqual(hostTraits({}, p, g.characters), {});
  const bare = hostInputs(g, {});
  assert.equal(bare.darkvision(p), false); // darkvision on a character is never read
  assert.deepEqual(bare.carried(p), []);
  assert.equal(bare.canSee, undefined);
  const opts = { partyTraits: (party, chars) => ({ darkvision: { size: 30, unit: "m" }, pace: { size: 20, unit: "km" }, seen: [party.id, chars.length] }), carried: () => [{ source: "torch" }], canSee: (party, place) => place === "cell" };
  assert.deepEqual(hostTraits(opts, p, g.characters).pace, { size: 20, unit: "km" });
  const given = hostInputs(g, opts);
  assert.equal(given.darkvision(p), true);
  assert.deepEqual(given.carried(p), [{ source: "torch" }]);
  assert.equal(given.canSee(p, "cell"), true);
  assert.equal(given.canSee(p, "hall"), false);
  // what the page knows of the party followed is used when the host says nothing
  const page = hostInputs(g, {}, { party: p.id, carried: () => [{ bright: 20, dim: 40, unit: "ft" }], darkvision: () => true });
  assert.equal(page.darkvision(p), true);
  assert.deepEqual(page.carried(p), [{ bright: 20, dim: 40, unit: "ft" }]);
  assert.equal(page.darkvision({ id: "other" }), false);
});

test("a throwing host function is logged and counts as nothing", () => {
  const g = startGame(world, { sha256: SHA }).game, p = g.parties[0], log = console.error;
  console.error = () => {};
  try {
    assert.deepEqual(hostTraits({ partyTraits: () => { throw new Error("x"); } }, p, g.characters), {});
    assert.deepEqual(hostInputs(g, { carried: () => { throw new Error("x"); } }).carried(p), []);
  } finally { console.error = log; }
});

test("the viewer's sources never read characteristics", () => {
  for (const f of ["viewer.js", "play-bridge.js", "light.js", "index.js"]) {
    const src = readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
    assert.doesNotMatch(src.replace(/\/\/.*$/gm, ""), /characteristics/, f);
  }
});

test("the light of a place is the half of the party's time of day", () => {
  assert.equal(lightHalf("dim", true), "dim");
  assert.equal(lightHalf("daylight", false), "daylight");
  assert.equal(lightHalf({ day: "bright", night: "dark" }, true), "bright");
  assert.equal(lightHalf({ day: "bright", night: "dark" }, false), "dark");
  assert.equal(lightHalf({ day: "bright" }, false), null);
  assert.equal(lightHalf(null, true), null);
  const w = readWorld({ format: "openworld", version: "0.19", world: { title: "T" }, objects: [
    { id: "r", type: "location", name: "R" },
    { id: "yard", type: "location", name: "Yard", parent: "r", light: { day: "bright", night: "dark" } },
    { id: "hut", type: "location", name: "Hut", parent: "yard", light: { night: "dim" } },
  ] });
  assert.deepEqual(w.lightHalves("hut"), { day: "bright", night: "dim" }); // each half inherited on its own
  assert.equal(lightHalf(w.lightOf("yard"), false), "dark");
});

test("the players' view resolves the variants and shows no loot that is gone", () => {
  const w2 = { ...world, version: "0.19", objects: [
    ...world.objects.filter((o) => o.id !== "gem"),
    { id: "gem", type: "loot", name: "Gem", parent: "cell", items: [{ name: "Gem" }] },
    { id: "ring", type: "loot", name: "Ring", parent: "cell", items: [{ name: "Ring" }] },
  ] };
  w2.objects.find((o) => o.id === "cell").description = "Plain.";
  w2.objects.find((o) => o.id === "cell").variants = [{ if: { first_visit: "cell" }, text: "Your first time." }, { if: { night: true }, append: true, text: "It is night." }];
  const g = startGame(w2, { sha256: SHA }).game;
  const pid = g.parties[0].id;
  const go = apply(g, { do: "go", party: pid, to: "cell" });
  assert.ok(!go.error, go.error?.reason);
  let game = go.game;
  const before = viewOf(game, pid, hostInputs(game, {}));
  assert.equal(before.world.objects.find((o) => o.id === "cell").description, "Your first time.");
  assert.ok(before.world.objects.some((o) => o.id === "gem"));
  assert.ok(!JSON.stringify(before).includes("variants"));
  const rm = apply(game, { do: "remove", party: pid, object: "gem" });
  assert.ok(!rm.error, rm.error?.reason);
  game = rm.game;
  const after = viewOf(game, pid, hostInputs(game, {}));
  assert.ok(!after.world.objects.some((o) => o.id === "gem"));
  assert.ok(after.world.objects.some((o) => o.id === "ring"));
});

test("the dice of a journey", () => {
  const seq = [0.5, 0.99, 0.0, 0.5];
  const random = () => seq.shift();
  const rolls = rollsFor([{ table: "t", chance: { on: 1, of: 6 }, die: 20 }, { table: "u", chance: null, die: 10 }, { table: "v", chance: { on: 2, of: 6 }, die: 4 }], random);
  assert.equal(rolls[0].chance, 4);
  assert.equal(rolls[0].die, undefined);
  assert.equal(rolls[1].die, 10);
  assert.equal(rolls[2].chance, 1);
  assert.equal(rolls[2].die, 3);
  assert.deepEqual(rollsOf([{ roll: { table: { id: "t" } }, result: { chance: { roll: 2 }, roll: 7 } }, { roll: { table: { id: "u" } }, result: { chance: null, roll: null } }]), [{ table: "t", chance: 2, die: 7 }, { table: "u" }]);
});

test("the clock, ids, and creatures at large", () => {
  const g = startGame(world, { sha256: SHA }).game;
  const p = g.parties[0];
  assert.deepEqual(clockOf(g, p), { day: 1, time: "06:00", night: false });
  const later = apply(g, { do: "wait", party: "party", minutes: 13 * 60 + 30 }).game;
  assert.deepEqual(clockOf(later, later.parties[0]), { day: 1, time: "19:30", night: true });
  assert.equal(minutesUntil(later, later.parties[0], "06:00"), 10 * 60 + 30);
  assert.equal(freshId(g, "The Rat King!"), "the-rat-king");
  assert.equal(freshId(g, "rat"), "rat-2");
  const gone = apply(g, { do: "remove", party: "party", object: "king" }).game;
  assert.deepEqual(atLargeOf(gone), [{ id: "king", name: "The king", type: "npc" }]);
  const lost = apply(gone, { do: "remove", party: "party", object: "gem" }).game; // a gone loot is listed for the GM too, and can be placed back
  assert.deepEqual(atLargeOf(lost).map((o) => o.id), ["king", "gem"]);
  const back = apply(lost, { do: "place", party: "party", object: "gem", parent: "cell" });
  assert.ok(!back.error, back.error?.reason);
  assert.deepEqual(atLargeOf(back.game).map((o) => o.id), ["king"]);
});

test("ticking Players see this writes see, give or find", async () => {
  const { flagActions: fa, describeAction } = await import("../src/play-bridge.js");
  const g = startGame(world, { sha256: SHA }).game;
  assert.deepEqual(fa("note:shown", true, g).actions, [{ do: "see", target: "note" }]);
  assert.ok(fa("note:shown", false, g).error);
  assert.ok(fa("rat:shown", true, g).error);
  assert.equal(describeAction({ do: "open", passage: "door" }, () => "Cellar door"), "open Cellar door");
});

test("without the hash of the world's file the play names none", () => {
  const g = startGame(world, {});
  assert.equal(g.play.world.sha256, undefined);
  assert.equal(g.error, null);
  assert.equal(g.game.parties.length, 1);
});

test("knocked out, defeated, and a party that ended", async () => {
  const { viewOf, defeated } = await import("../src/play-bridge.js");
  let g = startGame(world, { sha256: SHA }).game;
  assert.deepEqual(flagActions("rat:out", true, g).actions, [{ do: "knock-out", target: "rat" }]);
  assert.deepEqual(flagActions("rat:out", false, g).actions, [{ do: "wake", target: "rat" }]);
  g = apply(g, { do: "knock-out", party: "party", target: "rat" }).game;
  assert.equal(stateOf(g, g.parties[0]).flags["rat:done"], true); // dealt with, though alive
  assert.equal(defeated(g.world.objects.find((o) => o.id === "rat")), true);
  assert.ok(viewOf(g, "party"));
  g = apply(g, { do: "remove-character", character: "the-party" }).game;
  assert.equal(g.parties.length, 0);
  assert.equal(viewOf(g, "party"), null);
});

test("a throwing canSee falls back on core's rule, not on 'cannot see'", () => {
  const g = startGame(world, { sha256: SHA }).game, p = g.parties[0], log = console.error;
  console.error = () => {};
  try {
    const dark = hostInputs(g, { canSee: () => { throw new Error("x"); } });
    assert.equal(dark.canSee(p, "hall"), false); // the world says nothing of light: core's rule says no
    assert.equal(hostInputs(g, { canSee: () => { throw new Error("x"); }, partyTraits: () => ({ darkvision: { size: 60, unit: "ft" } }) }).canSee(p, "hall"), true);
    assert.equal(hostInputs(g, { canSee: () => { throw new Error("x"); }, carried: () => [{ bright: 20, dim: 40, unit: "ft" }] }).canSee(p, "hall"), true);
  } finally { console.error = log; }
});

test("a condition in words", () => {
  const name = (id) => ({ ogre: "The ogre" })[id] || id, t = (s, ...a) => s.replace(/\{(\d)\}/g, (_, i) => a[i]);
  assert.equal(conditionWords({ object: "ogre", alive: false }, name, t), "The ogre: alive false");
  assert.equal(conditionWords({ attitude: "wary", object: "ogre" }, name, t), "The ogre: attitude wary"); // `object` need not come first
  assert.equal(conditionWords({ has: "gone-key" }, name, t), "holds gone-key"); // an id with no name is shown as it is
  assert.equal(conditionWords({ not: { night: true } }, name, t), "not night");
  assert.equal(conditionWords({ not: { nonsense: 1 } }, name, t), ""); // no dangling "not"
  assert.equal(conditionWords({ all: [{ night: true }, { can_see: false }] }, name, t), "night and cannot see");
  assert.equal(conditionWords({ night: true, has: "key" }, name, t), "night and holds key"); // every key of one condition must hold
  assert.equal(conditionWords({ object: "ogre", alive: false, night: true }, name, t), "The ogre: alive false and night");
  assert.equal(conditionWords(null, name, t), "");
});
