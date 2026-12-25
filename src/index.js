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
// What a host needs of openworld-core/play without shipping core's sources: the players' view of a party, and the hash of a world's file
import { worldHash as coreWorldHash } from "openworld-core/play";
import { viewOf } from "./play-bridge.js";
/** core's `view(game, party, options)`: what the players of a party may see (PLAY.md §9); null for a party that is not in the game (ended in a `join`, or its last character left: core throws) */
export const view = viewOf;
/** core's `worldHash`, for a world's file as text (UTF-8) or bytes: the SHA-256 in 64 hex digits */
export const worldHash = (textOrBytes) => coreWorldHash(typeof textOrBytes === "string" ? new TextEncoder().encode(textOrBytes) : textOrBytes);
