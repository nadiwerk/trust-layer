#!/usr/bin/env node
/**
 * Decoupling scan for active product surfaces and private-work leakage.
 * The fork ships zero bundled skills. Historical archive/spec docs and restored
 * upstream eval records may retain old skill wording; other active README,
 * docs, templates, manifests, and eval surfaces must not claim skill bundles,
 * stale counts, setup-tna onboarding, or deleted skill-only tooling.
 * Private/local paths and private adopter or hook identifiers are rejected in every tracked file.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['.git', '.trust', 'node_modules', '.cache', 'archive', 'specs']);
const TRACKED_SKIP = new Set(['.git', '.trust', 'node_modules', '.cache']);

const PRIVATE_FORBIDDEN = [
  ['local or private path', new RegExp([
    '/home/' + '(?!user\\b|u\\b|victim\\b|alice\\b|example\\b|<user>)[A-Za-z0-9][A-Za-z0-9._-]*',
    '[A-Za-z]:[\\\\/]+Users[\\\\/]+(?!<user>|user\\b|example\\b|…|\\.\\.\\.)[^\\\\/\\s"\'`]+',
    '\\.scratch' + '-live',
    '\\.trust\\/' + 'v114',
  ].join('|'), 'i')],
  ['private adopter or hook identifier', new RegExp([
    'ads' + '[-_]?' + 'tracker',
    '\\b' + 'j' + 'ev' + '\\b',
    '\\b' + 'j' + 'ev' + '[-_]',
    'semut' + 'code',
  ].join('|'), 'i')],
];

const ACTIVE_LOCAL_RE = new RegExp([
  '/home/' + 'ubuntu',
  '[A-Za-z]:[\\\\/]Users[\\\\/](?!example\\b)',
  '\\.trust\\/' + 'v114',
  '\\.scratch' + '-live',
  'semut' + 'code',
].join('|'), 'i');

export const RETAINED_EVAL_DOCS = new Set('evals/cross-workflow.md evals/live-results.md evals/scenarios.md evals/self-trigger-battery.md evals/self-trigger-log.md docs/evals/agentic-v1.md docs/evals/calibration.md docs/evals/coverage.md docs/evals/evidence-claims.md docs/evals/human-panel.md docs/evals/skill-arm.md'.split(' '));
const FORBIDDEN = [
  ['setup-tna onboarding', /\bsetup-tna\b/i],
  ['skill lockfile', /skills-lock\.json/i],
  ['npx skills install', /npx skills add/i],
  ['stale skill count', /\b(?:10|11|12|14)[\s-]+skills?\b|OK:\s*(?:3 categories|10 skills)|10-skill/i],
  ['deleted skill docs', /docs\/skills\b/i],
  ['deleted skill payload path', /(^|[^.\w-])skills\/(?:meta|engineering|discipline|\*)/i],
  ['skill bundle claim', /skill bundle|bundled skill catalog|optional upstream skill/i],
  ['deleted skill-only tooling', /scripts\/(?:skill-arm|eval-adapter|eval-canary|slice-it|stack-select|review-pins|skill-desc-audit)\.mjs|\bevals\/skills\//i],
  ['stale workflow claim', /built-in workflow|ships a default chain|Three of the four are enforced by/i],
  ['local or private path', ACTIVE_LOCAL_RE],
];

const walk = (dir, out = [], skip = SKIP) => {
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const p = join(dir, name);
    let st;
    try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walk(p, out, skip);
    else out.push(p);
  }
  return out;
};

/** Active product documentation surfaces (history is only in docs/archive + docs/specs). */
export function activeSurfaceFiles(root = ROOT) {
  const out = new Set();
  for (const rel of ['README.md', 'CONTRIBUTING.md', 'SECURITY.md', 'CHANGELOG.md', 'NOTICE.md', 'CODE_OF_CONDUCT.md']) {
    const p = join(root, rel);
    if (existsSync(p)) out.add(p);
  }
  for (const rel of ['docs', 'evals', '.github/ISSUE_TEMPLATE']) {
    const dir = join(root, rel);
    if (existsSync(dir)) for (const p of walk(dir)) if (/\.(?:md|html|yml|yaml)$/i.test(p)) out.add(p);
  }
  for (const rel of [
    '.github/PULL_REQUEST_TEMPLATE.md',
    '.github/workflows/ci.yml',
    '.github/workflows/release.yml',
    '.claude-plugin/marketplace.json',
    '.github/plugin/marketplace.json',
    'plugin/plugin.json',
    'plugin/.claude-plugin/plugin.json',
    'plugin/.codex-plugin/plugin.json',
    'plugin/copilot/plugin.json',
  ]) {
    const p = join(root, rel);
    if (existsSync(p)) out.add(p);
  }
  return [...out].sort();
}

export function scanDecoupling(root = ROOT) {
  const violations = [];
  const files = activeSurfaceFiles(root);
  for (const file of files) {
    const rel = relative(root, file).split('\\').join('/');
    const lines = readFileSync(file, 'utf8').split(/\r?\n/);
    lines.forEach((raw, index) => {
      // The overlay path is the one sanctioned SKILL.md reference in active docs.
      const line = raw.replace(/\.trust\/skills-overlay\/[^`\s)]*SKILL\.md/g, '');
      for (const [label, re] of FORBIDDEN) {
        if (!(RETAINED_EVAL_DOCS.has(rel) && label !== 'local or private path') && re.test(line)) violations.push({ file: rel, line: index + 1, label, text: raw.trim().slice(0, 180) });
      }
      if (!RETAINED_EVAL_DOCS.has(rel) && /\bSKILL\.md\b/.test(line)) {
        violations.push({ file: rel, line: index + 1, label: 'SKILL.md outside overlay contract', text: raw.trim().slice(0, 180) });
      }
    });
  }
  return { files: files.map((p) => relative(root, p).split('\\').join('/')), violations };
}

export function trackedFiles(root = ROOT) {
  try {
    const raw = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return raw.split('\0').filter(Boolean).map((rel) => join(root, rel)).filter(existsSync).sort();
  } catch {
    return walk(root, [], TRACKED_SKIP).sort();
  }
}

/** Private/local work must not exist in any tracked file, including archive and source comments. */
export function scanPrivateWork(root = ROOT) {
  const files = trackedFiles(root);
  const violations = [];
  for (const file of files) {
    const rel = relative(root, file).split('\\').join('/');
    const buf = readFileSync(file);
    if (buf.includes(0)) continue;
    const lines = buf.toString('utf8').split(/\r?\n/);
    lines.forEach((raw, index) => {
      for (const [label, re] of PRIVATE_FORBIDDEN) {
        if (re.test(raw)) violations.push({ file: rel, line: index + 1, label, text: raw.trim().slice(0, 180) });
      }
    });
  }
  return { files: files.map((p) => relative(root, p).split('\\').join('/')), violations };
}

const isMain = process.argv[1] && join(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const active = scanDecoupling(ROOT);
  const tracked = scanPrivateWork(ROOT);
  const violations = [...active.violations, ...tracked.violations];
  if (violations.length) {
    console.error(`FAIL: ${violations.length} decoupling/private-work violation(s) across ${active.files.length} active + ${tracked.files.length} tracked files`);
    for (const v of violations) console.error(`  ${v.file}:${v.line} [${v.label}] ${v.text}`);
    process.exit(1);
  }
  console.log(`OK: active product surfaces decoupled — ${active.files.length} files scanned, 0 skill-bundle/stale-claim hits.`);
  console.log(`OK: tracked private-work scan — ${tracked.files.length} files scanned, 0 private/local hits.`);
}
