#!/usr/bin/env node
/**
 * trust-layer structural validator (zero-skill fork contract).
 * Pure Node, zero dependencies. Run: node scripts/validate.mjs
 * Exit 0 = all checks pass. Exit 1 = structural drift found.
 *
 * The fork ships inline trust-layer routers with no bundled skill payloads.
 * Validation therefore rejects any skill directory, SKILL.md, lockfile or
 * docs/skills surface, and checks that the two trust-layer templates exist,
 * match the root router files, and carry all five inline contracts.
 */
import { existsSync, readdirSync, readFileSync, lstatSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zeroCheckError } from './vacuous-success-guard.mjs';
import { matchesInlineAgentsRouter } from './trust-layer-router-sync.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP_DIRS = new Set(['.git', 'node_modules', '.trust', '.omo', '.omx', '.codegraph']);
const CONTRACTS = ['expect-fail', 'root-cause', 'receipts', 'pr-flow', 'roast-my-code'];
const NON_SKILL_TERMS = new Set([
  'extends', 'insert-before', 'insert-after', 'wrap', 'triggers', 'yes', 'no', 'low', 'medium', 'high', 'block',
  'outbox', 'currency', 'fast', 'full', 'loop', 'main', 'master', 'HEAD', 'npm', 'git', 'node', 'gh',
]);
const SKILL_SHAPED = /^[a-z]+(?:-[a-z]+)*$/;
const checkUnknownSkillRefs = (text, source) => {
  for (const m of text.matchAll(/`([A-Za-z0-9][A-Za-z0-9.-]*?)`/g)) {
    const ref = m[1];
    if (!SKILL_SHAPED.test(ref) || NON_SKILL_TERMS.has(ref) || CONTRACTS.includes(ref)) continue;
    err(`${source} references unknown skill: \`${ref}\``);
  }
};
const CORE_FILES = [
  'trust-layer/AGENTS.md', 'trust-layer/WORKFLOW.md', 'trust-layer/overlay-anchors.json',
  'scripts/trust-layer.mjs', 'scripts/doctor-trust-layer.mjs', 'scripts/trust-layer-commit-gate.mjs',
  'scripts/trust-layer-hooks.mjs', 'scripts/trust-layer-meta.mjs', 'scripts/trust-layer-integrity.mjs',
  'scripts/runtime-doors.mjs', 'scripts/trust-layer-install.test.mjs',
  'scripts/trust-layer-discipline.test.mjs',
];

const errors = [];
let checked = 0;
const err = (msg) => { errors.push(msg); };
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

// ---- 1. zero skill payloads anywhere in the tree ----
walk(ROOT, (p, name, st) => {
  if (name === 'skills' && st.isDirectory()) err(`skill payload directory must not exist: ${rel(p)}`);
  if (name === 'skills-lock.json') err(`skill lockfile must not exist: ${rel(p)}`);
  if (name === 'SKILL.md') err(`skill payload file must not exist: ${rel(p)}`);
  if (name === 'skills' && st.isDirectory() && rel(p).split('/').length === 1) checked++;
});
if (!existsSync(join(ROOT, 'skills'))) checked++;

// ---- 2. trust-layer core files exist ----
for (const file of CORE_FILES) {
  if (!existsSync(join(ROOT, file))) err(`missing trust-layer core file: ${file}`);
  else checked++;
}

// ---- 3. root routers are the inline trust-layer templates ----
const templatePath = { 'AGENTS.md': join(ROOT, 'trust-layer', 'AGENTS.md'), 'WORKFLOW.md': join(ROOT, 'trust-layer', 'WORKFLOW.md') };
for (const [name, template] of Object.entries(templatePath)) {
  const rootFile = join(ROOT, name);
  if (!existsSync(rootFile)) { err(`missing root router: ${name}`); continue; }
  if (!existsSync(template)) continue;
  const rootText = readFileSync(rootFile, 'utf8');
  const templateText = readFileSync(template, 'utf8');
  const workflowPath = templatePath['WORKFLOW.md'];
  const matches = name === 'AGENTS.md' && existsSync(workflowPath)
    ? matchesInlineAgentsRouter(rootText, templateText, readFileSync(workflowPath, 'utf8'))
    : rootText === templateText;
  if (!matches) err(`${name} must equal trust-layer/${name} (inline template)`);
  else checked++;
}

// ---- 4. all five inline contracts + fallback wording live in the template ----
const agentsPath = join(ROOT, 'trust-layer', 'AGENTS.md');
if (existsSync(agentsPath)) {
  const agents = readFileSync(agentsPath, 'utf8');
  checkUnknownSkillRefs(agents, 'trust-layer/AGENTS.md');
  for (const contract of CONTRACTS) {
    if (!agents.includes(contract)) { err(`trust-layer/AGENTS.md missing inline contract: ${contract}`); continue; }
    const line = agents.split('\n').find((l) => l.includes(`\`${contract}\``)) || '';
    if (!/inline fallback/i.test(line)) err(`trust-layer/AGENTS.md contract ${contract} lacks inline fallback`);
    else checked++;
  }
}

// ---- 5. workflow laws + static anchor manifest ----
const workflowPath = join(ROOT, 'trust-layer', 'WORKFLOW.md');
if (existsSync(workflowPath)) {
  const workflow = readFileSync(workflowPath, 'utf8');
  checkUnknownSkillRefs(workflow, 'trust-layer/WORKFLOW.md');
  if (!/No production code without a failing test first/i.test(workflow)) err('trust-layer/WORKFLOW.md is missing the Iron Laws');
  else checked++;
  if (!/no bundled skills|does not install or bundle skills/i.test(workflow)) err('trust-layer/WORKFLOW.md must state zero bundled skills');
  else checked++;
}
const anchorsPath = join(ROOT, 'trust-layer', 'overlay-anchors.json');
if (existsSync(anchorsPath)) {
  try {
    const anchors = JSON.parse(readFileSync(anchorsPath, 'utf8'))?.anchors;
    if (!Array.isArray(anchors) || !anchors.includes('root-cause/Phase-1') || !anchors.includes('receipts/the-gate-function'))
      err('trust-layer/overlay-anchors.json must carry the inline contract anchors');
    else checked++;
    for (const contract of CONTRACTS) {
      if (!anchors.some((a) => typeof a === 'string' && a.startsWith(`${contract}/`)))
        err(`trust-layer/overlay-anchors.json missing anchors for ${contract}`);
    }
  } catch { err('trust-layer/overlay-anchors.json unreadable'); }
}

const vacuous = zeroCheckError(checked, 'structural validator');
if (vacuous) err(vacuous);

if (errors.length) {
  for (const e of errors) console.error('ERROR ' + e);
  console.error(`\nFAIL: ${errors.length} structural error(s).`);
  process.exit(1);
}
console.log(`OK: trust-layer core validated — 0 skills, no bundled skill payloads (${checked} checks).`);
