# Contributing to trust-no-agent

Thanks for considering a contribution. This repo is a trust layer for AI
coding agents, so the contribution process itself follows the same discipline:
**work only counts when it exits zero.** Every change is verified by a
mechanical gate before it is accepted.

## What this project is

- A **trust-layer-only product** with zero bundled skills: verification gates,
  guardrail evals, receipts, and an append-only ledger, delivered through
  inline router templates (`AGENTS.md` + `WORKFLOW.md`), zero-dependency Node
  scripts, and optional harness adapters.
- The canonical contract names (`expect-fail`, `root-cause`, `receipts`,
  `pr-flow`, `roast-my-code`) are inline protocols and prompt-gate anchors.
  User workflows and skill collections are welcome alongside the trust layer
  through add-only `.trust/skills-overlay/<name>/SKILL.md` overlays.
- Decisions and rationale: [docs/design.md](docs/design.md),
  [docs/philosophy.md](docs/philosophy.md), and
  [docs/trust-layer.md](docs/trust-layer.md).

## Before you start

1. **Read the router** — `AGENTS.md` and `WORKFLOW.md`. They define the inline
   mandatory contracts and the four Iron Laws.
2. **Check the design docs** — `docs/design.md` explains why the trust layer
   is shaped this way.
3. **Open an issue first** for anything non-trivial. A PR without a linked
   issue for a behavioral change will be asked to add one.

## Development setup

No dependencies to install — the gates are pure Node with zero packages. You
need Node 24+ (CI uses Node 24).

```bash
# Structural validator: inline templates, zero skill payloads, ownership
node scripts/validate.mjs

# Trust-layer guardrail eval
node scripts/eval.mjs

# Ticket-graph and doctor self-tests
node scripts/tickets.test.mjs
node scripts/doctor.test.mjs
```

All must exit 0 before a change is considered done.

## Activating the local hooks

The repo ships git hooks that run the same gates on every commit. Activate them
once:

```bash
git config core.hooksPath scripts/hooks
```

- **`pre-commit`** runs `validate.mjs`, `eval.mjs`, and the staged file-budget
  check.
- **`commit-msg`** enforces [Conventional Commits](https://www.conventionalcommits.org/).
  Allowed types: `feat|fix|docs|chore|refactor|test|ci|style|perf|build|revert`.
  Format: `<type>(<optional scope>)<!>: <description>`.

> Note: the `commit-msg` hook is a quality gate, not a security boundary. It
> checks message format only.

## Commit conventions

- **Conventional Commits** — see the `commit-msg` hook above.
- **One logical change per commit.** Docs and code changes belong in separate
  commits where practical.
- **Surgical diffs.** Only the lines that solve the problem.
- **No secrets or private local paths.** Keep machine paths, credentials, and
  `.trust/` personal ledger state out of tracked files.
- **Update the CHANGELOG** (`CHANGELOG.md`, Keep a Changelog + SemVer) when a
  change is user-visible. Add the entry under `[Unreleased]`.

## Pull requests

- **Branch from `master`** — create a feature branch, do not commit directly to
  `master`. Name it after the work, e.g. `feat/trust-layer-gate`.
- **Open the PR against `master`.** One PR = one logical change range.
- **Run the gates before pushing** — run the same checks CI runs
  (`.github/workflows/ci.yml` is the source of truth for the full list). A red
  CI blocks merge.
- **Link the issue** — reference the issue the PR addresses (`Closes #12`).
- **Describe what and why** — state the change, the evidence verifying it, and
  any trade-offs. "Should work" is not a description.

## What the CI checks

The workflow (`.github/workflows/ci.yml`) runs on every push and PR with four
jobs:

- **`validate`** and **`validate-shard-2`** — structural validation, trust-layer
  zero-skill self-tests, guardrail evals, adapter parity, receipts and ledger
  checks, payload drift, plugin/Codex/Copilot manifest guards, file-budget and
  enforcement-surface ceilings, and the decoupling scan.
- **`hooks`** — activates `core.hooksPath=scripts/hooks` on a scratch clone and
  proves a conventional commit passes both hooks while a non-conventional
  message is rejected.
- **`windows`** — Windows smoke subset on `windows-latest`: `validate.mjs`,
  `eval.mjs`, `vacuous-success-guard.test.mjs`, `tickets.test.mjs`, and
  `doctor.test.mjs`. This is **not the full `validate` job**: it is a Windows
  smoke subset only, the full gate set is Linux-only, and real Windows behavior
  is not yet fully verified.

**If any fails**, fix the failure before pushing; `node scripts/tna-ci.mjs`
replays the CI suite locally.

## Changing the router or the Iron Laws

The router (`AGENTS.md`) and the core rules (`WORKFLOW.md`) are the product
contract, and the canonical copies live in `trust-layer/` with mirrors under
`plugin/`. Changes here are high-stakes:

- Edit `trust-layer/AGENTS.md` or `trust-layer/WORKFLOW.md`, then copy the
  template to the root router and run `node scripts/sync-payloads.mjs --write`
  so the plugin mirrors stay byte-identical.
- Keep the three MANDATORY contracts (`expect-fail`, `root-cause`, `receipts`)
  and the recommended contract names intact. Never reintroduce a bundled skill
  payload tree, lockfile, or legacy chat onboarding command.
- A missing user skill must never block work: inline fallback rules are the
  contract. Do not add bundled skill payloads or legacy chat onboarding
  commands.
- Accepted review findings become permanent router rules — gated, scoped, and
  reversible (see [docs/rule-inheritance.md](docs/rule-inheritance.md)).

## Changing validation, evals, or adapters

- **`scripts/validate.mjs`** — structural consistency and zero-skill guardrails.
- **`scripts/eval.mjs`** — inline trust-layer contract checks that can fail.
- **Adapters** are generated from `scripts/*.mjs` and `scripts/adapter-hosts/`:
  run `node scripts/build-adapters.mjs --write`, then
  `node scripts/sync-payloads.mjs --write`. Both `--check` commands must pass.
- **Tests are fail-first**: add the failing expectation, observe the red for
  the right reason, then make the minimum change green.

## Reporting a bug

Open an issue with:

- The exact command that failed and its output.
- The expected behavior vs. the observed behavior.
- Whether the failure is in the router, a script, or a harness adapter.

For security issues, use the private reporting path in
[SECURITY.md](SECURITY.md) — do not open a public issue.

## Code of conduct

Be direct and honest. This project's whole thesis is that "should work" is a
confession — apply the same standard to your own contributions and to reviews.
No flattery, no "looks good to me" without actually checking. A review that
cannot determine an outcome reports `uncertain` with a reason, rather than
guessing.

## License

By contributing to this project you agree that your contributions are licensed
under the [MIT License](LICENSE) that governs the repository. Code you
contribute — including documentation and templates — becomes part of the
MIT-licensed project. If you are contributing on behalf of an employer or as
part of a job, make sure you are authorized to release the contribution under
these terms.
