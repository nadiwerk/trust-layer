#!/usr/bin/env node
/**
 * Ticket 3 zero-skill repository contract.
 *
 * The fork ships a trust layer only: root routers are the inline trust-layer
 * templates, the tree carries no skill payload or lockfile, and validate/eval/
 * coverage stay green with zero skills installed anywhere in the repository.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { matchesInlineAgentsRouter } from './trust-layer-router-sync.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['.git', '.trust', 'node_modules', '.cache']);
let failures = 0;
const check = (label, cond, detail = '') => {
  if (cond) console.log(`ok - ${label}`);
  else { failures++; console.log(`FAIL - ${label}${detail ? ` :: ${detail}` : ''}`); }
};

const walk = (dir, out = []) => {
  for (const entry of readdirSync(dir)) {
    if (SKIP.has(entry)) continue;
    const p = join(dir, entry);
    let st;
    try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
};

const files = walk(ROOT);
const rels = files.map((p) => relative(ROOT, p).split('\\').join('/'));
const forbiddenDirs = rels.filter((rel) => /(^|\/)(skills|\.agents\/skills|\.claude\/skills|docs\/skills)(\/|$)/.test(rel));
check('P1 repository carries no skill payload directories', forbiddenDirs.length === 0, forbiddenDirs.slice(0, 8).join(', '));
const skillFiles = rels.filter((rel) => /(^|\/)SKILL\.md$/.test(rel));
check('P2 repository carries zero SKILL.md payload files', skillFiles.length === 0, skillFiles.slice(0, 8).join(', '));
check('P3 repository carries no skills-lock.json', !existsSync(join(ROOT, 'skills-lock.json')));
check('P4 root AGENTS.md is the inline trust-layer template',
  matchesInlineAgentsRouter(
    readFileSync(join(ROOT, 'AGENTS.md'), 'utf8'),
    readFileSync(join(ROOT, 'trust-layer', 'AGENTS.md'), 'utf8'),
    readFileSync(join(ROOT, 'trust-layer', 'WORKFLOW.md'), 'utf8')));
check('P5 root WORKFLOW.md is the inline trust-layer template',
  readFileSync(join(ROOT, 'WORKFLOW.md'), 'utf8') === readFileSync(join(ROOT, 'trust-layer', 'WORKFLOW.md'), 'utf8'));
check('P6 overlay anchor manifest is static (no canonical skill tree needed)',
  existsSync(join(ROOT, 'trust-layer', 'overlay-anchors.json')));

for (const [label, script, re] of [
  ['P7 validate passes with zero skills', 'scripts/validate.mjs', /\b0 skills|\bzero skills?|no bundled skills?/i],
  ['P8 eval passes with zero skills', 'scripts/eval.mjs', /\b0 skills|\bzero skills?|no bundled skills?/i],
  ['P9 coverage reports zero canonical skills', 'scripts/coverage.mjs', /\b0 skills|\bzero skills?|\b0 canonical|\bzero canonical/i],
]) {
  const r = spawnSync(process.execPath, [join(ROOT, script)], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  check(label, r.status === 0 && re.test(`${r.stdout ?? ''}${r.stderr ?? ''}`),
    `exit=${r.status} out=${`${r.stdout ?? ''}${r.stderr ?? ''}`.trim().split('\n').pop()}`);
}

if (failures) {
  console.error(`\n${failures} FAILURE(S)`);
  process.exit(1);
}
console.log('\nALL PASS');
