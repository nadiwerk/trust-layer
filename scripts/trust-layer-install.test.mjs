#!/usr/bin/env node
/**
 * Slice 1 acceptance test — trust-layer install core without bundled skills.
 * Zero dependencies. Run: node scripts/trust-layer-install.test.mjs
 */
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { TRUST_LAYER_VERSION } from './trust-layer-meta.mjs';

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
const gitConfig = (cwd, key) => {
  const r = git(cwd, ['config', '--get', key]);
  return r.status === 0 ? r.stdout.trim() : null;
};

function walkFiles(dir, filter = () => true) {
  const out = [];
  let entries = [];
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const entry of entries) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(p, filter));
    else if (entry.isFile() && filter(p, entry.name)) out.push(p);
  }
  return out;
}
function digestTree(dir) {
  const files = walkFiles(dir).sort();
  const h = createHash('sha256');
  for (const f of files) {
    h.update(f.slice(dir.length));
    h.update('\0');
    h.update(readFileSync(f));
    h.update('\0');
  }
  return { digest: h.digest('hex'), files };
}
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

// AC1: init in a zero-skill project/HOME, doctor full, no skill files created.
{
  const home = fresh('tl-home-zero-');
  const { dir } = initProject('tl-proj-zero-', home);
  temps.push(home, dir);
  const r = cli(['init', '--project', dir], ROOT, home);
  check('AC1 init exits 0 in a zero-skill project/HOME', r.status === 0,
    `exit=${r.status} out=${(r.stdout + r.stderr).slice(-500)}`);

  const manifestPath = join(dir, '.trust', 'trust-layer', 'manifest.json');
  check('AC1 init writes a trust-layer manifest', existsSync(manifestPath));
  let manifest = null;
  try { manifest = JSON.parse(readFileSync(manifestPath, 'utf8')); } catch { /* checked below */ }
  check('AC1 manifest names the fork-owned payload', manifest?.schema === 1 && manifest?.kind === 'trust-layer');
  check(`AC1 manifest records fork version ${TRUST_LAYER_VERSION} and upstreamBase v1.2.4`,
    manifest?.version === TRUST_LAYER_VERSION && manifest?.upstreamBase === 'v1.2.4');

  const agents = existsSync(join(dir, 'AGENTS.md')) ? readFileSync(join(dir, 'AGENTS.md'), 'utf8') : '';
  check('AC1 router carries Iron Laws inline', /Iron Laws/i.test(agents) && /No production code without a failing test first/i.test(agents));
  check('AC1 router carries every canonical contract inline',
    ['expect-fail', 'root-cause', 'receipts', 'pr-flow', 'roast-my-code'].every((id) => agents.includes(id)));

  const hooksPath = gitConfig(dir, 'core.hooksPath');
  check('AC1 init wires a project hook path', Boolean(hooksPath), `hooksPath=${hooksPath}`);
  const hooksAbs = hooksPath ? join(dir, hooksPath) : '';
  check('AC1 hooks dir carries executable pre-commit and commit-msg',
    Boolean(hooksAbs) && ['pre-commit', 'commit-msg'].every((name) => {
      const p = join(hooksAbs, name);
      return existsSync(p) && (process.platform === 'win32' || (statSync(p).mode & 0o111) !== 0);
    }));

  writeFileSync(join(dir, 'AGENTS.md'),
    readFileSync(join(dir, 'AGENTS.md'), 'utf8') + '\n```proof-commands\nnode --test probe.test.mjs\n```\n');
  const doctor = run([DOCTOR], { cwd: dir, home });
  check('AC1 doctor exits 0 without any installed skills', doctor.status === 0,
    `exit=${doctor.status} out=${(doctor.stdout + doctor.stderr).slice(-1200)}`);
  check('AC1 doctor reports installation readiness full',
    /installation readiness full/i.test(doctor.stdout),
    doctor.stdout.split('\n').filter((l) => /readiness|OK:|WARN|FAIL/.test(l)).slice(-12).join(' | '));

  const skillsCreated = [...walkFiles(dir, (_p, name) => name === 'SKILL.md'), ...walkFiles(home, (_p, name) => name === 'SKILL.md')];
  check('AC1 init/doctor create no skill files', skillsCreated.length === 0, skillsCreated.join(', '));

  // AC4: installed hook self-check and missing-evidence commit denial from root and subdir.
  const hook = join(dir, manifest?.runtimeDir ?? '.trust/trust-layer/runtime', 'scripts', 'gate-hook.mjs');
  check('AC4 installed gate hook exists', existsSync(hook), hook);
  const deep = join(dir, 'src', 'deep');
  mkdirSync(deep, { recursive: true });
  for (const [label, cwd] of [['root', dir], ['subdir', deep]]) {
    const sc = run([hook, '--self-check'], { cwd, home });
    check(`AC4 self-check runs from project ${label}`, sc.status === 0 && /router: FOUND/.test(sc.stdout) && /classifier: FOUND/.test(sc.stdout),
      `exit=${sc.status} out=${(sc.stdout + sc.stderr).slice(-500)}`);
    check(`AC4 self-check from ${label} does not claim router/classifier/skills missing`,
      !/router: NOT FOUND|classifier: NOT FOUND|skills: NOT FOUND/.test(sc.stdout), sc.stdout);

    const payload = {
      hook_event_name: 'PreToolUse',
      tool_name: 'Bash',
      tool_input: { command: 'git commit -m "feat: x"' },
      cwd,
    };
    const pre = run([hook], { cwd, home, input: JSON.stringify(payload) });
    const parsed = parseJsonLine(pre.stdout);
    const hso = parsed?.hookSpecificOutput;
    const reason = String(hso?.permissionDecisionReason ?? (typeof parsed?.reason === 'string' ? parsed.reason : ''));
    check(`AC4 missing-evidence commit from ${label} denies via hookSpecificOutput`,
      pre.status === 0 && hso?.permissionDecision === 'deny' && /evidence/i.test(reason),
      `exit=${pre.status} out=${(pre.stdout + pre.stderr).slice(-400)}`);
  }
}

