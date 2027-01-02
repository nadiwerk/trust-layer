#!/usr/bin/env node
/**
 * context-budget — the startup surface meter.
 *
 * Every token that is always loaded is paid on every turn: the router and the
 * reinjection floor (the fork bundles no skills). Measuring one file cannot
 * see the aggregate grow, so this script pins each component and fails when
 * any crosses its baseline.
 *
 * Estimator: chars/4, the same coarse convention as file-budget and
 * agents-size. No tokenizer dependency; the label says "estTokens".
 *
 * Usage:
 *   node scripts/context-budget.mjs                 # check the pinned baseline
 *   node scripts/context-budget.mjs --report        # print components
 *   node scripts/context-budget.mjs --update-baseline
 *   node scripts/context-budget.mjs --root <dir>    # fixtures/tests
 */
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildReinject } from './reinject.mjs';
import { canonicalAgentsRouterText } from './trust-layer-router-sync.mjs';

export const BASELINE_FILE = '.context-baseline.json';
const COMPONENTS = ['routerChars', 'skillChars', 'floorChars', 'totalChars'];

/** Read a file, returning '' when absent. */
const read = (path) => {
  try { return readFileSync(path, 'utf8'); } catch { return ''; }
};

/**
 * Measure the always-on surface under `root`. The trust-layer fork bundles no
 * skills, so skillChars stays 0; the router and reinjection floor remain the
 * only always-on components.
 */
export function measureContextBudget(root) {
  if (typeof root !== 'string' || root.trim() === '') throw new Error('root is required');
  const readRouter = (name) => {
    const path = join(root, name);
    if (!existsSync(path)) {
      throw new Error(`${name} is missing under ${root} — router surface is required for a non-vacuous budget`);
    }
    const text = read(path);
    if (!text.trim()) {
      throw new Error(`${name} is blank under ${root} — router surface is required for a non-vacuous budget`);
    }
    return text;
  };
  const workflow = readRouter('WORKFLOW.md');
  const agents = canonicalAgentsRouterText(readRouter('AGENTS.md'), workflow);
  const routerChars = agents.length + workflow.length;
  const floorChars = buildReinject(`${agents}\n\n${workflow}`).length;

  const skills = [];
  const skillChars = 0;
  const totalChars = routerChars + skillChars + floorChars;
  return {
    routerChars,
    skillChars,
    floorChars,
    totalChars,
    estTokens: Math.round(totalChars / 4),
    skills,
  };
}

/** Pin every component at its measured value. Growth is a deliberate re-pin. */
export function baselineFrom(measured, updated = new Date().toISOString().slice(0, 10)) {
  return {
    limits: Object.fromEntries(COMPONENTS.map((name) => [name, measured[name]])),
    updated,
  };
}

/** Compare one measurement against a baseline; every overrun is named. */
export function compareBudget(measured, baseline) {
  const limits = baseline?.limits ?? {};
  const violations = COMPONENTS
    .filter((component) => Number.isFinite(limits[component]) && measured[component] > limits[component])
    .map((component) => ({
      component,
      measured: measured[component],
      limit: limits[component],
    }));
  const missing = COMPONENTS.filter((component) => !Number.isFinite(limits[component]));
  return { ok: violations.length === 0 && missing.length === 0, violations, missing };
}

/** Human-readable report; no emojis, no hidden status. */
export function formatBudget(measured, verdict = null) {
  const lines = [
    `context budget: ${measured.totalChars} chars (~${measured.estTokens} tokens at chars/4)`,
    `  router ${measured.routerChars}`,
    `  skills ${measured.skillChars} (${measured.skills.length}: ${measured.skills.join(', ')})`,
    `  floor  ${measured.floorChars}`,
  ];
  if (verdict) {
    if (verdict.ok) lines.push('PASS: within the pinned baseline');
    else {
      for (const v of verdict.violations) {
        lines.push(`FAIL: ${v.component} ${v.measured} > ${v.limit}`);
      }
      for (const component of verdict.missing) lines.push(`FAIL: baseline missing ${component}`);
    }
  }
  return lines.join('\n');
}

// ---- CLI ----
if (process.argv[1] && process.argv[1].endsWith('context-budget.mjs')) {
  const args = process.argv.slice(2);
  const rootArg = args.indexOf('--root');
  const root = rootArg >= 0 ? args[rootArg + 1] : join(dirname(fileURLToPath(import.meta.url)), '..');
  if (!root) {
    console.error('usage: node scripts/context-budget.mjs [--root <dir>] [--report] [--update-baseline]');
    process.exit(2);
  }

  let measured;
  try { measured = measureContextBudget(root); } catch (e) {
    console.error(`context-budget: ${e.message}`);
    process.exit(2);
  }

  if (args.includes('--update-baseline')) {
    const baseline = baselineFrom(measured);
    writeFileSync(join(root, BASELINE_FILE), JSON.stringify(baseline, null, 2) + '\n');
    console.log(formatBudget(measured));
    console.log(`baseline pinned: ${join(root, BASELINE_FILE)}`);
    process.exit(0);
  }

  const baselinePath = join(root, BASELINE_FILE);
  if (!existsSync(baselinePath)) {
    console.log(formatBudget(measured));
    console.error(`context-budget: no baseline at ${baselinePath} — run --update-baseline`);
    process.exit(1);
  }
  let baseline;
  try { baseline = JSON.parse(read(baselinePath)); } catch (e) {
    console.error(`context-budget: invalid baseline: ${e.message}`);
    process.exit(2);
  }

  const verdict = compareBudget(measured, baseline);
  console.log(formatBudget(measured, verdict));
  process.exit(verdict.ok ? 0 : 1);
}
