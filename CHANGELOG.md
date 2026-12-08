# Changelog

## 0.1.0 — 2026-12-08

The viewer of [openworld.observer](https://openworld.observer), as a library of its own. It reads worlds up to OpenWorld Format 0.5.

- `OpenWorldViewer.mount(element, options)` draws the viewer into any element.
- The play state comes from the host page (`state`, `onChange`), or else stays in `localStorage`.
- The host can add a link home, entries to the Menu, and file opening.
- The stylesheet is scoped under `.owv`.
