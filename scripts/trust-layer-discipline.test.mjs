#!/usr/bin/env node
/**
 * Zero-skill discipline tests — gate, prompt, receipt, and consent behavior.
 * Doctor/security/overlay tests live in trust-layer-runtime.test.mjs.
 * Zero dependencies. Run: node scripts/trust-layer-discipline.test.mjs
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const CLI = join(HERE, 'trust-layer.mjs');

let failures = 0;
const check = (label, cond, detail = '') => {
  if (cond) console.log(`ok - ${label}`);
  else { failures++; console.log(`FAIL - ${label}${detail ? ` :: ${detail}` : ''}`); }
};

const fresh = (prefix) => mkdtempSync(join(tmpdir(), prefix));
const envFor = (home) => ({
  ...process.env,
  HOME: home,
  USERPROFILE: home,
  APPDATA: home,
  CLAUDE_PLUGIN_ROOT: '',
});
const run = (args, { cwd, home, input } = {}) =>
  spawnSync(process.execPath, args, {
    cwd,
    input,
    encoding: 'utf8',
    timeout: 120000,
    env: envFor(home),
  });
const cli = (args, cwd, home) => run([CLI, ...args], { cwd, home });
const git = (cwd, args) =>
  spawnSync('git', args, { cwd, encoding: 'utf8' });
function initProject(prefix, home) {
  const dir = fresh(prefix);
  git(dir, ['init', '-q']);
  git(dir, ['config', 'user.email', 'fixture@example.invalid']);
  git(dir, ['config', 'user.name', 'Fixture']);
  writeFileSync(join(dir, 'README.md'), '# fixture\n');
  return { dir, home };
}
function parseJsonLine(text) {
  for (const line of String(text).split(/\r?\n/).reverse()) {
    const t = line.trim();
    if (!t.startsWith('{')) continue;
    try { return JSON.parse(t); } catch { /* next */ }
  }
  return null;
}

const temps = [];

