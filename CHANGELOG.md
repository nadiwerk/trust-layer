# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Trust Layer starts its own release line at 0.1.0 from the upstream v1.2.4 fork
baseline. Pre-fork upstream release history is preserved in
[docs/archive/CHANGELOG-upstream.md](docs/archive/CHANGELOG-upstream.md).

## [Unreleased]

## [0.1.4] - 2027-01-02

Patch release bundling fixes and upgrades for the CLI, installed runtime, eval records, gate meter, and active context baseline.

### Fixed

- **CLI help and health-check parity.** `trust-layer.mjs --help`/`-h` now works in first position, and `check` fails when `core.hooksPath` no longer targets the installed hooks or an installed hook is not executable, matching doctor's hook-wiring guard.
- **Installed runtime CLI can initialize and re-initialize projects.** The installed runtime reads bundled router templates from its flattened runtime layout and preloads template/runtime sources before clearing the payload, so `init` works from the installed CLI and a self re-init no longer deletes the install before failing.
- **Eval guides and evidence records restored.** Restored the upstream eval guides and evidence records (`evals/scenarios.md`, `evals/cross-workflow.md`, `evals/live-results.md`, `evals/self-trigger-battery.md`, `evals/self-trigger-log.md`, `docs/evals/agentic-v1.md`, `docs/evals/calibration.md`, `docs/evals/coverage.md`, `docs/evals/evidence-claims.md`, `docs/evals/human-panel.md`, `docs/evals/skill-arm.md`) to their active paths. Historical skill-era vocabulary stays confined to those retained eval records; active docs point at the restored paths.
- **Gate-meter battery evidence path and row shape.** Doctor's gate meter now reads the inspected project's `evals/self-trigger-log.md` instead of the framework checkout root and ignores per-scenario table rows, so real battery TRIGGER rows surface while the verdict remains WARN-only.
- **Active context baseline reflects the zero-skill fork.** `docs/evals/context-baseline.md` now records the current measured router, zero skill surface, floor, and total, and drops the pre-fork bundled-skill claims; `scripts/context-budget.test.mjs` guards both the measured table and stale wording.

## [0.1.3] - 2027-01-02

Maintenance release removing false ledger-audit findings for retired site paths and generic recurrence vocabulary.

### Changed

- **Payload mirror and measured baselines.** `plugin/scripts/ledger-audit.mjs` stays byte-identical to the canonical module, and the file-budget and enforcement-surface baselines track the ledger-audit guard.

### Fixed

- **Retired site path visual-gate false positives.** `ledger-audit.mjs` applies the visual gate only when a supplied project root still has a `site/` tree, while embedders without a root keep the existing marker-only behavior; pinned by fail-first B3/B4 tests.
- **Generic recurrence vocabulary noise.** The lesson recurrence stoplist excludes the measured generic migration and project terms (`drift`, `pages`, `private`, `purge`, `stale`, `still`, `trust`, `workflow`) while concrete failure classes remain visible; pinned by fail-first P7.

## [0.1.2] - 2027-01-02

Maintenance release removing the upstream-derived site and modernizing GitHub Actions pins.

### Added

- **Weekly GitHub Actions Dependabot updates.** `.github/dependabot.yml` tracks
  GitHub Actions on a weekly schedule with `ci` commit prefixes.

### Changed

- **Pinned GitHub Actions upgrades.** CI and release workflows pin
  `actions/checkout` v7.0.1 and `actions/setup-node` v7.2.0 to full commit SHAs.
- **Measured baseline re-pins.** File-budget and enforcement-surface baselines
  track the removed site/Pages surface and the ci-guard cleanup.

### Removed

- **Bundled site and GitHub Pages deployment.** Removed the upstream-derived
  `site/`, `deploy-pages.yml`, and `site.test.mjs`; CI and decoupling guards no
  longer carry site or Pages paths. GitHub Pages was disabled and the
  deployment workflow was deleted.

### Fixed

- **Dead Pages workflow target.** `ci-guard` treats `deploy-pages` names as
  generic non-CI workflows, pinned by H5.

## [0.1.1] - 2027-01-02

Follow-up release for project-scoped installs and ledger-audit signal quality.

### Changed

- **Recurring-pattern vocabulary filter.** `ledger-audit.mjs` excludes generic
  engineering nouns from recurrence fingerprints while keeping concrete failure
  classes visible, pinned by a fail-first ledger-audit regression.
- **Plugin mirror and runtime sync.** `plugin/scripts/ledger-audit.mjs` stays
  byte-identical to the canonical script, and the enforcement surface plus file
  budget baselines are re-pinned after the filter.
- **Manifest version guard uses the release identity.** The install acceptance
  test now compares the generated manifest against `TRUST_LAYER_VERSION` instead
  of a hardcoded version string.

