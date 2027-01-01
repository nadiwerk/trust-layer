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
   evidence blocks the commit gate, and the upstream harness adapters veto
   push, publish, and recursive delete. Human sign-off stays with you.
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

The installer manages `.trust/trust-layer/`, a marked block in `AGENTS.md`,
and project git hooks through `core.hooksPath`. It never writes user skill
roots or plugin caches. The five canonical contracts work inline with zero
skills installed. To bring your own workflow, add add-only overlays under
`.trust/skills-overlay/<name>/SKILL.md` (see
[Trust-layer-only install](docs/trust-layer.md)); `doctor` validates them and
reports defects by name.

### Optional upstream plugin bundle (automatic harness hooks + skill bundle)

The upstream plugin paths below ship the trust layer's hook manifests alongside
the optional 10-skill workflow; harnesses that load those hooks enforce the
boundary automatically, and `/setup-tna` handles the rest. The verification
gates, receipts, and ledger are the same as the trust-layer-only path.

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

**Any other harness**

```bash
npx skills add nadiwerk/trust-no-agent
```

Then type **`/setup-tna`** in your chat session — the agent asks for your
consent, copies the router into the project root, asks which workflow you
use, and closes with a doctor-lite proof. Merge paths, manual fallback,
per-harness guarantees: [docs/installation.md](docs/installation.md).

## Bring your own workflow

