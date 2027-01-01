/**
 * doctor-readiness.mjs — the harness-readiness and install-currency lane.
 *
 * Extracted from doctor.mjs in the lane-splitting refactor (whale paydown,
 * same F29 pattern as gate-hook.mjs -> gate-floor/gate-prompt/gate-fastpath/
 * gate-veto): per-harness adapter state, layered readiness matrix rendering,
 * installed setup-trust-layer payload freshness, and the real Claude plugin install
 * check. Every logic line below is verbatim from the pre-split doctor.mjs;
 * exported run/check seams are the only mechanical additions. No behavior
 * change is intended or permitted here.
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { detectHarness, detectInstalledAdapters, parseStamp } from './onboarding.mjs';
import { buildHarnessReadinessMatrix, renderHarnessReadinessMatrix, reportAdapterState } from './harness-readiness-matrix.mjs';
import { installedPluginVerdict } from './doctor-checks.mjs';
import { createDoctorReport, printDoctorSummary } from './doctor-report.mjs';
import { runStructureChecks } from './doctor-structure-checks.mjs';
import { runLedgerChecks } from './doctor-ledger-checks.mjs';
import { runRuntimeChecks } from './doctor-runtime-checks.mjs';

export function runHarnessReadiness({ cwd, pass, warn, gateHookAdapterSelfTest }) {
// ---- AD. Per-harness adapter state (C10, 2026-10-25) ----
// Capture the project harness before the adapter scan: dshProfileDirs' legacy
// fallback can create a project .dsh probe dir, and letting that side effect
// reclassify a devin project would make readiness inspect the wrong harness.
const readinessHarness = detectHarness(cwd);
const installedAdapterScan = detectInstalledAdapters(cwd);
reportAdapterState({ cwd, groups: installedAdapterScan.groups, pass, warn });

// ---- LR. Layered readiness verdict (first-install trust-layer AC11) ----
// Doctor's subprocess probe is adapter evidence only. Since doctor is not the
// live host consuming the hook, live host proof is explicitly open unless a
// future harness-owned proof surface can attest it. A missing, drifted,
// declined, unsupported, or uninspectable layer therefore caps the final
// verdict instead of being folded into "installation healthy".
let readinessRows = [];
let readinessMatrix = [];
let liveHostProof = { state: 'unattested', reason: 'no live harness-session proof is recorded' };
{
  let components = null;
  let onboardingStamp = null;
  try {
    onboardingStamp = parseStamp(readFileSync(join(cwd, '.trust', 'onboarding.json'), 'utf8'));
    components = onboardingStamp?.components ?? null;
  } catch { /* no stamp */ }
  readinessMatrix = buildHarnessReadinessMatrix({
    cwd,
    readinessHarness,
    groups: installedAdapterScan.groups,
    components,
    routerVersion: onboardingStamp?.routerVersion ?? '',
  });
  const primaryEntry = readinessMatrix.find((entry) => entry.harness === readinessHarness) ?? readinessMatrix[0] ?? null;
  const reportingEntry = primaryEntry && !primaryEntry.dormant
    ? primaryEntry
    : readinessMatrix.find((entry) => !entry.dormant) ?? primaryEntry;
  readinessRows = reportingEntry?.rows ?? [];
  liveHostProof = reportingEntry?.proof ?? liveHostProof;
  for (const line of renderHarnessReadinessMatrix(readinessMatrix, { readinessHarness, adapterSelfTest: gateHookAdapterSelfTest })) console.log(line);
}

  return { readinessRows, readinessMatrix, liveHostProof };
}

export function checkInstalledPluginFreshness({ ROOT, pass, warn }) {
// ---- CC. The REAL Claude Code plugin install (C12, audit #9) ----
// C9 looks for a path Claude Code never creates. The source of truth is
// `~/.claude/plugins/installed_plugins.json`; without reading it a 0.1.50 install
// sat beside a 0.1.52 repo while doctor said "version current", and the stale
// classifier allowed `git -C . commit`.
{
  const home = homedir();
  const registry = join(home, '.claude', 'plugins', 'installed_plugins.json');
  const installed = [];
  try {
    const parsed = JSON.parse(readFileSync(registry, 'utf8'));
    for (const [key, entries] of Object.entries(parsed?.plugins ?? {})) {
      if (!key.startsWith('trust-layer@')) continue;
      for (const e of Array.isArray(entries) ? entries : []) {
        installed.push({ name: key.split('@')[0], version: String(e?.version ?? ''), installPath: String(e?.installPath ?? '') });
      }
    }
  } catch { /* not installed here */ }
  let repoVersion = '';
  // The plugin manifest lives under plugin/, not at the repo root.
  for (const rel of ['plugin.json', join('plugin', '.claude-plugin', 'plugin.json'), join('plugin', 'plugin.json')]) {
    if (repoVersion) break;
    try { repoVersion = JSON.parse(readFileSync(join(ROOT, rel), 'utf8')).version ?? ''; } catch { /* try next */ }
  }
  const pv = installedPluginVerdict({ repoVersion, installed });
  if (pv.level === 'warn') warn(pv.message);
  else pass(pv.message);
}
}
/**
 * Legacy non-trust-layer doctor path: repo/adopter mode for the full
 * harness-readiness matrix. Loaded via a computed URL only when no trust-layer
 * manifest is present, so the installed trust-layer runtime never ships the
 * skill/onboarding installer modules this path depends on.
 */
export async function runLegacyDoctor({ cwd }) {
  const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
  const report = createDoctorReport(cwd);
  const { problems, notes, knownPinned, knownPins, pass, warn, fail } = report;
  console.log(`trust-layer doctor — checking ${cwd}`);
  console.log('skills are user-owned; no bundled skill catalog expected');
  const { repoMode, hooksWired } = runStructureChecks({ cwd, ROOT, pass, warn, fail });
  await runLedgerChecks({ cwd, ROOT, repoMode, pass, warn, fail });
  const { gateHookAdapterSelfTest } = await runRuntimeChecks({ cwd, ROOT, repoMode, hooksWired, pass, warn, fail });
  const readiness = runHarnessReadiness({ cwd, pass, warn, gateHookAdapterSelfTest });
  checkInstalledPluginFreshness({ ROOT, pass, warn });
  printDoctorSummary({ problems, notes, knownPinned, knownPins, warn, ...readiness });
}
