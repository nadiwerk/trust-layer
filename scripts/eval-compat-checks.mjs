/**
 * eval-compat-checks.mjs — trust-layer compatibility lane for scripts/eval.mjs.
 *
 * The zero-skill fork keeps the extracted-lane wiring while pinning the
 * inline trust-layer contract instead of historical skill/router prose.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CONTRACTS = ['expect-fail', 'root-cause', 'receipts', 'pr-flow', 'roast-my-code'];

export function runCompatChecks({ err, root = DEFAULT_ROOT }) {
  const template = join(root, 'trust-layer', 'AGENTS.md');
  const workflow = join(root, 'trust-layer', 'WORKFLOW.md');
  if (existsSync(template)) {
    const text = readFileSync(template, 'utf8');
    for (const contract of CONTRACTS) {
      if (!new RegExp('`' + contract + '`[^\\n]*Inline fallback:', 'i').test(text))
        err(`trust-layer/AGENTS.md contract ${contract}: missing inline fallback protocol`);
    }
  }
  if (existsSync(workflow)) {
    const text = readFileSync(workflow, 'utf8');
    for (const [marker, why] of [
      [/No production code without a failing test first/i, 'Iron Law 2 (fail-first)'],
      [/No completion claims without fresh verification evidence/i, 'Iron Law 3 (fresh evidence)'],
      [/does not install or bundle skills/i, 'zero bundled skills statement'],
    ]) {
      if (!marker.test(text)) err(`trust-layer/WORKFLOW.md: missing ${why}`);
    }
  }
  const anchors = join(root, 'trust-layer', 'overlay-anchors.json');
  if (!existsSync(anchors)) err('trust-layer/overlay-anchors.json missing');
  else {
    try {
      const list = JSON.parse(readFileSync(anchors, 'utf8'))?.anchors;
      if (!Array.isArray(list) || !list.includes('root-cause/Phase-1'))
        err('trust-layer/overlay-anchors.json: missing root-cause/Phase-1');
    } catch { err('trust-layer/overlay-anchors.json: unreadable'); }
  }
}