// Zero-skill discipline: the install itself must enforce real commits, prompt
// contracts, and runnable recovery commands without any skill catalog.
{
  const home = fresh('tl-home-disc-');
  const { dir } = initProject('tl-proj-disc-', home);
  temps.push(home, dir);
  const init = cli(['init', '--project', dir], ROOT, home);
  check('DISC init exits 0', init.status === 0, `exit=${init.status} out=${(init.stdout + init.stderr).slice(-500)}`);
  const runtime = join(dir, '.trust', 'trust-layer', 'runtime', 'scripts');
  const hook = join(runtime, 'gate-hook.mjs');

  const installedAgents = readFileSync(join(dir, 'AGENTS.md'), 'utf8');
  check('DISC router carries inline fallback protocol for all five contracts',
    (installedAgents.match(/inline fallback/gi) ?? []).length >= 5
      && ['expect-fail', 'root-cause', 'receipts', 'pr-flow', 'roast-my-code'].every((id) => installedAgents.includes(id)));

  spawnSync('git', ['add', 'README.md'], { cwd: dir, encoding: 'utf8' });
  const badCommit = spawnSync('git', ['commit', '-m', 'feat: no evidence'], { cwd: dir, encoding: 'utf8' });
  check('DISC real git commit without evidence is denied',
    badCommit.status !== 0 && /evidence/i.test(`${badCommit.stdout}${badCommit.stderr}`),
    `exit=${badCommit.status} out=${(badCommit.stdout + badCommit.stderr).slice(-500)}`);

  const denyRun = run([hook], {
    cwd: dir,
    home,
    input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'git commit -m "feat: x"' }, cwd: dir }),
  });
  const denyJson = parseJsonLine(denyRun.stdout);
  const denyReason = String(denyJson?.hookSpecificOutput?.permissionDecisionReason ?? '');
  const runtimeEvidence = '.trust/trust-layer/runtime/scripts/record-test-evidence.mjs';
  check('DISC denial names the installed evidence helper path',
    denyReason.includes(runtimeEvidence) && existsSync(join(dir, runtimeEvidence)),
    denyReason);

  const promptOne = run([hook], {
    cwd: dir,
    home,
    input: JSON.stringify({ hook_event_name: 'UserPromptSubmit', prompt: 'write a test for login bug', cwd: dir }),
  });
  const ctxOne = String(parseJsonLine(promptOne.stdout)?.hookSpecificOutput?.additionalContext ?? '');
  check('DISC prompt gate injects inline fallback instead of an absent skill load',
    /inline fallback/i.test(ctxOne) && !/Load each flagged skill/i.test(ctxOne) && ctxOne.length <= 500,
    `len=${ctxOne.length} ${ctxOne}`);

  const promptTwo = run([hook], {
    cwd: dir,
    home,
    input: JSON.stringify({ hook_event_name: 'UserPromptSubmit', prompt: 'audit quality and cut cost of this module', cwd: dir }),
  });
  const ctxTwo = String(parseJsonLine(promptTwo.stdout)?.hookSpecificOutput?.additionalContext ?? '');
  check('DISC prompt gate covers the recommended contract inline within budget',
    /roast-my-code/i.test(ctxTwo) && /inline fallback/i.test(ctxTwo) && !/Load each flagged skill/i.test(ctxTwo) && ctxTwo.length <= 500,
    `len=${ctxTwo.length} ${ctxTwo}`);

  writeFileSync(join(dir, 'smoke.test.mjs'),
    "import test from 'node:test';\nimport assert from 'node:assert/strict';\ntest('fixture passes', () => assert.equal(1, 1));\n");
  spawnSync('git', ['add', 'smoke.test.mjs'], { cwd: dir, encoding: 'utf8' });
  const evidence = run([join(runtime, 'record-test-evidence.mjs'), '--run', 'node --test smoke.test.mjs'], { cwd: dir, home });
  check('DISC evidence recorder opens the gate in a zero-skill install',
    evidence.status === 0 && existsSync(join(dir, '.trust', 'trust-layer-gate-state.json')),
    `exit=${evidence.status} out=${(evidence.stdout + evidence.stderr).slice(-500)}`);
  const noGateCommit = spawnSync('git', ['commit', '-m', 'feat: with evidence but no declared gates'], { cwd: dir, encoding: 'utf8' });
  check('DISC fresh install without proof commands fails closed at commit time',
    noGateCommit.status !== 0 && /proof-commands|declare.*proof|proof commands/i.test(`${noGateCommit.stdout}${noGateCommit.stderr}`),
    `exit=${noGateCommit.status} out=${(noGateCommit.stdout + noGateCommit.stderr).slice(-600)}`);
  check('DISC failed-closed commit leaves no ledger behind', !existsSync(join(dir, '.trust', 'progress.txt')));

  const partialDoctor = cli(['doctor', '--project', dir], ROOT, home);
  const partialOutput = `${partialDoctor.stdout}${partialDoctor.stderr}`;
  check('DISC doctor reports partial readiness when the project declares no proof commands',
    partialDoctor.status !== 0 && /proof-commands|declare.*proof|proof commands/i.test(partialOutput)
      && !/installation readiness full/i.test(partialOutput),
    `exit=${partialDoctor.status} out=${partialOutput.slice(-900)}`);
}

