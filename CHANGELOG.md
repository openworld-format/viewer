# Changelog

## 0.27.0 — 2026-12-27

- **Mount option `reset`** (default `true`): `reset: false` leaves "Reset the whole game" out of the DM's Menu, for a host that offers the reset itself behind its own confirmation. The separator goes with it, and without `actions` the Menu is not drawn at all. Without the option nothing changes.

## 0.26.0 — 2026-12-27

Needs openworld-core 0.16 (OWF 0.19, PLAY 0.4.0).

- **Light by day and by night** (SPEC §7.8): a place's `light: { day, night }` shades the plan, and shows in the place's light words, by the half of the party's time of day; each half is inherited on its own. Worlds with a plain `light` or `daylight` look as before.
- **Breaking for hosts: the viewer no longer reads `characteristics`.** Darkvision and the pace no longer come from the party's characters (the format keeps them but nothing reads them). They come only from the host: `partyTraits(party, characters)` gives `{ pace?, darkvision? }`; without it the pace is what the DM types in the Travel panel (kept in this browser) and there is no darkvision beyond the Light panel's. The Party window no longer has "pace per day" and "darkvision" fields, for a character or for "Add a character", and the viewer no longer writes `set-characteristics`. Characters `{ id, name, ext? }` display as before.
- **Mount options** (all optional, all about what the host decides): `partyTraits(party, characters)` (changed, see above), `carried(party)` (changed: it is now also given to core's `view`, with the darkvision of `partyTraits` and the Light panel, so a variant or a condition on `light` or `can_see` counts it), and the new `canSee(party, place)`, the host's word on sight; without it core falls back on the light (PLAY §8.4). The `view` the viewer exports takes the same inputs (`darkvision`, `carried`, `canSee`, `night`) as core's.
- **Player view**: the text of a place and of a side of a passage is the one its `variants` give for the party (core's `view`); a loot that is gone (no `parent`) is shown nowhere on a plan or a card; the DM finds it in "Whereabouts unknown" with the mobs and npcs that have no `parent` (SPEC §5.3), and can place it back there.
- **DM view, read-only**: a place, a passage side, a fixture and an npc have a small "What the host can act on" fold: a fixture's `actions` (name and `about`), a place's `on` keys (search, listen, rest, look), an npc's `knows` and `may`, and the variant texts with a short note of their condition. No buttons and no reaction is run: that is the host's. French translations are included.

## 0.25.1 — 2026-12-27

- **Pins draw above a place's site icon**: a pin, and above all a `marker: true` pin centred on a place that holds a site, was hidden under the round site icon (z-index 3 against 6). Pins are now drawn at 8, above the site icons and still under the panels and tooltips. A marker pin still lets the pointer through, so the site icon stays clickable.

## 0.25.0 — 2026-12-26

Two new mount options, both optional; nothing changes when they are left out.

- **Marker pins: `marker: true` on a pin** (`pins: [{ location, label, title, marker: true }]`, also with `setPins`): the pin is a plain icon (the `label`, or the pin icon without one), centred on the drawn place that is, or holds, its location, on the plan and on the graph, and still shown from the places around. It is not a button: no hover, no pointer cursor, no click, not in the tab order, and the pointer goes through it to what is under it. Its `title` is not a tooltip (that would need the pointer); it is the icon's accessible name. Pins without `marker` are as before. In the player's view too.
- **`onSelect({ id, type })`**: called when the DM clicks an object on a place's card or its marker on the plan, with the world's own object id and its type (`npc`, `mob`, `loot`, `trap`, `document`, `clue`, `fixture`, `event`, `service`…). Not called with `player: true`. The click does what it did; the page is only told. A throwing callback is logged, like `onNavigate`.

## 0.24.0 — 2026-12-26

- **Moving between neighbours keeps the zoom**: going to another place under the same parent (two rooms of a dungeon level, two areas of a map) keeps the view's scale, in metres to a pixel from each place's cell size (the same pixels to a cell when a place has none), by hand or fitted; a place that does not fit at that scale is fitted as before, and the zoom is never raised, except that a place that would fill less than 30% of the plan at that scale (neighbours with very different cell sizes) opens fitted as before. A glide between them ends on that scale. Going to a parent or a child, opening the first place and any other move are as before (a place opens fitted, at most 40 px a cell, 80 for the places inside a place). In the player's view too. The opening zoom is now measured beside the travel panel when it is open, as the plan is drawn.

## 0.23.1 — 2026-12-26

- **Large maps are fast**: the cells of one kind of ground on a plan (the floor, forest, hills, roads…) are one path each, not one per hex (a hex map of 3,400 cells had 10,500 paths); the lines between cells are drawn over the ground, so they are a little crisper over water and hatching than before (each cell used to draw its own lines, and the next cell's ground covered half of them). The floor's line is a fixed half pixel (`vector-effect`) instead of one that depends on `--px`, so a zoom no longer restyles every cell, and the markers are placed from the view's own numbers instead of asking the browser for the plan's layout. Names that would overlap are sorted out when a zoom or a pan pauses, not at each step.

## 0.23.0 — 2026-12-25

Needs openworld-core 0.15 (PLAY 0.3.0).

- **Forget** (`forget`, PLAY §6.5): "Forget this place" on a visited place's card (not for the party's current place), "Forget" on a thing the party found, saw or was given, and on a hidden side found; each with a confirmation, in the log, undone by Undo. French in the "tu" form.
- **`moveLog`** exported on `OpenWorldViewer` and by the module, with a `locale` option: the `dropped` entries and the `error` get a `text`. The viewer does not move a play itself; a play that does not match the world's hash stays locked and the host decides.
- **Core's refusals by code**: "Not done: {0}", "The play stops at action {0}: {1}" and `moveLog`'s `text` give a short sentence for each of core's error codes (action, field, unknown-id, wrong-type, party, exists, precondition, no-route, rolls, object, format, world), translated in French; in English it stays core's own detail, and in French core's detail follows the sentence in parentheses.
- French: "whereabouts unknown" is « disparu », "Reset visited places" is « Effacer les lieux visités » (not « Oublier »), a play is always « partie »; the reasons for unticking a found, seen or given box point to Forget.

- French: "Several places have this name…" says « choisis-en un » (it said « choisissez-en un »); "Whereabouts unknown" is « Disparus » (« Introuvables » read as "can't be found").
- French: the reasons given when a box cannot be unticked ("what a party found stays found"…) were shown in English inside the French text: they go through `t(...)` and have a "tu" translation. No other "vous" form was found in the locale file.

## 0.22.0 — 2026-12-25

Needs openworld-core 0.14 (OWF 0.18, PLAY 0.2.0).

- **Party window**: "Add a character" can put the new character straight into a party (a select, the party followed by default, or "no party"): `add-character` with `party`. Each character has "Leaves the game" (after a confirmation): `remove-character`. When it was the last of the party followed, that party ends and the view follows another. Characters that left are not offered anywhere.
- **Knocked out**: creature cards have a "knocked out" box next to "defeated" and "captured" (`knock-out` / `wake`), and a chip. A creature that core's `defeated` covers (dead, knocked out or captured) is dealt with, as defeated ones were: the card and marker look done.
- **Player screen**: the view shows defeated living creatures with their state; the chips (knocked out, captured, attitude) are drawn for the players too.
- **Ended parties**: `view(game, partyId)` exported by the viewer gives `null` for a party that is not in the game (core throws).
- **Ended parties, corrected**: a player's screen for a party that ended shows only "This party has ended", no map and nothing of the world (it no longer falls back to another party, whose knowledge it would leak).
- French for every string added since 0.20 (the Party window, Undo, trips, split and join, "Whereabouts unknown", the bar of refused actions, the door buttons…), in the "tu" form; "Lock" on a door's button is now "Lock the door" ("Lock" was already the noun).

## 0.21.1 — 2026-12-25

- **The "visited" chip** of a place is plain text again: it was still drawn as a button ("visited ×") with nothing behind it, since a log cannot un-visit a place.
- The README describes the play layer (play, `onAction`, the old state, players' screens, "Players see this" writing `see`, `give` or `find`).

## 0.21.0 — 2026-12-25

Needs openworld-core 0.13 (`openworld-core/play`; OWF 0.17, PLAY 0.1.0). The bundle includes the play code.

The viewer runs on a play: the game's copy of the world (what is so now), the characters and parties, and the log of actions. Every change the DM makes is an action applied by core and reported to the host.

- **New mount options.** `play` (a play file, object or text), `party` (the party the view follows), `worldSha256` / `worldBytes` (the hash check of PLAY §3.1; skipped without), `onAction(action, play)` (after each action, with the whole updated play to keep; `action` is `null` when the viewer made or converted the play), `partyTraits(party, characters)` (default: slowest pace, best darkvision of the party's characters), `carried(party)` (the lights carried; default: the Light panel). A play that is for another world, or stops at an action that does not apply, is said in a bar and nothing is written into it.
- **Old hosts keep working.** `state` (Appendix A) without `play` is converted once (`convertOldState`) and reported with `onAction(null, play)`. `onChange(state)` is still called after every change, with the play in `state.play`: a host that stores the state whole keeps the play; one that drops the key gets a new conversion at the next mount. Without `onAction` or `onChange` the state, with the play, stays in `localStorage` under the same key (an old stored state is converted at the first mount). `onPlay` also gets `play` and `party`.
- **Actions instead of marks.** Boxes and buttons on cards write `open`/`close`/`lock`/`unlock`, `light`/`put-out`, `take`, `kill`/`revive`, `capture`/`release`, `set-attitude`, `trigger`/`arm`/`disarm`, `happen`, `find`/`see`/`give`, `encounter`, `remove`, `place` and `split-group` ("Some leave…"). What an action cannot undo (found, seen, given, happened) is a disabled box. Going through a door writes the actions it needs. An action that does not apply says why and changes nothing.
- **0.17 state shown.** Defeated mobs and dead npcs, taken loot, captured, attitude, happened events and traps not armed show as chips and as done; a mob or npc with no parent is in the Party window under "Whereabouts unknown", with a button that places it in the party's place.
- **Party window** (Party button): the clock of the party followed with Wait, parties (follow one, split, join), characters with pace and darkvision, forming a party.
- **Travel and Light** use core: a trip writes `go` with the route, the pace and the dice the panel rolled (`random` as before), then an `encounter` for each entry that came up; the pace comes from the party's characters. Light shades the plan with `lightOf` and the carried lights; the day/night field is the party's clock, with Wait buttons.
- **Player's screen**: `mount(el, { player: true, world, play, party })` and `update({ play, party })` show core's `view(game, party)`; `world`, `visited`, `night`, `here` as sent by a host still work. `browse: false` is unchanged.
- **API**: `getPlay()`, `setPlay(play, party)`, `apply(action)`, `game`, `parties`, `partyId`, `followParty(id)`; `setState` takes a state with `play` in it.
- **Gone**: "Reset visited places" and the "visited" chip's hide button (a log cannot un-visit; "Reset the whole game" starts a new log, reported as `onAction(null, play)`), the day/night select, and the `:shown` flags (the "Players see this" ticks stay, and write `see`, `give` or `find`).
- **Undo**: an Undo button (and Ctrl/⌘+Z) drops the last action of the log and replays it; its title says what it undoes ("Undo: open Cellar door"). The host is told with `onAction(null, play)`: the play was replaced, like the conversion case.
- **"Players see this"** ticks write `see` (a clue), `give` (a document) or `find` (a hidden thing or a trap with `detect`); once ticked they stay (Undo is the way back). A thing the party sees when it is there has nothing to write and says so.
- A `go` with `travel` marks what core's `visited` holds; the viewer adds nothing of its own to it.
- **Exports**: `view(game, partyId, opts)` and `worldHash(textOrBytes)` (core's, from `openworld-core/play`), on the global and as named exports.
- `npm test` runs the tests of `src/play-bridge.js`.

## 0.20.0 — 2026-12-22

Needs openworld-core 0.12 (OWF 0.16).

- **Several things in one cell** (OWF 0.16, SPEC §8.2): a `legend` value may be a list of ids. The objects of a cell (a trap and a chest, a fixture and a mob) are drawn side by side across it, each smaller so that all fit, each its own marker that opens its own card (also on the faded markers of other rooms). Passages keep their own side of the cell, so a corner holds two doors, and two passages on one side of a cell share that edge side by side; stairs or a trapdoor in the floor take a place beside the objects. The list on the right and the hover boxes name every thing of the cell. A thing hidden from the players stays out of the cell while the other is shown. Things in a cell that also has a passage in a wall stand a little away from that wall, not under the exit icon. An id named under several characters (a pit over three cells, and in the cell it shares with a door) is drawn on each of them. A cell with one id looks as before.

## 0.19.0 — 2026-12-21

- **"Go to a place…" with places of the same name**: each can be chosen. A name that several places share is offered with what contains it ("Cellar (Upper caves)"), with its whole path or its id if that is still not enough, and the bare shared name is no longer offered. A name a place really has ("Cellar (Upper caves)") is never taken from it. Typing the shared name and leaving the field goes nowhere (it used to go to the first) and says, in the field's tooltip, to choose one from the list.
- **Travel and Light together**: with both panels open they no longer cover each other. On a window of 1180 px or more Light stands to the left of Travel; on a narrower one they share the height of the plan (each scrolls inside itself). On a phone the Light button sits under the Travel button on the plan (it was at the foot of the page, under the open panel's buttons, and could not be reached after opening Travel, and, while a panel is open, both buttons stay sticky on the corner of the plan, which itself stays in sight (a little shorter while both are open). On a wide window a panel never reaches the other's button (Travel stops above the Light button, Light below the Travel button).
- **`browse: false`** (a mount option, only with `player: true`; default `true`, with which nothing changes): a player's screen that stays on the party's place, for a shared table screen or players' phones. The players still drag, zoom (wheel, pinch, + and −), turn the view and open cards, but nothing takes the view to another place: a click on another room, a place drawn around it, an exit, a marker in another room or an "Unexplored" exit does nothing (the hover box still shows), and so does Enter on it, and nothing that goes nowhere has a pointer cursor. There is no "Places" button and no "Go to a place…" search, the path at the top and the other links to places are plain text, there is no "Back to the party", and the levels of a plan (which are other rooms) are not offered. The address (`#id`, Back, Forward) does not move the view, and the viewer leaves the address and `document.title` alone. `viewer.update({ world, state, here })` still moves the view when the party moves, as usual, and keeps zoom and turn when it stays.

## 0.18.0 — 2026-12-21

Needs openworld-core 0.11.0 for the player features (`playerView`, `playersSee`, the boxes "Players see this"); with 0.10 they are absent.

What changes for a page that does not share with players (the DM's screen, with or without game mode):
- The state of play has a new key, **`party`**: the id of the place where the party is, written when the DM goes to a place in game mode. `onChange` is therefore called on every move in game mode, not only when a place is visited for the first time. A site that keeps the state itself (L'Auberge, for instance) must keep `party` with the rest and give it back in `state` at the next mount (it is a string; a page that validates the keys must let it through). Without it the viewer simply has no party until the DM walks somewhere in game mode.
- A trip (Go there, Arrive, a stop) marks the places it passed as visited in game mode, not only the one it ends in. Going through a door in game mode marks every hidden side of it found, not only the one the party leaves by.
- While sharing in game mode, Back, Forward and a typed address may take the party only to a place already visited; anywhere else the view goes to the party and nothing is marked.
- The "visited" chip of a place is a button that hides it again (not on the party's own place). "Reset" also clears `party`.
- A "Back to the party" button shows when the DM looks at another place than `party`.
- Mounting into an element that already holds a viewer replaces that viewer.

- **Player's screen**: `mount(el, { player: true, world, state, here })` shows what `playerView` gives, changes and stores nothing, lets the players look at the known places freely with a "Back to the party" button and the party marked in the name of its place (a flag). Unexplored exits show as "Unexplored".
- **`viewer.update({ world, state, here })`** replaces what a player's screen shows in place: a move of the party brings the view to it; otherwise the player stays where they look, keeping zoom, turn, scroll and open cards.
- **Fog of war** on the players' plans: one pre-rendered soft, irregular cover over whatever has no known cell (CSS `--fog`), faded in over the old one when a place becomes known. Behind walls it begins at the wall; on open ground it is opaque at the outer edge of the cells and thins inwards over about half a cell, wavering by a third of a cell, so the ground dissolves before its outline is reached (the middle of a cell stays clear).
- **`onPlay({ state, here })`** option, and `party` in the state of play (the place where the party is, written in game mode); the viewer exports `playerView` and `playersSee`.
- **Hide again**: the "visited" chip of a place is a button that unmarks it. A journey stopped or ended in game mode marks the places it passed as visited. "Back to the party" shows on the DM's screen when it is elsewhere.
- **"Players see this"** (`sharing: true` or `viewer.setSharing(true)`): a box on each npc, mob, loot, document, clue, trap, fixture and service says what the players will see once the party is in the place shown (core's `playersSee` with `assume`); a thing no box can show says why (inside something not found, defeated, noted on a place that holds others); ticking writes `<id>:shown`, and the flag is removed when the rules would say the same anyway. Things that are `dm-only` have no box. Turning sharing on turns game mode on but never moves the party: with a `party` the view goes there and nothing is marked; only without one does the place shown become the party's. Resuming a share at mount keeps game mode as saved and opens on the party's place in game mode. Mounting, `setState`, a reset and ticking game mode back on while sharing mark nothing and never move the party; a reset clears `party`; what is ticked follows `playersSee` with no `here` when there is no party.
- A trip ("Go there", "Arrive" or a stop) marks the places it passed as visited, in game mode.
- Mounting into an element that holds a viewer replaces it.

## 0.17.0 — 2026-12-21

Follows OpenWorld Format 0.15. Needs openworld-core 0.10.0 (`encounterRolls`, `rollTable`, `travelTable`, `lightOf`, `lightSource`, `lightOnMap`; the cells of a route have `cost` and `days`): with core 0.9.0 everything works as in 0.16, without encounters or light.

- **Random encounters on the way** (SPEC §13.11). When places on a trip have encounter tables with `travel`, the panel says under the distance and time how many rolls the trip brings and their odds ("2 encounter rolls, 1 in 6 each"; "always" for a table without a chance; "No encounter roll on this trip"). With at least one roll the main button is "Set out": it rolls everything, and the panel gives the outcome ("3 rolls, 1 encounter") and the encounters in order (number, time, place, table, the entry's text, its creatures as a link that opens their card without moving the party). The same numbers stand on the line, on flat maps, cylinders and globes. "Arrive" goes to the destination; "Stop at <place>" on an encounter goes to its place (on the start of the route, "Stop: stay in <place>": the party does not move), and later encounters never happened. Closing, Escape, or changing destination, map, level or traveller drops the journey and keeps nothing. When core reports more than 1,000 rolls, only the first 1,000 are shown, and the panel says so.
- **The clock is kept in the state of play.** What remains of the progress to the next roll (`leftover`, 0 to 1) is kept with the other marks, in what `onChange` gives, and reset with "Reset the whole game". "Go there" on a trip with no roll keeps it too. In `sequence` tables, the entries that happened (up to the stop, or all on arrival) tick the box `<id>:seq:<i>` of the card; two rolls of one journey never give the same entry.
- **New option `random`** of `mount`: `() => number in [0, 1)`, the dice of a journey. Default: `crypto.getRandomValues`. Give your own to get the same rolls every time.
- **The encounter table's card says its `travel`** in words next to `when`: "Every 4 hours of travel, 1 in 6".
- **On a phone** the plan stays in sight above the panel while it is open, and the list of encounters scrolls inside the panel.
- **Light** (SPEC §7.8, §10.11, §13.12). The plan is shaded where a place or the sources that burn make it dim (lightly) or dark (more): pools of light show round lamps and braziers, doors that are closed stop them, and what the world says nothing about, or says is bright, is drawn as before. Names, doors, markers and terrain stay readable; the shading is one merged path for each of dim and dark in each room, under the names and the markers, and it is drawn with the plan, so it follows zoom, turns, levels and moves with no flash. On cylinders and globes only the light of the places is shown.
- **Lights are objects.** A fixture or loot that is a light source has a "lit" box on its card and in lists (`<id>:lit`, from the `lit` it starts with); a `fixed` one says "always lit" or "never lit". Its marker shows a spark when it burns and a barred disc when it is out (also on lamps in the rooms around). At night the surroundings of a building are shaded by the light of their own map. Its card says how far it lights ("bright to 20 ft, dim to 40 ft"). Opening or closing a door, finding a hidden passage, lighting or putting out a source, or taking the loot redraws the light at once.
- **Light control**, shown when the world states a light or has a source: shading on or off, day or night (in the game: `night: true` in the state), what the party carries (nothing, candle, torch, lamp, lantern, own distances) and darkvision. Shading, carried light and darkvision are kept in this browser for every world under `openworld-viewer:light`, as the traveller is (not when the page keeps the state or `storageKey` is `false`).
- **The panel of a place says how lit it is**: "Dark. Light from: Brazier. The party sees by torchlight: bright to 20 ft, dim to 40 ft. Those with darkvision see to 60 ft." ("Daylight.", "Dark: it is night."). A place the world says nothing about says nothing. No circle is drawn for the carried light: the viewer does not know where in the room the party stands. When a plan has too many lights to spread, the Light control says some are left out.
- **The state of play** also keeps `night` (when it is night) and the `<id>:lit` marks, reset with "Reset the whole game".
- **A journey is kept only when the party moves.** The clock and the entries of a sequence are saved once the party has gone through its own move: if "Which way?" or an obstacle is cancelled, or the party goes elsewhere (Back, `go`, `setState`, a reset), nothing is used up and the question is closed.

## 0.16.0 — 2026-12-21

Follows OpenWorld Format 0.14. Needs openworld-core 0.9.0 (`routeMaps`, and the row shift of each cell): with an older core the feature does not appear.

- **Travel to…** (SPEC §13.10). On a hex map with other places on it, a "Travel to…" button opens a panel: choose a destination (type its name, or click it on the map), set the traveller (pace per day in mi or km, "Slow ground: ×", "Can cross deep water"), and read the distance and time, with the main places passed. "Go there" moves the party; closing, Escape or moving away removes the line. A room in a village on the map travels from the village.
- **Several maps and levels.** The panel measures on the nearest hex map the place is on, and when there are several (a town with a map of its own on a region's map) offers "On the map of:". On a map with levels it follows the level shown, and a level button changes what is offered and measured. When the party's place is not drawn on the map, the plan area shows that map while the panel is open; closing puts the room's plan back with its view and levels.
- **Destinations have texts of their own.** Places with the same name are told apart by where they lie, then by a number; the text names exactly one place, and the destination goes as soon as the text matches none.
- **The route is a line** through the cells, from a dot to a target, over the ground and under the names and markers, on flat maps, across the join of a cylinder and on a globe (the part behind the horizon is not drawn). The view moves to show all of it where the map allows.
- **Time.** A day of travel is 8 hours: under a day it is "about N hours", to the half hour from an hour ("about 3½ hours", "environ 3 h 30"), and minutes under an hour; from a day it is days. Without a grid only the number of cells shows; without convertible units, only the distance. When there is no route, a sentence says why; with no way on foot, it says that "Can cross deep water" gives one.
- **The traveller is kept in this browser**, for every world, under `openworld-viewer:traveller` (default 24 mi a day, slow × 2, no water). Not kept when the page keeps the state (`onChange`) or `storageKey` is `false`.

## 0.15.0 — 2026-12-20

Follows OpenWorld Format 0.14.

- **Worlds that are round** (SPEC §8.10). A hex map whose `surface` is a cylinder has no left or right edge: drag it, and it goes round for as long as you like. One that is a sphere is a globe: drag it to turn it, zoom in and it is a map of hexes around the place you are in, with the north up. Its 12 pentagons hold places like any other cell.
- Going to another place on such a map takes the short way round, across the join if that is shorter. Neighbours, walls, doors and their directions are right there too.
- On these maps a site that holds no other places (a city, a camp) opens on the map it stands on.

## 0.14.0 — 2026-12-18

- **Names in the middle.** The name of a room around the current one is at the room's true middle. It was on the cell nearest to it, half a cell off in a room an even number of cells wide. When the middle is not in the room (a ring, a crescent), the name still goes on its nearest cell.
- **Turning the map is one movement.** The view moves and zooms to its new place while it turns; it used to jump there first. Turning again before it ends goes on from what is on the screen.
- **An overview of places joined by portals is a ring.** Places linked in loops by portals, or by passages without a direction, stand in a circle with every link showing. They were laid out by the walls their portals are in, which could look like a chain.
- **Links name the place at the other end.** In an overview, a place's ways in say where they come from ("portal from Beacon Station → Beacon Vault"), and "Ways in and out" names the place as well as the room.

## 0.13.5 — 2026-12-18

- **Through black, one place at a time.** The place left fades out, then the new one fades in. The new plan was drawn under the old one from the start, so both were seen together, and the texts around it changed at once; they now go and come with their plan.

## 0.13.4 — 2026-12-18

- **Moving to a place on a map that has nothing in common with this one fades through black**: a portal to another station, a town with no place on the region's map. It was a quick cross-fade, which looked like one more step on the same map. With reduced motion asked for, the plan changes at once, as before.
- **A world opens on its entry.** When the top place is a shell whose places are reached only through passages (`access: passages`) and it names an `entry`, the world opens there rather than on its overview. The overview is one click away, in the path at the top.

## 0.13.3 — 2026-12-18

- **Security: a world could run code in the page.** A few values the format defines as numbers or fixed words (how many creatures or items, a passage's nature and length, an object's type) were written into the page without being escaped, so a hostile file could carry a script. They are now escaped, and a place whose origin is not two whole numbers is not placed. Update if your page opens files from other people.

## 0.13.2 — 2026-12-18

- The list of neighbours the party can walk into is headed "Opens on to" instead of "Open ground around": it is read in caverns as well as in fields and streets.

## 0.13.1 — 2026-12-17

- **Moves between maps are one camera.** Going into a building, a room on another plan or a village, and back out, lines the two plans up (through the places both draw, else through the place's outline on the other map) and glides the view from where it was to the new place. The old plan follows the camera and fades over the new one, so the street and houses both show stay where they are. Before, the old map zoomed in and faded while the new one grew from the middle on its own, which looked like being carried somewhere else. Plans with nothing in common cross-fade quickly, without zooming.
- **Fitting.** Zooming out ends with everything drawn in view and centred. The view refits whenever the plan area changes size, not only the window (a preview that lays the viewer out after it starts). Moving to another place keeps the zoom only when the new place still fills a good part of the screen at it; otherwise it opens fitted.
- "Back to this place" is offered after zooming with the − and + buttons too, and goes back to the opening zoom as well as the opening place.
- The current room's name is shown on its own plan, along its top edge.
- On a phone the plan comes first, then the levels and the legend, then the text and the cards.
- An NPC's card shows its stat block (its `catalog` reference).
- Creatures and items always show their number, "1 × Gray Ooze" included.
- An exit's card says where you arrive: "You enter Brackenford › The Green", the place itself included.
- A hub (a building entered through its doors) and a group are no longer ticked as visited on the plans and the graph when a room inside them was visited. They are never visited as such.

## 0.13.0 — 2026-12-16

- Moving the plan by hand (drag, wheel, two fingers) and drawing the ground now come from [openworld-map](https://github.com/openworld-format/map), which the editor shares. Nothing changes on screen.
- The hatching patterns are `#owm-hatch` and `#owm-cross`; the root also has class `owm`.

## 0.12.2 — 2026-12-16

- A site's outline on the map (a village) is drawn at the same strength as the other places around it, so it no longer looks like the place you are in.

## 0.12.1 — 2026-12-16

- **Moves between maps are animated too.** Going into a place drawn on the map you are on (from Main Street into the inn, from the vale into the village) zooms the map into it while the place's own plan fades in and settles. Coming back out zooms out of it. A move between places that are not drawn on each other's maps (down the cave mouth, a search) cross-fades. All of it takes about half a second, and none of it runs when the system asks for reduced motion.

## 0.12.0 — 2026-12-16

For OWF 0.13. Needs openworld-core 0.6.

- **Moving between places glides.** Going to another place drawn on the same map moves the view there quickly, eased in and out, so you see where you went. It still keeps the zoom when the new place fits on the screen.
- **Ends that are apart.** A passage whose two ends are on one plan but not side by side (a tunnel running a mile under the hills) is drawn as three dots between them, with its `length` beside the middle one. Its card says how long it is.
- A site covering several cells has its icon and name at the middle of its footprint, where its cells meet.

## 0.11.0 — 2026-12-16

For OWF 0.12. Needs openworld-core 0.6.

- **Groups and their parts.** A group is drawn on its parent's map through its parts. Its name is written once over each stretch of unnamed parts, moving aside when another name is in the way, and the edges between parts of one group are drawn fainter. An unnamed part goes by its group's name, told apart where it has to be: "The Greywood · north-west", and "The Vale Road · west, by The Sheepwalks" when two parts lie the same way. An unnamed part with no description shows its group's.
- Going to a group puts the party in the part beside where it is, else the nearest part. The way through open ground is found across the whole map, through groups.
- **Footprints.** A site covering several cells is drawn on all of them, with its icon on the cell nearest its middle.
- A passage whose direction is written is drawn on that side of its cell, inside a room as well as on its edge. A way into a place that is not on the map (a cave under the fells) is drawn with that place's name.
- Hovering a place beside the one you are in shows its ground and how it moves: "Forest · difficult ground", impassable ground in red, and "partly deep water" where some of its cells differ.
- The places around the one you are in are drawn at half opacity, visited or not, and the edges between places more faintly.

## 0.10.0 — 2026-12-16

For OWF 0.11. Needs openworld-core 0.5.

- **Kinds of ground.** A world's own kinds (`world.kinds`: an ice shelf, a lava field…) are drawn in their colour, and every kind by how it moves: difficult ground hatched, impassable ground cross-hatched, water in blue. A place's ground now draws its hatching too, so forest, heath and marsh read as difficult without hatching each cell.
- The side panel names a place's kind of ground and how it moves ("Deep wood · impassable"), with the world's description of it and its DM notes.
- Under "Open ground around", a neighbour that cannot be entered is marked impassable.

## 0.9.0 — 2026-12-15

For OWF 0.10.

- **Open ground.** Places with `bounded: false` are crossed freely into their unbounded neighbours. The edge between two of them is drawn as a thin boundary, the same everywhere, instead of a wall with gaps where a passage happened to be. The side panel lists those neighbours under "Open ground around", with their directions.
- **Ground colours.** A place's `ground` (grassland, forest, hills, marsh…) tints its cells on every plan and map, in light and dark themes. `impassable` terrain is cross-hatched.
- **The zoom stays when you move.** Going to another place on the same grid keeps the zoom you had, when the new place fits on the screen at that zoom. Otherwise it opens at its own zoom, as before.
- **Fixed:** turning the view and turning it back left the arrows on the exit icons slightly off-centre in their circles.
- Needs openworld-core 0.4.

## 0.8.2 — 2026-12-15

- **Long texts stay quick.** A plan whose rows end in very long runs of spaces no longer freezes the page (openworld-core 0.3.1), and a quote box's `[!NOTE]` marker is read without a slow pattern.
- The demo server (`npm run demo`) serves nothing outside the package folder, not even a neighbouring folder with a similar name.
- Releases install a fixed version of npm and run no package's install scripts.
- Needs openworld-core 0.3.1.

## 0.8.1 — 2026-12-13

- **Plans zoom in.** Every plan and map zooms in to 120 pixels per cell, with the buttons, the wheel or a pinch, on any size of window. Until now a room did not zoom past the view it opened with, and a map stopped at 40 pixels per cell.
- **Maps fill the plan area.** A place showing the places inside it opens filling the plan area, on the place you come from, else on its middle. Zoom out to see all of it.
- **Pinching on a touch screen** zooms the plan; it only worked on a trackpad.

## 0.8.0 — 2026-12-11

For OWF 0.9.

- **Other levels are hidden by default.** Untick "Only this level" to see them faded.
- **What is around the building.** In a room of a building placed on its parent's plan, the places around the building show, faded and clickable.
- **Clicking a place on the map enters it.** A building or a hub opens on a room, not an overview: the end of the passage from where you are (a dialog asks which, when several lead there), else its `entry`, else the inner end of one of its entrances, else its first room. A place under another parent is reached through the passage that joins them.
- **Hover boxes on markers**: a character's name and attitude, where a passage leads, what a group of creatures or a pile of loot holds ("15 creatures"), a few words for the rest.
- **Sites** (OWF 0.9 `site`): an icon over the place on its parent's map; a site may stand on one cell of a hex map while its own plan has its own grid.
- Needs openworld-core 0.3.

## 0.7.1 — 2026-12-11

- **The room you are in has its own colour** on its plan, the same tint as on the map, so it no longer looks like a faded room not yet seen. The legend has it as "where you are".

## 0.7.0 — 2026-12-10

Follows [OpenWorld Format 0.8](https://openworld.observer/spec#86-the-parent-chain).

- **Stacked levels.** A place whose rooms are on `levels` shows one level at a time. The other levels are drawn faded behind it, and can be hidden with "Only this level". A panel at the top left of the plan lists the levels from top to bottom: click one to go to the room above or below. A place with levels opens on the level with its way in, over its own plan.
- Rooms on different levels are never neighbours on the plan, even where they overlap.

## 0.6.2 — 2026-12-09

- **The repository moved** to the [openworld-format](https://github.com/openworld-format) organisation on GitHub. The old address redirects. Nothing else changes.

## 0.6.1 — 2026-12-09

- **The floor plan geometry comes from [openworld-core](https://github.com/openworld-format/core)**, now a dependency. Nothing changes on screen. `openworld-viewer/shape` still works but only imports `openworld-core/shape`, so it is a module now, not a classic script: load `openworld-core`'s `shape.js` for that.

## 0.6.0 — 2026-12-09

- **OpenWorld Format 0.7: no more scenario.** The Scenario view (quests, scenes, the Three Clue Rule) is gone, with `scenario.js` and the `openworld-viewer/scenario` export. A world of an earlier version that has quests and scenes still opens: they and what sits in them are left out. Clues are shown with what they point to.

## 0.5.0 — 2026-12-09

- **OpenWorld Format 0.6.** Stairs, ladders, trapdoors, dumbwaiters, lifts and shafts going up or down are drawn in the floor, even on cells against a wall, with their icon on their cells. Worlds of earlier versions are drawn as before.

## 0.4.1 — 2026-12-08

- **A door in a corner** is drawn on the one wall its direction names, with its exit icon there. It used to be drawn on neither wall, its icon in the middle of the cell.

## 0.4.0 — 2026-12-08

- **The tree of places.** A Places button lists every place and the places inside it, folded but for the way to where you are; clicking one goes there.
- **A place holding places shows them.** A place without a plan whose places have no plans either, such as a village holding its tavern, now shows the graph of its own places instead of itself as one box among its neighbours. The breadcrumb still goes up.
- **Graph lines into places.** A passage that leads inside a place on the graph draws a line to that place, not a stub. Passages leaving from deeper inside a place show as stubs too.
- **Places without passages between them sit closer together**, and a small graph opens on all of it.
- **The other rooms' ways out.** On a plan, the other rooms' passages that leave the place drawn show faded, with where they lead on hover; clicking one goes there. Passages between those rooms show nothing more.
- **Game mode: going through a passage.** Following an exit through a closed door opens it. A door locked or barred, a side not found yet or a trap not dealt with asks first: « Open and go through » marks them open, found or disarmed. Jumps that do not cross a passage (search, breadcrumb, graph, the Places menu) go straight there.

## 0.3.0 — 2026-12-08

- **Languages.** `locale: "fr"` shows the viewer's own words in French; an object of translations gives any other language. The world's texts stay as written.
- **Pins.** `pins` (and `setPins`) let the page mark places on the plans and the graph, such as where the party is. A pin sits on the place drawn that holds its location, so it shows from the rooms around it too.
- **`onNavigate(locationId)`** tells the page which location is on screen.
- **`gameToggle: false`** leaves out the Game mode switch, for pages that decide it themselves.

## 0.2.0 — 2026-12-08

- **The whole place around the room.** A room's plan now shows every other place under the same parent that has a plan and a position, not only the rooms its passages lead to. A place with its own places inside, such as a manor seen from the village street, shows only its outline and name.
- **What is in the other rooms.** Their creatures, loot, traps and the rest show on the plan, faded; clicking one goes to its room with it opened. Hovering another room lists what is in it. Far out, the faded markers are hidden.
- **Zoom and pan.** Zoom in and out next to the compass, with the mouse wheel, trackpad pinch or the + and − keys; drag the plan to move it. A place opens centred and at its closest zoom; going to another place starts afresh, and a button brings the view back.
- **No more level map.** The Map button, its corner map and the M key are gone. A place without a plan shows, in the plan area, the plans of the places inside it when they all have one, or else the graph of its level.
- **Every place has the same layout**: its text on the left, its plan or graph in the middle, its contents and exits on the right.
- **Doors** fill their whole edge. A one-cell door opens as a single leaf; a wider door opens as a double door, with a leaf at each end.

## 0.1.0 — 2026-12-08

The viewer of [openworld.observer](https://openworld.observer), as a library of its own. It reads worlds up to OpenWorld Format 0.5.

- `OpenWorldViewer.mount(element, options)` draws the viewer into any element.
- The play state comes from the host page (`state`, `onChange`), or else stays in `localStorage`.
- The host can add a link home, entries to the Menu, and file opening.
- The stylesheet is scoped under `.owv`.
