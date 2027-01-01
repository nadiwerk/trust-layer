<p align="center">
  <img src="assets/logo-readme.png" alt="Trust Layer" width="420">
  <br>
  <a href="https://github.com/nadiwerk/trust-layer/actions/workflows/ci.yml"><img src="https://github.com/nadiwerk/trust-layer/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT"></a>
</p>

# Trust Layer

**A trust layer for AI coding agents: make "done" prove itself.**

Trust Layer is a trust-layer-only product. It ships zero bundled skills and
installs the verification boundary around whatever workflow you already use:
fresh evidence, four-block receipts, an append-only ledger, and guardrail
evals that prove the gates fire.

It is for teams and developers who run coding agents daily and need a
mechanical answer to one question: **is the claim actually verified?**

## What it does

| Job | In practice |
|---|---|
| **Verification gates** | Declared proof commands must produce fresh evidence before commit; configured irreversible actions are vetoed when evidence is missing or stale. |
| **Four-block receipts** | Every unit closes with Verdict / Evidence / Open / Next, carrying per-claim evidence rather than a blanket "all good". |
| **Append-only ledger** | Receipts and decisions append to `.trust/progress.txt` or root `progress.txt`, surviving compaction and fresh sessions. Malformed claim appends are rejected before they gate work. |
| **Guardrail evals** | Doctor probes and fail-first tests prove the gates deny and allow; the runtime is checked against integrity pins recorded at install. |

## Positioning: trust layer, not a workflow bundle

- **Zero bundled skills.** The repository carries no skill payloads and no chat onboarding command. The canonical contracts work from inline fallback rules.
- **Bring your own workflow.** Your existing skills and skill roots stay read-only. Add steps through add-only overlays under `.trust/skills-overlay/<name>/SKILL.md`; overlays never relax a gate.
- **Mechanical where it matters.** Installed project hooks enforce receipt/evidence requirements when proof commands are declared. Wired harness adapters enforce the configured veto. Everything else is stated as procedural, not sold as mechanical.
- **Honest scope.** No shipped gate proves shared understanding, red-before-green history, or genuine human sign-off. Those remain operator and agent commitments; see [docs/design.md](docs/design.md).

## Install

Requirements: a git project and Node. Zero runtime dependencies.

### Trust-layer CLI (no skills needed)

From a checkout of this repository:

```bash
node scripts/trust-layer.mjs init --project /path/to/your-project
node scripts/trust-layer.mjs check --project /path/to/your-project
node scripts/trust-layer.mjs doctor --project /path/to/your-project
node scripts/trust-layer.mjs uninstall --project /path/to/your-project
```

Declare at least one proof command in the project's `AGENTS.md` before the
first commit:

```proof-commands
node --test
```

The receipt gate validates only commands the project declares. A fresh install
without proof commands fails closed at commit time, and `doctor` reports
partial readiness (`receipt-gates` missing) until one is declared. `doctor`
also probes the installed hook behavior, rejects tampered runtime or hook
bytes, and validates overlays by name.

`init` owns `.trust/trust-layer/`, a marked block in `AGENTS.md`, and project
git hooks via `core.hooksPath`. The installed runtime is the import closure of
the CLI, hook, doctor, and recovery commands, excluding legacy installer
modules. It never writes user skill roots or plugin caches.

### Optional plugin adapters

Plugin payloads ship the same trust-layer CLI, templates, and hook manifests
with no skill payloads. The plugin package id remains `trust-no-agent` while
the repository is `nadiwerk/trust-layer`.

Claude Code:

```bash
claude plugin marketplace add nadiwerk/trust-layer
claude plugin install trust-no-agent@trust-no-agent
```

Codex:

```bash
codex plugin marketplace add nadiwerk/trust-layer
codex plugin add trust-no-agent@trust-no-agent
```

GitHub Copilot uses `plugin/copilot/plugin.json` and `plugin/copilot/AGENTS.md`.
Other harnesses can wire the CLI hooks described in
[docs/installation.md](docs/installation.md); per-harness guarantees are in
[docs/compatibility.md](docs/compatibility.md).

## The verification loop

Every unit travels the same path: **claim → verify → receipt → ledger → eval**.

1. **Claim** — Name the changed files, behavior, and commands. No vague progress report is a completion.
2. **Verify** — Run the declared proof command fresh. A failing test expectation comes before behavior code; a red run stays visible; commit and configured irreversible actions need fresh evidence.
3. **Receipt** — Close with four blocks:
   - **Verdict** — what is claimed, with constraints, freshness, scope, subject, and fail-first evidence.
   - **Evidence** — commands, exit codes, and observed output.
   - **Open** — what remains or is unverified.
   - **Next** — one concrete forward arrow.
