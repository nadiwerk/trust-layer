#!/usr/bin/env node
/**
 * Fail-first test for scripts/sync-payloads.mjs — zero-skill mirror contract.
 *
 * The trust-layer fork has no setup-trust-layer payload roots and no skill mirrors.
 * The generator still owns the repo's plugin/OpenCode/router/template mirrors:
 * zero drift by default, --write repairs drift, and runs outside the repo stay
 * hermetic.
 */
import { spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const GEN = join(HERE, 'sync-payloads.mjs');
const ROOT = join(HERE, '..');

let failures = 0;
const check = (label, cond, detail = '') => {
  if (cond) console.log(`ok - ${label}`);
  else { failures++; console.log(`FAIL - ${label}${detail ? ` :: ${detail}` : ''}`); }
};
const run = (args, cwd = ROOT) => {
  const r = spawnSync(process.execPath, [GEN, ...args], { cwd, encoding: 'utf8', timeout: 60000 });
  return { code: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
};

// ---- D. Zero skill payload roots, real repo mirrors still discovered ----
{
  const r = run(['--list']);
  const normalized = r.out.replaceAll(String.fromCharCode(92), '/');
  check('D1 generator runs (--list exits 0)', r.code === 0, r.out.slice(0, 200));
  check('D2 discovery finds zero setup-trust-layer payload roots', !/^payload root: /m.test(r.out), r.out.slice(0, 300));
  check('D3 no skill mirrors are discovered', !/^skill mirror: /m.test(r.out), r.out.slice(0, 300));
  check('D4 .trust is never listed', !/\.trust/.test(r.out), r.out.slice(0, 300));
  check('D5 router mirrors include plugin/AGENTS.md and plugin/trust-layer/AGENTS.md',
    /router mirror: plugin\/AGENTS\.md/.test(normalized) && /router mirror: plugin\/trust-layer\/AGENTS\.md/.test(normalized),
    r.out.slice(0, 500));
  check('D6 the static anchor manifest is mirrored into the plugin',
    existsSync(join(ROOT, 'plugin', 'trust-layer', 'overlay-anchors.json'))
      && readFileSync(join(ROOT, 'plugin', 'trust-layer', 'overlay-anchors.json')).equals(readFileSync(join(ROOT, 'trust-layer', 'overlay-anchors.json'))));
  check('D7 script mirrors include plugin/scripts/mandatory-gate.mjs and omit removed skill modules',
    normalized.includes('script mirror: plugin/scripts/mandatory-gate.mjs')
      && !/(?:plugin\/scripts|\.opencode\/plugins\/trust-layer-gate)\/(?:skill-recommendation|skill-registry|skill-matcher|stack-select|stacks-gate)\.mjs/.test(normalized),
    r.out.split('\n').filter((l) => /skill-|mandatory-gate/.test(l)).slice(0, 8).join(' | '));
}

// ---- D7 hermeticity ----
{
  const sandbox = mkdtempSync(join(tmpdir(), 'sync-hermetic-'));
  const rl = run(['--list'], sandbox);
  check('D7h a run from outside the repo names no repo router/script mirror',
    !/^(router|script) mirror: /m.test(rl.out), rl.out.slice(0, 400));
  rmSync(sandbox, { recursive: true, force: true });
}

// ---- Z. Zero drift on the real repo ----
{
  const r = run([]);
  check('Z1 check mode reports zero drift', r.code === 0, r.out.slice(-600));
}

// ---- W/X. Mini-repo repair + single-pass convergence through .opencode ----
{
  const mini = mkdtempSync(join(tmpdir(), 'sync-chain-'));
  try {
    for (const d of ['scripts', 'trust-layer', 'plugin', '.opencode', 'veto-hooks']) {
      cpSync(join(ROOT, d), join(mini, d), {
        recursive: true,
        filter: (src) => !/[\\/]node_modules([\\/]|$)/.test(src),
      });
    }
    for (const f of ['AGENTS.md', 'WORKFLOW.md']) cpSync(join(ROOT, f), join(mini, f));
    const runMini = (args) => spawnSync(process.execPath, [join(mini, 'scripts', 'sync-payloads.mjs'), ...args], {
      cwd: mini, encoding: 'utf8', timeout: 60000,
    });
    runMini(['--write']);
    const canonical = join(mini, 'scripts', 'roast-first.mjs');
    appendFileSync(canonical, '\n// chain-probe-edit\n');
    const before = runMini([]);
    check('X1 the edit surfaces as drift in check mode', before.status !== 0, `${before.stdout}${before.stderr}`.slice(-200));
    const w = runMini(['--write']);
    check('X2 one --write pass exits 0', w.status === 0, `${w.stdout}${w.stderr}`.slice(-300));
    const bytes = readFileSync(canonical);
    check('X3 the .opencode mirror converged',
      readFileSync(join(mini, '.opencode', 'plugins', 'trust-layer-gate', 'roast-first.mjs')).equals(bytes));
    check('X4 the plugin/scripts mirror converged in the same pass',
      readFileSync(join(mini, 'plugin', 'scripts', 'roast-first.mjs')).equals(bytes));
    const after = runMini([]);
    check('X5 check mode is clean immediately after the single write pass', after.status === 0, `${after.stdout}${after.stderr}`.slice(-300));
    writeFileSync(join(mini, 'plugin', 'trust-layer', 'overlay-anchors.json'), '{}\n');
    const w2 = runMini(['--write']);
    check('W1 --write repairs a drifted static anchor manifest mirror',
      w2.status === 0 && readFileSync(join(mini, 'plugin', 'trust-layer', 'overlay-anchors.json')).equals(readFileSync(join(mini, 'trust-layer', 'overlay-anchors.json'))));
  } finally {
    rmSync(mini, { recursive: true, force: true });
  }
}

console.log(failures === 0 ? '\nAll payload-sync expectations hold.' : `\n${failures} failing expectation(s)`);
process.exit(failures === 0 ? 0 : 1);