// AC2 + AC3: user skill roots stay byte-identical; uninstall removes only fork-owned install.
{
  const home = fresh('tl-home-skills-');
  const { dir } = initProject('tl-proj-skills-', home);
  temps.push(home, dir);
  const userSkillRoot = join(home, '.agents', 'skills');
  const userSkill = join(userSkillRoot, 'expect-fail', 'SKILL.md');
  mkdirSync(dirname(userSkill), { recursive: true });
  writeFileSync(userSkill, '---\nname: expect-fail\ndescription: user-owned fixture\n---\n# user skill\n');
  const projectSkillRoot = join(dir, '.agents', 'skills');
  const projectSkill = join(projectSkillRoot, 'my-own', 'SKILL.md');
  mkdirSync(dirname(projectSkill), { recursive: true });
  writeFileSync(projectSkill, '---\nname: my-own\ndescription: project fixture\n---\n# mine\n');
  const pluginSkillRoot = join(home, '.claude', 'plugins', 'cache', 'fixture', '1.0.0', 'skills');
  const pluginSkill = join(pluginSkillRoot, 'plugin-skill', 'SKILL.md');
  mkdirSync(dirname(pluginSkill), { recursive: true });
  writeFileSync(pluginSkill, '---\nname: plugin-skill\ndescription: plugin fixture\n---\n# plugin\n');
  const skillRoots = [userSkillRoot, projectSkillRoot, pluginSkillRoot];
  const before = skillRoots.map((root) => digestTree(root));

  const originalAgents = '# Existing project router\n\nKeep this line.\n';
  writeFileSync(join(dir, 'AGENTS.md'), originalAgents);
  git(dir, ['config', 'core.hooksPath', '.githooks']);
  mkdirSync(join(dir, '.githooks'), { recursive: true });
  writeFileSync(join(dir, '.githooks', 'pre-commit'), '#!/bin/sh\nexit 0\n');
  writeFileSync(join(dir, '.githooks', 'commit-msg'), '#!/bin/sh\nexit 0\n');

  const init = cli(['init', '--project', dir], ROOT, home);
  check('AC2 init exits 0 with existing user/project skills', init.status === 0,
    `exit=${init.status} out=${(init.stdout + init.stderr).slice(-500)}`);
  const afterInit = skillRoots.map((root) => digestTree(root));
  check('AC2 init leaves every skill root byte-identical',
    afterInit.every((d, i) => d.digest === before[i].digest),
    afterInit.map((d, i) => `${d.digest === before[i].digest ? 'same' : 'CHANGED'}:${d.files.length}`).join(' '));

  const un = cli(['uninstall', '--project', dir], ROOT, home);
  check('AC3 uninstall exits 0', un.status === 0, `exit=${un.status} out=${(un.stdout + un.stderr).slice(-500)}`);
  check('AC3 fork payload directory is removed', !existsSync(join(dir, '.trust', 'trust-layer')));
  const afterUn = skillRoots.map((root) => digestTree(root));
  check('AC3 user/project/plugin skill fixtures remain byte-identical after uninstall',
    afterUn.every((d, i) => d.digest === before[i].digest));
  const agentsAfter = existsSync(join(dir, 'AGENTS.md')) ? readFileSync(join(dir, 'AGENTS.md'), 'utf8') : '';
  check('AC3 uninstall removes the managed router block and keeps existing router text',
    agentsAfter.includes('Keep this line.') && !/trust-layer:(start|end)/i.test(agentsAfter), agentsAfter);
  check('AC3 uninstall restores the pre-existing core.hooksPath', gitConfig(dir, 'core.hooksPath') === '.githooks',
    String(gitConfig(dir, 'core.hooksPath')));
  check('AC3 pre-existing hook files stay byte-identical after install/uninstall',
    readFileSync(join(dir, '.githooks', 'pre-commit'), 'utf8') === '#!/bin/sh\nexit 0\n'
      && readFileSync(join(dir, '.githooks', 'commit-msg'), 'utf8') === '#!/bin/sh\nexit 0\n');

  // AC2 also covers idempotent refresh/install not touching skills.
  const again = cli(['init', '--project', dir], ROOT, home);
  const afterAgain = skillRoots.map((root) => digestTree(root));
  check('AC2 re-init exits 0 and leaves every skill root byte-identical',
    again.status === 0 && afterAgain.every((d, i) => d.digest === before[i].digest));
  cli(['uninstall', '--project', dir], ROOT, home);
}

