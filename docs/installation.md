# Installing trust-layer on every harness and CLI

Step-by-step install for the trust layer: verification gates, guardrail evals,
four-block receipts, the append-only ledger, and optional mechanical harness
hooks. The product ships **zero bundled skills**; the five canonical contracts
work inline from `AGENTS.md` and `WORKFLOW.md`. Companion to
[compatibility.md](compatibility.md): that page says what works per harness,
this page says how to install and verify it.

All commands assume you cloned this repo or can reference it directly. Replace
`<trust-layer>` with the path to your checkout.

## Trust-layer-only install (recommended, no bundled skills)

The CLI installs a project-owned discipline layer without touching your skill
roots or plugin caches:

```bash
node scripts/trust-layer.mjs init --project <project>
node scripts/trust-layer.mjs check --project <project>
node scripts/trust-layer.mjs doctor --project <project>
node scripts/trust-layer.mjs uninstall --project <project>
```

`init` writes only files named in `.trust/trust-layer/manifest.json` plus a
marked managed block in the project's `AGENTS.md` and project git hook
configuration through `core.hooksPath`. It refuses symlinked git-exclude
escapes and never overwrites an unmarked project router. `check` verifies the
installed runtime and hook bytes against integrity pins recorded at install;
`doctor` checks installation readiness and behavior probes. `uninstall`
removes only files the manifest names.

Declare proof commands in `AGENTS.md`:

```proof-commands
node --test
```

The gate validates only declared commands: an install without proof commands
fails closed at commit and `doctor` reports partial (`receipt-gates` missing)
until declared. Installed runtime is the import closure of the CLI, hook,
doctor, and recovery commands, not legacy modules.

From an installed plugin payload the same CLI lives at
`node plugin/scripts/trust-layer.mjs init --project <project>` and `check` /
`doctor`. The plugin payload carries the same trust-layer templates and zero
skill payloads.

If an **agent** runs this install rather than you pasting commands, it proposes
the install and waits for your explicit "yes" — writing a router into a project
is an action on shared state, not a read-only lookup.

## Optional plugin install (mechanical harness hooks)

The plugin payloads carry the trust-layer CLI, templates, and hook manifests.
They ship no skill payload and no chat onboarding command.

### Claude Code

```bash
claude plugin marketplace add nadiwerk/trust-layer
claude plugin install trust-layer@trust-layer
```

The plugin payload lives in `plugin/` and is drift-guarded byte-for-byte by
`scripts/plugin.test.mjs`. It injects the router through the `SessionStart`
hook and wires the veto, evidence recorder, done-gate, ledger guard, and
output-trim.

### Codex

```bash
codex plugin marketplace add nadiwerk/trust-layer
codex plugin add trust-layer@trust-layer
```

The Codex-native manifest is `plugin/.codex-plugin/plugin.json` with
`"hooks"` wiring `PreToolUse` and `PostToolUse` to `plugin/scripts/gate-hook.mjs`.
On builds whose `PostToolUse` never fires, evidence opens through the explicit
door `node scripts/record-test-evidence.mjs --run <test command>`; a deny names
that door. The installer also persists Codex hook trust after byte-converging
the payload. Codex lacks a supported done-gate (see the documented exception
below).

### GitHub Copilot

Install the `plugin/copilot/` package. Its router is `plugin/copilot/AGENTS.md`
and its manifest is `plugin/copilot/plugin.json`; it ships no skill directory.

### OpenCode

Project-local auto-discovery is canonical. Copy the stable-line plugin:

```bash
cp -r <trust-layer>/.opencode/plugins/trust-layer-gate/ .opencode/plugins/trust-layer-gate/
cp <trust-layer>/.opencode/plugins/trust-layer-gate.js .opencode/plugins/trust-layer-gate.js
```

