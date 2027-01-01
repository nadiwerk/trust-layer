# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

This fork ships a trust layer only. Upstream release history from before the
purge is preserved in [docs/archive/CHANGELOG-upstream.md](docs/archive/CHANGELOG-upstream.md).

## [Unreleased]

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

## [1.2.4] - 2026-12-30

Fork baseline attributable to upstream trust-no-agent v1.2.4. This fork ships
the trust layer only: verification gates, guardrail evals, receipts, the
append-only ledger, and mechanical hooks, with zero bundled skills.

### Added

- Trust-layer-only installer and CLI (`scripts/trust-layer.mjs`) with managed
  `.trust/trust-layer/` runtime integrity pins.
- Plugin payload guard and static overlay anchors that work with zero skill
  files.

### Changed

- Root and plugin routers are inline trust-layer templates. All skill payload
  trees, mirrors, lockfiles, skill docs, and legacy chat onboarding paths are
  removed.
- Active docs, site, manifests, CI, and tests rewritten for the zero-skill
  product contract; historical upstream artifacts archived.

### Upgrade notes

- Refresh reports legacy v1.1.0 local hardening patches as installer-owned and
  obsolete; deliberate customization is preserved and named for merge or
  removal. Adopters should use the trust-layer CLI or refreshed adapters.

[Unreleased]: https://github.com/nadiwerk/trust-no-agent/compare/v1.2.4...HEAD
[1.2.4]: https://github.com/nadiwerk/trust-no-agent/releases/tag/v1.2.4
