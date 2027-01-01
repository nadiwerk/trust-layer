#!/usr/bin/env node
/**
 * Guard for the trust-layer-only plugin payload.
 *
 * The plugin ships hooks, the trust-layer CLI/runtime, and trust-layer
 * templates. It must not ship skill payloads or setup-trust-layer onboarding payloads.
 */
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TRUST_LAYER_VERSION } from './trust-layer-meta.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PLUGIN = join(ROOT, 'plugin');

let failures = 0;
const check = (label, cond, detail = '') => {
  if (cond) console.log(`ok - ${label}`);
  else { failures++; console.log(`FAIL - ${label}${detail ? ` :: ${detail}` : ''}`); }
};

const filesUnder = (dir, base = dir) => {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) out.push(...filesUnder(p, base));
    else out.push(relative(base, p).split('\\').join('/'));
  }
  return out;
};

// ---- A. The marketplace manifest points at the plugin root ----
{
  const mktPath = join(ROOT, '.claude-plugin', 'marketplace.json');
  check('A1 .claude-plugin/marketplace.json exists', existsSync(mktPath));
  let mkt = null;
  try { mkt = JSON.parse(readFileSync(mktPath, 'utf8')); } catch { /* reported below */ }
  check('A2 it parses as JSON', mkt !== null);
  const entry = mkt?.plugins?.find((p) => p.name === 'trust-layer');
  check('A3 it declares the trust-layer plugin', Boolean(entry), JSON.stringify(mkt?.plugins?.map((p) => p.name)));
  check('A4 its source is ./plugin', entry?.source === './plugin', String(entry?.source));
}

// ---- B. The plugin root carries the trust-layer surface ----
{
  for (const [rel, why] of [
    ['.claude-plugin/plugin.json', 'the Claude install identifier'],
    ['.codex-plugin/plugin.json', 'the Codex native manifest'],
    ['plugin.json', 'the portable manifest'],
    ['copilot/plugin.json', 'the Copilot manifest'],
    ['hooks/hooks.json', 'the Claude hook wiring'],
    ['hooks/codex.hooks.json', 'the Codex hook wiring'],
    ['hooks/droid.hooks.json', 'the Droid hook wiring'],
    ['AGENTS.md', 'the trust-layer router'],
    ['WORKFLOW.md', 'the Iron Laws floor'],
    ['trust-layer/AGENTS.md', 'the trust-layer template'],
    ['trust-layer/WORKFLOW.md', 'the trust-layer workflow template'],
    ['scripts/gate-hook.mjs', 'the hook entry point'],
    ['scripts/trust-layer.mjs', 'the trust-layer CLI'],
    ['scripts/trust-layer-commit-gate.mjs', 'the commit gate'],
    ['scripts/trust-layer-meta.mjs', 'the trust-layer metadata'],
    ['scripts/trust-layer-integrity.mjs', 'the payload integrity helper'],
  ]) {
    check(`B1 plugin/${rel} present (${why})`, existsSync(join(PLUGIN, rel)));
  }
}

// ---- C. No skill payload or setup-trust-layer payload ships in the plugin ----
{
  const forbiddenDirs = [
    'skills', '.claude/skills', '.agents/skills', '.opencode/skills',
    'copilot/.agents/skills', '.claude/commands', '.agents/commands',
    '.opencode/command', 'copilot/.agents/commands',
  ];
  for (const rel of forbiddenDirs) {
    check(`C1 plugin/${rel} is absent`, !existsSync(join(PLUGIN, rel)));
  }
  const files = filesUnder(PLUGIN);
  const skillFiles = files.filter((rel) =>
    rel.endsWith('/SKILL.md') || rel === 'SKILL.md'
    || /(^|\/)skills\//.test(rel)
    || /(^|\/)setup-trust-layer(\/|\.md$)/.test(rel)
    || /skills-lock\.json$/.test(rel));
  check('C2 plugin carries zero skill files, lockfile, or setup-trust-layer payload files',
    skillFiles.length === 0, skillFiles.slice(0, 8).join(', '));
}

// ---- D. The plugin router matches the inline trust-layer templates ----
{
  for (const rel of ['AGENTS.md', 'WORKFLOW.md', 'copilot/AGENTS.md', 'copilot/WORKFLOW.md']) {
    const canonical = join(ROOT, 'trust-layer', rel.endsWith('WORKFLOW.md') ? 'WORKFLOW.md' : 'AGENTS.md');
    const mirror = join(PLUGIN, rel);
    check(`D1 plugin/${rel} matches trust-layer/${canonical.endsWith('WORKFLOW.md') ? 'WORKFLOW.md' : 'AGENTS.md'}`,
      existsSync(mirror) && readFileSync(canonical).equals(readFileSync(mirror)));
  }
}

