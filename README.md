<p align="center">
  <a href="https://github.com/nadiwerk/trust-layer/actions/workflows/ci.yml"><img src="https://github.com/nadiwerk/trust-layer/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT"></a>
</p>

# Trust Layer

Your agent says "done." But did it **prove** it, mechanically, instead of
trusting the model's tone?

Trust Layer is a **trust layer** for AI coding agents. It installs the
verification boundary around whatever workflow you already use, with zero
bundled skills and no default workflow. It answers the questions that arrive
after a confident "done":

1. **"Is it actually correct?"** Every completion claim must carry fresh
   verification evidence. A commit without it is rejected when project hooks
   are installed and proof commands are declared.
2. **"What happens next?"** Every work unit closes with a four-block receipt
   that names the next concrete step.
3. **"Why does the same bug keep returning?"** Guardrail evals turn discovered
   failures into permanent tests and rules, so a fix outlives the session.
4. **"Can I trust the agent with risky actions?"** Configured irreversible
   actions are denied before they run until fresh evidence exists; Iron Law 4
   still leaves the authorization decision with you.

Built for developers who run coding agents daily, and have been burned by a
confident "done" that was not verified.

## Install

Get a working verification boundary in one step, without changing your
workflow. Requirements: a git project and Node. Zero runtime dependencies.
From a checkout:

```bash
node scripts/trust-layer.mjs init --project /path/to/your-project
node scripts/trust-layer.mjs check --project /path/to/your-project
node scripts/trust-layer.mjs doctor --project /path/to/your-project
node scripts/trust-layer.mjs uninstall --project /path/to/your-project
```

`init` wires `.trust/trust-layer/`, a managed `AGENTS.md` block, and project
hooks via `core.hooksPath`. Add your project's proof commands to that block so
commits are checked against the verification you actually trust; until then,
the gate fails closed and `doctor` reports partial readiness. Other harness and
plugin details live in [docs/installation.md](docs/installation.md).

## Bring your own workflow

Keep the workflow you already use and add only the steps you need. Trust Layer
bundles no workflow, never edits your existing workflow files, and never
relaxes a gate.

- **No lock-in** — any workflow or agent setup works alongside the trust layer;
  you are not forced into a built-in process.
- **Extend without touching core** — add your own steps through an add-only
  overlay at `.trust/skills-overlay/<name>/SKILL.md`. Overlays add steps and
  never replace or weaken a gate.
- **Automatic when it matters** — connect an overlay to a canonical contract
  anchor, or trigger it with keywords or `/name`; it only adds bounded context
  when relevant.
- **Safe by default** — malformed overlays fail open for the session and are
  reported by `doctor`, so a broken add-on never blocks your work.

## The verification loop

Every unit follows the same five stages, so a done claim always leaves
evidence you can inspect. You get fewer silent failures, a record another
session can pick up, and permanent guards against repeat bugs.

```mermaid
flowchart TD
    C["1. Claim<br/>name files, behavior, commands"] --> V["2. Verify<br/>run declared proof fresh"]
    V --> R["3. Receipt<br/>Verdict / Evidence / Open / Next"]
    R --> L["4. Ledger<br/>append the record"]
    L --> E["5. Guardrail eval<br/>turn the failure into a check"]
    E -.->|"next unit"| C
    V -->|"not verified"| X["Denied<br/>run the proof"]
    X --> V
    R --> G["Commit gate / action veto"]
    G -->|"fresh"| OK["Landed"]
    G -->|"missing or stale"| X
```

| Stage | What you get |
|---|---|
| **Claim** | A clear statement of what changed and which commands prove it, instead of a vague progress report. |
| **Verify** | Fresh proof from this session; a failing expectation before behavior code, a visible red run, and blocked risky actions until proof exists. |
| **Receipt** | A compact close you can audit: **Verdict** (constraints, freshness, scope, subject, fail-first evidence), **Evidence** (commands, exit codes, observed output), **Open** (what remains unverified), and **Next** (one concrete forward arrow). |
| **Ledger** | The receipt is validated and appended with the local date, so work survives compaction and fresh sessions. |
| **Guardrail eval** | A discovered failure becomes a permanent test or rule, so the same bug cannot return silently. |

## The Iron Laws

Four non-negotiable rules protect you from confident guesswork, skipped tests,
stale evidence, and unauthorized risky actions:

