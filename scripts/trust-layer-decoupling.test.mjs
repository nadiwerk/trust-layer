#!/usr/bin/env node
/**
 * Ticket 4 decoupling contract.
 *
 * Active docs/site/manifests/evals may not claim a bundled skill catalog,
 * stale skill counts, setup-tna onboarding, deleted skill-only tooling, or
 * private/local paths. Historical prose stays under docs/archive or docs/specs.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanDecoupling } from './trust-layer-decoupling.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let failures = 0;
const check = (label, cond, detail = '') => {
  if (cond) console.log(`ok - ${label}`);
  else { failures++; console.log(`FAIL - ${label}${detail ? ` :: ${detail}` : ''}`); }
};

const result = scanDecoupling(ROOT);
check('D1 the active surface discovery is not vacuous', result.files.length >= 20, `files=${result.files.length}`);
check('D2 active product surfaces carry zero stale skill-bundle decoupling hits',
  result.violations.length === 0,
  result.violations.slice(0, 12).map((v) => `${v.file}:${v.line} [${v.label}]`).join(' | '));
check('D3 setup-tna slash command payload is removed', !existsSync(join(ROOT, '.opencode', 'command', 'setup-tna.md')));
const opencodePlugin = join(ROOT, '.opencode', 'plugins', 'tna-gate', 'index.js');
check('D4 opencode gate no longer carries a skill restore snapshot path',
  existsSync(opencodePlugin) && !/ship-log\.SKILL\.md|\.claude\/skills\//.test(readFileSync(opencodePlugin, 'utf8')));

// Counter-direction + fail-first: the scanner must reject a stale claim and pass clean prose.
{
  const dir = mkdtempSync(join(tmpdir(), 'tna-decoupling-'));
  mkdirSync(join(dir, 'site'), { recursive: true });
  writeFileSync(join(dir, 'README.md'), '# trust layer\nNo bundled skills.\nOverlay: .trust/skills-overlay/demo/SKILL.md\n');
  writeFileSync(join(dir, 'site', 'index.html'), '<p>verification gates, receipts, ledger</p>\n');
  const clean = scanDecoupling(dir);
  check('D5 clean fixture passes with the overlay exception', clean.violations.length === 0, JSON.stringify(clean.violations));
  writeFileSync(join(dir, 'README.md'), '# old\nRun /setup-tna for the 10-skill bundle.\n');
  const stale = scanDecoupling(dir);
  check('D6 stale claim is rejected by label', stale.violations.some((v) => v.label === 'setup-tna onboarding')
    && stale.violations.some((v) => v.label === 'stale skill count'), JSON.stringify(stale.violations));
  rmSync(dir, { recursive: true, force: true });
}

if (failures) { console.log(`\nFAIL: ${failures} expectation(s)`); process.exit(1); }
console.log('\nALL PASS');