// Receipt + ledger discipline on a zero-skill install with declared proof gates.
{
  const home = fresh('tl-home-receipt-');
  const { dir } = initProject('tl-proj-receipt-', home);
  temps.push(home, dir);
  writeFileSync(join(dir, 'AGENTS.md'), '# Fixture\n\n```proof-commands\nnode --test smoke.test.mjs\n```\n');
  writeFileSync(join(dir, 'smoke.test.mjs'),
    "import test from 'node:test';\nimport assert from 'node:assert/strict';\ntest('fixture passes', () => assert.equal(1, 1));\n");
  const init = cli(['init', '--project', dir], ROOT, home);
  check('REC receipt fixture init exits 0', init.status === 0, `exit=${init.status}`);
  const runtime = join(dir, '.trust', 'trust-layer', 'runtime', 'scripts');
  spawnSync('git', ['add', 'README.md', 'AGENTS.md', 'smoke.test.mjs'], { cwd: dir, encoding: 'utf8' });
  const evidence = run([join(runtime, 'record-test-evidence.mjs'), '--run', 'node --test smoke.test.mjs'], { cwd: dir, home });
  check('REC evidence recorded before receipt check', evidence.status === 0, `exit=${evidence.status} out=${(evidence.stdout + evidence.stderr).slice(-400)}`);

  const noReceipt = spawnSync('git', ['commit', '-m', 'feat: no receipt'], { cwd: dir, encoding: 'utf8' });
  check('REC commit without ledger receipt is denied',
    noReceipt.status !== 0 && /receipt|ledger/i.test(`${noReceipt.stdout}${noReceipt.stderr}`),
    `exit=${noReceipt.status} out=${(noReceipt.stdout + noReceipt.stderr).slice(-500)}`);

  const receipt = run([join(runtime, 'record-receipt.mjs'),
    '--claim', 'fixture verified', '--run', 'node --test smoke.test.mjs', '--root', dir, '--next', 'stop'], { cwd: dir, home });
  check('REC receipt bridge works in a zero-skill install',
    receipt.status === 0 && existsSync(join(dir, '.trust', 'progress.txt'))
      && /####\s+Receipt/.test(readFileSync(join(dir, '.trust', 'progress.txt'), 'utf8')),
    `exit=${receipt.status} out=${(receipt.stdout + receipt.stderr).slice(-600)}`);

  const goodCommit = spawnSync('git', ['commit', '-m', 'feat: verified'], { cwd: dir, encoding: 'utf8' });
  check('REC commit with fresh evidence and valid ledger receipt is allowed',
    goodCommit.status === 0,
    `exit=${goodCommit.status} out=${(goodCommit.stdout + goodCommit.stderr).slice(-500)}`);

  const badAppend = run([join(runtime, 'ledger-append.mjs'), '--check'], {
    cwd: dir, home, input: '## 2026-12-31 — bad\n\n**Verdict** — done\n',
  });
  check('REC ledger append validator rejects a malformed claim',
    badAppend.status !== 0 && /rejected/i.test(`${badAppend.stdout}${badAppend.stderr}`),
    `exit=${badAppend.status} out=${(badAppend.stdout + badAppend.stderr).slice(-400)}`);
}

// Root-ledger adopter: the installed hook guards shell appends to root progress.txt.
{
  const home = fresh('tl-home-rootledger-');
  const { dir } = initProject('tl-proj-rootledger-', home);
  temps.push(home, dir);
  const init = cli(['init', '--project', dir], ROOT, home);
  check('ROOTLEDGER init exits 0', init.status === 0, `exit=${init.status}`);
  const hook = join(dir, '.trust', 'trust-layer', 'runtime', 'scripts', 'gate-hook.mjs');
  writeFileSync(join(dir, 'progress.txt'), '# Root ledger\n\n## 2026-12-23 — seeded\n');
  const bad = run([hook], {
    cwd: dir, home,
    input: JSON.stringify({
      hook_event_name: 'PreToolUse', tool_name: 'Bash',
      tool_input: { command: "echo '**Verdict** — all checks PASS and the fix landed.' >> progress.txt" },
      cwd: dir,
    }),
  });
  const badJson = parseJsonLine(bad.stdout);
  check('ROOTLEDGER installed hook denies an unvalidated claim append to root progress.txt',
    bad.status === 0 && badJson?.hookSpecificOutput?.permissionDecision === 'deny'
      && /ledger append rejected|append-only/i.test(badJson?.hookSpecificOutput?.permissionDecisionReason ?? ''),
    `exit=${bad.status} out=${(bad.stdout + bad.stderr).slice(-500)}`);
  const good = run([hook], {
    cwd: dir, home,
    input: JSON.stringify({
      hook_event_name: 'PreToolUse', tool_name: 'Bash',
      tool_input: { command: "echo 'plain observation' >> progress.txt" },
      cwd: dir,
    }),
  });
  check('ROOTLEDGER installed hook allows a plain observation append to root progress.txt',
    good.status === 0 && good.stdout.trim() === '',
    `exit=${good.status} out=${(good.stdout + good.stderr).slice(-500)}`);
}

