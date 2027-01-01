/**
 * Doctor lane for trust-layer installs: the CLI installs no skill catalog, so
 * readiness is proven from the fork-owned runtime, managed router block,
 * project hooks, trusted runtime bytes, and isolated behavior probes. User
 * skill roots are never required or inspected here.
 */
import {
  accessSync, constants, existsSync, lstatSync, mkdirSync, mkdtempSync,
  readFileSync, readdirSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { isAbsolute, join, relative, resolve, sep, dirname } from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { resolveFloor } from './doctor-checks.mjs';
import { preCommitScript, commitMsgScript } from './trust-layer-hooks.mjs';
import { verifyPayloadIntegrity, runtimeScriptNames } from './trust-layer-integrity.mjs';
import { runOverlayChecks } from './doctor-runtime-checks.mjs';
import { resolveGateCommands } from './receipt-enforcement.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SOURCE_SCRIPTS = HERE;
const SOURCE_ROOT = join(HERE, '..');
const INSTALLED_RUNTIME = existsSync(join(HERE, '..', 'trust-layer-runtime.json'));
const SOURCE_TEMPLATES = INSTALLED_RUNTIME ? null : join(SOURCE_ROOT, 'trust-layer');
const PAYLOAD_REL = '.trust/trust-layer';
const CONTRACTS = ['expect-fail', 'root-cause', 'receipts', 'pr-flow', 'roast-my-code'];

const inside = (parent, child) => {
  const rel = relative(parent, child);
  return rel === '' || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${sep}`));
};
const runnable = (p) => {
  if (!existsSync(p) || !statSync(p).isFile()) return false;
  if (process.platform === 'win32') return true;
  try { accessSync(p, constants.X_OK); return true; } catch { return false; }
};
const hash = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');

function resolveInside(project, rel, label) {
  if (typeof rel !== 'string' || !rel.trim()) throw new Error(`${label} path is missing`);
  const abs = resolve(project, rel);
  if (!inside(project, abs)) throw new Error(`${label} escapes the project: ${rel}`);
  let cur = project;
  for (const part of relative(project, abs).split(sep).filter(Boolean)) {
    cur = join(cur, part);
    let stat;
    try { stat = lstatSync(cur); }
    catch (e) { if (e.code === 'ENOENT') return abs; throw e; }
    if (stat.isSymbolicLink()) throw new Error(`${label} contains a symlink: ${relative(project, cur)}`);
  }
  return abs;
}

function runtimeIntegrity(runtimeDir, payloadRoot, manifest) {
  const problems = [...verifyPayloadIntegrity(payloadRoot, manifest?.integrity)];
  const scriptsDir = join(runtimeDir, 'scripts');
  if (INSTALLED_RUNTIME) return problems;
  let runtimeEntries = [];
  try { runtimeEntries = readdirSync(scriptsDir, { withFileTypes: true }).filter((e) => e.isFile() && e.name.endsWith('.mjs')); }
  catch { return [...problems, 'runtime scripts directory unreadable']; }
  const runtimeNames = new Set(runtimeEntries.map((e) => e.name));
  const sourceNames = new Set(runtimeScriptNames(SOURCE_SCRIPTS));
  for (const name of sourceNames) {
    if (!runtimeNames.has(name)) { problems.push(`runtime is missing ${name}`); continue; }
    if (existsSync(join(SOURCE_SCRIPTS, name)) && hash(join(scriptsDir, name)) !== hash(join(SOURCE_SCRIPTS, name))) {
      problems.push(`runtime file differs from trusted source: ${name}`);
    }
  }
  for (const name of runtimeNames) {
    if (!sourceNames.has(name)) problems.push(`runtime has an untrusted script: ${name}`);
  }
  for (const name of ['AGENTS.md', 'WORKFLOW.md']) {
    const installed = join(runtimeDir, name);
    const source = join(SOURCE_TEMPLATES, name);
    if (!existsSync(installed)) problems.push(`runtime is missing ${name}`);
    else if (!existsSync(source) || hash(installed) !== hash(source)) problems.push(`runtime ${name} differs from trusted source`);
  }
  return [...new Set(problems)];
}

function parseHookDecision(stdout) {
  for (const line of String(stdout ?? '').split(/\r?\n/).reverse()) {
    const text = line.trim();
    if (!text.startsWith('{')) continue;
    try {
      const parsed = JSON.parse(text);
      const hso = parsed?.hookSpecificOutput;
      if (hso?.permissionDecision === 'deny') return { deny: true, reason: String(hso.permissionDecisionReason ?? '') };
      return { deny: false, context: String(hso?.additionalContext ?? '') };
    } catch { /* keep scanning */ }
  }
  return { deny: false, context: '' };
}

function runProbe(script, args, { cwd, env, input } = {}) {
  return spawnSync(process.execPath, [script, ...args], {
    cwd, env, input, encoding: 'utf8', timeout: 60000,
  });
}

function behaviorProbe(runtimeDir) {
  const dir = mkdtempSync(join(tmpdir(), 'trust-layer-doctor-'));
  const env = { ...process.env, HOME: dir, USERPROFILE: dir, APPDATA: dir, CLAUDE_PLUGIN_ROOT: '' };
  const scripts = join(runtimeDir, 'scripts');
  const hook = join(scripts, 'gate-hook.mjs');
  const result = { veto: false, evidence: false, prompt: false, ledger: false, consent: false };
  try {
    writeFileSync(join(dir, 'probe.test.mjs'),
      "import test from 'node:test';\nimport assert from 'node:assert/strict';\ntest('probe', () => assert.equal(1, 1));\n");
    writeFileSync(join(dir, 'AGENTS.md'), '# Probe fixture\n\n```proof-commands\nnode --test probe.test.mjs\n```\n');
    const commitPayload = JSON.stringify({
      hook_event_name: 'PreToolUse', tool_name: 'Bash',
      tool_input: { command: 'git commit -m "probe"' }, cwd: dir,
    });
    const stampPath = join(dir, '.trust', 'onboarding.json');
    mkdirSync(dirname(stampPath), { recursive: true });
    writeFileSync(stampPath, JSON.stringify({
      schema: 1,
      components: { floor: true, hooks: false, overlays: true, evidenceGate: true },
    }));
    const consentOff = runProbe(hook, [], { cwd: dir, env, input: commitPayload });
    writeFileSync(stampPath, JSON.stringify({
      schema: 1,
      components: { floor: true, hooks: true, overlays: true, evidenceGate: true },
    }));
    const consentOn = runProbe(hook, [], { cwd: dir, env, input: commitPayload });
    const consentOnDecision = parseHookDecision(consentOn.stdout);
    result.consent = consentOff.status === 0 && !parseHookDecision(consentOff.stdout).deny
      && consentOn.status === 0 && consentOnDecision.deny && /evidence/i.test(consentOnDecision.reason);

    const irreversible = runProbe(hook, [], {
      cwd: dir,
      env,
      input: JSON.stringify({
        hook_event_name: 'PreToolUse', tool_name: 'Bash',
        tool_input: { command: `rm -rf ${join(dir, 'probe-delete')}` }, cwd: dir,
      }),
    });
    const irreversibleDecision = parseHookDecision(irreversible.stdout);
    result.veto = irreversible.status === 0 && irreversibleDecision.deny
      && /delete|irreversible/i.test(irreversibleDecision.reason);

    const noEvidence = runProbe(hook, [], { cwd: dir, env, input: commitPayload });
    const noEvidenceDecision = parseHookDecision(noEvidence.stdout);
    const record = runProbe(join(scripts, 'record-test-evidence.mjs'), ['--run', 'node --test probe.test.mjs'], { cwd: dir, env });
    const noReceipt = runProbe(hook, [], { cwd: dir, env, input: commitPayload });
    const noReceiptDecision = parseHookDecision(noReceipt.stdout);
    const receipt = runProbe(join(scripts, 'record-receipt.mjs'), [
      '--claim', 'probe verified', '--run', 'node --test probe.test.mjs', '--root', dir, '--next', 'stop',
    ], { cwd: dir, env });
    const allowed = runProbe(hook, [], { cwd: dir, env, input: commitPayload });
    result.evidence = noEvidence.status === 0 && noEvidenceDecision.deny && /evidence/i.test(noEvidenceDecision.reason)
      && record.status === 0
      && noReceipt.status === 0 && noReceiptDecision.deny && /receipt|ledger/i.test(noReceiptDecision.reason)
      && receipt.status === 0
      && allowed.status === 0 && !parseHookDecision(allowed.stdout).deny;

    const promptCases = [
      ['write a test for login bug', 'expect-fail'],
      ['debug why login returns error 500', 'root-cause'],
      ['claim done and commit this work', 'receipts'],
      ['open a pull request for this branch', 'pr-flow'],
      ['audit quality and cut cost of this module', 'roast-my-code'],
    ];
    let promptOk = true;
    for (const [promptText, contract] of promptCases) {
      const prompt = runProbe(hook, [], {
        cwd: dir,
        env,
        input: JSON.stringify({ hook_event_name: 'UserPromptSubmit', prompt: promptText, cwd: dir }),
      });
      const decision = parseHookDecision(prompt.stdout);
      if (!(prompt.status === 0 && decision.context.includes(contract)
        && /inline fallback/i.test(decision.context)
        && !/Load each flagged skill/i.test(decision.context)
        && decision.context.length <= 500)) promptOk = false;
    }
    result.prompt = promptOk;

    const ledgerScript = join(scripts, 'ledger-append.mjs');
    const bad = runProbe(ledgerScript, ['--check'], { cwd: dir, env, input: '## 2026-12-31 — bad\n\n**Verdict** — done\n' });
    const note = runProbe(ledgerScript, ['--check'], { cwd: dir, env, input: 'plain note\n' });
    const overwrite = runProbe(hook, [], {
      cwd: dir,
      env,
      input: JSON.stringify({
        hook_event_name: 'PreToolUse', tool_name: 'Bash',
        tool_input: { command: 'printf x > .trust/progress.txt' }, cwd: dir,
      }),
    });
    const overwriteDecision = parseHookDecision(overwrite.stdout);
    result.ledger = bad.status !== 0 && /rejected/i.test(`${bad.stdout}${bad.stderr}`)
      && note.status === 0 && /plain observation/i.test(`${note.stdout}${note.stderr}`)
      && overwrite.status === 0 && overwriteDecision.deny && /ledger|overwrite|append/i.test(overwriteDecision.reason);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return result;
}

function emptyReadiness(rows, blockers) {
  const installation = blockers.length
    ? { state: 'partial', blockers, summary: `partial — ${blockers.join(', ')}` }
    : { state: 'full', blockers: [], summary: 'full' };
  const readinessMatrix = [{
    harness: 'trust-layer',
    dormant: false,
    rows,
    proof: { state: 'unattested' },
    installation,
  }];
  return { readinessMatrix, readinessRows: rows, liveHostProof: { state: 'unattested' } };
}

export async function runTrustLayerDoctor({ cwd, pass, warn, fail }) {
  const project = resolve(cwd);
  const payloadRoot = join(project, PAYLOAD_REL);
  const manifestPath = join(payloadRoot, 'manifest.json');
  const rows = [
    { key: 'floor', label: 'floor', state: 'missing' },
    { key: 'mandatoryGate', label: 'mandatory-gate', state: 'missing' },
    { key: 'receiptGates', label: 'receipt-gates', state: 'missing' },
    { key: 'veto', label: 'veto', state: 'missing' },
    { key: 'evidenceRecorder', label: 'evidence-recorder', state: 'missing' },
    { key: 'ledgerAppendOnly', label: 'ledger-append-only', state: 'missing' },
  ];
  const blockers = [];
  const block = (label, msg) => { blockers.push(`${label}=missing`); fail(msg); };
  const activate = (...keys) => {
    for (const row of rows) if (keys.includes(row.key)) row.state = 'active';
  };

  let manifest = null;
  try { manifest = JSON.parse(readFileSync(manifestPath, 'utf8')); }
  catch { block('manifest', `trust-layer manifest unreadable or missing at ${PAYLOAD_REL}/manifest.json`); }
  if (!manifest || manifest.kind !== 'trust-layer' || manifest.schema !== 1) {
    block('manifest', 'trust-layer manifest has the wrong kind/schema — repair the install with trust-layer init');
    return emptyReadiness(rows, blockers);
  }

  let runtimeDir;
  let hooksDir;
  let routerPath;
  try {
    if (manifest.routerFile !== undefined && manifest.routerFile !== 'AGENTS.md') throw new Error('manifest routerFile must stay AGENTS.md');
    if (manifest.runtimeDir !== undefined && manifest.runtimeDir !== `${PAYLOAD_REL}/runtime`) throw new Error('manifest runtimeDir must stay inside the fork payload');
    if (manifest.hooksDir !== undefined && manifest.hooksDir !== `${PAYLOAD_REL}/hooks`) throw new Error('manifest hooksDir must stay inside the fork payload');
    runtimeDir = resolveInside(project, `${PAYLOAD_REL}/runtime`, 'runtimeDir');
    hooksDir = resolveInside(project, `${PAYLOAD_REL}/hooks`, 'hooksDir');
    routerPath = resolveInside(project, 'AGENTS.md', 'routerFile');
  } catch (e) {
    block('manifest', e.message);
    return emptyReadiness(rows, blockers);
  }

  const routerFile = manifest.routerFile ?? 'AGENTS.md';
  const router = existsSync(routerPath) ? readFileSync(routerPath, 'utf8') : '';
  const hasBlock = router.includes('<!-- trust-layer:start -->') && router.includes('<!-- trust-layer:end -->');
  const missingContracts = CONTRACTS.filter((id) => !router.includes(id));
  const inlineFallbacks = router.toLowerCase().split('inline fallback').length - 1;
  let lawsFound = false;
  let mandatoryFound = false;
  try { ({ lawsFound, mandatoryFound } = await resolveFloor(router)); } catch { /* reported below */ }
  if (!hasBlock || !lawsFound || !mandatoryFound || missingContracts.length || inlineFallbacks < 5) {
    block('floor', `trust-layer floor incomplete in ${routerFile} — managedBlock=${hasBlock}, laws=${lawsFound}, mandatory=${mandatoryFound}, inlineFallbacks=${inlineFallbacks}, missingContracts=${missingContracts.join(',') || 'none'}`);
  } else {
    activate('floor');
    pass(`${routerFile} carries the trust-layer Iron Laws + MANDATORY contracts inline`);
  }

  let hooksPath = '';
  try { hooksPath = execFileSync('git', ['config', '--get', 'core.hooksPath'], { cwd: project, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { /* not set */ }
  const hooksResolved = hooksPath ? resolve(project, hooksPath) : '';
  const prePath = join(hooksDir, 'pre-commit');
  const msgPath = join(hooksDir, 'commit-msg');
  const hooksComplete = hooksResolved === hooksDir
    && runnable(prePath) && runnable(msgPath)
    && existsSync(prePath) && readFileSync(prePath, 'utf8') === preCommitScript()
    && existsSync(msgPath) && readFileSync(msgPath, 'utf8') === commitMsgScript();
  if (!hooksComplete) {
    block('hooks', `trust-layer git hooks inactive or altered — core.hooksPath=${hooksPath || 'unset'}, expected ${manifest.hooksDir ?? '.trust/trust-layer/hooks'} with generated runnable pre-commit + commit-msg`);
  } else {
    pass(`trust-layer git hooks active (core.hooksPath=${hooksPath})`);
  }

  const problems = runtimeIntegrity(runtimeDir, payloadRoot, manifest);
  if (problems.length) {
    block('runtime', `trust-layer runtime integrity failed — ${problems.join('; ')}`);
    return emptyReadiness(rows, blockers);
  }
  pass(INSTALLED_RUNTIME
    ? 'trust-layer runtime matches the integrity pins recorded at install'
    : 'trust-layer runtime matches the trusted source bytes');

  const resolvedGates = resolveGateCommands({ root: project });
  if (!resolvedGates.gates.size) {
    block('receipt-gates', `trust-layer receipt gate has no project proof commands — ${resolvedGates.reason}; declare at least one proof command in AGENTS.md or .github/workflows so receipts can be validated`);
  } else {
    activate('receiptGates');
    pass(`trust-layer receipt gate bound to ${resolvedGates.gates.size} declared proof command(s) (${resolvedGates.source})`);
  }

  const probe = behaviorProbe(runtimeDir);
  if (probe.veto) activate('veto'); else block('veto', 'trust-layer veto probe failed — irreversible action was not denied');
  if (probe.evidence) activate('evidenceRecorder'); else block('evidence', 'trust-layer evidence/receipt probe failed — evidence and receipt did not open then close the gate');
  if (probe.prompt) activate('mandatoryGate'); else block('mandatory', 'trust-layer prompt gate probe failed — inline fallback was not injected for every contract');
  if (probe.ledger) activate('ledgerAppendOnly'); else block('ledger', 'trust-layer ledger probe failed — malformed append or overwrite was not rejected');
  if (!probe.consent) block('consent', 'trust-layer consent probe failed — hooks=false did not allow and hooks=true did not restore denial');

  await runOverlayChecks({
    cwd: project,
    pass,
    warn,
    fail: (msg) => block('overlay', msg),
  });

  if (!blockers.length) pass('trust-layer core active without bundling any skill files');
  return emptyReadiness(rows, blockers);
}
