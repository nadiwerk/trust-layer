#!/usr/bin/env node
/**
 * Trust-layer guardrail eval (zero-skill repository contract).
 *
 * Pure Node, zero dependencies. Run: node scripts/eval.mjs [--root <dir>]
 * Exit 0 = inline templates hold and no skill payload exists. Exit 1 otherwise.
 *
 * This replaces the old skill-catalog eval: the fork ships no skills, so the
 * grading target is the five inline contracts, the root/template router sync,
 * the static overlay anchor manifest, and the absence of skill payload files.
 */
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zeroCheckError } from './vacuous-success-guard.mjs';
import { runCompatChecks } from './eval-compat-checks.mjs';
import { matchesInlineAgentsRouter } from './trust-layer-router-sync.mjs';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP_DIRS = new Set(['.git', 'node_modules', '.trust', '.omo', '.omx', '.codegraph']);
const CONTRACTS = ['expect-fail', 'root-cause', 'receipts', 'pr-flow', 'roast-my-code'];

const argIdx = process.argv.indexOf('--root');
const ROOT = argIdx >= 0 ? resolve(process.argv[argIdx + 1]) : REPO_ROOT;
const errors = [];
const err = (msg) => errors.push(msg);
let checks = 0;

const rel = (p) => relative(ROOT, p).split('\\').join('/');
const walk = (dir, visit) => {
  let entries;
  try { entries = readdirSync(dir); } catch { return; }
  for (const name of entries) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(dir, name);
    let st;
    try { st = lstatSync(p); } catch { continue; }
    if (st.isSymbolicLink()) continue;
    visit(p, name, st);
    if (st.isDirectory()) walk(p, visit);
  }
};

// ---- 1. zero skill payload files ----
walk(ROOT, (p, name, st) => {
  if ((name === 'skills' && st.isDirectory()) || name === 'SKILL.md' || name === 'skills-lock.json')
    err(`skill payload present: ${rel(p)}`);
});
if (!existsSync(join(ROOT, 'skills'))) checks++;

// ---- 2. root routers equal inline trust-layer templates ----
for (const name of ['AGENTS.md', 'WORKFLOW.md']) {
  const rootFile = join(ROOT, name);
  const template = join(ROOT, 'trust-layer', name);
  if (!existsSync(template)) { err(`missing inline template: trust-layer/${name}`); continue; }
  if (!existsSync(rootFile)) { err(`missing root router: ${name}`); continue; }
  const rootText = readFileSync(rootFile, 'utf8');
  const templateText = readFileSync(template, 'utf8');
  const workflowPath = join(ROOT, 'trust-layer', 'WORKFLOW.md');
  const matches = name === 'AGENTS.md' && existsSync(workflowPath)
    ? matchesInlineAgentsRouter(rootText, templateText, readFileSync(workflowPath, 'utf8'))
    : rootText === templateText;
  if (!matches) err(`${name} differs from trust-layer/${name} inline template`);
  else checks++;
}

// ---- 3. five inline contracts with fallback protocols ----
const agentsPath = join(ROOT, 'trust-layer', 'AGENTS.md');
const rootAgentsPath = join(ROOT, 'AGENTS.md');
for (const path of [agentsPath, rootAgentsPath]) {
  if (!existsSync(path)) { err(`missing router: ${rel(path)}`); continue; }
  const text = readFileSync(path, 'utf8');
  for (const contract of CONTRACTS) {
    const line = text.split('\n').find((l) => l.includes(`\`${contract}\``)) || '';
    if (!/inline fallback/i.test(line)) {
      err(`${rel(path)}: contract ${contract} missing inline fallback`);
      continue;
    }
  }
}
if (existsSync(agentsPath)) {
  const text = readFileSync(agentsPath, 'utf8');
  for (const contract of CONTRACTS) {
    const line = text.split('\n').find((l) => l.includes(`\`${contract}\``)) || '';
    if (/inline fallback/i.test(line)) checks++;
  }
}

// ---- 4. static anchor manifest + compatibility lane ----
const anchorsPath = join(ROOT, 'trust-layer', 'overlay-anchors.json');
if (!existsSync(anchorsPath)) err('missing trust-layer/overlay-anchors.json');
else {
  try {
    const anchors = JSON.parse(readFileSync(anchorsPath, 'utf8'))?.anchors;
    if (!Array.isArray(anchors) || !anchors.includes('root-cause/Phase-1')) err('overlay-anchors.json missing root-cause/Phase-1');
    else checks++;
    for (const contract of CONTRACTS) {
      if (!anchors.some((a) => typeof a === 'string' && a.startsWith(`${contract}/`)))
        err(`overlay-anchors.json missing contract anchors: ${contract}`);
    }
  } catch { err('overlay-anchors.json unreadable'); }
}
runCompatChecks({ err, root: ROOT });
if (!errors.length) checks++;

const vacuous = zeroCheckError(checks, 'guardrail eval');
if (vacuous) err(vacuous);

if (errors.length) {
  for (const e of errors) console.error('FAIL  ' + e);
  console.error(`\nFAIL: ${errors.length} guardrail eval error(s).`);
  process.exit(1);
}
console.log(`OK: guardrail eval holds — 0 skills, ${checks} checks green (no bundled skills).`);
