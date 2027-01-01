#!/usr/bin/env node
/**
 * End-to-end upgrade smoke test (v1.1.2 hardening T09, origin 2026-12-14).
 *
 * Origin: the manual v1.1.1→v1.1.2 smoke test (real cache bytes, isolated
 * HOME) caught two defects the 123-test suite could not see, because every
 * unit fixture runs the payload where repo-side imports resolve:
 *   D1 — the installed doctor crashed ERR_MODULE_NOT_FOUND: hook-composition
 *        (shipped in the payload, never registered in the installer table);
 *   D2 — the refresh receipt never printed the live-host proof runbook,
 *        although T07 claimed it for doctor AND the refresh receipt.
 *
 * This fixture reproduces the adopter experience with maximum fidelity:
 * a PACKAGED-layout copy of the payload (flat skills, nested setup-trust-layer — the
 * shape the plugin cache actually delivers), a devin-harness adopter project,
 * install then refresh through the CACHE-ROOT entrypoint, then the installed
 * doctor is run — the exact binary the adopter ends up with.
 *
 * Required invariants:
 *   - the installed doctor runs without module-resolution crashes;
 *   - the refresh receipt prints the operator proof runbook inline, including
 *     the pre-filled --attest-live-host command;
 *   - the cache-root entrypoint re-dispatches to the nested canonical payload;
 *   - install and refresh both exit 0.
 *
 * Zero dependencies. Run: node scripts/upgrade-smoke.test.mjs
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');

let failures = 0;
const check = (label, cond, detail = '') => {
  if (cond) console.log(`ok - ${label}`);
  else { failures++; console.log(`FAIL - ${label}${detail ? ` :: ${detail}` : ''}`); }
};

function run(node, args, { cwd, home }) {
  const r = spawnSync(node, args, {
    cwd, input: '', encoding: 'utf8', timeout: 180000,
    env: { ...process.env, HOME: home, USERPROFILE: home, APPDATA: home, CLAUDE_PLUGIN_ROOT: '' },
  });
  return { status: r.status, out: `${r.stdout ?? ''}\n${r.stderr ?? ''}` };
}

const tmp = mkdtempSync(join(tmpdir(), 'trust-layer-upgrade-smoke-'));
try {
  // Packaged cache layout: root scripts + plugin/scripts + adapters, no skills.
  const cache = join(tmp, 'cache');
  mkdirSync(cache, { recursive: true });
  for (const rel of ['scripts', 'plugin', 'veto-hooks', 'trust-layer', '.opencode', '.claude', '.claude-plugin', 'AGENTS.md', 'WORKFLOW.md']) {
    if (existsSync(join(ROOT, rel))) cpSync(join(ROOT, rel), join(cache, rel), { recursive: true });
  }
  cpSync(join(ROOT, 'plugin', 'plugin.json'), join(cache, 'plugin.json'));
  check('S1 packaged-layout cache copy carries inline trust-layer payload and no skills',
    !existsSync(join(cache, 'skills')) && existsSync(join(cache, 'scripts', 'onboarding.mjs')) && existsSync(join(cache, 'trust-layer', 'AGENTS.md')));

  // Adopter fixture: devin project marker, executable repository hooks, git.
  const proj = join(tmp, 'proj');
  const home = join(tmp, 'home');
  mkdirSync(join(proj, '.devin'), { recursive: true });
  mkdirSync(join(proj, 'scripts', 'hooks'), { recursive: true });
  mkdirSync(home, { recursive: true });
  writeFileSync(join(proj, 'README.md'), '# adopter fixture\n');
  for (const h of ['pre-commit', 'commit-msg']) writeFileSync(join(proj, 'scripts', 'hooks', h), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  spawnSync('git', ['init', '-q', '.'], { cwd: proj });
  spawnSync('git', ['add', '.'], { cwd: proj });

  // Install through the packaged root entrypoint.
  const install = run(process.execPath, [join(cache, 'scripts', 'onboarding.mjs'), '--yes'], { cwd: proj, home });
  check('S2 install exits 0', install.status === 0, install.out.slice(-400));

  // D1 — the installed doctor (the exact copy the adopter ends up with) runs
  // without module-resolution crashes. RED before the fix: hook-composition
  // and gate-meter never land in ~/.trust-layer/plugin/scripts/.
  const installedDoctor = join(home, '.trust-layer', 'plugin', 'scripts', 'doctor.mjs');
  check('S3 the install lands a doctor at the user-level runtime path', existsSync(installedDoctor));
  const doctor = run(process.execPath, [installedDoctor], { cwd: proj, home });
  check('S4 (D1) installed doctor never crashes on module resolution', !/ERR_MODULE_NOT_FOUND|Cannot find module/.test(doctor.out), doctor.out.match(/Cannot find module[^\n]*/)?.[0] || '');
  check('S5 (D1) installed doctor reaches its readiness output', /readiness|Readiness/.test(doctor.out), `exit=${doctor.status}`);

  // D2 — refresh through the CACHE-ROOT entrypoint (what a pre-T02 adopter
  // types); the receipt must carry the operator proof runbook inline.
  const refresh = run(process.execPath, [join(cache, 'scripts', 'onboarding.mjs'), '--refresh'], { cwd: proj, home });
  check('S6 refresh exits 0', refresh.status === 0, refresh.out.slice(-400));
  check('S7 cache-root refresh stays inline-only and creates no skill payload',
    !existsSync(join(cache, '.agents', 'skills')) && !existsSync(join(proj, '.agents', 'skills')));
  check('S8 (D2) the refresh receipt prints the operator proof runbook inline', /operator proof runbook/.test(refresh.out), '');
  check('S9 (D2) the runbook carries the pre-filled attestation command', refresh.out.includes('--attest-live-host'), '');
  check('S10 repository hooks wired active after refresh', spawnSync('git', ['config', 'core.hooksPath'], { cwd: proj, encoding: 'utf8' }).stdout?.trim() === 'scripts/hooks');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (failures) { console.log(`\nFAIL: ${failures} expectation(s)`); process.exit(1); }
console.log('\nAll upgrade-smoke expectations hold.');
