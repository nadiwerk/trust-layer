/**
 * known-failures — the known-red quarantine (T1, 2026-11-29).
 *
 * An install that always runs partly red teaches its operator to ignore red.
 * .trust/known-failures.json pins an expected failure by message substring +
 * reason + optional expiry; a pinned problem reports as KNOWN, never FAIL,
 * while a pin that expired or matches nothing warns — a stale pin is the
 * same class of lie as a stale ceiling (filebudget H3 semantics).
 *
 * Pins live under .trust/ so they are machine-local by design: the failures
 * they describe (harness quirks, environment gaps) are local facts, not repo
 * truth.
 */
import { existsSync, readFileSync } from 'node:fs';

/** Load pins from a known-failures.json path. Never throws. */
export function loadPins(path) {
  if (!existsSync(path)) return { pins: [], warning: null };
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return { pins: [], warning: 'known-failures.json is not valid JSON — quarantine disabled for this run' };
  }
  if (!Array.isArray(parsed))
    return { pins: [], warning: 'known-failures.json is not a list — quarantine disabled for this run' };
  return { pins: parsed, warning: null };
}

/** First pin whose `match` substring appears in the message, else null. */
export function matchPin(message, pins = []) {
  for (const p of pins) {
    if (typeof p?.match === 'string' && p.match && String(message).includes(p.match)) return p;
  }
  return null;
}

/** A pin past its expiry date stops shielding. No expiry = never expires. */
export function pinExpired(pin, today) {
  if (typeof pin?.expires !== 'string' || !pin.expires) return false;
  const day = today instanceof Date ? today.toISOString().slice(0, 10) : String(today);
  return pin.expires <= day;
}

// Installation-readiness verdict helpers live beside the doctor's quarantine
// helpers so the trust-layer doctor can use them without importing the legacy
// onboarding installer or embedding them in generated harness adapters.
export function readinessBlockers(rows) {
  // Installation readiness is blocked by defects or missing proof of an
  // installation surface — never by a harness limitation already named as
  // unsupported, nor by a deliberate user decline. Those states stay visible
  // in the rows without making every correct install partial by construction.
  const defective = new Set(['missing', 'unverified', 'drift', 'unregistered', 'source-missing', 'duplicate']);
  return rows.filter((r) => defective.has(r.state)).map((r) => `${r.label}=${r.state}`);
}

export function installationReadinessVerdict(rows) {
  const blockers = readinessBlockers(rows);
  if (blockers.length) {
    return {
      state: 'partial',
      detail: `partial — ${blockers.join(', ')}`,
      summary: `partial — ${blockers.join(', ')}`,
      blockers,
    };
  }
  if (rows.some((row) => row.state === 'active')) {
    return {
      state: 'full',
      detail: 'full — every supported, consented layer is active',
      summary: 'full',
      blockers,
    };
  }
  if (rows.some((row) => row.state === 'declined')) {
    return {
      state: 'declined',
      detail: 'declined — no supported, consented layer is active',
      summary: 'declined — no supported, consented layer is active',
      blockers,
    };
  }
  return {
    state: 'unsupported',
    detail: 'unsupported — this harness has no supported mechanical enforcement surface',
    summary: 'unsupported — this harness has no supported mechanical enforcement surface',
    blockers,
  };
}

export function combinedInstallation(entries) {
  const partial = [];
  for (const entry of entries) {
    for (const blocker of entry.installation.blockers) partial.push(`${entry.harness}:${blocker}`);
  }
  if (partial.length) return { state: 'partial', blockers: partial, summary: `partial — ${partial.join(', ')}` };
  if (entries.some((entry) => entry.installation.state === 'full')) return { state: 'full', blockers: [], summary: 'full' };
  if (entries.some((entry) => entry.installation.state === 'declined')) return { state: 'declined', blockers: [], summary: 'declined — no supported, consented layer is active' };
  return { state: 'unsupported', blockers: [], summary: 'unsupported — no supported mechanical enforcement surface is active' };
}

/** Partition problems into fresh failures vs pinned-known vs expired/unused pins. */
export function quarantineSummary({ problems = [], pins = [], today = new Date() }) {
  const fresh = [], known = [], expired = [], matched = new Set();
  for (const prob of problems) {
    const pin = matchPin(prob, pins);
    if (!pin) { fresh.push(prob); continue; }
    matched.add(pin);
    if (pinExpired(pin, today)) { fresh.push(prob); expired.push(pin); }
    else known.push({ problem: prob, pin });
  }
  const unused = pins.filter((p) => !matched.has(p));
  return { fresh, known, expired, unused };
}