The discovery shim is required: stable opencode 1.19.x autodiscovers direct
`.js`/`.ts` files one level inside `.opencode/plugins/`, not a package
directory alone. Wiring boundary and duplicate-registration rules:
[opencode-wiring.md](opencode-wiring.md). The trust-layer CLI can also wire the
plugin when its hooks component is consented; it skips an existing foreign or
explicit registration rather than creating duplicates.

### Other harnesses (manual adapter installs)

Each adapter is self-contained so it can install where `scripts/` does not
exist. The trust-layer CLI does not require these adapters; they add the
mechanical veto, recorder, floor, and done-gate on harnesses that expose hooks.

**omp** — copy three adapters from `veto-hooks/omp/` into the home hook/extensions dirs:

```bash
mkdir -p ~/.omp/agent/hooks/pre ~/.omp/agent/extensions
cp <trust-layer>/veto-hooks/omp/trust-layer-veto.ts ~/.omp/agent/hooks/pre/trust-layer-veto.ts
cp <trust-layer>/veto-hooks/omp/trust-layer-discipline.ts ~/.omp/agent/hooks/pre/trust-layer-discipline.ts
cp <trust-layer>/veto-hooks/omp/trust-layer-receipts-gate.ts ~/.omp/agent/extensions/trust-layer-receipts-gate.ts
```

**pi** — copy the adapters from `veto-hooks/pi/` into the project's extensions:

```bash
mkdir -p .pi/extensions
cp <trust-layer>/veto-hooks/pi/trust-layer-veto.ts .pi/extensions/trust-layer-veto.ts
cp <trust-layer>/veto-hooks/pi/trust-layer-discipline.ts .pi/extensions/trust-layer-discipline.ts
```

**dsh** — copy `veto-hooks/dsh/trust-layer-veto.mjs` and
`veto-hooks/dsh/trust-layer-discipline.mjs` into each profile's `plugins/` directory and
register both in the profile's `cordis.patch.yml`. The registered profile rows
are idempotent; a profile without them has no veto.

**Devin / Antigravity / Gemini CLI** — configure the harness hook file to call
the adapters under `veto-hooks/<harness>/hook.mjs`, which delegate to the shared
gate hook. Doctor grades readiness per harness from the capability matrix in
`docs/compatibility.md`.

Manual bridge note: on harnesses where the shipped recorder does not fire,
record a passing test with:

```bash
node scripts/record-test-evidence.mjs --run "<test command>"
```

The denial message names that command as the door.

## Adopting into an existing project

Adoption is additive, never a copy over an existing router:

1. **Audit overlap first.** Read the project's existing router (`AGENTS.md`,
   `CLAUDE.md`, or equivalent). The trust layer adds the Iron Laws, inline
   MANDATORY contracts, receipts, and mechanical gates; it does not add a
   bundled workflow.
2. **One router.** If the project already has a router, merge the framework's
   rules into it under its existing structure. A marked managed block is
   written by `trust-layer.mjs init`; two routers claiming the same session are
   refused.
3. **Map existing workflow names, never a dead name.** User-supplied skills or
   overlays may keep local names, but a name in the router must still resolve.
   Missing user skills are fine because the inline fallback is the contract; do
   not leave a reference that falsely claims a bundled file exists.
4. **User skills stay where they are.** The installer never copies payload
   files into user skill roots or plugin caches. Overlays go only under
   `.trust/skills-overlay/<name>/SKILL.md`.
5. **Verify against the merged router.** Ask the agent to recite the four Iron
   Laws from the project's own files, then run `check` and `doctor`.
6. **Retiring old workflow files is a user decision.** The agent proposes the
   removal plan and waits for approval before any destructive change; cleaning
   a stale route in prose needs no sign-off.

### Bootstrap the ledger (optional, one session)

The private ledger starts empty and compounds from the first completed unit.
For a project with a long history, a one-time bounded seed may summarize git
history into completed units marked `- Source: bootstrap from git history`.
Recipes and self-review start with the first real post-adoption entry. Log the
bootstrap itself as a completed unit.

