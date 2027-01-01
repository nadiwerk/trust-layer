#!/usr/bin/env node
/**
 * coverage.mjs — zero-skill absence coverage (trust-layer fork contract).
 *
 * The fork bundles no skills, so coverage now proves the absence instead of
 * reconciling a skill registry:
 *   (a) no `skills` directory, `SKILL.md`, `skills-lock.json` or `docs/skills`
 *       exists anywhere under the inspected root;
 *   (b) the inline trust-layer templates and static overlay anchor manifest
 *       are present.
 *
 * CLI: node scripts/coverage.mjs [--root dir] — exit 1 on any error.
 */
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zeroCheckError } from './vacuous-success-guard.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP_DIRS = new Set(['.git', 'node_modules', '.trust', '.omo', '.omx', '.codegraph']);

function walk(root) {
  const out = [];
  const visit = (dir) => {
    let entries;
    try { entries = readdirSync(dir); } catch { return; }
    for (const name of entries) {
      if (SKIP_DIRS.has(name)) continue;
      const p = join(dir, name);
      let st;
      try { st = lstatSync(p); } catch { continue; }
      if (st.isSymbolicLink()) continue;
      const rel = relative(root, p).split('\\').join('/');
      out.push({ p, rel, name, isDir: st.isDirectory() });
      if (st.isDirectory()) visit(p);
    }
  };
  visit(root);
  return out;
}

export function checkCoverage(root, { registries = true } = {}) {
  const errors = [];
  const warns = [];
  const entries = walk(root);
  let inspected = 0;

  const skillPayloads = entries.filter((e) =>
    (e.name === 'skills' && e.isDir)
    || e.name === 'SKILL.md'
    || e.name === 'skills-lock.json'
    || e.rel === 'docs/skills');
  for (const item of skillPayloads) {
    errors.push(`skill payload must not exist: ${item.rel}`);
  }
  inspected++;
  if (!skillPayloads.length) inspected++;

  for (const file of ['trust-layer/AGENTS.md', 'trust-layer/WORKFLOW.md', 'trust-layer/overlay-anchors.json']) {
    if (!existsSync(join(root, file))) {
      errors.push(`missing trust-layer file: ${file}`);
      continue;
    }
    inspected++;
  }

  const anchorsPath = join(root, 'trust-layer', 'overlay-anchors.json');
  if (existsSync(anchorsPath)) {
    try {
      const anchors = JSON.parse(readFileSync(anchorsPath, 'utf8'))?.anchors;
      if (!Array.isArray(anchors) || !anchors.includes('root-cause/Phase-1'))
        errors.push('trust-layer/overlay-anchors.json missing root-cause/Phase-1');
      else inspected++;
    } catch { errors.push('trust-layer/overlay-anchors.json unreadable'); }
  }

  if (registries) inspected++; // registry absence itself is part of the zero-skill contract
  const vacuous = zeroCheckError(inspected, 'coverage checks');
  if (vacuous) errors.push(vacuous);
  return { errors, warns, stats: { canonical: 0, payloadFiles: skillPayloads.length, inspected } };
}

// ---- CLI ----
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argIdx = process.argv.indexOf('--root');
  const root = argIdx >= 0 ? resolve(process.argv[argIdx + 1]) : ROOT;
  const { errors, warns, stats } = checkCoverage(root, { registries: true });
  for (const w of warns) console.log(`WARN  ${w}`);
  for (const e of errors) console.error(`ERROR ${e}`);
  if (errors.length) {
    console.error(`FAIL: ${errors.length} coverage error(s)`);
    process.exit(1);
  }
  console.log(`OK: coverage holds — ${stats.canonical} canonical skills, ${stats.payloadFiles} skill payload files (trust-layer only).`);
}
