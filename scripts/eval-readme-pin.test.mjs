#!/usr/bin/env node
/**
 * Fail-first test for the zero-skill repository eval contract.
 *
 * Seam: eval.mjs as a subprocess over the real repo, plus temp fixtures. The
 * fork ships inline trust-layer routers with no skills/ tree; a reintroduced
 * skill payload or a dropped inline contract must turn eval RED by name.
 */
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const EVAL = join(ROOT, 'scripts', 'eval.mjs');

let failures = 0;
const check = (label, cond, detail = '') => {
  if (cond) console.log(`ok - ${label}`);
  else { failures++; console.log(`FAIL - ${label}${detail ? ` :: ${detail}` : ''}`); }
};

const runEval = (root) => {
  const r = spawnSync(process.execPath, [EVAL, '--root', root], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  return { status: r.status, out: String(r.stdout ?? '') + String(r.stderr ?? '') };
};

const fixture = () => {
  const dir = mkdtempSync(join(tmpdir(), 'trust-layer-eval-fixture-'));
  cpSync(join(ROOT, 'trust-layer'), join(dir, 'trust-layer'), { recursive: true });
  cpSync(join(ROOT, 'AGENTS.md'), join(dir, 'AGENTS.md'));
  cpSync(join(ROOT, 'WORKFLOW.md'), join(dir, 'WORKFLOW.md'));
  return dir;
};

const green = runEval(ROOT);
check('R1 eval is green on the zero-skill repo', green.status === 0 && /\b0 skills?|\bzero skills?|no bundled skills?/i.test(green.out),
  `exit=${green.status} out=${green.out.slice(-240)}`);

const fixtureDir = fixture();
try {
  const clean = runEval(fixtureDir);
  check('R2 eval accepts a clean inline trust-layer fixture with no skills directory',
    clean.status === 0, `exit=${clean.status} out=${clean.out.slice(-240)}`);

  mkdirSync(join(fixtureDir, 'skills', 'engineering', 'stray'), { recursive: true });
  writeFileSync(join(fixtureDir, 'skills', 'engineering', 'stray', 'SKILL.md'), '# stray\n');
  const withSkill = runEval(fixtureDir);
  check('R3 a reintroduced skill payload turns eval RED', withSkill.status !== 0, `exit=${withSkill.status} out=${withSkill.out.slice(-240)}`);
  check('R4 RED output names the skill payload path', /SKILL\.md|skills\//.test(withSkill.out), withSkill.out.slice(-240));

  rmSync(join(fixtureDir, 'skills'), { recursive: true, force: true });
  const agentsPath = join(fixtureDir, 'AGENTS.md');
  const original = readFileSync(agentsPath, 'utf8');
  writeFileSync(agentsPath, original.replace(/Inline fallback:/g, 'Missing contract:'));
  const dropped = runEval(fixtureDir);
  check('R5 a dropped inline fallback turns eval RED', dropped.status !== 0 && /inline fallback/i.test(dropped.out),
    `exit=${dropped.status} out=${dropped.out.slice(-240)}`);
} finally {
  rmSync(fixtureDir, { recursive: true, force: true });
}

const src = readFileSync(EVAL, 'utf8');
check('R6 eval keeps the vacuous-success guard wired', /zeroCheckError/.test(src));

if (failures) { console.log(`${failures} FAILURE(S)`); process.exit(1); }
console.log('ALL PASS');