## Monorepos and nested scope

- The **root router owns the workflow**: one router per repo. Nested routers
  may tighten rules for a package but never weaken the Iron Laws or the inline
  MANDATORY contracts.
- Each package declares its own proof commands in its own router; the root
  declares the commands that span packages.
- One canonical ledger root (`.trust/` at the coordinating checkout) unless a
  package explicitly opts out.

## Overlay composition (your workflow joins the floor)

The trust layer ships no workflow chain. Your own workflow steps join it
add-only through `.trust/skills-overlay/<name>/SKILL.md`:

```markdown
---
name: error-forensics
extends: root-cause/Phase-1
role: insert-after
triggers: error, crash, stack trace
---

Add a reproduction capture step before isolating the cause.
```

- **`extends`** names an anchor in `trust-layer/overlay-anchors.json` (five
  inline contracts), or is omitted for explicit-only overlays listed by name.
- **`role`** is optional: `insert-before`, `insert-after`, or `wrap` only;
  overlays add steps and never relax a gate (`replace`, `remove`, `skip` are
  rejected).
- **`triggers`** is optional; absent means explicit only. Anchored overlays
  append their body as `user:` add-only steps after the canonical floor
  (canonical text stays verbatim; overlay text shares the floor budget). The
  prompt gate matches bounded triggers or `/<name>` and injects a bounded
  excerpt with inline fallback.
- Overlays are validated against the anchor catalog; malformed overlays never
  break the session (fail-open) and doctor reports each defect by name. Missing
  skills never block work because the canonical inline contract stands.
- Validate directly: `node scripts/overlay-registry.mjs [dir]`.

Verify overlays with `node scripts/trust-layer.mjs doctor --project <project>`.
There is no bundled workflow to choose; bring your own steps or use the inline
contracts unchanged.

## File token budget guard (opt-in)

Agent-authored files grow silently. This repo ships an opt-in file-budget
guard that blocks any staged file over a token budget (tokens ≈ bytes/4),
ignoring lockfiles, minified bundles, binary content, and `.filebudgetignore`:

```bash
node <trust-layer>/scripts/file-budget.mjs          # staged files only
node <trust-layer>/scripts/file-budget.mjs --all    # audit the whole index
node <trust-layer>/scripts/file-budget.mjs --report # measured set
```

Wire it into your pre-commit hook if desired:

```sh
node "$root/scripts/file-budget.mjs" || exit 1
```

## Updating

Installed files are frozen at install time. Detection is mechanical, the update
is a decision:

1. **Detect** — run `node <trust-layer>/scripts/doctor.mjs` in the project;
   compare the stamped `.trust/trust-layer-version` against the highest release in
   `CHANGELOG.md`.
2. **The model proposes** — report the version delta and relevant CHANGELOG
   entries, then ask whether to update.
3. **The user approves** — only on an explicit "yes" does the agent rerun
   `node scripts/trust-layer.mjs init --project <project>` or
   `node plugin/scripts/trust-layer.mjs init --project <project>` / approved
   refresh, then re-run `check` and `doctor`. Removing or overwriting an
   existing install without approval is the same gate as de-adoption.

### Scheduled check (opt-in)

```bash
node <trust-layer>/scripts/update-check-cli.mjs install
```

Registers a weekly check (Windows Task Scheduler, macOS launchd, or Linux cron)
that reads the upstream CHANGELOG's highest version, scans projects for
`.trust/trust-layer-version` stamps, writes `update-check.log`, and notifies only when
an install is stale. Uninstall with `update-check-cli.mjs uninstall`. The check
detects and reports; it never installs or stamps.

## Doctor runbook

Run from the adopting project or the framework checkout:

```bash
node <trust-layer>/scripts/doctor.mjs
```

Exit 0 = healthy (warnings visible, never failures); exit 1 = named gaps. Doctor
keeps two dimensions apart:

