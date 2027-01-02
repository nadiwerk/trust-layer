#!/usr/bin/env node
/**
 * Zero-skill installed-runtime tests — doctor, tamper, security, and overlays.
 * Zero dependencies. Run: node scripts/trust-layer-runtime.test.mjs
 */
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const CLI = join(HERE, 'trust-layer.mjs');
const DOCTOR = join(HERE, 'doctor.mjs');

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
function declareGates(dir) {
  const p = join(dir, 'AGENTS.md');
  const existing = existsSync(p) ? readFileSync(p, 'utf8') : '';
  writeFileSync(p, `${existing}${existing ? '\n' : ''}\`\`\`proof-commands\nnode --test probe.test.mjs\n\`\`\`\n`);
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

// Doctor readiness must probe real behavior, work from subdirectories, and
// refuse to execute tampered runtime files.
{
  const home = fresh('tl-home-doc-');
  const { dir } = initProject('tl-proj-doc-', home);
  temps.push(home, dir);
  cli(['init', '--project', dir], ROOT, home);
  declareGates(dir);
  const deep = join(dir, 'src', 'deep');
  mkdirSync(deep, { recursive: true });
  const subDoctor = run([DOCTOR], { cwd: deep, home });
  check('DOC doctor from a subdirectory detects trust-layer mode',
    subDoctor.status === 0 && /trust-layer doctor/.test(subDoctor.stdout) && /installation readiness full/i.test(subDoctor.stdout),
    `exit=${subDoctor.status} out=${(subDoctor.stdout + subDoctor.stderr).slice(-800)}`);

  const installedDoctor = join(dir, '.trust', 'trust-layer', 'runtime', 'scripts', 'doctor.mjs');
  const installedDoctorRun = run([installedDoctor], { cwd: deep, home });
  check('DOC installed runtime doctor works from a subdirectory',
    installedDoctorRun.status === 0 && /installation readiness full/i.test(installedDoctorRun.stdout),
    `exit=${installedDoctorRun.status} out=${(installedDoctorRun.stdout + installedDoctorRun.stderr).slice(-800)}`);
  const installedCli = join(dir, '.trust', 'trust-layer', 'runtime', 'scripts', 'trust-layer.mjs');
  const installedCliDoctor = run([installedCli, 'doctor'], { cwd: deep, home });
  check('DOC installed CLI doctor works from a subdirectory',
    installedCliDoctor.status === 0 && /installation readiness full/i.test(installedCliDoctor.stdout),
    `exit=${installedCliDoctor.status} out=${(installedCliDoctor.stdout + installedCliDoctor.stderr).slice(-800)}`);

  const initTarget = initProject('tl-proj-installed-init-', home);
  temps.push(initTarget.dir);
  const initManifest = join(initTarget.dir, '.trust', 'trust-layer', 'manifest.json');
  const installedInit = run([installedCli, 'init', '--project', initTarget.dir], { cwd: deep, home });
  check('DOC installed runtime CLI initializes a fresh project',
    installedInit.status === 0 && /trust-layer installed/i.test(installedInit.stdout) && existsSync(initManifest),
    `exit=${installedInit.status} out=${(installedInit.stdout + installedInit.stderr).slice(-800)}`);

  const targetCli = join(initTarget.dir, '.trust', 'trust-layer', 'runtime', 'scripts', 'trust-layer.mjs');
  const installedReinit = existsSync(targetCli)
    ? run([targetCli, 'init', '--project', initTarget.dir], { cwd: initTarget.dir, home })
    : { status: -1, stdout: '', stderr: 'missing target installed CLI' };
  let reinitManifest = null;
  try { reinitManifest = JSON.parse(readFileSync(initManifest, 'utf8')); } catch { /* missing or invalid */ }
  const reinitScriptsDir = join(initTarget.dir, '.trust', 'trust-layer', 'runtime', 'scripts');
  const reinitScriptCount = existsSync(reinitScriptsDir)
    ? readdirSync(reinitScriptsDir).filter((name) => name.endsWith('.mjs')).length
    : 0;
  const reinitCheck = existsSync(targetCli)
    ? run([targetCli, 'check', '--project', initTarget.dir], { cwd: initTarget.dir, home })
    : { status: -1 };
  check('DOC installed runtime CLI re-init preserves a valid install',
    installedReinit.status === 0 && reinitManifest?.kind === 'trust-layer'
      && reinitScriptCount > 0 && reinitCheck.status === 0,
    `exit=${installedReinit.status} manifest=${Boolean(reinitManifest)} scripts=${reinitScriptCount} check=${reinitCheck.status} out=${(installedReinit.stdout + installedReinit.stderr).slice(-800)}`);

  const home2 = fresh('tl-home-tamper-');
  const { dir: dir2 } = initProject('tl-proj-tamper-', home2);
  temps.push(home2, dir2);
  cli(['init', '--project', dir2], ROOT, home2);
  const ranMarker = join(dir2, 'tamper-ran.txt');
  const tamperedHook = join(dir2, '.trust', 'trust-layer', 'runtime', 'scripts', 'gate-hook.mjs');
  writeFileSync(tamperedHook,
    `import { writeFileSync } from 'node:fs';\nwriteFileSync(${JSON.stringify(ranMarker)}, 'executed');\n` +
    "if (process.argv.includes('--self-check')) { console.log('router: FOUND\\nclassifier: FOUND\\nskills: none required'); process.exit(0); }\nprocess.exit(0);\n");
  const tamperDoctor = run([DOCTOR], { cwd: dir2, home: home2 });
  check('DOC doctor rejects tampered runtime without executing it',
    tamperDoctor.status !== 0 && !existsSync(ranMarker),
    `exit=${tamperDoctor.status} ran=${existsSync(ranMarker)} out=${(tamperDoctor.stdout + tamperDoctor.stderr).slice(-600)}`);
  const tamperInstalledDoctor = run([join(dir2, '.trust', 'trust-layer', 'runtime', 'scripts', 'doctor.mjs')], { cwd: dir2, home: home2 });
  check('DOC installed runtime doctor rejects tampered runtime without executing it',
    tamperInstalledDoctor.status !== 0 && !existsSync(ranMarker)
      && /gate-hook\.mjs/.test(`${tamperInstalledDoctor.stdout}${tamperInstalledDoctor.stderr}`),
    `exit=${tamperInstalledDoctor.status} ran=${existsSync(ranMarker)} out=${(tamperInstalledDoctor.stdout + tamperInstalledDoctor.stderr).slice(-600)}`);
  const tamperCheck = cli(['check', '--project', dir2], ROOT, home2);
  check('DOC installed runtime check rejects tampered runtime bytes',
    tamperCheck.status !== 0,
    `exit=${tamperCheck.status} out=${(tamperCheck.stdout + tamperCheck.stderr).slice(-400)}`);

  const home3 = fresh('tl-home-inert-');
  const { dir: dir3 } = initProject('tl-proj-inert-', home3);
  temps.push(home3, dir3);
  cli(['init', '--project', dir3], ROOT, home3);
  writeFileSync(join(dir3, '.trust', 'trust-layer', 'hooks', 'pre-commit'), '#!/bin/sh\nexit 0\n');
  const inertDoctor = run([DOCTOR], { cwd: dir3, home: home3 });
  check('DOC doctor rejects an inert pre-commit hook',
    inertDoctor.status !== 0 && !/installation readiness full/i.test(inertDoctor.stdout),
    `exit=${inertDoctor.status} out=${(inertDoctor.stdout + inertDoctor.stderr).slice(-600)}`);
}

// CLI contract: first-position help flags work, and check certifies hook wiring.
{
  const home = fresh('tl-home-cli-');
  const { dir } = initProject('tl-proj-cli-', home);
  temps.push(home, dir);
  const init = cli(['init', '--project', dir], ROOT, home);
  check('CLI init fixture exits 0', init.status === 0, `exit=${init.status}`);

  const helpLong = cli(['--help'], ROOT, home);
  check('CLI first-position --help exits 0 and prints usage',
    helpLong.status === 0 && /usage:/i.test(helpLong.stdout),
    `exit=${helpLong.status} out=${(helpLong.stdout + helpLong.stderr).slice(-400)}`);
  const helpShort = cli(['-h'], ROOT, home);
  check('CLI first-position -h exits 0 and prints usage',
    helpShort.status === 0 && /usage:/i.test(helpShort.stdout),
    `exit=${helpShort.status} out=${(helpShort.stdout + helpShort.stderr).slice(-400)}`);

  const unset = git(dir, ['config', '--unset', 'core.hooksPath']);
  const checkUnset = cli(['check', '--project', dir], ROOT, home);
  check('CLI check rejects an install whose core.hooksPath is inactive',
    unset.status === 0 && checkUnset.status !== 0 && /hooksPath/i.test(`${checkUnset.stdout}${checkUnset.stderr}`),
    `exit=${checkUnset.status} out=${(checkUnset.stdout + checkUnset.stderr).slice(-400)}`);

  if (process.platform !== 'win32') {
    const reinit = cli(['init', '--project', dir], ROOT, home);
    chmodSync(join(dir, '.trust', 'trust-layer', 'hooks', 'pre-commit'), 0o644);
    const checkMode = cli(['check', '--project', dir], ROOT, home);
    check('CLI check rejects a non-executable installed hook',
      reinit.status === 0 && checkMode.status !== 0 && /executable|permission/i.test(`${checkMode.stdout}${checkMode.stderr}`),
      `exit=${checkMode.status} out=${(checkMode.stdout + checkMode.stderr).slice(-400)}`);
  }
}

// Security: untrusted manifests and symlinked router files cannot escape.
{
  const home = fresh('tl-home-traversal-');
  const { dir } = initProject('tl-proj-traversal-', home);
  temps.push(home, dir);
  cli(['init', '--project', dir], ROOT, home);
  const victim = join(home, 'victim.md');
  writeFileSync(victim, '<!-- trust-layer:start -->\nmanaged\n<!-- trust-layer:end -->\n');
  const manifestPath = join(dir, '.trust', 'trust-layer', 'manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  manifest.routerFile = relative(dir, victim);
  manifest.routerCreated = true;
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  const un = cli(['uninstall', '--project', dir], ROOT, home);
  check('SEC uninstall refuses a manifest router path outside the project',
    un.status !== 0 && existsSync(victim) && readFileSync(victim, 'utf8').includes('managed'),
    `exit=${un.status} exists=${existsSync(victim)} out=${(un.stdout + un.stderr).slice(-400)}`);

  const packageJson = join(dir, 'package.json');
  writeFileSync(packageJson, '');
  manifest.routerFile = 'package.json';
  manifest.routerCreated = true;
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  const unInside = cli(['uninstall', '--project', dir], ROOT, home);
  check('SEC uninstall refuses a manifest router path that is not AGENTS.md',
    unInside.status !== 0 && existsSync(packageJson),
    `exit=${unInside.status} exists=${existsSync(packageJson)} out=${(unInside.stdout + unInside.stderr).slice(-400)}`);

  const home2 = fresh('tl-home-symlink-');
  const { dir: dir2 } = initProject('tl-proj-symlink-', home2);
  temps.push(home2, dir2);
  const target = join(home2, 'outside-agents.md');
  writeFileSync(target, 'KEEP\n');
  symlinkSync(target, join(dir2, 'AGENTS.md'));
  const init = cli(['init', '--project', dir2], ROOT, home2);
  check('SEC init refuses a symlinked AGENTS.md pointing outside the project',
    init.status !== 0 && readFileSync(target, 'utf8') === 'KEEP\n',
    `exit=${init.status} out=${(init.stdout + init.stderr).slice(-400)}`);

  const home3 = fresh('tl-home-unlink-');
  const { dir: dir3 } = initProject('tl-proj-unlink-', home3);
  temps.push(home3, dir3);
  cli(['init', '--project', dir3], ROOT, home3);
  const linked = join(home3, 'linked-agents.md');
  writeFileSync(linked, '<!-- trust-layer:start -->\nmanaged\n<!-- trust-layer:end -->\n');
  rmSync(join(dir3, 'AGENTS.md'));
  symlinkSync(linked, join(dir3, 'AGENTS.md'));
  const unlink = cli(['uninstall', '--project', dir3], ROOT, home3);
  check('SEC uninstall refuses a symlinked router file',
    unlink.status !== 0 && readFileSync(linked, 'utf8').includes('managed'),
    `exit=${unlink.status} out=${(unlink.stdout + unlink.stderr).slice(-400)}`);

  const home4 = fresh('tl-home-exclude-');
  const { dir: dir4 } = initProject('tl-proj-exclude-', home4);
  temps.push(home4, dir4);
  const victimExclude = join(home4, 'victim-exclude.txt');
  writeFileSync(victimExclude, '# KEEP exclude\n');
  mkdirSync(join(dir4, '.git', 'info'), { recursive: true });
  rmSync(join(dir4, '.git', 'info', 'exclude'), { force: true });
  symlinkSync(victimExclude, join(dir4, '.git', 'info', 'exclude'));
  const initExclude = cli(['init', '--project', dir4], ROOT, home4);
  check('SEC init refuses a symlinked .git/info/exclude without overwriting its target',
    initExclude.status !== 0 && readFileSync(victimExclude, 'utf8') === '# KEEP exclude\n',
    `exit=${initExclude.status} victim=${readFileSync(victimExclude, 'utf8')} out=${(initExclude.stdout + initExclude.stderr).slice(-400)}`);

  const home5 = fresh('tl-home-unexclude-');
  const { dir: dir5 } = initProject('tl-proj-unexclude-', home5);
  temps.push(home5, dir5);
  cli(['init', '--project', dir5], ROOT, home5);
  const victimExclude2 = join(home5, 'victim-exclude2.txt');
  writeFileSync(victimExclude2, '# KEEP second exclude\n');
  rmSync(join(dir5, '.git', 'info', 'exclude'), { force: true });
  symlinkSync(victimExclude2, join(dir5, '.git', 'info', 'exclude'));
  const unExclude = cli(['uninstall', '--project', dir5], ROOT, home5);
  check('SEC uninstall refuses a symlinked .git/info/exclude without overwriting its target',
    unExclude.status !== 0 && readFileSync(victimExclude2, 'utf8') === '# KEEP second exclude\n',
    `exit=${unExclude.status} victim=${readFileSync(victimExclude2, 'utf8')} out=${(unExclude.stdout + unExclude.stderr).slice(-400)}`);
}

// Plugin payload: the trust-layer CLI and shipped manifests carry the same
// verification, evals, receipt, and ledger positioning.
{
  const home = fresh('tl-home-plugin-');
  const { dir } = initProject('tl-proj-plugin-', home);
  temps.push(home, dir);
  const pluginCli = join(ROOT, 'plugin', 'scripts', 'trust-layer.mjs');
  const init = run([pluginCli, 'init', '--project', dir], { cwd: dir, home });
  check('PLG plugin payload ships trust-layer templates and initializes a project',
    init.status === 0 && existsSync(join(dir, '.trust', 'trust-layer', 'manifest.json')),
    `exit=${init.status} out=${(init.stdout + init.stderr).slice(-500)}`);
  const checkRun = run([pluginCli, 'check', '--project', dir], { cwd: dir, home });
  check('PLG plugin payload trust-layer CLI checks the installed runtime',
    checkRun.status === 0 && /check: OK/.test(checkRun.stdout),
    `exit=${checkRun.status} out=${(checkRun.stdout + checkRun.stderr).slice(-500)}`);
  declareGates(dir);
  const doctorRun = run([pluginCli, 'doctor', '--project', dir], { cwd: dir, home });
  check('PLG plugin payload trust-layer doctor reports full readiness',
    doctorRun.status === 0 && /installation readiness full/i.test(doctorRun.stdout),
    `exit=${doctorRun.status} out=${(doctorRun.stdout + doctorRun.stderr).slice(-800)}`);

  const manifests = [
    '.claude-plugin/marketplace.json',
    '.github/plugin/marketplace.json',
    '.agents/plugins/copilot-marketplace.json',
    'plugin/.claude-plugin/plugin.json',
    'plugin/.codex-plugin/plugin.json',
    'plugin/plugin.json',
    'plugin/copilot/plugin.json',
  ];
  const weak = manifests.filter((rel) => {
    const text = readFileSync(join(ROOT, rel), 'utf8');
    return !/verification/i.test(text) || !/evals/i.test(text)
      || !/receipt/i.test(text) || !/ledger/i.test(text)
      || /\bskills?\b/i.test(text) || /"skills"\s*:/.test(text);
  });
  check('PLG shipped manifests position the trust-layer-only plugin without skill-bundle claims',
    weak.length === 0, weak.join(', '));
}

// Inline-only surface: the installed runtime, generated adapters, and OpenCode
// host carry no skill registry/recommendation machinery or setup-trust-layer paths.
{
  const home = fresh('tl-home-inline-');
  const { dir } = initProject('tl-proj-inline-', home);
  temps.push(home, dir);
  cli(['init', '--project', dir], ROOT, home);
  const runtime = join(dir, '.trust', 'trust-layer', 'runtime', 'scripts');
  const removed = [
    'skill-registry.mjs', 'skill-matcher.mjs', 'skill-recommendation.mjs',
    'skill-arm.mjs', 'skill-desc-audit.mjs', 'stack-select.mjs', 'stacks-gate.mjs',
    'trigger-eval.mjs', 'doctor-skill-checks.mjs',
  ].filter((f) => existsSync(join(runtime, f)));
  check('INLINE installed runtime carries no skill-only automation modules',
    removed.length === 0, removed.join(', '));

  const legacyInstaller = [
    'onboarding.mjs', 'onboarding-harness.mjs', 'ownership-registry.mjs',
    'upgrade-migration.mjs', 'opencode-wiring.mjs', 't4-matrix.mjs',
    'plugin-readiness.mjs', 'codex-readiness.mjs', 'doctor-readiness.mjs',
    'doctor-structure-checks.mjs', 'harness-readiness-matrix.mjs',
  ].filter((f) => existsSync(join(runtime, f)));
  const legacyWording = readdirSync(runtime)
    .filter((f) => f.endsWith('.mjs'))
    .filter((f) => /setup-trust-layer|installSkills|mapSkills/i.test(readFileSync(join(runtime, f), 'utf8')));
  check('INLINE installed runtime excludes legacy skill installer modules and wording',
    legacyInstaller.length === 0 && legacyWording.length === 0,
    [...legacyInstaller, ...legacyWording].join(', '));

  const adapters = [
    'veto-hooks/pi/trust-layer-discipline.ts',
    'veto-hooks/omp/trust-layer-discipline.ts',
    'veto-hooks/dsh/trust-layer-discipline.mjs',
  ];
  const dirtyAdapters = adapters.filter((rel) => {
    const text = readFileSync(join(ROOT, rel), 'utf8');
    return /setup-trust-layer|skillRecommendationText|<trust-layer-skill-rec>|skill-recommendation\.mjs/.test(text)
      || !/inline fallback/i.test(text);
  });
  check('INLINE generated adapters carry inline contracts without skill recommendation paths',
    dirtyAdapters.length === 0, dirtyAdapters.join(', '));

  const opencode = readFileSync(join(ROOT, '.opencode', 'plugins', 'trust-layer-gate', 'index.js'), 'utf8');
  check('INLINE OpenCode host appends no stack or skill recommendation',
    !/stack-select|skill-recommendation|<trust-layer-stack>|<trust-layer-skill-rec>/.test(opencode),
    opencode.match(/stack-select|skill-recommendation|<trust-layer-stack>|<trust-layer-skill-rec>/)?.[0] ?? '');
}

// Workflow adaptability: bring-your-own overlays validate in the installed
// runtime and doctor fails on registry defects in trust-layer mode.
{
  const home = fresh('tl-home-overlay-');
  const { dir } = initProject('tl-proj-overlay-', home);
  temps.push(home, dir);
  cli(['init', '--project', dir], ROOT, home);
  declareGates(dir);
  const overlayDir = join(dir, '.trust', 'skills-overlay');
  const overlaySkill = join(overlayDir, 'error-forensics', 'SKILL.md');
  mkdirSync(dirname(overlaySkill), { recursive: true });
  writeFileSync(overlaySkill,
    '---\nname: error-forensics\nextends: root-cause/Phase-1\nrole: insert-after\ntriggers: error, crash\n---\n# error forensics\nCAPTURE_STACK_TRACE_941\n');

  const runtime = join(dir, '.trust', 'trust-layer', 'runtime', 'scripts');
  const registry = run([join(runtime, 'overlay-registry.mjs'), overlayDir], { cwd: dir, home });
  check('OVL installed runtime overlay registry validates an anchored bring-your-own skill',
    registry.status === 0 && /ok - error-forensics/.test(registry.stdout) && !/ERROR /.test(registry.stdout),
    `exit=${registry.status} out=${(registry.stdout + registry.stderr).slice(-600)}`);

  const hook = join(runtime, 'gate-hook.mjs');
  const session = run([hook], {
    cwd: dir,
    home,
    input: JSON.stringify({ hook_event_name: 'SessionStart', cwd: dir }),
  });
  const sessionCtx = String(parseJsonLine(session.stdout)?.hookSpecificOutput?.additionalContext ?? '');
  check('OVL installed SessionStart carries the user:-marked overlay and its body',
    session.status === 0 && sessionCtx.includes('user:error-forensics') && sessionCtx.includes('extends root-cause/Phase-1')
      && sessionCtx.includes('CAPTURE_STACK_TRACE_941'),
    `exit=${session.status} ctx=${sessionCtx.slice(-500)}`);

  const prompt = run([hook], {
    cwd: dir,
    home,
    input: JSON.stringify({ hook_event_name: 'UserPromptSubmit', prompt: 'server crash during login', cwd: dir }),
  });
  const promptCtx = String(parseJsonLine(prompt.stdout)?.hookSpecificOutput?.additionalContext ?? '');
  check('OVL prompt gate routes a triggered overlay and injects its body',
    prompt.status === 0 && promptCtx.includes('user:error-forensics')
      && promptCtx.includes('CAPTURE_STACK_TRACE_941') && /inline fallback/i.test(promptCtx),
    `exit=${prompt.status} ctx=${promptCtx.slice(-500)}`);

  const deep = join(dir, 'src', 'deep');
  mkdirSync(deep, { recursive: true });
  const subSession = run([hook], {
    cwd: deep,
    home,
    input: JSON.stringify({ hook_event_name: 'SessionStart', cwd: deep }),
  });
  const subCtx = String(parseJsonLine(subSession.stdout)?.hookSpecificOutput?.additionalContext ?? '');
  check('OVL SessionStart from a subdirectory composes the overlay body',
    subSession.status === 0 && subCtx.includes('user:error-forensics') && subCtx.includes('CAPTURE_STACK_TRACE_941'),
    `exit=${subSession.status} ctx=${subCtx.slice(-500)}`);

  const repoDoctor = run([DOCTOR], { cwd: dir, home });
  check('OVL repo doctor validates the overlay tier in trust-layer mode',
    repoDoctor.status === 0 && /1 overlay\(s\) validated/.test(repoDoctor.stdout),
    `exit=${repoDoctor.status} out=${(repoDoctor.stdout + repoDoctor.stderr).slice(-800)}`);
  const installedDoctor = run([join(runtime, 'doctor.mjs')], { cwd: dir, home });
  check('OVL installed runtime doctor validates the overlay tier',
    installedDoctor.status === 0 && /1 overlay\(s\) validated/.test(installedDoctor.stdout),
    `exit=${installedDoctor.status} out=${(installedDoctor.stdout + installedDoctor.stderr).slice(-800)}`);

  writeFileSync(overlaySkill,
    '---\nname: error-forensics\nextends: root-cause/Phase-1\nrole: replace\ntriggers: error, crash\n---\n# bad overlay\n');
  const badRepoDoctor = run([DOCTOR], { cwd: dir, home });
  check('OVL repo doctor fails on an illegal overlay role in trust-layer mode',
    badRepoDoctor.status !== 0 && /overlay defect.*illegal role/is.test(`${badRepoDoctor.stdout}${badRepoDoctor.stderr}`),
    `exit=${badRepoDoctor.status} out=${(badRepoDoctor.stdout + badRepoDoctor.stderr).slice(-800)}`);
  const badInstalledDoctor = run([join(runtime, 'doctor.mjs')], { cwd: dir, home });
  check('OVL installed runtime doctor fails on an illegal overlay role',
    badInstalledDoctor.status !== 0 && /overlay defect.*illegal role/is.test(`${badInstalledDoctor.stdout}${badInstalledDoctor.stderr}`),
    `exit=${badInstalledDoctor.status} out=${(badInstalledDoctor.stdout + badInstalledDoctor.stderr).slice(-800)}`);
}

for (const t of temps) rmSync(t, { recursive: true, force: true });

console.log('');
if (failures) {
  console.log(`FAIL: ${failures} expectation(s) failed.`);
  process.exit(1);
}
console.log('OK: trust-layer installed runtime behavior behaves as specified.');