### Fixed

- **Project-scoped self-install compatibility.** `validate`, `eval`, and
  `context-budget` accept only the exact canonical managed router block in
  `AGENTS.md` through the shared router-sync helper; noncanonical additions
  still fail. `first-run` derives wired hook paths from the installed manifest,
  and the installed runtime is accepted by the repository self-checks.

## [0.1.0] - 2027-01-01

First Trust Layer release line. It ships the trust layer only: verification
gates, guardrail evals, receipts, the append-only ledger, and mechanical hooks,
with zero bundled skills.

### Added

- **Trust-layer CLI without bundled skills.** `scripts/trust-layer.mjs` installs
  a project-owned discipline layer (`init`, `check`, `doctor`, `uninstall`):
  managed router block, git hooks that enforce the evidence/receipt gate, and a
  self-checking runtime under `.trust/trust-layer/`. User skill roots are never
  written.
- **Zero-skill discipline behavior.** Missing runtime/evidence messages name the
  installed helpers, prompt gates inject inline fallback rules instead of asking
  for absent skills, and doctor verifies runtime bytes, hook bodies, plus
  isolated veto/evidence/receipt/consent/prompt/ledger behavior.
- **Bring-your-own workflow documentation.** `docs/trust-layer.md` documents
  trust-layer-only install and add-only `.trust/skills-overlay/` overlays
  validated by `overlay-registry.mjs` and doctor.
- **Active-surface decoupling scan.** `scripts/trust-layer-decoupling.mjs` and
  its fail-first test reject stale skill-bundle claims, stale skill counts,
  legacy chat onboarding, deleted skill-only tooling references, and local
  paths across active docs, site, workflow templates, manifests, and eval
  guides. It also scans every tracked file for private local paths and private
  adopter or hook identifiers.

### Changed

- **Trust-layer positioning.** README, active docs, site, plugin manifests, and
  the changelog lead with verification, guardrail evals, receipts, and the
  ledger. Inline contracts replace every bundled-skill claim; archived history
  lives only under `docs/archive/` and `docs/specs/`.
- **CI and contributor guidance trimmed to the trust-layer surface.** The
  workflow, decoupling self-test, site contract, and CONTRIBUTING guide no
  longer pin deleted skill payloads or skill-only onboarding.
- **History preserved outside active surfaces.** Dated upstream incident notes,
  old eval benchmark records, and the pre-fork changelog moved under
  `docs/archive/`; active docs keep only current trust-layer behavior.

### Fixed

- **Plugin payload ships the trust-layer templates.** `plugin/trust-layer/`
  carries `AGENTS.md` and `WORKFLOW.md`, so
  `node plugin/scripts/trust-layer.mjs init/check/doctor` works from an
  installed plugin payload without a source checkout.
- **Installed runtime doctor and self-check.** Installed `doctor.mjs` and
  `trust-layer.mjs check` verify runtime and hook bytes against integrity pins
  recorded at install instead of comparing the installed payload against itself
  or a missing source-relative template path.
- **Workflow overlays in trust-layer mode.** Installed runtimes carry the
  static overlay anchor catalog, so anchored user overlays validate at session
  start and doctor validates overlays in trust-layer mode, failing on registry
  defects.
- **Doctor behavior probes.** Readiness now probes a real irreversible-action
  veto, the evidence-to-receipt commit path, all five prompt inline fallbacks,
  consent off/on behavior, and ledger overwrite rejection.
- **Tracked files contain no private local paths.** Archived proof records,
  source comments, fixtures, and generated mirrors use generic paths and sample
  names instead of maintainer machine paths or private workspace identifiers;
  the decoupling gate scans every tracked file for those markers.

### Security

- **Symlinked git exclude refusal.** `init` and `uninstall` reject
  `.git/info/exclude` paths that escape the project or contain a symlink,
  preventing writes to a symlink target outside the project. Previous hook paths
  also reject symlinked segments.

### Upgrade notes

- Refresh reports legacy v1.1.0 local hardening patches as installer-owned and
  obsolete; deliberate customization is preserved and named for merge or
  removal. Adopters should use the trust-layer CLI or refreshed adapters.
- Plugin payload guard and static overlay anchors work with zero skill files.

[Unreleased]: https://github.com/nadiwerk/trust-layer/compare/v0.1.4...HEAD
[0.1.4]: https://github.com/nadiwerk/trust-layer/compare/v0.1.3...v0.1.4
[0.1.3]: https://github.com/nadiwerk/trust-layer/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/nadiwerk/trust-layer/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/nadiwerk/trust-layer/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/nadiwerk/trust-layer/releases/tag/v0.1.0
