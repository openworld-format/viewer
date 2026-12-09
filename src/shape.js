// Kept so that `import "openworld-viewer/shape"` still works: the floor plan geometry now lives
// in openworld-core. New code should import "openworld-core/shape" (or { DMShape } from
// "openworld-core"). It defines globalThis.DMShape.
import "openworld-core/shape";
