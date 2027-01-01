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
