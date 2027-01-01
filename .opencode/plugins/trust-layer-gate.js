/**
 * Discovery shim (F9, measured 2026-12-15): opencode 1.19.6 autodiscovers ONLY
 * direct .js/.ts files one level inside `.opencode/plugins/` — source-verified
 * Glob.scan("{plugin,plugins}/*.{ts,js}") — package directories like the sibling
 * trust-layer-gate/ are NEVER autodiscovered on the stable line. The implementation
 * lives in ./trust-layer-gate/index.js; this file exists so discovery finds it.
 */
export { default } from './trust-layer-gate/index.js';