// Slice 1 validate must not require the bundled skill catalog: a checkout with
// no skills/ directory still validates the trust-layer core.
{
  const rootNoSkills = fresh('tl-validate-noskills-');
  temps.push(rootNoSkills);
  mkdirSync(join(rootNoSkills, 'scripts'), { recursive: true });
  mkdirSync(join(rootNoSkills, 'trust-layer'), { recursive: true });
  copyFileSync(join(ROOT, 'scripts', 'validate.mjs'), join(rootNoSkills, 'scripts', 'validate.mjs'));
  copyFileSync(join(ROOT, 'scripts', 'vacuous-success-guard.mjs'), join(rootNoSkills, 'scripts', 'vacuous-success-guard.mjs'));
  copyFileSync(join(ROOT, 'scripts', 'trust-layer-router-sync.mjs'), join(rootNoSkills, 'scripts', 'trust-layer-router-sync.mjs'));
  for (const f of [
    'trust-layer.mjs', 'doctor-trust-layer.mjs', 'trust-layer-commit-gate.mjs',
    'trust-layer-hooks.mjs', 'trust-layer-meta.mjs', 'trust-layer-integrity.mjs', 'runtime-doors.mjs',
    'trust-layer-install.test.mjs', 'trust-layer-discipline.test.mjs',
  ]) {
    copyFileSync(join(ROOT, 'scripts', f), join(rootNoSkills, 'scripts', f));
  }
  for (const f of ['AGENTS.md', 'WORKFLOW.md']) {
    copyFileSync(join(ROOT, 'trust-layer', f), join(rootNoSkills, 'trust-layer', f));
    copyFileSync(join(ROOT, 'trust-layer', f), join(rootNoSkills, f));
  }
  copyFileSync(join(ROOT, 'trust-layer', 'overlay-anchors.json'), join(rootNoSkills, 'trust-layer', 'overlay-anchors.json'));
  const v = run([join(rootNoSkills, 'scripts', 'validate.mjs')], { cwd: rootNoSkills, home: fresh('tl-validate-home-') });
  check('AC1 validate exits 0 with no skills/ directory present',
    v.status === 0 && /trust-layer core validated.*0 skills/i.test(v.stdout),
    `exit=${v.status} out=${(v.stdout + v.stderr).slice(-500)}`);
  const agentsTemplate = readFileSync(join(rootNoSkills, 'trust-layer', 'AGENTS.md'), 'utf8');
  const workflowTemplate = readFileSync(join(rootNoSkills, 'trust-layer', 'WORKFLOW.md'), 'utf8');
  const managedBlock = [
    '<!-- trust-layer:start -->',
    '<!-- Managed by trust-layer CLI. Remove with: node scripts/trust-layer.mjs uninstall -->',
    workflowTemplate.trim(),
    '',
    agentsTemplate.trim(),
    '<!-- trust-layer:end -->',
  ].join('\n');
  writeFileSync(join(rootNoSkills, 'AGENTS.md'), `${agentsTemplate}\n${managedBlock}\n`);
  const vSelf = run([join(rootNoSkills, 'scripts', 'validate.mjs')], { cwd: rootNoSkills, home: fresh('tl-validate-home-self-') });
  check('AC1 validate accepts a self-installed managed router block',
    vSelf.status === 0 && /trust-layer core validated.*0 skills/i.test(vSelf.stdout),
    `exit=${vSelf.status} out=${(vSelf.stdout + vSelf.stderr).slice(-500)}`);
  writeFileSync(join(rootNoSkills, 'AGENTS.md'), `${agentsTemplate}\n${managedBlock}\ntrailing drift\n`);
  const vDrift = run([join(rootNoSkills, 'scripts', 'validate.mjs')], { cwd: rootNoSkills, home: fresh('tl-validate-home-drift-') });
  check('AC1 validate rejects drift after the managed router block',
    vDrift.status !== 0 && /AGENTS\.md must equal trust-layer\/AGENTS\.md/.test(`${vDrift.stdout}${vDrift.stderr}`),
    `exit=${vDrift.status} out=${(vDrift.stdout + vDrift.stderr).slice(-500)}`);
  writeFileSync(join(rootNoSkills, 'AGENTS.md'), agentsTemplate);
  writeFileSync(join(rootNoSkills, 'trust-layer', 'AGENTS.md'),
    readFileSync(join(rootNoSkills, 'trust-layer', 'AGENTS.md'), 'utf8') + '\n`ghost-skill`\n');
  const vUnknown = run([join(rootNoSkills, 'scripts', 'validate.mjs')], { cwd: rootNoSkills, home: fresh('tl-validate-home2-') });
  check('AC1 validate rejects unknown skill refs in trust-layer templates without skills/',
    vUnknown.status !== 0 && /unknown skill: `ghost-skill`/.test(`${vUnknown.stdout}${vUnknown.stderr}`),
    `exit=${vUnknown.status} out=${(vUnknown.stdout + vUnknown.stderr).slice(-500)}`);
}