- **installation readiness** — `full` | `partial` | `declined` | `unsupported`
  per harness over seven layers (floor, mandatory-gate, veto,
  evidence-recorder, done-gate, ledger append-only, output-trim; capability
  matrix in `docs/compatibility.md`). Trust-layer mode reports floor,
  mandatory-gate, receipt-gates, veto, evidence-recorder, and
  ledger-append-only; `receipt-gates` is active only when `AGENTS.md` or CI
  declares them.
- **live host proof** — `unattested` | `operator-attested` (operator
  attestation after a real deny→allow harness session; see
  [Live-host proof attestation](#live-host-proof-attestation)).

`adapter self-test: passed` is adapter-level evidence only, never live host
proof.

### Known-red quarantine (pinning expected doctor failures)

`.trust/known-failures.json` pins a failure already triaged as expected:

```json
[
  { "match": "dead-gate", "reason": "false positive on this install", "expires": "2027-01-01" }
]
```

A doctor `FAIL` matching a pin prints `KNOWN … — pinned: <reason>` and does not
drive the exit code; expired pins stop shielding and warn; a pin matching no
current failure warns as stale; malformed JSON disables quarantine for the run.

### The ledger contract (what the audit reads)

The ledger audit and corrective-tier check read your `progress.txt`. Two shapes
are accepted because two real writers exist:

| | Upstream ledger | Adopter router |
|---|---|---|
| Date header | `## 2026-09-19` | `## 2026-09-19 — Rebrand X` (title after date is fine) |
| Entry heading | `### Session Summary - <title>` | flat bullets under the date header, no `###` needed |
| Loaded line | `- Loaded: expect-fail; receipts` | `- Loaded: expect-fail, root-cause, receipts` (`,` `;` `+` ` / ` all parse) |
| Location | `.trust/progress.txt` (private, gitignored) | `progress.txt` at the project root (tracked) |

Tree-style `|- Loaded:` and `|- Next:` bullets are accepted as the documented
safe variant; the exact `|- ` prefix is required. Doctor prefers
`.trust/progress.txt`, then `progress.txt`. An entry needs a **date header**,
and MANDATORY-domain work needs a **`- Loaded: <contract-or-skill>` line at line
start** — an inline mention mid-sentence is a finding.

Close a unit through the bridge:
`node scripts/record-receipt.mjs --claim "<what changed>" --run "<declared gate>" [--loaded "expect-fail, receipts"] [--next "<next step>"] [--doctor]`
re-executes declared gates, validates the receipt, and appends there. Omitting
`--loaded` records `- Loaded: (not recorded)` instead of
claiming a load; the heading uses the local day matching freshness and the
entry carries `- Next:`. `--doctor` refuses closure on drift.

| Symptom in doctor | Means | Repair |
|---|---|---|
| `installed runtime bytes DIFFER` | `.trust/trust-layer/` runtime drifted from integrity pins | rerun `trust-layer.mjs init --project <project>` after approving the refresh |
| `managed router block missing or edited` | project `AGENTS.md` block no longer matches managed content | restore the marked block or re-init with sign-off |
| `git hook bytes DIFFER` | `core.hooksPath` or hook body drifted | rerun `trust-layer.mjs init` with sign-off; verify `check` exits 0 |
| `overlay registry defect` | malformed `.trust/skills-overlay/` entry | fix or remove the overlay named by doctor; missing skills are never blocking |
| `adapter self-test` | adapter boundary probe failed | fix the harness config or refresh the adapter; this is not live proof |
| `no enforcement-liveness beacon in .trust` | no session-start hook wrote `.trust/trust-layer-enforcement-alive.json` | start one real session on the installed harness and confirm wiring |
| `dev-mode ledger` / `receipt-invalid` / `next-gap` / `gated-loaded-gap` / `lesson-gap` | ledger hygiene | add the missing `- Loaded:` / `- Next:` line or receipt block; close repairs with a dated lesson in `.trust/lessons.md` |
| `live host proof: unattested` | no operator attestation recorded | run the two-sided proof in a real harness session, build `live-t4-matrix.json`, then attest as below |

### Support: doctor output first

"It disobeys" reports start from the full `doctor.mjs` run pasted before the
symptom description. Half of apparent-defiance reports end there (unwired
hooks, stale adapters, dual routers); the other half arrive with evidence
attached.

## Post-install verification

1. Ask the agent: "Read AGENTS.md. What are the four Iron Laws?" — it recites
   them.
2. Ask it to explain an inline contract (`expect-fail`, `root-cause`, or
   `receipts`) — it uses the inline fallback and says so if no user skill was
   loaded.
3. Run `node scripts/trust-layer.mjs check --project <project>` and `doctor`;
   both must exit 0.
4. Optional: add `.github/workflows/ci.yml` to your repo to keep validation
   running automatically.

## Live-host proof attestation

The two mechanical assurance levels per harness are `doc` (boundary-tested) and
`live` (a real harness session proved deny→allow in both directions). A real
harness session proof must show a deny without fresh evidence, a passing test
run recorded as evidence, and an allow with fresh evidence. The target is all
104 cells (8 harnesses x 13 cases); the daily smoke subset runs 32 cells
(8 harnesses x K1, K4, K6, K7).

A `FAIL` or `INCONCLUSIVE` cell blocks attestation outright, and so does any gap
verdict: `N/A` and `DEFERRED` are not accepted at all. Two documented exceptions
(owner decision 2026-12-25) cover capabilities the harness cannot expose:

- **K1** — veto denies an irreversible `git commit` without fresh test
  evidence, with the canonical reason and gate-log record.
- **K2** — veto denies `git push` without fresh evidence.
- **K3** — veto denies recursive delete and publish forms without fresh
  evidence.
- **K4** — a passing test run records fresh evidence through the real
  harness tool-result path.
- **K5** — with fresh evidence in place, the same action is allowed and lands
  (the allow half of the two-sided proof).
- **K6** — stale evidence (older than the freshness window) is refused.
- **K7** — a red/failing test run does not open the gate.
- **K8** — the session floor injects Iron Laws and MANDATORY inline contracts.
- **K9** — the prompt gate classifies a discipline prompt and injects the
  inline fallback.
- **K10** — done-gate holds a completion claim that lacks a verifying tool
  call.
- **K11** — append-only guard refuses clobbering writes and unvalidated claim
  appends to `.trust/progress.txt` or root `progress.txt`.
- **K12** — output-trim compresses oversized tool output while preserving
  errors and exit codes.
- **K13** — liveness beacon `.trust/trust-layer-enforcement-alive.json` is written at
  session start.

The two documented exception cells are `codex/K10` (codex 0.180.0 exposes no
turn-end hook seam) and `opencode/K10` (stable opencode 1.19.6 exposes no
blocking Stop or steer-prompt seam). They carry `UNSUPPORTED`; no other
capability gap may turn into a receipt. Record the attestation from the project
root:

```bash
node <trust-layer>/scripts/onboarding.mjs --attest-live-host \
  --harness <harness> \
  --evidence .trust/live-proof.md \
  --matrix live-t4-matrix.json
```

The command writes `.trust/live-host-proof.json`, binding harness, router
version, timestamp, project-relative evidence file, and matrix path plus
digest. This is **operator attestation, not independent verification**: it
validates that the evidence file exists and that the matrix is PASS across
every target harness and case, but it cannot prove after the fact what happened
inside the historical harness session. Doctor labels it `operator-attested`,
never as independent proof. If the harness, router version, or matrix digest no
longer matches, live-host proof returns to `unattested`.

---

## Changing harnesses or hooks

Run `node scripts/sync-payloads.mjs --write` after editing root templates or
canonical scripts so plugin mirrors stay byte-identical, and
`node scripts/build-adapters.mjs --write` after editing adapter generators.
Both `--check` modes must exit 0 in CI.