```
NO ACTING until the user confirms shared understanding.
NO PRODUCTION CODE WITHOUT A FAILING TEST FIRST.
NO "DONE" CLAIM WITHOUT FRESH VERIFICATION EVIDENCE; improvement claims need baseline → after.
NO EXPENSIVE, IRREVERSIBLE, OR SHARED-SYSTEM ACTION WITHOUT EXPLICIT HUMAN SIGN-OFF.
```

### What is mechanical and what is procedural

You can see exactly what is enforced and what stays a human or agent
commitment, so nothing here is sold as proof it cannot provide.

| Iron Law | What Trust Layer actually enforces |
|---|---|
| Shared understanding | Prompt and floor state the rule; no shipped gate can prove agreement. |
| Failing test first | The receipt records a fail-first statement and fresh test evidence at gate boundaries; red-before-green history is not reconstructed. |
| Fresh verification before done | With hooks installed and proof commands declared, commit and configured irreversible-action vetoes check fresh evidence and receipt shape; claims older than 14 days are stale. |
| Human sign-off | The operator decides; the tool vetoes configured risky actions, but does not prove approval. |

`fast`, `full`, and `loop` are design vocabulary only; no mode classifier or
mode gate ships. See [docs/design.md](docs/design.md) for the full table and
remaining gaps.

## The enforcement layer

These parts hold your boundary even when the model does not cooperate:

- **No unproven commits** — project hooks reject commits without fresh evidence
  and a valid newest receipt when proof commands are declared.
- **Risky actions stopped before they run** — wired harness adapters deny
  configured irreversible actions when evidence is missing or stale, naming
  `record-test-evidence.mjs` as the door.
- **Context that survives compaction** — installed hooks re-inject the floor
  and route contract context; overlays add steps without relaxing a gate.
- **A ledger nobody can clobber** — shell appends and overwriting writes are
  guarded for both documented ledger paths; malformed claim appends are
  rejected before they gate work.
- **Proof the install works** — `doctor` checks wiring, probes deny and allow
  behavior, rejects tampered runtime or hook bytes, and reports partial
  readiness.
- **Self-auditing guardrails** — fail-first tests and CI pin the gates, router,
  adapter parity, and enforcement-surface ceiling.

## The ledger

Never lose the thread when a session compacts or a new agent takes over.
Receipts and decisions append to the resolved project ledger:
`.trust/progress.txt` is preferred when both exist, otherwise root
`progress.txt` is used, with `.trust/progress.txt` as the default. It is
append-only and private by default, and the bridge and guards resolve the same
preferred path.

## Guardrail evals

You can trust the gates because the trust layer audits itself with checks that
can fail:

```bash
node scripts/validate.mjs              # structure, templates, zero skill payloads
node scripts/eval.mjs                  # router and guardrail rules pinned by checks that can fail
```

The full local CI suite replays these plus isolated zero-skill project and
HOME tests and doctor probes covering commit denial, receipt enforcement,
runtime tamper rejection, symlink refusal, overlay validation, and ledger
append-only refusal. CI pins parser cover, adapter drift, payload sync, secret
hygiene, dependency drift, file budgets, and an enforcement-surface ceiling:
**a trust layer that does not audit itself is marketing.**

## Honest limits

Know exactly what you are getting, with no false confidence:

- **Testability, not intent.** Gates force claims and specs to be testable, not
  true; wrong intent remains possible, just cheaper to catch.
- **Trustworthy record, cooperative agent.** A cooperative agent can still
  write a false procedural statement; gates enforce only the boundaries they
  can observe.
- **Live proof is scoped.** Trust-layer-only installs stay
  `liveHostProof: unattested` until attached to a real two-sided host session
  and attested. Harness rows without live proof stay documented as such.
- **Proof commands are required.** An install without declared proof commands
  fails closed at commit and reports partial readiness; there is no hidden
  allowlist fallback.

## Docs and project

Go deeper when you need setup details, design rationale, harness support, or a
security path:

- [docs/trust-layer.md](docs/trust-layer.md) — trust-layer-only install and behavior
- [docs/installation.md](docs/installation.md) — CLI, overlays, plugin, bridge runbook
- [docs/design.md](docs/design.md) — positioning, Iron Laws, mechanical boundary
- [docs/compatibility.md](docs/compatibility.md) — harness capability matrix
- [SECURITY.md](SECURITY.md), [CONTRIBUTING.md](CONTRIBUTING.md)

## Contributing

Your contributions keep the same proof standard users rely on. Work only
counts when it exits zero; hook setup and commit conventions live in
[CONTRIBUTING.md](CONTRIBUTING.md), and security issues go through the private
path in [SECURITY.md](SECURITY.md).

## License

MIT. Free to use, modify, and ship in your daily work.
