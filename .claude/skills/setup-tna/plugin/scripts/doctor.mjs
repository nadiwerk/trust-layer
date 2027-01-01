#!/usr/bin/env node
/**
 * trust-no-agent doctor — installation self-check for adopters.
 * Pure Node, zero dependencies. Run: node scripts/doctor.mjs
 *   (from inside the project whose installation you want to check; the script
 *   may live in a trust-no-agent clone and can doctor any project.)
 * Exit 0 = installation healthy. Exit 1 = an enforcement gap found.
 *
 * Checks an adopter's installation against the documented install contract:
 *  C1. Router present — repo mode requires AGENTS.md + WORKFLOW.md; adopter
 *      mode accepts any router file the project's harness reads (merge path).
 *  C2. Git hooks active: core.hooksPath set to a dir holding pre-commit +
 *      commit-msg (and, in repo mode, every tracked hook present and identical
 *      to its tracked copy).
 *  C3. Skills are user-owned: no bundled skill catalog is expected or modified.
 *  C4. Ledger ready: .trust/ either absent-but-creatable on first ship-log
 *      (warn) or present and confirmed gitignored.
 *  C5. Corrective tier enforced: a ledger with entries but no .trust/lessons.md
 *  C7. Ledger audit (M1–M8) — the M8 half is fed the tier text so a repair
 *      entry with no lesson dated with it is a configurable lead, not silence.
 *      warns during a 14-day grace period (measured from the oldest dated
 *      ledger entry, ship-log `## YYYY-MM-DD` headers), then FAILS — after
 *      grace, lesson capture is mandatory, not optional. Test override:
 *      TNA_DOCTOR_GRACE_DAYS. Decision logic lives in corrective-tier.mjs.
 *  C14. Discipline floor resolvable from the project's own router files —
 *      the mechanical form of installation.md §Verify step 5 ("the Iron Laws
 *      must be recitable from the project's own files"). A merged adoption
 *      that dropped a gate section fails here even while every file C1
 *      checks still exists.
 *
 * Lane split (whale paydown, the F29 pattern of gate-hook.mjs -> gate-floor/
 * gate-prompt/gate-fastpath/gate-veto): output rendering lives in
 * doctor-report.mjs, structural checks in doctor-structure-checks.mjs, ledger
 * audits in doctor-ledger-checks.mjs, runtime/floor probes in
 * doctor-runtime-checks.mjs, and harness readiness/install currency in
 * doctor-readiness.mjs. This entrypoint keeps the original ordering of those
 * checks — the CLI surface, exit codes, and output bytes are the compatibility
 * contract pinned by the doctor tests.
 */
import { existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDoctorReport, printDoctorSummary } from './doctor-report.mjs';
import { runStructureChecks } from './doctor-structure-checks.mjs';
import { runLedgerChecks } from './doctor-ledger-checks.mjs';
import { runRuntimeChecks } from './doctor-runtime-checks.mjs';
import { runHarnessReadiness, checkInstalledPluginFreshness } from './doctor-readiness.mjs';
import { runTrustLayerDoctor } from './doctor-trust-layer.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const cwd = process.cwd();
const report = createDoctorReport(cwd);
const { problems, notes, knownPinned, knownPins, pass, warn, fail } = report;

const trustLayerRoot = (() => {
  let dir = resolve(cwd);
  for (;;) {
    if (existsSync(join(dir, '.trust', 'trust-layer', 'manifest.json'))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
})();
if (trustLayerRoot) {
  console.log(`trust-layer doctor — checking ${trustLayerRoot}`);
  console.log('mode: trust-layer (skills are user-owned; none bundled)');
  const readiness = await runTrustLayerDoctor({ cwd: trustLayerRoot, ROOT, pass, warn, fail });
  await runLedgerChecks({ cwd: trustLayerRoot, ROOT, repoMode: false, pass, warn, fail });
  printDoctorSummary({ problems, notes, knownPinned, knownPins, warn, ...readiness });
} else {
  console.log(`trust-no-agent doctor — checking ${cwd}`);
  console.log('skills are user-owned; no bundled skill catalog expected');
  const { repoMode, hooksWired } = runStructureChecks({ cwd, ROOT, pass, warn, fail });
  await runLedgerChecks({ cwd, ROOT, repoMode, pass, warn, fail });
  const { gateHookAdapterSelfTest } = await runRuntimeChecks({ cwd, ROOT, repoMode, hooksWired, pass, warn, fail });
  const readiness = runHarnessReadiness({ cwd, pass, warn, gateHookAdapterSelfTest });
  checkInstalledPluginFreshness({ ROOT, pass, warn });
  printDoctorSummary({ problems, notes, knownPinned, knownPins, warn, ...readiness });
}
