// The package: OpenWorldViewer.mount(element, options), plus the icons and the floor-plan
// helpers the viewer is built on, for hosts and linters that want the same reading.
import * as core from "openworld-core";
export { mount, icon, ICONS } from "./viewer.js";
export const version = __VERSION__;
export const DMShape = globalThis.DMShape;
// What a host needs of openworld-core to feed a player's screen (core 0.11 and later; `undefined` with an older core).
// Read by name, so that a bundle built against an older core builds all the same.
const ofCore = (name) => core[name];
export const playerView = ofCore("playerView");
export const playersSee = ofCore("playersSee");
