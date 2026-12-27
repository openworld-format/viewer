# OpenWorld Viewer

Embeddable viewer for [OpenWorld Format](https://openworld.observer) (`.owf`) tabletop RPG worlds: floor plans, hexcrawls, passages, NPCs, mobs and clues, with the play kept by the host page.

It is the viewer of [openworld.observer](https://openworld.observer), where you can [try it on the example world](https://openworld.observer/example).

- **Travel**: on a hex map, "Travel to…" draws the quickest way to another place and says how far it is, how long it takes, and what it passes (PLAY.md §8, openworld-core 0.13). The pace is the party's: the one the host gives (what `partyTraits` says; without it, the pace the DM types in the panel, kept in this browser), which you may change in the panel; the other settings are kept in this browser (unless the page keeps the play or `storageKey` is `false`). When places on the way have encounter tables with `travel`, "Set out" rolls them (with `random`), and "Arrive" or "Stop at …" writes a `go` with the route and the dice, then an `encounter` for each entry that came up. **Light** (PLAY.md §8.4): the plan is shaded for the party followed, where places and the lit sources of the world make it dim or dark; the Light panel shows the party's time of day (day and night follow its clock; Wait moves it), sets the shading and what the party carries (or `carried` does), and darkvision is what the Light panel says or `partyTraits` gives (these settings and the shading are kept in this browser under `openworld-viewer:light`, on the same rules).
- **Round worlds**: a hex map can be a cylinder you scroll round without end, or a globe you turn (OWF 0.14).
- **One location at a time**: its description, what is in it, its exits around it by compass direction, and its floor plan (square or hex grids, terrain, roads, doors open or closed, secret passages).
- **The whole place around it**: the other rooms of the same building, floor or village, with what is in them, faded. Zoom with the buttons, the wheel or a pinch; drag to move around.
- **A graph of the level** for places without a plan, drawn from the passages' compass directions; a place that holds places shows its own.
- **The tree of places**, in the Places menu.
- **Play**: characters and parties, the clock, and a log of what they did (PLAY.md): places visited, secrets found, doors opened, creatures defeated, loot taken. The viewer shows the game's copy of the world for one party and applies each change as an action; it does not decide where the play is kept: the page that embeds it does.

## Include it

Like any script: one JavaScript file and one stylesheet.

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/openworld-viewer@0.21/dist/openworld-viewer.min.css">
<script src="https://cdn.jsdelivr.net/npm/openworld-viewer@0.21/dist/openworld-viewer.min.js"></script>
```

The same files are attached to each [GitHub release](https://github.com/openworld-format/viewer/releases), to copy onto your own server. With a bundler:

```sh
npm install openworld-viewer
```

```js
import { mount } from "openworld-viewer";
import "openworld-viewer/css";
```

## Use it

```html
<div id="viewer" style="height: 100vh"></div>
<script>
  fetch("my-world.owf")
    .then((r) => r.json())
    .then((world) => OpenWorldViewer.mount("#viewer", { world }));
</script>
```

The viewer fills the element it is mounted in, so give that element a height. The place shown is in the page's address (`#room-id`), so the browser's back button and links to a place work.

### Options

| Option | |
|---|---|
| `world` | The world: an `.owf` exchange object, or its JSON text. Required. |
| `play` | The play file to show (PLAY.md §3): an object or its JSON text. With `party`, the id of the party the view follows (default: the first), and `worldSha256` or `worldBytes`, to check the play against the world. See Play, below. |
| `onAction(action, play)` | Called after every action the DM's changes make, with the updated play to keep. When given (or `onChange`), the page keeps the play and the viewer stores nothing. |
| `state` | The old play state (below): still accepted, and converted once into a play. |
| `onChange(state)` | The old way: called with a copy of the old play state after every change (the play is in `state.play`). Still works. |
| `storageKey` | Without `onAction` and `onChange`, the state, with the play in it, is kept in `localStorage` under this key (default `openworld-viewer:play:<world title>`). `false` keeps nothing. |
| `random` | `() => number in [0, 1)`: the dice for the random encounters of a journey. Default: `crypto.getRandomValues`; give your own for repeatable rolls (tests). |
| `start` | The location to open when the address names none. |
| `home` | `{ href, label, title }`: a link before the world's title, back to your site. |
| `actions` | `[{ label, onSelect }]`: more entries at the end of the Menu, such as "Close the world". |
| `reset` | `false` leaves "Reset the whole game" out of the DM's Menu, for a host that offers the reset itself, behind its own confirmation. Without `actions` there is then no Menu at all. Default `true`. The player's screen never has the reset. |
| `onOpenFile(file)` | Shows an "Open a file" button and accepts dropped files; your page reads the file and mounts the world. |
| `setTitle` | `false` leaves `document.title` alone. By default it shows the place on screen. |
| `locale` | The language of the viewer's own words: `"en"` (default), `"fr"`, or an object `{ "English text": "translation" }`. The world's texts are shown as written. |
| `pins` | `[{ location, label, title, marker? }]`: places the page marks on the plans and the graph, such as where the party is. A pin shows on the place drawn that is, or holds, its location; clicking it goes there. With `marker: true` a pin is only a marker: the `label` (or the pin icon) drawn small and centred on that place, not a button (no hover, no pointer cursor, no click, no focus: a click goes to what is under it). Its `title` is not shown as a tooltip, it is the icon's accessible name. |
| `onNavigate(locationId)` | Called when another location is shown, so the page can show its own things about it. |
| `onSelect({ id, type })` | DM viewer only (never with `player: true`). Called when the DM clicks an object on a place's card, or its marker on the plan: the world's own object id and its OWF type (`npc`, `mob`, `loot`, `trap`, `document`, `clue`, `fixture`, `event`, `service`…; not exits or far markers that only go to another place). The viewer does what it did; the page is only told. |
| `partyTraits(party, characters)` | `{ pace?, darkvision? }`, each `{ size, unit }`: what the party travels and sees with. The viewer never reads a character's `characteristics`: without this, there is no pace is given (the DM types it in the Travel panel) and there is no darkvision. |
| `carried(party)` | `[{ source?, bright?, dim?, unit? }]`: the lights the party carries, instead of what the Light panel says. Also given to core's `view`, so the variants of a place can match a `light` or `can_see`. |
| `canSee(party, place)` | `true` or `false`: the host's word on whether the party can see at a place (OWF 0.19, SPEC §10.12); without it core falls back on the light, carried lights and darkvision counted. |
| `gameToggle` | `false` leaves out the Game mode switch: the page sets `game` in `state` itself (`state: { game: true }`, next to `play`). In game mode the party goes where the DM goes (a `go` of no time). |

`mount` returns:

| | |
|---|---|
| `getPlay()` | The play file (a new object after every action). |
| `setPlay(play, party?)` | Replaces the play, for instance when another device changed it. Does not call `onAction`. |
| `apply(action)` | Applies an action as the DM's changes do: `{ ok, follows }` or `{ error }`. Reported by `onAction`. |
| `game`, `parties`, `partyId`, `followParty(id)` | Core's game, its parties, the party followed, and following another. |
| `getState()` | A copy of the old play state, with the play in `play`. |
| `setState(state)` | Replaces the play with an old state (converted) or a state with `play` in it. Does not call `onChange`. |
| `setPins(pins)` | Replaces the pins. |
| `go(locationId, thingId?)` | Shows a location, and optionally one thing in it. |
| `destroy()` | Removes the viewer and its listeners. |
| `world` | The world's own block: title, system, version… |

One viewer per page: mounting again replaces the previous one.

### Play

With openworld-core 0.13 the viewer runs on a play file (PLAY.md): `mount(el, { world, play, party, worldSha256, onAction })`, where `world` is the world as prepared.
Everything the DM changes (a door, a trap, loot taken, a creature defeated, knocked out, captured or sent away, a character added to a party or leaving the game, a move, a wait, a trip) is an action applied by core and written in the log;
`onAction(action, play)` tells the host after each one: keep `play`. `action` is `null` when the viewer made the play itself (no `play` given: an old `state` is converted once, or a party is formed at the start)
or replaced it, in two more cases: Undo drops the last action of the log (also with Ctrl/⌘+Z), and "Reset the whole game" starts a fresh play. In all three cases keep the `play` it gives (for the reset, the host must replace what it kept). An action that does not apply says why and changes nothing.
Pass `worldSha256` (hex) or `worldBytes` (the .owf file's bytes): without one the viewer warns in the console, cannot check a play against its world, and the play it makes names no hash
(play.schema.json requires one, so a validator refuses it until the host adds it). `game` (game mode) and `rot` (the DM's turn of the view) are not in the play. A host on `play` and `onAction` gets no storage from the viewer, so it keeps them itself: it reads them from `state` in `onPlay({ state, here, play, party })` (called after mounting and after every change) and gives them back at the next mount as `state: { game, rot }` next to `play`; without them the viewer starts with game mode off and the view not turned. The Party button opens the window of characters, parties, the clock and the creatures whose whereabouts are unknown.
`view(game, partyId, opts)`, core's player view of a party, and `worldHash(textOrBytes)`, the SHA-256 of a world's file, are exported by the module and on the global `OpenWorldViewer`.

`moveLog(play, world, { sha256 | bytes, allowTitleChange, validateObject, locale })` is core's (PLAY §3.1), also exported: it moves a saved play to a new file of the same world. It gives `{ play, dropped }`, or `{ play: null, dropped: [], error }`. Each `dropped` entry (and the `error`) has a `text`, why it was refused, short and in the `locale` ("en", "fr" or an object of translations), by core's error `code`; in English it is core's own detail. The viewer does not move a play itself: when a play does not match the world's hash it stays locked ("This play is not for this world") and the host decides whether to offer `moveLog` and then `setPlay` with the result.

**Forget.** The DM can take one thing out of what the followed party knows (PLAY §6.5, `forget`): "Forget this place" on the card of a visited place (not offered for the party's current place), "Forget" on a thing found, seen or given and on a hidden side found. Each asks for a confirmation and is written in the log (Undo takes it back). Core's refusals ("Not done: …") are shown by core's error code, in the viewer's language.

### The old play state

The state of 0.20 and earlier (SPEC.md Appendix A) is still accepted: with no `play`, `state` is converted once into a play (and `onAction(null, play)` is called). `onChange(state)` still gets the old keys after every change, now with the play in `state.play`: a host that stores the state whole keeps the play, one that drops `play` and gives back only the old keys converts again at the next mount and loses everything those keys cannot express: the characters and parties (the conversion makes one of each), splits and joins, capture and release, attitudes, split groups, `remove` and `place`, `wait`, and the leftover of a journey (PLAY.md §10). New hosts should use `play` and `onAction`. `visited`, `flags` and `leftover` are now read from the game, for the party followed; `game` and `rot` are the viewer's own.

```js
{
  visited: ["inn-common-room", "inn-cellar"],   // places visited, in game mode
  flags: {                                        // SPEC.md, Appendix A
    "cellar-trapdoor:a:found": true,              // a hidden side of a passage, found
    "cellar-trapdoor:open": true,                 // a door, opened or closed by the DM, or passed in game mode
    "goblin-band:done": true                      // creatures defeated, loot taken, trap triggered…
  },
  game: true,                                     // game mode: the party goes where the DM goes, doors open as it goes
                                                  // through, and a locked door, a hidden side or a trap asks first
  rot: 0,                                         // the DM's turn of the view, in quarter turns
  leftover: 0.5,                                 // what remains of the clock to the next random encounter of a journey (0 to 1; absent when 0)
  night: true                                     // it is night for the party; absent by day
}
```

The keys are the world's ids, which never change, so the state stays valid when the world file is edited.

```js
const viewer = OpenWorldViewer.mount("#viewer", {
  world,
  state: await api.loadSession(sessionId),
  onChange: (state) => api.saveSession(sessionId, state),
});
```

### Players' screens

Each player's screen shows one party: what its players know. The host builds that view and sends it to the player's device (through a server: that is the host's job),
with `view(game, partyId, { rename })` (exported by the viewer, where it gives `null` for a party that ended, or core's `openworld-core/play`, which throws for one) on a game it rebuilds with core's `replay`. The DM's page gets the play from `onAction` (or from `onPlay({ state, here, play, party })`, called after mounting and after every change):

```js
const { view } = OpenWorldViewer;
const seen = view(game, "company", { rename });               // { world, here, visited, night, party }: the cut world, its place, the places visited, whether it is night, and the party
send(seen);
// on a player's device:
const v = OpenWorldViewer.mount(el, { player: true, world: seen.world, visited: seen.visited, night: seen.night, here: seen.here });
v.update({ world, visited, night, here });                   // later, in place: no remount, no flash
```

Or send the play and mount `{ player: true, world, play, party }` (`world` is the world as prepared) and let the viewer cut it; `update({ play, party })` does the same later.
`onPlay` is not called on a player's screen.

- A player's screen (`player: true`) writes nothing (no `onAction`, no `onChange`, no storage), has no game mode, boxes, notes, DCs, Party or Travel,
  goes freely among the known places and shows a "Back to the party" button when it looks elsewhere. `update` keeps zoom, turn, scroll and open
  cards when the party stays where it was, and goes to `here` (with the usual movement) when the party moved or the place looked at is gone.
  Unexplored places (`unknown: true`) are shown as "Unexplored" exits, never listed or entered.
- `browse: false` (with `player: true`; default `true`) keeps the screen on the party's place, for a shared table screen or the players' phones:
  `mount(el, { player: true, browse: false, world, visited, night, here })`. The players drag, zoom, turn the view and open cards, but nothing they
  click goes to another place (a room around, an exit, a marker of another room, an "Unexplored" exit: the hover box still shows). There is no
  "Places" button, no "Go to a place…", no "Back to the party", the path at the top is plain text, the levels of a plan (other rooms) are not
  offered, and `#id`, Back and Forward do not move the view; the viewer touches neither the address nor `document.title`.
  `viewer.go()` only opens a card in the place shown (`go(here, thingId)`); to another place it does nothing.
  `update({ world, visited, night, here })` is the only way the view moves (the usual movement, keeping zoom and turn when the party stays).
- Fog of war covers whatever has no known cell, with a soft, irregular edge (behind walls it begins at the wall; on open ground it thins inwards from the outer edge of the cells), made as one image per set of known cells (`--fog`, a hex colour,
  sets its colour). It does not drift.
- `sharing: true` (or `viewer.setSharing(true)`) shows a "Players see this" box on each thing of a place, ticked when the players of the party followed see it now (core's `view`). Ticking writes `see` (a clue), `give` (a document) or `find` (a hidden thing, or a trap with `detect`) for that party; a thing the party sees when it is there has nothing to write. What is ticked stays: Undo is the way back. Turning sharing on turns game mode on; it never moves the party. With `sharing: true` at mount, game mode stays as saved, and in game mode the page opens on the party's place whatever the address says. Opening the page, `setState`, a reset and ticking game mode back on while sharing never move the party; only the DM going somewhere in game mode does.
- "Reset the whole game" starts a new log (characters and parties are cleared too) and is reported as `onAction(null, play)`: the host must replace the play it kept. A log cannot un-visit a place, so there is no "Reset visited places".

### Look

Every rule of the stylesheet is scoped under `.owv`, the class the viewer puts on its element, so it does not reach the rest of your page. The colours are custom properties on `.owv`, in light and dark versions (`prefers-color-scheme`); override any of them:

```css
.owv { --accent: #1d4ed8; --accent-soft: #dbeafe; }
```

## Also exported

`OpenWorldViewer.DMShape` (text floor plans, SPEC.md §8), for tools and linters that should read worlds exactly as the viewer does. It comes from [openworld-core](https://github.com/openworld-format/core), which also gives it alone: `import "openworld-core/shape"` defines `globalThis.DMShape` (`openworld-viewer/shape` still works). `OpenWorldViewer.icon(name)` gives the viewer's SVG icons.

## Develop

```sh
npm install        # also builds dist/
npm run demo       # builds, then serves the demo at http://localhost:8643/demo/
```

The source is in `src/`; `npm run build` writes `dist/`. The demo opens Brackenford, the format's example world (CC BY 4.0, see `demo/README.md`).

To release a version: set it in `package.json`, add its section to `CHANGELOG.md`, commit, then push a tag `vX.Y.Z`. The [release workflow](.github/workflows/release.yml) builds the package, publishes it on npm (with provenance) and creates the GitHub release with the `dist/` files attached.

## Licence

[MIT](LICENSE)
