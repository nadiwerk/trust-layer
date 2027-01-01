/**
 * User-facing recovery commands. Inside a trust-layer runtime the helpers live
 * under the project's private payload rather than a project `scripts/` folder;
 * denials must name a path the operator can actually run.
 */
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const TRUST_LAYER_RUNTIME = existsSync(join(HERE, '..', 'trust-layer-runtime.json'));

const shellQuote = (p) => `"${String(p).replace(/(["\\$`])/g, '\\$1')}"`;

function door(name) {
  return TRUST_LAYER_RUNTIME ? `node ${shellQuote(join(HERE, name))}` : `node scripts/${name}`;
}

export const trustLayerRuntime = TRUST_LAYER_RUNTIME;
export const evidenceDoor = () => door('record-test-evidence.mjs');
export const ledgerDoor = () => door('ledger-append.mjs');