The trust layer works with **any** workflow. Skills you already have —
your own, or collections like
[mattpocock/skills](https://github.com/mattpocock/skills),
[obra/superpowers](https://github.com/obra/superpowers),
[addyosmani/agent-skills](https://github.com/addyosmani/agent-skills), or
[pstack](https://github.com/cursor/plugins/tree/main/pstack) — install alongside
TNA, and verification gates, guardrail evals, receipts, the ledger, and the
consent gate apply regardless of which workflow produced the code.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/trust-layer-overview.dark.png">
  <img src="assets/trust-layer-overview.light.png" alt="Trust layer overview: any workflow passes engagement criteria, mandatory skills, receipt enforcement, and the TNA gates plus veto before landing; denied claims loop back to re-verify">
</picture>

## The chain

The built-in workflow — use it if you don't have one, or skip it and
bring your own:

```
breakpoint → slice-it → make-it-so → roast-my-code → receipts
```

Bugs take their own path: `root-cause` → `expect-fail` → fix → `receipts`.
Small work skips the chain but never the gates.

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
NO ACTING until the user confirms shared understanding.        (breakpoint)
NO PRODUCTION CODE WITHOUT A FAILING TEST FIRST.              (expect-fail)
NO "DONE" CLAIM WITHOUT FRESH VERIFICATION EVIDENCE; IMPROVEMENT CLAIMS NEED BASELINE → AFTER. (receipts)
NO EXPENSIVE, IRREVERSIBLE, OR SHARED-SYSTEM ACTION WITHOUT EXPLICIT HUMAN SIGN-OFF.
```

Three of the four are enforced by **mandatory skills** the router loads
before the work starts — self-triggering was measured unreliable: **0 of 9**
fresh agents loaded them on their own on the original harness, and it held
only where the harness surfaces the skill registry (9/9 on ZCode and Pi) —
so forcing is the design.

## The enforcement layer

The parts that never depend on the model choosing to comply:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/trust-layer-enforcement.dark.png">
  <img src="assets/trust-layer-enforcement.light.png" alt="Enforcement layer map: incoming work through engagement criteria, mandatory skills, receipt enforcement, and TNA gates; ledger, hooks, gate UX, CI, doctor, and sync-payloads feed back into the gates">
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
  classifier routes test/bug/done work to its mandatory skill.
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
node scripts/validate.mjs        # structure: frontmatter, cross-refs, ownership
node scripts/eval.mjs            # discipline: router rules pinned by checks that can fail
node scripts/tickets.test.mjs    # tickets: the ticket-graph validator behaves as specified
node scripts/doctor.test.mjs     # doctor: the install self-check behaves as specified
```

Beyond the core four, CI runs **180+ steps on every push** — coverage,
secrets, dependency drift, plan-vs-actual, eval canaries. Every rule in the
router is pinned by a check that was proven able to fail; parse pins must
prove they can match anything at all; the enforcement scripts themselves
sit under a growth ceiling. The proof is not theoretical: in one release
cycle, the gate surfaced nine latent defects in the framework itself —
including an installer payload gap that would have broken fresh installs.
A trust layer that does not audit itself is marketing — this one is
measured, on itself first.

## Guardrail evals

The evals exist so you can check the framework, rather than trust it — and
prove the trust layer's own gates fire.

- **The gates are exercised, not described.** Isolated zero-skill projects and
  HOMEs prove commit denial, receipt enforcement, runtime tamper rejection,
  symlink refusal, overlay validation, and the doctor's behavior probes.
- **The rules on your next task were measured, not assumed.** The discipline
  skills the router puts in front of your agent were run on the same fixed
  tasks with and without the skill, and graded on what actually changed in the
  workspace and which actions were taken — not on what the agent said it did.
- **A skill has to keep proving it helps.** When a skill shows no measurable
  difference, that result is published and a decision is written down —
  keeping it needs a stated reason, not a good feeling.
- **Every failure becomes a test.** Real failures are turned into hidden test
  cases that the regular suite is never tuned against, so the same mistake is
  caught the next time it appears.
- **It costs you nothing per task.** The evals never enter your agent's
  context and never ship in the plugin: the always-on surface is budgeted and
  pinned separately, and an adopter who never runs an arm loses no enforcement.

## Optional upstream skill bundle (10 skills)

The upstream bundle is optional workflow content, not the trust layer itself.
Trust-layer-only installs work with zero skills and inline fallback; bring your
own workflow with overlays or skip this section entirely.

### Engineering

| Skill           | Invoked by | What it does                                                                                     | Docs                                                         |
| ---             | ---        | ---                                                                                              | ---                                                          |
| `breakpoint`    | model      | Execution pauses — the agent interviews the user                                                 | [docs/skills/breakpoint.md](docs/skills/breakpoint.md)       |
| `make-it-so`    | user       | Build from spec/tickets, test-first; apply approved improvements with baseline → after proof    | [docs/skills/make-it-so.md](docs/skills/make-it-so.md)       |
| `expect-fail`   | model      | Fail-first reference — good tests, seams, anti-patterns                                          | [docs/skills/expect-fail.md](docs/skills/expect-fail.md)     |
| `root-cause`    | model      | Root-cause-first debugging — no fixes before investigation                                       | [docs/skills/root-cause.md](docs/skills/root-cause.md)       |
| `roast-my-code` | model      | Three-axis review plus read-only improvement audit with measured baselines                       | [docs/skills/roast-my-code.md](docs/skills/roast-my-code.md) |
| `pr-flow`       | model      | PR lifecycle contract — open, review, watch, merge                                               | [docs/skills/pr-flow.md](docs/skills/pr-flow.md)             |
| `slice-it`      | model      | Split proposal before full/loop work — tickets, branches, worktrees, PRs, cleanup                | [docs/skills/slice-it.md](docs/skills/slice-it.md)           |

### Discipline

| Skill           | Invoked by | What it does                                                                                     | Docs                                                         |
| ---             | ---        | ---                                                                                              | ---                                                          |
| `receipts`      | model      | No "done" claim without fresh verification evidence                                              | [docs/skills/receipts.md](docs/skills/receipts.md)           |
| `no-thanks`     | model      | Receive review feedback with rigor — verify before implementing                                  | [docs/skills/no-thanks.md](docs/skills/no-thanks.md)         |

### Meta

| Skill           | Invoked by | What it does                                                                                     | Docs                                                         |
| ---             | ---        | ---                                                                                              | ---                                                          |
| `setup-tna`     | user       | Chat-guided onboarding — router copy, consent, workflow choice, skill mapping, doctor-lite proof | [docs/skills/setup-tna.md](docs/skills/setup-tna.md)         |

## Receipts and ledger

Every completed unit closes with a four-block receipt — Verdict / Evidence /
Open / Next — in chat, and is appended to a private, gitignored ledger
(`.trust/progress.txt`) — append-only, one dated entry per unit. The receipt
closes the unit for the human; the ledger is the memory that survives
compaction and fresh sessions: work resumes from the record, never from
partial memory. Recovered findings become router rules — gated, scoped,
reversible ([docs/rule-inheritance.md](docs/rule-inheritance.md)). The core
ships as markdown with no MCP servers or background tasks; the trust-layer
CLI and hooks are zero-dependency Node scripts. It works on any harness that
reads `AGENTS.md`.

## Honest limits

- **It verifies testability, not intent.** The upstream gate forces specs to be
  *testable*, not *true* — wrong intent stays possible, only cheap to catch.
- **It does not make a weak model strong.** It catches silent failures and
  forbids dishonest claims; output quality still comes from the model.
- **It does not enforce itself.** Skills are text; what never depends on the
  model is the mechanical layer above — hooks, CI, the doctor, and the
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
