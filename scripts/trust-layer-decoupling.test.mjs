#!/usr/bin/env node
/**
 * Decoupling contract for active product surfaces and private-work leakage.
 *
 * Active docs/manifests/evals may not claim a bundled skill catalog,
 * stale skill counts, setup-tna onboarding, deleted skill-only tooling, or
 * private/local paths. Historical skill wording may stay under docs/archive
 * or docs/specs; private/local references are forbidden in every tracked file.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanDecoupling, scanPrivateWork, RETAINED_EVAL_DOCS } from './trust-layer-decoupling.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let failures = 0;
const check = (label, cond, detail = '') => {
  if (cond) console.log(`ok - ${label}`);
  else { failures++; console.log(`FAIL - ${label}${detail ? ` :: ${detail}` : ''}`); }
};

const result = scanDecoupling(ROOT);
check('D1 the active surface discovery is not vacuous', result.files.length >= 20, `files=${result.files.length}`);
check('D2 active product surfaces carry zero stale skill-bundle decoupling hits',
  result.violations.length === 0,
  result.violations.slice(0, 12).map((v) => `${v.file}:${v.line} [${v.label}]`).join(' | '));
const restoredEvalDocs = [
  'evals/cross-workflow.md',
  'evals/live-results.md',
  'evals/scenarios.md',
  'evals/self-trigger-battery.md',
  'evals/self-trigger-log.md',
  'docs/evals/agentic-v1.md',
  'docs/evals/calibration.md',
  'docs/evals/coverage.md',
  'docs/evals/evidence-claims.md',
  'docs/evals/human-panel.md',
  'docs/evals/skill-arm.md',
];
const missingEvalDocs = restoredEvalDocs.filter((rel) => !existsSync(join(ROOT, rel)));
check('D15 upstream eval guides and evidence records are restored at their active paths',
  missingEvalDocs.length === 0, missingEvalDocs.join(', '));
check('D16 restored eval docs are no longer stranded under the archive',
  !existsSync(join(ROOT, 'docs', 'archive', 'evals')),
  'docs/archive/evals still exists');
check('D3 setup-tna slash command payload is removed', !existsSync(join(ROOT, '.opencode', 'command', 'setup-tna.md')));
const opencodePlugin = join(ROOT, '.opencode', 'plugins', 'trust-layer-gate', 'index.js');
check('D4 opencode gate no longer carries a skill restore snapshot path',
  existsSync(opencodePlugin) && !/ship-log\.SKILL\.md|\.claude\/skills\//.test(readFileSync(opencodePlugin, 'utf8')));

// Counter-direction + fail-first: the scanner must reject a stale claim and pass clean prose.
{
  const dir = mkdtempSync(join(tmpdir(), 'trust-layer-decoupling-'));
  writeFileSync(join(dir, 'README.md'), '# trust layer\nNo bundled skills.\nOverlay: .trust/skills-overlay/demo/SKILL.md\n');
  const clean = scanDecoupling(dir);
  check('D5 clean fixture passes with the overlay exception', clean.violations.length === 0, JSON.stringify(clean.violations));
  writeFileSync(join(dir, 'README.md'), '# old\nRun /setup-tna for the 10-skill bundle.\n');
  const stale = scanDecoupling(dir);
  check('D6 stale claim is rejected by label', stale.violations.some((v) => v.label === 'setup-tna onboarding')
    && stale.violations.some((v) => v.label === 'stale skill count'), JSON.stringify(stale.violations));
  rmSync(dir, { recursive: true, force: true });
}
{
  const dir = mkdtempSync(join(tmpdir(), 'trust-layer-decoupling-eval-'));
  mkdirSync(join(dir, 'evals', 'agentic'), { recursive: true });
  writeFileSync(join(dir, 'evals', 'agentic', 'README.md'), '# old\nRun /setup-tna for the 10-skill bundle.\n');
  const staleReadme = scanDecoupling(dir);
  check('D17 active eval README still rejects stale skill-bundle claims',
    staleReadme.violations.some((v) => v.label === 'setup-tna onboarding'),
    JSON.stringify(staleReadme.violations));
  writeFileSync(join(dir, 'evals', 'scenarios.md'), 'Local path ' + ['/home/', 'ubuntu', '/private'].join('') + '\n');
  const privateEval = scanDecoupling(dir);
  check('D18 retained eval records still reject private paths',
    privateEval.violations.some((v) => v.file === 'evals/scenarios.md' && v.label === 'local or private path'),
    JSON.stringify(privateEval.violations));
  rmSync(dir, { recursive: true, force: true });
}
{
  const dir = mkdtempSync(join(tmpdir(), 'trust-layer-decoupling-site-'));
  mkdirSync(join(dir, 'site'), { recursive: true });
  writeFileSync(join(dir, 'site', 'index.html'), '<p>Run /setup-tna for the 10-skill bundle.</p>\n');
  const ignored = scanDecoupling(dir);
  check('D13 site/ is not an active product surface',
    ignored.files.length === 0 && ignored.violations.length === 0, JSON.stringify(ignored));
  rmSync(dir, { recursive: true, force: true });
}

// Private/local work is forbidden across every tracked file, including archive,
// comments, generated mirrors, and tests — not only active product docs.
{
  const tracked = scanPrivateWork(ROOT);
  check('D7 private-work scan is non-vacuous and covers archive and source files',
    tracked.files.length >= 100
      && tracked.files.includes('.gitattributes')
      && tracked.files.includes('scripts/gate-hook.mjs')
      && tracked.files.some((f) => f.startsWith('docs/archive/')),
    `files=${tracked.files.length}`);
  check('D8 tracked files carry zero private/local references',
    tracked.violations.length === 0,
    tracked.violations.slice(0, 12).map((v) => `${v.file}:${v.line} [${v.label}]`).join(' | '));
}
{
  const tracked = scanPrivateWork(ROOT).files;
  // Restored upstream eval records intentionally retain pre-fork TNA tokens;
  // private/local paths are still rejected on them by D8.
  const active = tracked.filter((f) => !f.startsWith('docs/archive/')
    && !f.startsWith('docs/specs/')
    && !RETAINED_EVAL_DOCS.has(f));
  const legacyPaths = active.filter((f) => /(?:^|\/)tna[-._]|\.tna(?:\/|$)/i.test(f));
  check('D11 active tracked paths carry no legacy tna file or directory names',
    legacyPaths.length === 0,
    legacyPaths.slice(0, 20).join(', '));
  const allowLegacyToken = new Set([
    'scripts/trust-layer-decoupling.mjs',
    'scripts/trust-layer-decoupling.test.mjs',
  ]);
  const legacyToken = /(?<![A-Za-z])tna(?![a-z])/i;
  const legacyHits = [];
  for (const rel of active) {
    if (allowLegacyToken.has(rel) || /\.(?:png|jpe?g|gif|webp|ico)$/i.test(rel)) continue;
    const text = readFileSync(join(ROOT, rel), 'utf8');
    text.split('\n').forEach((line, index) => {
      if (legacyToken.test(line)) legacyHits.push(`${rel}:${index + 1}`);
    });
  }
  check('D12 active tracked files carry no legacy tna identifiers or state paths',
    legacyHits.length === 0,
    legacyHits.slice(0, 20).join(', '));
}
check('D14 removed site and Pages deployment artifacts are absent',
  !existsSync(join(ROOT, 'site'))
    && !existsSync(join(ROOT, '.github', 'workflows', 'deploy-pages.yml'))
    && !existsSync(join(ROOT, 'scripts', 'site.test.mjs'))
    && result.files.every((f) => !f.startsWith('site/') && f !== '.github/workflows/deploy-pages.yml'),
  JSON.stringify(result.files.filter((f) => f.startsWith('site/') || f === '.github/workflows/deploy-pages.yml')));
{
  const dir = mkdtempSync(join(tmpdir(), 'trust-layer-private-'));
  mkdirSync(join(dir, 'docs', 'archive'), { recursive: true });
  mkdirSync(join(dir, 'scripts'), { recursive: true });
  writeFileSync(join(dir, 'README.md'), '# clean\nC:\\\\Users\\\\<user>\\\\project\n/home/user/project\n');
  writeFileSync(join(dir, 'scripts', 'note.mjs'), '// sample-app fixture\nexport const x = 1;\n');
  const clean = scanPrivateWork(dir);
  check('D9 generic placeholders and sample project names pass private-work scan',
    clean.violations.length === 0 && clean.files.length === 2, JSON.stringify(clean));
  writeFileSync(join(dir, 'docs', 'archive', 'old.md'), 'Target: C:\\\\Users\\\\' + ['Len', 'ovo'].join('') + '\\\\proj\n');
  writeFileSync(join(dir, 'scripts', 'note.mjs'), '// measured on ' + ['ads', '-tracker'].join('') + '\n');
  const dirty = scanPrivateWork(dir);
  check('D10 private-work scan rejects local user paths and private adopter identifiers',
    dirty.violations.some((v) => v.label === 'local or private path')
      && dirty.violations.some((v) => v.label === 'private adopter or hook identifier'),
    JSON.stringify(dirty.violations));
  rmSync(dir, { recursive: true, force: true });
}

if (failures) { console.log(`\nFAIL: ${failures} expectation(s)`); process.exit(1); }
console.log('\nALL PASS');
