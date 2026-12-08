# Changelog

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