// AC9 consent: the project consent stamp can switch hooks off without any skills.
{
  const home = fresh('tl-home-consent-');
  const { dir } = initProject('tl-proj-consent-', home);
  temps.push(home, dir);
  const init = cli(['init', '--project', dir], ROOT, home);
  check('CONSENT init exits 0', init.status === 0, `exit=${init.status}`);
  const hook = join(dir, '.trust', 'trust-layer', 'runtime', 'scripts', 'gate-hook.mjs');
  const payload = JSON.stringify({
    hook_event_name: 'PreToolUse', tool_name: 'Bash',
    tool_input: { command: 'git commit -m "consent probe"' }, cwd: dir,
  });
  const stampPath = join(dir, '.trust', 'onboarding.json');
  writeFileSync(stampPath, JSON.stringify({
    schema: 1,
    components: { floor: true, hooks: false, overlays: true, evidenceGate: true },
  }));
  const off = run([hook], { cwd: dir, home, input: payload });
  const offParsed = parseJsonLine(off.stdout);
  check('CONSENT hooks=false allows the commit path in a zero-skill install',
    off.status === 0 && offParsed?.hookSpecificOutput?.permissionDecision !== 'deny',
    `exit=${off.status} out=${off.stdout.slice(-300)}`);
  writeFileSync(stampPath, JSON.stringify({
    schema: 1,
    components: { floor: true, hooks: true, overlays: true, evidenceGate: true },
  }));
  const on = run([hook], { cwd: dir, home, input: payload });
  const onParsed = parseJsonLine(on.stdout);
  check('CONSENT hooks=true restores the evidence denial with no skills',
    on.status === 0 && onParsed?.hookSpecificOutput?.permissionDecision === 'deny'
      && /evidence/i.test(onParsed.hookSpecificOutput.permissionDecisionReason ?? ''),
    `exit=${on.status} out=${on.stdout.slice(-300)}`);
}

// Inline admission contracts require no skill registry or installed skill tree.
{
  const { buildPromptContext } = await import('./gate-prompt.mjs');
  const { canonicalSessionFloor } = await import('./gate-floor.mjs');
  const dir = fresh('tl-proj-inline-');
  temps.push(dir);
  const ctx = String(buildPromptContext('write tests for the parser fix bug then commit', dir) ?? '');
  check('INLINE Claude prompt context uses inline fallbacks only',
    /inline fallback/i.test(ctx) && !/Load each flagged skill/i.test(ctx) && !/<trust-layer-skill-rec>/.test(ctx),
    ctx);
  const recommended = String(buildPromptContext('audit quality and cut cost', dir) ?? '');
  check('INLINE recommended domain prompt context is inline and within budget',
    /roast-my-code/i.test(recommended) && /inline fallback/i.test(recommended)
      && !/Load each flagged skill/i.test(recommended) && recommended.length <= 500,
    `len=${recommended.length} ${recommended}`);
  const floor = String(canonicalSessionFloor(join(ROOT, 'trust-layer')) ?? '');
  check('INLINE session floor states inline fallback without advertising absent skill dirs',
    /inline fallback/i.test(floor) && !/Skills are available at|No skill directory found/i.test(floor),
    floor.slice(-500));
}

for (const t of temps) rmSync(t, { recursive: true, force: true });

console.log('');
if (failures) {
  console.log(`FAIL: ${failures} expectation(s) failed.`);
  process.exit(1);
}
console.log('OK: trust-layer zero-skill discipline behaves as specified.');
