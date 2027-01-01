<p align="center">
  <img src="assets/logo-readme.png" alt="trust-no-agent" width="480">
  <br>
  <a href="https://github.com/nadiwerk/trust-no-agent/actions/workflows/ci.yml"><img src="https://github.com/nadiwerk/trust-no-agent/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT"></a>
</p>

Your agent says "done." Make it **prove it** — mechanically, not by
trusting the model's tone.

trust-no-agent is a **trust layer** for AI coding agents. It does four jobs:

1. **Verification** — every "done" claim needs fresh evidence. Missing
   evidence blocks the commit gate, and the harness adapters veto push,
   publish, and recursive delete. Human sign-off stays with you.
2. **Guardrail evals** — the trust layer proves itself: doctor behavior
   probes and fail-first evals show the gates actually deny and allow. A
   rule that only exists in prose is not trusted.
3. **Receipts** — every work unit closes with a four-block receipt:
   Verdict / Evidence / Open / Next. No vague progress reports.
4. **Ledger** — receipts append to a private, gitignored ledger
   (`.trust/progress.txt`), so decisions, handoff, and lessons survive
   compaction and fresh sessions. Recurring failures become rules.

Built for developers who run coding agents daily — and have been burned
by a confident "done" that wasn't.

## Install

### Trust layer only (no bundled skills)

From this repository, install the discipline layer into any git project
without copying or requiring any skill catalog:

```bash
node scripts/trust-layer.mjs init --project /path/to/your-project
node scripts/trust-layer.mjs check --project /path/to/your-project
node scripts/trust-layer.mjs doctor --project /path/to/your-project
node scripts/trust-layer.mjs uninstall --project /path/to/your-project
```

Declare at least one proof command in the project's `AGENTS.md` before the
first commit, because the receipt gate only validates commands the project
declares:

````markdown
```proof-commands
node --test
```
````

A fresh install without proof commands fails closed at commit time, and
`doctor` reports partial readiness instead of claiming the receipt gate is
bound.

The installer manages `.trust/trust-layer/`, a marked block in `AGENTS.md`,
and project git hooks through `core.hooksPath`. It never writes user skill
roots or plugin caches, and the installed runtime excludes the legacy skill
installer modules. The five canonical contracts work inline with zero skills
installed. To bring your own workflow, add add-only overlays under
`.trust/skills-overlay/<name>/SKILL.md` (see
[Trust-layer-only install](docs/trust-layer.md)); anchored overlay bodies are
appended as user steps after the canonical floor, overlay triggers (or an
explicit `/<name>`) route a bounded excerpt into prompt context, and `doctor`
validates them and reports defects by name.

### Optional plugin install (mechanical harness hooks)

The shipped plugin payloads carry the trust-layer CLI, templates, and hook
manifests. They ship **no skill payload and no chat onboarding command**;
the same verification gates, receipts, ledger, and inline contracts apply.

**Claude Code**

```bash
claude plugin marketplace add nadiwerk/trust-no-agent
claude plugin install trust-no-agent@trust-no-agent
```

**Codex**

```bash
codex plugin marketplace add nadiwerk/trust-no-agent
codex plugin add trust-no-agent@trust-no-agent
```

**GitHub Copilot** — install the `plugin/copilot/` package; its router is
`plugin/copilot/AGENTS.md` and its manifest is `plugin/copilot/plugin.json`.

**Any other harness** — wire the project with the trust-layer CLI above, or
copy the shipped hook adapters described in
[docs/installation.md](docs/installation.md). Per-harness guarantees and
limitations: [docs/compatibility.md](docs/compatibility.md).

## Bring your own workflow