// A repo that runs its own CLI (project-scoped init) must still pass eval.
{
  const rootSelf = fresh('tl-self-install-eval-');
  temps.push(rootSelf);
  mkdirSync(join(rootSelf, 'scripts'), { recursive: true });
  mkdirSync(join(rootSelf, 'trust-layer'), { recursive: true });
  for (const f of ['eval.mjs', 'eval-compat-checks.mjs', 'vacuous-success-guard.mjs', 'trust-layer-router-sync.mjs']) {
    copyFileSync(join(ROOT, 'scripts', f), join(rootSelf, 'scripts', f));
  }
  for (const f of ['AGENTS.md', 'WORKFLOW.md']) {
    copyFileSync(join(ROOT, 'trust-layer', f), join(rootSelf, 'trust-layer', f));
    copyFileSync(join(ROOT, 'trust-layer', f), join(rootSelf, f));
  }
  copyFileSync(join(ROOT, 'trust-layer', 'overlay-anchors.json'), join(rootSelf, 'trust-layer', 'overlay-anchors.json'));
  const agentsTemplate = readFileSync(join(rootSelf, 'trust-layer', 'AGENTS.md'), 'utf8');
  const workflowTemplate = readFileSync(join(rootSelf, 'trust-layer', 'WORKFLOW.md'), 'utf8');
  const managedBlock = [
    '<!-- trust-layer:start -->',
    '<!-- Managed by trust-layer CLI. Remove with: node scripts/trust-layer.mjs uninstall -->',
    workflowTemplate.trim(),
    '',
    agentsTemplate.trim(),
    '<!-- trust-layer:end -->',
  ].join('\n');
  writeFileSync(join(rootSelf, 'AGENTS.md'), `${agentsTemplate}\n${managedBlock}\n`);
  const eSelf = run([join(rootSelf, 'scripts', 'eval.mjs')], { cwd: rootSelf, home: fresh('tl-eval-home-self-') });
  check('AC1 eval accepts a self-installed managed router block',
    eSelf.status === 0 && /guardrail eval holds/i.test(eSelf.stdout),
    `exit=${eSelf.status} out=${(eSelf.stdout + eSelf.stderr).slice(-500)}`);
}

for (const t of temps) rmSync(t, { recursive: true, force: true });

console.log('');
if (failures) {
  console.log(`FAIL: ${failures} expectation(s) failed.`);
  process.exit(1);
}
console.log('OK: trust-layer install core behaves as specified (AC1-4).');
