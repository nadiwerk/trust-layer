/**
 * gate-prompt.mjs — the ADMISSION lane's prompt half (F29, 2026-12-16).
 *
 * Extracted from gate-hook.mjs in the lane-splitting refactor: prompt-side
 * admission concerns — the per-domain directives, the mandatory-domain
 * classification context, the opening-time obligation stamp, and the
 * enforcement-liveness beacon. The lazy-resilience contract is preserved
 * INSIDE the lane: a missing mandatory-gate leaves the classification inert
 * (never a load failure), exactly as the entrypoint's own try/catch did —
 * the difference is the resilience now travels with the code it protects.
 */
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export let classify = null;
export let mandatoryDomains = [];
export let DOMAIN_INSTRUCTION = {};
let domainOrder = [];
try {
  ({ classifyPrompt: classify, MANDATORY_DOMAINS: mandatoryDomains, DOMAIN_INSTRUCTION, DOMAIN_ORDER: domainOrder } = await import('./mandatory-gate.mjs'));
} catch {
  classify = null; // no classifier → the mandatory half is inert; the hook still runs
}

// DOMAIN_INSTRUCTION is the single canonical table in mandatory-gate.mjs —
// the flag is a per-turn injection, so it stays short (gate-hook.test S pins
// the budget) and both prompt adapters read the same copy.


/**
 * Opening-time obligation (F1/F24, measured on devin 2026-12-15): operational
 * units — install/config/audit sessions — are shell-only, so write-detection
 * never engages and the done-gate saw nothing to evaluate; the session closed
 * with no receipt owed. The MANDATORY-domain classification already runs here
 * at admission, and that IS the unit opening: stamp it into the done-gate
 * state the Stop evaluation reads. Harness-agnostic by design — the file is
 * inert where no devin done-gate runs, and the obligation itself is real
 * regardless of which harness the session rides. Never throws: admission is
 * never broken by the obligation layer.
 */
/**
 * Enforcement-liveness beacon (F26, 2026-12-16). The droid first-session
 * ledger-overwrite anomaly was never reproducible — the suspected failure mode
 * is cold-start hooks not firing at all, which by construction leaves no
 * evidence of itself. This beacon is the recurrence detector: SessionStart
 * refreshes it, so post-hoc audit can correlate project activity against
 * enforcement presence. Harness-agnostic, fire-and-forget: the write must
 * never break the floor, the session, or the hook — fail-open beats
 * observability, always.
 */
export function writeEnforcementBeacon(cwd, event, payload) {
  try {
    const project = process.env.DEVIN_PROJECT_DIR || cwd || process.cwd();
    const dir = join(project, '.trust');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'tna-enforcement-alive.json'), JSON.stringify({
      ts: new Date().toISOString(),
      event,
      source: typeof payload?.source === 'string' ? payload.source : undefined,
    }) + '\n');
  } catch { /* observability never outranks the session */ }
}

export function stampDoneObligation(cwd, domains) {
  try {
    const project = process.env.DEVIN_PROJECT_DIR || cwd || process.cwd();
    const statePath = process.env.TNA_DONE_GATE_STATE || join(project, '.trust', 'done-gate-devin.json');
    let s = {};
    try { s = JSON.parse(readFileSync(statePath, 'utf8')); } catch { /* blank or unreadable — merge over */ }
    if (!s || typeof s !== 'object') s = {};
    s.obligationTs = Date.now();
    s.obligationDomains = domains;
    mkdirSync(dirname(statePath), { recursive: true });
    writeFileSync(statePath, JSON.stringify(s));
  } catch { /* the obligation layer never breaks admission */ }
}

const INLINE_FOOTER = 'Apply each inline fallback; if a flag does not apply, say so — never claim an absent skill loaded.';

export function buildPromptContext(prompt, cwd = process.cwd(), hitsOut = null) {
  if (!prompt) return null;
  let hits = [];
  if (classify) {
    try {
      const verdict = classify(prompt);
      hits = domainOrder.filter((domain) => verdict?.[domain]);
    } catch {
      hits = [];
    }
  }
  let text = null;
  if (hits.length) {
    const lines = hits.map((h) => `- **${h}** — ${DOMAIN_INSTRUCTION[h]}`);
    const mandatoryOnly = hits.every((h) => mandatoryDomains.includes(h));
    text =
      (mandatoryOnly
        ? 'trust-no-agent mandatory-gate flagged this request (keyword signal — verify, not proof):\n\n'
        : 'trust-no-agent gate flagged this request (keyword signal — verify, not proof):\n\n') +
      lines.join('\n') +
      '\n\n' + INLINE_FOOTER;
  }
  if (Array.isArray(hitsOut)) hitsOut.push(...hits);
  return text;
}