The trust layer works with **any** workflow. Skills you already have —
your own, or collections like
[mattpocock/skills](https://github.com/mattpocock/skills),
[obra/superpowers](https://github.com/obra/superpowers),
[addyosmani/agent-skills](https://github.com/addyosmani/agent-skills), or
[pstack](https://github.com/cursor/plugins/tree/main/pstack) — stay in your
own skill roots, read-only. Add add-only overlays under
`.trust/skills-overlay/<name>/SKILL.md` when you want their steps joined to a
canonical contract: the session floor appends their body as user steps after
the canonical text, and triggers or `/<name>` route a bounded body excerpt
into prompt context. Verification gates, guardrail evals, receipts, the
ledger, and the consent gate apply regardless of which workflow produced the
code.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/trust-layer-overview.dark.png">
  <img src="assets/trust-layer-overview.light.png" alt="Trust layer overview: any workflow passes engagement criteria, inline contracts, receipt enforcement, and the TNA gates plus veto before landing; denied claims loop back to re-verify">
</picture>

## Inline contracts

No workflow is bundled. These contract names remain anchor and prompt-gate
protocols, and each works from inline rules when no user skill is installed:

- **`expect-fail`** (MANDATORY) — write the failing expectation first, observe
  the failure for the right reason, then make the minimum change green.
- **`root-cause`** (MANDATORY) — reproduce, isolate the cause with evidence,
  fix the cause, rerun the failing check.
- **`receipts`** (MANDATORY) — no done or shipped claim without fresh
  verification evidence and a recorded four-block close.
- **`pr-flow`** (recommended) — problem-first pull requests, correct base,
  required checks green, merge only with sign-off.
- **`roast-my-code`** (recommended) — read-only audit with a measured
  baseline, findings reported before edits, before/after proof after approval.

Small work skips ceremony but never the gates.

## The core loop

Most agent workflows stop at output. This one stops at a **proof boundary**.
Every unit of work travels the same loop — **claim → verify → receipt →
ledger → guardrail evals**:

| Stage | What happens |
|---|---|
| **claim** | The agent names what changed — specific files and commands, never a vibe of progress. |
| **verify** | Tests, commands, or rendered results check the claim fresh in this session; missing evidence blocks irreversible actions. |
| **receipt** | The outcome is recorded: what passed, what failed, what stays open — visible in chat, appended to the ledger. |
| **ledger** | The durable record survives compaction and fresh sessions; handoff resumes from evidence, not partial memory. |
| **guardrail evals** | Accepted findings become rules, and evals prove the gates still fire; the same failure cannot silently recur. |

The point is not ceremony. It is to make the expensive failure visible while
it is still cheap to change ([docs/design.md](docs/design.md)).

## The iron laws

```
NO ACTING until the user confirms shared understanding.
NO PRODUCTION CODE WITHOUT A FAILING TEST FIRST.
NO COMPLETION CLAIMS WITHOUT FRESH VERIFICATION EVIDENCE; IMPROVEMENT CLAIMS ALSO NEED BASELINE -> AFTER.
NO EXPENSIVE, IRREVERSIBLE, OR SHARED-SYSTEM ACTION WITHOUT EXPLICIT HUMAN SIGN-OFF.
```

The router states the three mandatory contracts inline so a missing skill
never blocks the work. Mechanical hooks, the prompt gate, the commit gate,
and doctor behavior probes enforce the parts that must not depend on the
model choosing to comply.

**What is actually mechanical:** project git hooks enforce the receipt and
evidence gates on commits when proof commands are declared and the hooks are
installed; the plugin and copied harness adapters enforce the configured
irreversible-action veto on harnesses that fire their hooks. No shipped gate
proves shared understanding (Law 1), red-before-green history (Law 2), or
that a human actually signed off (Law 4): the prompt gate injects the inline
contracts, the receipt records a fail-first/verification statement, and the
ledger/doctor expose gaps, but a cooperative agent can still write a false
statement. Law 3's freshness and receipt checks apply at the enforced gate
boundary, not to every chat sentence on an unwired harness. The `fast` /
`full` / `loop` modes are design vocabulary only; no production mode
classifier or mode gate ships.

## The enforcement layer

The parts that never depend on the model choosing to comply:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/trust-layer-enforcement.dark.png">
  <img src="assets/trust-layer-enforcement.light.png" alt="Enforcement layer map: incoming work through engagement criteria, inline contracts, receipt enforcement, and TNA gates; ledger, hooks, gate UX, CI, doctor, and sync-payloads feed back into the gates">
</picture>

- **Veto** — irreversible actions are denied, not discouraged: `git commit`,
  `git push`, `npm publish`, `rm -rf` are blocked until fresh test evidence
  exists, and the denial names `record-test-evidence.mjs --run` as the door.
  Upstream adapter evidence records live deny-then-allow proofs on **8
  harnesses** — OpenCode, Claude Code, Codex, OMP, Pi, DeepSeek Harness, Devin,
  Antigravity CLI — each with deny-then-allow receipts
  ([docs/compatibility.md](docs/compatibility.md)); platform and shell states:
  [docs/platform-matrix.md](docs/platform-matrix.md). A trust-layer-only install
  starts `liveHostProof: unattested` and claims no live row until its own proof
  is recorded.
- **Receipt enforcement** — a "done" claim without a valid receipt is
  rejected at commit time; cited commands must be repo gates, and claims
  older than 14 days are stale by computation.
- **Hooks** — the discipline floor re-injects after compaction; a prompt
  classifier routes test/bug/done work to the inline mandatory contract.
- **Gate UX** — `tna-ci` replays the whole CI suite locally; opt-in, zero
  standing cost.
- **Session forensics** — opt-in, read-only, project-scoped summary of local
  Claude Code and Codex session logs, redacted and network-free
  ([docs/session-forensics.md](docs/session-forensics.md)).
- **Doctor** — one command verifies the install is actually wired, not just
  recited.

## The verification gates

The framework holds itself to the same standard it sells. Four commands are
the minimum boundary any change here must cross:

```bash
node scripts/validate.mjs        # structure: inline templates, zero skill payloads, ownership
node scripts/eval.mjs            # discipline: router rules pinned by checks that can fail
node scripts/tickets.test.mjs    # tickets: the ticket-graph validator behaves as specified
node scripts/doctor.test.mjs     # doctor: the install self-check behaves as specified
```

Beyond the core four, CI runs four jobs covering guardrail evals, harness
adapters, trust-layer runtime behavior, payload drift, secrets, dependency
drift, plan-vs-actual drift, and release guards. Every rule in the router is
pinned by a check that was proven able to fail; parse pins must prove they can
match anything at all; the enforcement scripts themselves sit under a growth
ceiling. A trust layer that does not audit itself is marketing — this one is
measured, on itself first.

## Guardrail evals

The evals exist so you can check the framework, rather than trust it — and
prove the trust layer's own gates fire.

- **The gates are exercised, not described.** Isolated zero-skill projects and
  HOMEs prove commit denial, receipt enforcement, runtime tamper rejection,
  symlink refusal, overlay validation, and the doctor's behavior probes.
- **The router contracts are pinned mechanically.** `validate.mjs` and
  `eval.mjs` fail on dropped inline rules, missing templates, or any
  reintroduced skill payload. The guardrail is executable, not aspirational.
- **Every failure becomes a test.** Real failures are turned into regression
  tests and hidden cases where applicable, so the same mistake is caught the
  next time it appears.
- **It costs you nothing per task.** The evals never enter your agent's
  context and never ship in the plugin: the always-on surface is budgeted and
  pinned separately, and an adopter who never runs an eval loses no enforcement.

## Receipts and ledger

Every completed unit closes with a four-block receipt — Verdict / Evidence /
Open / Next — in chat, and is appended to a private, gitignored ledger
(`.trust/progress.txt`) — append-only, one dated entry per unit. The receipt
closes the unit for the human; the ledger is the memory that survives
compaction and fresh sessions: work resumes from the record, never from
partial memory. Recovered findings become router rules — gated, scoped,
reversible ([docs/rule-inheritance.md](docs/rule-inheritance.md)). The core
ships as markdown templates with zero-dependency Node gates and hooks. It works
on any harness that reads `AGENTS.md`.

## Honest limits

- **It verifies testability, not intent.** The gates force specs and claims to
  be *testable*, not *true* — wrong intent stays possible, only cheap to catch.
- **It does not make a weak model strong.** It catches silent failures and
  forbids dishonest claims; output quality still comes from the model.
- **It does not enforce itself.** Router rules are text; what never depends on
  the model is the mechanical layer above — hooks, CI, the doctor, and the
  trust-layer CLI commit gate.
- **Live proof is scoped.** Upstream adapter evidence records eight harness
  live rows; a trust-layer-only install stays `liveHostProof: unattested`
  until its own two-sided proof is recorded. Any harness without a live row
  stays marked doc-first until one fires.

## Contributing

Work only counts when it exits zero — contributions included. The hooks
setup and the commit conventions live in
[CONTRIBUTING.md](CONTRIBUTING.md); security issues via the private path
in [SECURITY.md](SECURITY.md).

## License

MIT — built for our own daily work, released for everyone who runs coding
agents.

**Attribution.** Parts of the design lineage trace to MIT-licensed
agent-skill collections by Jesse Vincent, Matt Pocock, and Addy Osmani —
what was borrowed, what was rewritten, and what is entirely ours is
recorded in [NOTICE.md](NOTICE.md), backed by a measured provenance audit.
