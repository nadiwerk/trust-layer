# Trust-layer-only install

This repository's trust-layer CLI installs the discipline layer alone into an
existing git project. It never writes skill directories, plugin caches, or the
user's existing skills. The five canonical contracts run from inline fallback
rules, so the install works with zero skills present.

```bash
node <trust-no-agent>/scripts/trust-layer.mjs init --project /path/to/project
node <trust-no-agent>/scripts/trust-layer.mjs check --project /path/to/project
node <trust-no-agent>/scripts/trust-layer.mjs doctor --project /path/to/project
node <trust-no-agent>/scripts/trust-layer.mjs uninstall --project /path/to/project
```

The installer owns `.trust/trust-layer/`, a marked block in `AGENTS.md`, and
project git hooks through `core.hooksPath`. Its manifest records integrity hashes
of the installed runtime and hooks; both `check` and `doctor` reject altered
bytes. Hooks resolve the project root, so enforcement works from any
subdirectory.

Plugin payloads ship the same CLI and `trust-layer/` templates under
`plugin/scripts/` and `plugin/trust-layer/`, so
`node <plugin-root>/scripts/trust-layer.mjs <command> --project <dir>` works
from the plugin install path without a source checkout.

## What the trust layer proves

- **Verification** — `doctor` probes real behavior in an isolated project:
  the installed hook's destructive-action veto, commit denial without evidence,
  receipt enforcement, prompt inline fallbacks, consent on/off, and ledger
  append-only refusal. Missing evidence or a tampered runtime blocks the gate.
- **Guardrail evals** — tests prove the guardrails fire against tampered
  runtime bytes, inert hooks, symlinked excludes, and invalid overlays; the
  installed runtime is checked against the integrity pins recorded at install.
- **Receipts and ledger** — each work unit closes with Verdict / Evidence /
  Open / Next and appends to `.trust/progress.txt`; malformed claims are
  rejected before they can gate a commit.
- **Bring your own workflow** — user skill roots are read-only; add-only
  overlays join the canonical floor and never relax a gate.

A trust-layer-only install starts with `liveHostProof: unattested`; its own
live-host proof is recorded separately and is never inferred from upstream
adapter evidence.

## Bring your own workflow

Your existing skills or workflow can join the floor without modifying the trust
layer. Add an add-only overlay at `.trust/skills-overlay/<name>/SKILL.md`:

```yaml
---
name: error-forensics
extends: root-cause/Phase-1
role: insert-after
triggers: error, crash, stack trace
---
```

- `role` supports `insert-before`, `insert-after`, and `wrap`; `replace`,
  `remove`, and `skip` are rejected because overlays may add steps, never relax
  a gate.
- Overlays are appended after the canonical floor and marked `user:`. They are
  validated by both `overlay-registry.mjs` and `doctor`; a malformed overlay is
  reported by name and makes `doctor` fail. Missing skills never block install.
- User skill roots remain read-only; delete the overlay directory to remove the
  customization.

See [Overlay composition](installation.md#overlay-composition-your-skills-join-the-floor)
for the full overlay rules.