// ---- E. Hook manifests stay portable and route through the single gate ----
{
  const hooksText = readFileSync(join(PLUGIN, 'hooks', 'hooks.json'), 'utf8');
  check('E1 hooks.json uses ${CLAUDE_PLUGIN_ROOT}, not a hardcoded path',
    hooksText.includes('${CLAUDE_PLUGIN_ROOT}'));
  check('E2 hook manifests carry no absolute drive or home path',
    !/[A-Za-z]:[\\/]|\/Users\/|\/home\//.test(hooksText));
  const codexText = readFileSync(join(PLUGIN, 'hooks', 'codex.hooks.json'), 'utf8');
  check('E3 codex.hooks.json uses ${PLUGIN_ROOT}',
    codexText.includes('${PLUGIN_ROOT}') && !codexText.includes('${CLAUDE_PLUGIN_ROOT}'));
  const droid = JSON.parse(readFileSync(join(PLUGIN, 'hooks', 'droid.hooks.json'), 'utf8'));
  const pre = Array.isArray(droid.PreToolUse) ? droid.PreToolUse : [];
  const agentGroups = pre.filter((g) => {
    const m = g?.matcher;
    if (m === undefined || m === null || m === '' || m === '*') return true;
    try { return new RegExp(`^(?:${m})$`).test('Agent'); } catch { return false; }
  });
  const commands = agentGroups.flatMap((g) => (g.hooks ?? []).map((h) => String(h?.command ?? '')));
  check('E4 droid.hooks.json routes Agent through gate-hook only',
    agentGroups.length === 1 && commands.length === 1
    && commands[0].includes('gate-hook.mjs') && !JSON.stringify(pre).includes('orchestrator-brief'),
    JSON.stringify(commands));
}

// ---- F. Every shipped manifest agrees on the released version ----
{
  const changelog = readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8');
  const released = (changelog.match(/^## \[(\d+\.\d+\.\d+)\]/m) || [])[1] || '';
  const MANIFESTS = [
    '.claude-plugin/marketplace.json', '.github/plugin/marketplace.json',
    'plugin/.claude-plugin/plugin.json', 'plugin/.codex-plugin/plugin.json',
    'plugin/plugin.json', 'plugin/copilot/plugin.json',
  ];
  const wrong = [];
  for (const rel of MANIFESTS) {
    const p = join(ROOT, rel);
    if (!existsSync(p)) { wrong.push(`${rel}: MISSING`); continue; }
    let doc;
    try { doc = JSON.parse(readFileSync(p, 'utf8')); }
    catch { wrong.push(`${rel}: unparseable`); continue; }
    const versions = new Set();
    if (typeof doc.version === 'string') versions.add(doc.version);
    for (const e of Array.isArray(doc.plugins) ? doc.plugins : []) {
      if (e?.name === 'trust-layer' && typeof e.version === 'string') versions.add(e.version);
    }
    if (versions.size === 0) wrong.push(`${rel}: no version`);
    for (const v of versions) if (v !== released) wrong.push(`${rel}: ${v}`);
  }
  check(`F1 every shipped manifest declares the released version (${released})`, wrong.length === 0, wrong.join('; '));

  const wrongFork = [];
  for (const rel of MANIFESTS) {
    const p = join(ROOT, rel);
    if (!existsSync(p)) { wrongFork.push(`${rel}: MISSING`); continue; }
    let doc;
    try { doc = JSON.parse(readFileSync(p, 'utf8')); }
    catch { wrongFork.push(`${rel}: unparseable`); continue; }
    const versions = new Set();
    if (typeof doc.version === 'string') versions.add(doc.version);
    for (const e of Array.isArray(doc.plugins) ? doc.plugins : []) {
      if (e?.name === 'trust-layer' && typeof e.version === 'string') versions.add(e.version);
    }
    if (versions.size === 0) wrongFork.push(`${rel}: no version`);
    for (const v of versions) if (v !== TRUST_LAYER_VERSION) wrongFork.push(`${rel}: ${v}`);
  }
  check(`F2 every shipped manifest declares the fork version (${TRUST_LAYER_VERSION})`, wrongFork.length === 0, wrongFork.join('; '));
}

// ---- G. The payload script import closure is complete ----
{
  const shipped = readdirSync(join(PLUGIN, 'scripts')).filter((f) => f.endsWith('.mjs')).sort();
  check('G1 the payload ships at least one script to close over', shipped.length > 0, shipped.join(','));
  const localImport = (src) => [
    ...[...src.matchAll(/from\s+'\.\/([\w.-]+\.mjs)'/g)].map((m) => m[1]),
    ...[...src.matchAll(/import\(\s*['"]\.\/([\w.-]+\.mjs)['"]\s*\)/g)].map((m) => m[1]),
  ];
  for (const f of shipped) {
    const missing = localImport(readFileSync(join(PLUGIN, 'scripts', f), 'utf8'))
      .filter((d) => !existsSync(join(PLUGIN, 'scripts', d)));
    check(`G2 plugin/scripts/${f} import closure complete`, missing.length === 0, `missing: ${missing.join(', ')}`);
  }
}

console.log(failures ? `\nFAIL: ${failures} expectation(s) broken.` : '\nAll trust-layer plugin expectations hold.');
process.exit(failures ? 1 : 0);
