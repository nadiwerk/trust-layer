#!/usr/bin/env node
/**
 * trust-layer CLI — installs the discipline trust layer without bundled skills.
 * Pure Node, zero dependencies.
 *
 * Commands:
 *   node scripts/trust-layer.mjs init [--project <dir>]
 *   node scripts/trust-layer.mjs uninstall [--project <dir>]
 *   node scripts/trust-layer.mjs check [--project <dir>]
 *   node scripts/trust-layer.mjs doctor [--project <dir>]
 */
import {
  accessSync, chmodSync, constants, existsSync, lstatSync, mkdirSync,
  readFileSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { preCommitScript, commitMsgScript } from './trust-layer-hooks.mjs';
import { TRUST_LAYER_VERSION, UPSTREAM_BASE } from './trust-layer-meta.mjs';
import { buildPayloadIntegrity, verifyPayloadIntegrity, runtimeScriptNames } from './trust-layer-integrity.mjs';
import { deriveCanonicalAnchorCatalog } from './overlay-registry.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(HERE, '..');
const PAYLOAD_REL = '.trust/trust-layer';
const RUNTIME_REL = `${PAYLOAD_REL}/runtime`;
const HOOKS_REL = `${PAYLOAD_REL}/hooks`;
const ROUTER_START = '<!-- trust-layer:start -->';
const ROUTER_END = '<!-- trust-layer:end -->';
const EXCLUDE_START = '# trust-layer:start';
const EXCLUDE_END = '# trust-layer:end';

const toPosix = (p) => p.split(sep).join('/');
const git = (project, args) =>
  spawnSync('git', args, { cwd: project, encoding: 'utf8' });
const gitConfig = (project, key) => {
  const r = git(project, ['config', '--get', key]);
  return r.status === 0 ? r.stdout.trim() : null;
};

const isSubpath = (parent, child) => {
  const rel = relative(parent, child);
  return rel === '' || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${sep}`));
};

function assertNoSymlinks(project, target, label) {
  const rel = relative(project, target);
  let cur = project;
  for (const part of rel.split(sep).filter(Boolean)) {
    cur = join(cur, part);
    let stat;
    try { stat = lstatSync(cur); }
    catch (e) { if (e.code === 'ENOENT') return; throw e; }
    if (stat.isSymbolicLink()) throw new Error(`${label} contains a symlink that escapes the project: ${relative(project, cur)}`);
  }
}

function resolveInside(project, rel, label) {
  if (typeof rel !== 'string' || !rel.trim()) throw new Error(`${label} path is missing`);
  const abs = resolve(project, rel);
  if (!isSubpath(project, abs)) throw new Error(`${label} escapes the project: ${rel}`);
  assertNoSymlinks(project, abs, label);
  return abs;
}

function safeHooksPath(project, value) {
  if (typeof value !== 'string' || !value.trim() || isAbsolute(value)) return null;
  const abs = resolve(project, value);
  if (!isSubpath(project, abs)) return null;
  try { assertNoSymlinks(project, abs, 'previous hooks path'); }
  catch { return null; }
  return value;
}

function parseArgs(argv) {
  const args = { command: '', project: process.cwd() };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--project') {
      if (!argv[i + 1]) throw new Error('--project requires a directory');
      args.project = resolve(argv[++i]);
    } else if (argv[i].startsWith('--project=')) {
      args.project = resolve(argv[i].slice('--project='.length));
    } else if (argv[i] === '--help' || argv[i] === '-h') {
      args.help = true;
    } else if (!args.command) {
      args.command = argv[i];
    } else {
      throw new Error(`unknown argument: ${argv[i]}`);
    }
  }
  return args;
}

function trustLayerTemplates() {
  // Source checkout and plugin keep templates under trust-layer/; installed
  // runtime flattens AGENTS.md and WORKFLOW.md into the runtime root.
  const dir = existsSync(join(REPO_ROOT, 'trust-layer')) ? join(REPO_ROOT, 'trust-layer') : REPO_ROOT;
  const templates = {};
  for (const name of ['AGENTS.md', 'WORKFLOW.md']) {
    const src = join(dir, name);
    if (!existsSync(src)) throw new Error(`missing trust-layer template: ${src}`);
    templates[name] = readFileSync(src, 'utf8');
  }
  return templates;
}

function routerBlock(templates) {
  const workflow = templates['WORKFLOW.md'].trim();
  const agents = templates['AGENTS.md'].trim();
  return [
    ROUTER_START,
    '<!-- Managed by trust-layer CLI. Remove with: node scripts/trust-layer.mjs uninstall -->',
    workflow,
    '',
    agents,
    ROUTER_END,
  ].join('\n');
}

function runtimeSources() {
  const sourceScripts = join(REPO_ROOT, 'scripts');
  return runtimeScriptNames(sourceScripts).map((name) => ({
    name,
    bytes: readFileSync(join(sourceScripts, name)),
  }));
}

function upsertRouterBlock(text, block) {
  const re = new RegExp(`${ROUTER_START.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]*?${ROUTER_END.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
  if (re.test(text)) return text.replace(re, block);
  if (!text) return block + '\n';
  const base = text.endsWith('\n') ? text : text + '\n';
  return base + '\n' + block + '\n';
}

function removeRouterBlock(text) {
  const re = new RegExp(`(?:\\r?\\n){0,2}${ROUTER_START.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]*?${ROUTER_END.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\r?\\n)?`, 'g');
  let out = text.replace(re, '');
  if (out && !out.endsWith('\n')) out += '\n';
  return out;
}

function version() {
  return TRUST_LAYER_VERSION;
}

function gitPath(project, rel) {
  const r = git(project, ['rev-parse', '--git-path', rel]);
  return r.status === 0 ? resolve(project, r.stdout.trim()) : join(project, '.git', rel);
}

function gitStatePath(project, rel, label) {
  const p = gitPath(project, rel);
  if (!isSubpath(project, p)) throw new Error(`${label} escapes the project: ${p}`);
  assertNoSymlinks(project, p, label);
  return p;
}

function excludeBlock() {
  return `${EXCLUDE_START}\n.trust/\n${EXCLUDE_END}`;
}
function upsertExclude(project) {
  const p = gitStatePath(project, 'info/exclude', 'git exclude');
  mkdirSync(dirname(p), { recursive: true });
  const text = existsSync(p) ? readFileSync(p, 'utf8') : '';
  const block = excludeBlock();
  const re = new RegExp(`${EXCLUDE_START.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]*?${EXCLUDE_END.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'g');
  const next = re.test(text)
    ? text.replace(re, block)
    : (text ? text.replace(/\s*$/, '\n') : '') + block + '\n';
  writeFileSync(p, next);
}
function removeExclude(project) {
  const p = gitStatePath(project, 'info/exclude', 'git exclude');
  if (!existsSync(p)) return;
  const text = readFileSync(p, 'utf8');
  const re = new RegExp(`(?:\\r?\\n)?${EXCLUDE_START.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]*?${EXCLUDE_END.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\r?\\n?`, 'g');
  const next = text.replace(re, '').replace(/\n{2,}$/, '\n');
  writeFileSync(p, next);
}

function copyRuntime(project, { templates, scripts }) {
  const runtimeDir = resolveInside(project, RUNTIME_REL, 'runtime directory');
  const scriptsDir = resolveInside(project, `${RUNTIME_REL}/scripts`, 'runtime scripts');
  mkdirSync(scriptsDir, { recursive: true });
  for (const { name, bytes } of scripts) writeFileSync(join(scriptsDir, name), bytes);
  for (const name of ['AGENTS.md', 'WORKFLOW.md']) writeFileSync(join(runtimeDir, name), templates[name]);
  const anchors = [...deriveCanonicalAnchorCatalog()].sort();
  writeFileSync(join(runtimeDir, 'overlay-anchors.json'), JSON.stringify({ schema: 1, anchors }, null, 2) + '\n');
  writeFileSync(join(runtimeDir, 'trust-layer-runtime.json'), JSON.stringify({
    schema: 1,
    kind: 'trust-layer-runtime',
    version: version(),
    upstreamBase: UPSTREAM_BASE,
    skills: 'user-owned',
  }, null, 2) + '\n');
  return runtimeDir;
}

function writeHooks(project) {
  const hooksDir = resolveInside(project, HOOKS_REL, 'hooks directory');
  mkdirSync(hooksDir, { recursive: true });
  const prePath = resolveInside(project, `${HOOKS_REL}/pre-commit`, 'pre-commit hook');
  const msgPath = resolveInside(project, `${HOOKS_REL}/commit-msg`, 'commit-msg hook');
  writeFileSync(prePath, preCommitScript());
  writeFileSync(msgPath, commitMsgScript());
  if (process.platform !== 'win32') {
    chmodSync(prePath, 0o755);
    chmodSync(msgPath, 0o755);
  }
  return hooksDir;
}

function readManifestFile(manifestPath) {
  if (!existsSync(manifestPath)) return null;
  try { return JSON.parse(readFileSync(manifestPath, 'utf8')); } catch { return null; }
}

function validateManifest(project, manifest) {
  if (!manifest || typeof manifest !== 'object' || manifest.schema !== 1 || manifest.kind !== 'trust-layer') {
    throw new Error('invalid trust-layer manifest — expected schema 1 and kind trust-layer');
  }
  if (manifest.routerFile !== undefined && manifest.routerFile !== 'AGENTS.md') {
    throw new Error(`manifest routerFile must stay AGENTS.md: ${String(manifest.routerFile)}`);
  }
  if (manifest.runtimeDir !== undefined && manifest.runtimeDir !== RUNTIME_REL) {
    throw new Error(`manifest runtimeDir must stay inside the fork payload: ${String(manifest.runtimeDir)}`);
  }
  if (manifest.hooksDir !== undefined && manifest.hooksDir !== HOOKS_REL) {
    throw new Error(`manifest hooksDir must stay inside the fork payload: ${String(manifest.hooksDir)}`);
  }
  const payloadRoot = resolveInside(project, PAYLOAD_REL, 'payload');
  const runtimeDir = resolveInside(project, RUNTIME_REL, 'runtimeDir');
  const hooksDir = resolveInside(project, HOOKS_REL, 'hooksDir');
  const routerFile = resolveInside(project, 'AGENTS.md', 'routerFile');
  const previousHooksPath = safeHooksPath(project, manifest.previousHooksPath);
  return { payloadRoot, runtimeDir, hooksDir, routerFile, previousHooksPath };
}

function init(project) {
  if (!existsSync(project) || !statSync(project).isDirectory()) throw new Error(`project directory not found: ${project}`);
  const gitProbe = git(project, ['rev-parse', '--git-dir']);
  if (gitProbe.status !== 0) throw new Error(`project is not a git repository: ${project} — run git init first`);
  gitStatePath(project, 'info/exclude', 'git exclude');

  const payloadDir = resolveInside(project, PAYLOAD_REL, 'payload');
  const agentsPath = resolveInside(project, 'AGENTS.md', 'routerFile');
  resolveInside(project, RUNTIME_REL, 'runtime directory');
  resolveInside(project, HOOKS_REL, 'hooks directory');
  const previousManifest = readManifestFile(join(payloadDir, 'manifest.json'));
  const currentHooksPath = safeHooksPath(project, gitConfig(project, 'core.hooksPath'));
  let previousHooksPath = safeHooksPath(project, previousManifest?.previousHooksPath);
  if (!previousManifest || currentHooksPath !== previousManifest.hooksDir) previousHooksPath = currentHooksPath;
  if (previousHooksPath === HOOKS_REL) previousHooksPath = safeHooksPath(project, previousManifest?.previousHooksPath);

  const agentsExisted = existsSync(agentsPath);
  const existingAgents = agentsExisted ? readFileSync(agentsPath, 'utf8') : '';
  const routerCreated = previousManifest ? Boolean(previousManifest.routerCreated) : !agentsExisted;
  const templates = trustLayerTemplates();
  const router = routerBlock(templates);
  const sources = runtimeSources();

  rmSync(payloadDir, { recursive: true, force: true });
  mkdirSync(payloadDir, { recursive: true });
  const runtimeDir = copyRuntime(project, { templates, scripts: sources });
  const hooksDir = writeHooks(project);

  const nextAgents = upsertRouterBlock(existingAgents, router);
  writeFileSync(agentsPath, nextAgents);

  const hooksRel = toPosix(relative(project, hooksDir));
  const setHooks = git(project, ['config', 'core.hooksPath', hooksRel]);
  if (setHooks.status !== 0) throw new Error(`git config core.hooksPath failed: ${setHooks.stderr.trim()}`);
  upsertExclude(project);

  const manifest = {
    schema: 1,
    kind: 'trust-layer',
    version: version(),
    upstreamBase: UPSTREAM_BASE,
    projectRoot: project,
    runtimeDir: toPosix(relative(project, runtimeDir)),
    hooksDir: hooksRel,
    previousHooksPath,
    routerFile: 'AGENTS.md',
    routerCreated,
    ownedPaths: [PAYLOAD_REL],
    integrity: buildPayloadIntegrity(payloadDir),
  };
  writeFileSync(join(payloadDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(`trust-layer installed in ${project}`);
  console.log(`  runtime: ${manifest.runtimeDir}`);
  console.log(`  hooks:   ${manifest.hooksDir} (core.hooksPath)`);
  console.log(`  router:  AGENTS.md managed block (no skills bundled)`);
  return 0;
}

function uninstall(project) {
  const payloadDir = resolveInside(project, PAYLOAD_REL, 'payload');
  const manifestPath = join(payloadDir, 'manifest.json');
  if (!existsSync(manifestPath) && !existsSync(payloadDir)) {
    console.log(`trust-layer is not installed in ${project}`);
    return 0;
  }
  assertNoSymlinks(project, manifestPath, 'manifest');
  const manifest = readManifestFile(manifestPath);
  if (!manifest) throw new Error('trust-layer manifest missing or unreadable — refusing to remove an untrusted payload');
  const paths = validateManifest(project, manifest);
  gitStatePath(project, 'info/exclude', 'git exclude');

  if (existsSync(paths.routerFile)) {
    const text = readFileSync(paths.routerFile, 'utf8');
    const next = removeRouterBlock(text);
    if (manifest.routerCreated && next.trim() === '') rmSync(paths.routerFile, { force: true });
    else writeFileSync(paths.routerFile, next);
  }

  const current = gitConfig(project, 'core.hooksPath');
  const ours = manifest.hooksDir ?? HOOKS_REL;
  const currentMatchesOurs = current === ours || (current && resolve(project, current) === paths.hooksDir);
  if (currentMatchesOurs) {
    if (paths.previousHooksPath) git(project, ['config', 'core.hooksPath', paths.previousHooksPath]);
    else git(project, ['config', '--unset', 'core.hooksPath']);
  }
  removeExclude(project);
  rmSync(paths.payloadRoot, { recursive: true, force: true });
  console.log(`trust-layer uninstalled from ${project}`);
  return 0;
}

function check(project) {
  const payloadDir = resolveInside(project, PAYLOAD_REL, 'payload');
  const manifestPath = join(payloadDir, 'manifest.json');
  assertNoSymlinks(project, manifestPath, 'manifest');
  const manifest = readManifestFile(manifestPath);
  if (!manifest) {
    console.error('trust-layer check: manifest missing or invalid');
    return 1;
  }
  let paths;
  try { paths = validateManifest(project, manifest); }
  catch (e) { console.error(`trust-layer check: ${e.message}`); return 1; }
  const required = [
    join(paths.runtimeDir, 'scripts', 'gate-hook.mjs'),
    join(paths.runtimeDir, 'scripts', 'gate-prompt.mjs'),
    join(paths.runtimeDir, 'scripts', 'gate-veto.mjs'),
    join(paths.runtimeDir, 'scripts', 'mandatory-gate.mjs'),
    join(paths.runtimeDir, 'scripts', 'trust-layer.mjs'),
    join(paths.runtimeDir, 'scripts', 'trust-layer-commit-gate.mjs'),
    join(paths.runtimeDir, 'AGENTS.md'),
    join(paths.runtimeDir, 'WORKFLOW.md'),
    join(paths.hooksDir, 'pre-commit'),
    join(paths.hooksDir, 'commit-msg'),
  ];
  const missing = required.filter((p) => !existsSync(p));
  const prePath = join(paths.hooksDir, 'pre-commit');
  const msgPath = join(paths.hooksDir, 'commit-msg');
  if (existsSync(prePath) && readFileSync(prePath, 'utf8') !== preCommitScript()) missing.push('pre-commit hook content');
  if (existsSync(msgPath) && readFileSync(msgPath, 'utf8') !== commitMsgScript()) missing.push('commit-msg hook content');
  if (process.platform !== 'win32') {
    for (const [label, file] of [['pre-commit', prePath], ['commit-msg', msgPath]]) {
      if (!existsSync(file)) continue;
      try { accessSync(file, constants.X_OK); }
      catch { missing.push(`${label} hook is not executable`); }
    }
  }
  const hooksPath = gitConfig(project, 'core.hooksPath');
  const expectedHooksPath = manifest.hooksDir ?? HOOKS_REL;
  if (!hooksPath || resolve(project, hooksPath) !== paths.hooksDir) {
    missing.push(`core.hooksPath=${hooksPath || 'unset'} (expected ${expectedHooksPath})`);
  }
  const agents = existsSync(paths.routerFile) ? readFileSync(paths.routerFile, 'utf8') : '';
  if (!agents.includes(ROUTER_START) || !agents.includes(ROUTER_END)) missing.push(`${manifest.routerFile ?? 'AGENTS.md'} managed block`);
  missing.push(...verifyPayloadIntegrity(payloadDir, manifest.integrity));
  if (missing.length) {
    console.error(`trust-layer check failed — missing: ${missing.join(', ')}`);
    return 1;
  }
  console.log('trust-layer check: OK');
  return 0;
}

function doctor(project) {
  const doctorPath = join(REPO_ROOT, 'scripts', 'doctor.mjs');
  if (!existsSync(doctorPath)) throw new Error(`doctor script not found: ${doctorPath}`);
  const r = spawnSync(process.execPath, [doctorPath], { cwd: project, stdio: 'inherit', env: process.env });
  return typeof r.status === 'number' ? r.status : 1;
}

function main() {
  let args;
  try { args = parseArgs(process.argv.slice(2)); }
  catch (e) { console.error(`trust-layer: ${e.message}`); return 2; }
  if (args.help || !args.command) {
    console.log('usage: node scripts/trust-layer.mjs <init|uninstall|check|doctor> [--project <dir>]');
    return args.help ? 0 : 2;
  }
  try {
    if (args.command === 'init') return init(args.project);
    if (args.command === 'uninstall') return uninstall(args.project);
    if (args.command === 'check') return check(args.project);
    if (args.command === 'doctor') return doctor(args.project);
    console.error(`trust-layer: unknown command: ${args.command}`);
    return 2;
  } catch (e) {
    console.error(`trust-layer: ${e.message}`);
    return 1;
  }
}

process.exit(main());