4. **Ledger** — Append the receipt with the bridge:

   ```bash
   node .trust/trust-layer/runtime/scripts/record-receipt.mjs \
     --claim "what changed" \
     --run "<declared proof command>" \
     --loaded "expect-fail, root-cause, receipts" \
     --next "<next step>"
   ```

   The bridge executes the cited gates itself, validates the receipt, writes the local calendar date, and appends to the resolved ledger (`.trust/progress.txt` preferred when both exist, otherwise root `progress.txt`). Direct shell appends and clobbering writes are guarded for both documented ledger paths.
5. **Guardrail eval** — Turn discovered failures into tests and rules so the same failure cannot return silently.

The loop is intentionally small. It turns "trust me" into a record another
session can inspect.

## Mechanical boundary

| Iron Law | What the trust layer actually enforces |
|---|---|
| Shared understanding | Prompt/floor states the rule; no gate can prove agreement. |
| Failing test first | Receipt records a fail-first statement and fresh test evidence at gate boundaries; red-before-green history is not reconstructed. |
| Fresh verification before done | With hooks installed and proof commands declared, commit and configured irreversible-action vetoes check fresh evidence and receipt shape; claims older than 14 days are stale. |
| Human sign-off | Operator decides; the tool vetoes configured risky actions, but does not prove approval. |

`fast`, `full`, and `loop` are design vocabulary only; no mode classifier or
mode gate ships. See [docs/design.md](docs/design.md) for the full table and
remaining gaps.

## Guardrail evals

The repository is held to the same standard:

```bash
node scripts/validate.mjs              # structure, inline templates, zero skill payloads
node scripts/eval.mjs                  # router and guardrail rules pinned by checks that can fail
node scripts/tna-ci.mjs --compact      # replay the full local CI suite
```

Beyond those commands, isolated zero-skill project/HOME tests and doctor
probes cover commit denial, receipt enforcement, runtime tamper rejection,
symlink refusal, overlay validation, and ledger append-only refusal. CI pins
parser cover, adapter drift, payload sync, secret hygiene, dependency drift,
file budgets, and an enforcement-surface ceiling: **a trust layer that does
not audit itself is marketing.**

## Bring your own workflow

No workflow is bundled. Any existing workflow or skill collection works
alongside the trust layer. To join your steps to a canonical contract, add an
add-only overlay at `.trust/skills-overlay/<name>/SKILL.md`:

```markdown
---
name: error-forensics
extends: root-cause/Phase-1
role: insert-after
triggers: crash, stack trace
---
# error forensics
Add a reproduction capture step before changing code.
```

- **`extends`** names an anchor in `trust-layer/overlay-anchors.json` (the five inline contracts), or is omitted for explicit-only overlays listed by name.
- **`role`** is optional: `insert-before`, `insert-after`, or `wrap` only. Overlays add steps and never relax a gate.
- **`triggers`** are optional; absent means explicit `/name` invocation only. Anchored overlays append their body as `user:` add-only steps after the canonical floor; triggers or `/name` route a bounded excerpt into prompt context.
- Malformed overlays are fail-open for the session and reported by name by `doctor`; missing skills never block work because the inline contracts stand.

User skill roots are never written to. The installers only touch files named in
`.trust/trust-layer/manifest.json`, the managed router block, and project hook
configuration.

## Inline contracts

These names remain anchor and prompt-gate protocols; each works without an
installed skill:

- **MANDATORY:** `expect-fail` (failing expectation first), `root-cause` (reproduce and isolate before fixing), `receipts` (fresh evidence and four-block close before done/commit/PR).
- **Recommended:** `pr-flow` (problem-first PRs, correct base, required checks, authorized merge), `roast-my-code` (read-only audit with baseline, findings before edits, before/after proof after approval).

## Honest limits

- **Testability, not intent.** Gates force claims and specs to be testable, not true; wrong intent remains possible, just cheaper to catch.
- **Trustworthy record, cooperative agent.** A cooperative agent can still write a false procedural statement; gates enforce only the boundaries they can observe.
- **Live proof is scoped.** Trust-layer-only installs stay `liveHostProof: unattested` until attached to a real two-sided host session and attested. Harness rows without live proof stay documented as such.
- **Proof commands are required.** An install without declared proof commands fails closed at commit and reports partial readiness; there is no hidden allowlist fallback.

## Docs and project

- [docs/trust-layer.md](docs/trust-layer.md) — trust-layer-only install and behavior
- [docs/installation.md](docs/installation.md) — CLI, overlays, plugin, bridge runbook
- [docs/design.md](docs/design.md) — positioning, Iron Laws, mechanical boundary
- [docs/compatibility.md](docs/compatibility.md) — harness capability matrix
- [SECURITY.md](SECURITY.md), [CONTRIBUTING.md](CONTRIBUTING.md), [NOTICE.md](NOTICE.md)

MIT licensed. Built for daily use, released for everyone who runs coding agents.
