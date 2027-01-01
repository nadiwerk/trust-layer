#!/usr/bin/env node
/**
 * Fail-first test for scripts/coverage.mjs — zero-skill absence coverage.
 * Zero dependencies. Run: node scripts/coverage.test.mjs
 *
 * Seam: checkCoverage(root) over fixture trees. The fork contract is that no
 * skill payload surface exists anywhere and the trust-layer core is present.
 */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { checkCoverage } from './coverage.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

let failures = 0;
const check = (label, cond, detail = '') => {
  if (cond) console.log(`ok - ${label}`);
  else { failures++; console.log(`FAIL - ${label}${detail ? ` :: ${detail}` : ''}`); }
};

const base = () => {
  const root = mkdtempSync(join(tmpdir(), 'coverage-test-'));
  mkdirSync(join(root, 'trust-layer'), { recursive: true });
  writeFileSync(join(root, 'trust-layer', 'AGENTS.md'), '# Trust Layer\n');
  writeFileSync(join(root, 'trust-layer', 'WORKFLOW.md'), '# Trust Layer Workflow\n');
  writeFileSync(join(root, 'trust-layer', 'overlay-anchors.json'), JSON.stringify({ schema: 1, anchors: ['root-cause/Phase-1'] }));
  return root;
};

// ---- A. Clean zero-skill fixture ----
{
  const root = base();
  const { errors, stats } = checkCoverage(root);
  check('A clean zero-skill fixture reports no errors', errors.length === 0 && stats.canonical === 0, JSON.stringify(errors));
  rmSync(root, { recursive: true, force: true });
}

// ---- B. Any skill directory is an error ----
{
  const root = base();
  mkdirSync(join(root, 'skills', 'engineering', 'alpha'), { recursive: true });
  writeFileSync(join(root, 'skills', 'engineering', 'alpha', 'SKILL.md'), '# alpha\n');
  const { errors } = checkCoverage(root);
  check('B a skills directory is reported', errors.some((e) => e.includes('skills')), JSON.stringify(errors));
  check('B2 a SKILL.md file is reported', errors.some((e) => e.includes('SKILL.md')), JSON.stringify(errors));
  rmSync(root, { recursive: true, force: true });
}

// ---- C. A stray SKILL.md outside skills/ is an error ----
{
  const root = base();
  mkdirSync(join(root, 'mirror', 'alpha'), { recursive: true });
  writeFileSync(join(root, 'mirror', 'alpha', 'SKILL.md'), '# alpha\n');
  const { errors } = checkCoverage(root);
  check('C a stray SKILL.md is reported', errors.some((e) => e.includes('mirror/alpha/SKILL.md')), JSON.stringify(errors));
  rmSync(root, { recursive: true, force: true });
}

// ---- D. Lockfile and docs/skills are errors ----
{
  const root = base();
  writeFileSync(join(root, 'skills-lock.json'), '{}');
  mkdirSync(join(root, 'docs', 'skills'), { recursive: true });
  const { errors } = checkCoverage(root);
  check('D skills-lock.json is reported', errors.some((e) => e.includes('skills-lock.json')), JSON.stringify(errors));
  check('D2 docs/skills is reported', errors.some((e) => e.includes('docs/skills')), JSON.stringify(errors));
  rmSync(root, { recursive: true, force: true });
}

// ---- E. Missing trust-layer core files are errors ----
{
  const root = mkdtempSync(join(tmpdir(), 'coverage-empty-'));
  const { errors } = checkCoverage(root);
  check('E missing trust-layer files are reported', errors.some((e) => e.includes('trust-layer/AGENTS.md')), JSON.stringify(errors));
  check('E2 manifest missing anchor is reported', errors.some((e) => e.includes('overlay-anchors.json') || e.includes('Workflow.md')), JSON.stringify(errors));
  rmSync(root, { recursive: true, force: true });
}

// ---- G. The real repo is clean ----
{
  const { errors, stats } = checkCoverage(ROOT, { registries: true });
  check('G real checkout reports zero canonical skills and no errors',
    errors.length === 0 && stats.canonical === 0 && stats.payloadFiles === 0, JSON.stringify(errors.slice(0, 5)));
}

// ---- H. CLI + vacuity guard ----
{
  const root = base();
  const r = spawnSync(process.execPath, [join(ROOT, 'scripts', 'coverage.mjs'), '--root', root], { cwd: ROOT, encoding: 'utf8' });
  check('H1 CLI passes a clean fixture with zero-skill output',
    r.status === 0 && /0 canonical skills/i.test(r.stdout), `${r.status} ${r.stdout}${r.stderr}`);
  rmSync(root, { recursive: true, force: true });

  const src = readFileSync(join(ROOT, 'scripts', 'coverage.mjs'), 'utf8');
  check('H2 coverage keeps the vacuous-success guard wired', /zeroCheckError/.test(src));
  const baselinePath = join(ROOT, '.vacuity-baseline.json');
  const baseline = existsSync(baselinePath) ? JSON.parse(readFileSync(baselinePath, 'utf8')) : null;
  check('H3 the vacuity baseline exists', Boolean(baseline), baselinePath);
}

console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
