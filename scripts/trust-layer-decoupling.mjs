#!/usr/bin/env node
/**
 * Ticket 4 decoupling scan for active product surfaces.
 *
 * The fork ships a trust layer with zero bundled skills. Historical specs and
 * archived upstream documents may retain old wording; live README, docs, site,
 * workflow templates, manifests, and eval guides must not claim a skill bundle,
 * stale skill counts, setup-tna onboarding, or deleted skill-only tooling.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['.git', '.trust', 'node_modules', '.cache', 'archive', 'specs']);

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
  ['local or private path', /\/home\/ubuntu|[A-Za-z]:[\\/]Users[\\/](?!example\b)|\.trust\/v114|\.scratch|sample-app/i],
];

const walk = (dir, out = []) => {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    let st;
    try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
};

/** Active product documentation surfaces (history is only in docs/archive + docs/specs). */
export function activeSurfaceFiles(root = ROOT) {
  const out = new Set();
  for (const rel of ['README.md', 'CONTRIBUTING.md', 'SECURITY.md', 'CHANGELOG.md', 'NOTICE.md', 'CODE_OF_CONDUCT.md', 'site/index.html', 'site/DESIGN.md']) {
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
    '.github/workflows/deploy-pages.yml',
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
        if (re.test(line)) violations.push({ file: rel, line: index + 1, label, text: raw.trim().slice(0, 180) });
      }
      if (/\bSKILL\.md\b/.test(line)) {
        violations.push({ file: rel, line: index + 1, label: 'SKILL.md outside overlay contract', text: raw.trim().slice(0, 180) });
      }
    });
  }
  return { files: files.map((p) => relative(root, p).split('\\').join('/')), violations };
}

const isMain = process.argv[1] && join(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const { files, violations } = scanDecoupling(ROOT);
  if (violations.length) {
    console.error(`FAIL: ${violations.length} active-surface decoupling violation(s) across ${files.length} files`);
    for (const v of violations) console.error(`  ${v.file}:${v.line} [${v.label}] ${v.text}`);
    process.exit(1);
  }
  console.log(`OK: active product surfaces decoupled — ${files.length} files scanned, 0 skill-bundle/stale-claim hits.`);
}
