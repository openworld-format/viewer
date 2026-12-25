# OpenWorld Viewer

Embeddable viewer for [OpenWorld Format](https://openworld.observer) (`.owf`) tabletop RPG worlds: floor plans, hexcrawls, passages, NPCs, mobs and clues, with play state kept by the host page.

It is the viewer of [openworld.observer](https://openworld.observer), where you can [try it on the example world](https://openworld.observer/example).

- **Travel**: on a hex map, "Travel to…" draws the quickest way to another place and says how far it is, how long it takes, and what it passes (SPEC §13.10, openworld-core 0.9). The pace belongs to the traveller, not to the world: it is kept in this browser (unless the page keeps the state or `storageKey` is `false`). **Light** (OWF 0.15, openworld-core 0.10): the plan is shaded where places and the lit sources of the world make it dim or dark; a "Light" control sets shading, day or night (`night` in the state, with the `<id>:lit` marks of the sources), what the party carries and darkvision (these two and the shading are kept in this browser under `openworld-viewer:light`, on the same rules as the traveller). When places on the way have encounter tables with `travel` (OWF 0.15, openworld-core 0.10), "Set out" rolls them, and "Arrive" or "Stop at …" keeps what happened in the state (`leftover`, and the `<id>:seq:<i>` boxes).
- **Round worlds**: a hex map can be a cylinder you scroll round without end, or a globe you turn (OWF 0.14).
- **One location at a time**: its description, what is in it, its exits around it by compass direction, and its floor plan (square or hex grids, terrain, roads, doors open or closed, secret passages).
- **The whole place around it**: the other rooms of the same building, floor or village, with what is in them, faded. Zoom with the buttons, the wheel or a pinch; drag to move around.
- **A graph of the level** for places without a plan, drawn from the passages' compass directions; a place that holds places shows its own.
- **The tree of places**, in the Places menu.
- **Play state**: places visited, secrets found, doors opened, creatures defeated, loot taken. The viewer does not decide where this is kept: the page that embeds it does.

## Include it

Like any script: one JavaScript file and one stylesheet.

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/openworld-viewer@0.4/dist/openworld-viewer.min.css">
<script src="https://cdn.jsdelivr.net/npm/openworld-viewer@0.4/dist/openworld-viewer.min.js"></script>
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
| `state` | The play state to start from (below). |
| `onChange(state)` | Called with a copy of the play state after every change. When given, the page keeps the state and the viewer stores nothing. |
| `storageKey` | Without `onChange`, the state is kept in `localStorage` under this key (default `openworld-viewer:play:<world title>`). `false` keeps nothing. |
| `random` | `() => number in [0, 1)`: the dice for the random encounters of a journey. Default: `crypto.getRandomValues`; give your own for repeatable rolls (tests). |
| `start` | The location to open when the address names none. |
| `home` | `{ href, label, title }`: a link before the world's title, back to your site. |
| `actions` | `[{ label, onSelect }]`: more entries at the end of the Menu, such as "Close the world". |
| `onOpenFile(file)` | Shows an "Open a file" button and accepts dropped files; your page reads the file and mounts the world. |
| `setTitle` | `false` leaves `document.title` alone. By default it shows the place on screen. |
| `locale` | The language of the viewer's own words: `"en"` (default), `"fr"`, or an object `{ "English text": "translation" }`. The world's texts are shown as written. |
| `pins` | `[{ location, label, title }]`: places the page marks on the plans and the graph, such as where the party is. A pin shows on the place drawn that is, or holds, its location; clicking it goes there. |
| `onNavigate(locationId)` | Called when another location is shown, so the page can show its own things about it. |
| `gameToggle` | `false` leaves out the Game mode switch: the page sets `game` in the state itself. |

`mount` returns:

| | |
|---|---|
| `getState()` | A copy of the play state. |
| `setState(state)` | Replaces the play state, for instance when another device changed it. Does not call `onChange`. |
| `setPins(pins)` | Replaces the pins. |
| `go(locationId, thingId?)` | Shows a location, and optionally one thing in it. |
| `destroy()` | Removes the viewer and its listeners. |
| `world` | The world's own block: title, system, version… |

One viewer per page: mounting again replaces the previous one.

### Play (0.21)

With openworld-core 0.13 the viewer runs on a play file (PLAY.md): `mount(el, { world, play, party, worldSha256, onAction })`.
`onAction(action, play)` is called after every action the DM's changes make (or `viewer.apply(action)`); keep `play`. `action` is `null` when the viewer
made the play itself (no `play` given: an old `state` is converted once, or a party is formed at the start), or replaced it (Undo drops the last action of the log, Ctrl/⌘+Z): keep the `play` it gives in both cases. Pass `worldSha256` (hex) or `worldBytes` (the .owf file's bytes): without one the viewer warns in the console, cannot check a play against its world, and the play it makes names no hash (play.schema.json requires one, so a validator refuses it until the host adds it). Hosts that give `state` and `onChange` still work;
the play travels in `state.play`. Options `partyTraits(party, characters)` and `carried(party)` replace the viewer's own pace and lights; `random` rolls the dice of a trip.
Player's screen: `mount(el, { player: true, world, play, party })`, `update({ play, party })`. Also exported (module and global `OpenWorldViewer`): `view(game, partyId, opts)`, core's player view of a party, and `worldHash(textOrBytes)`, the SHA-256 of a world's file. Methods: `getPlay()`, `setPlay(play, party)`, `apply(action)`, `game`, `parties`, `followParty(id)`.

### Play state

```js
{
  visited: ["inn-common-room", "inn-cellar"],   // places visited, in game mode
  flags: {                                        // SPEC.md, Appendix A
    "cellar-trapdoor:a:found": true,              // a hidden side of a passage, found
    "cellar-trapdoor:open": true,                 // a door, opened or closed by the DM, or passed in game mode
    "goblin-band:done": true                      // creatures defeated, loot taken, trap triggered…
  },
  game: true,                                     // game mode: places shown are marked visited, doors open as the party
                                                  // goes through, and a locked door, a hidden side or a trap asks first
  rot: 0,                                         // the DM's turn of the view, in quarter turns
  leftover: 0.5,                                 // from 0.17: what remains of the clock to the next random encounter of a journey (0 to 1; absent when 0)
  night: true                                     // from 0.17: it is night (the Light control); absent by day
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

Needs openworld-core 0.11 or later (with an older core the player features are absent and the rest is unchanged). The DM's page
passes `onPlay`, and sends `playerView` of it to each player's own device (through a server: that is the host's job):

```js
const { playerView } = OpenWorldViewer;                       // core's, exported by the bundle
OpenWorldViewer.mount(el, { world, onPlay: ({ state, here }) => send(playerView(world, state, { here, rename })) });
// on a player's device:
const v = OpenWorldViewer.mount(el, { player: true, world, state, here });
v.update({ world, state, here });                              // later, in place: no remount, no flash
```

- `onPlay({ state, here })` is called after mounting and after every change of the state or of the party's place; `here` is `state.party`.
  Unlike `onChange` it does not take over the viewer's own storage. The party moves with the DM in game mode only (`party` in the state).
- A player's screen (`player: true`) writes nothing (no `onChange`, no storage of play state), has no game mode, boxes, notes, DCs or Travel,
  goes freely among the known places and shows a "Back to the party" button when it looks elsewhere. `update` keeps zoom, turn, scroll and open
  cards when the party stays where it was, and goes to `here` (with the usual movement) when the party moved or the place looked at is gone.
  Unexplored places (`unknown: true`) are shown as "Unexplored" exits, never listed or entered.
- `browse: false` (with `player: true`; default `true`) keeps the screen on the party's place, for a shared table screen or the players' phones:
  `mount(el, { player: true, browse: false, world, state, here })`. The players drag, zoom, turn the view and open cards, but nothing they
  click goes to another place (a room around, an exit, a marker of another room, an "Unexplored" exit: the hover box still shows). There is no
  "Places" button, no "Go to a place…", no "Back to the party", the path at the top is plain text, the levels of a plan (other rooms) are not
  offered, and `#id`, Back and Forward do not move the view; the viewer touches neither the address nor `document.title`.
  `viewer.go()` only opens a card in the place shown (`go(here, thingId)`); to another place it does nothing.
  `update({ world, state, here })` is the only way the view moves (the usual movement, keeping zoom and turn when the party stays).
- Fog of war covers whatever has no known cell, with a soft, irregular edge (behind walls it begins at the wall; on open ground it thins inwards from the outer edge of the cells), made as one image per set of known cells (`--fog`, a hex colour,
  sets its colour). It does not drift.
- `sharing: true` (or `viewer.setSharing(true)`) shows a "Players see this" box on each thing of a place, saying what the players will see once the party is in the place shown (core's `playersSee` with `assume`); ticking writes `<id>:shown`. Turning sharing on turns game mode on; it never moves the party: with a `party` the view goes there and nothing is marked, and only without one does the place shown become the party's. With `sharing: true` at mount (a share resumed) game mode stays as saved, and in game mode the page opens on the party's place whatever the address says. Opening the page, `setState`, a reset and ticking game mode back on while sharing mark nothing and never move the party; only the DM going somewhere in game mode does. A reset also clears `party`.
- The DM can hide a visited place again (the "visited" chip is a button; the party's own place can never be hidden). While sharing in game mode, Back, Forward and a typed address may take the party only to a place already visited; anywhere else the view goes to the party and nothing is marked.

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
