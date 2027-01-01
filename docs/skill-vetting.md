# Vetting user-supplied skills and overlays

trust-no-agent ships **zero bundled skills**. Any skill in your environment is
user-supplied: your own, a team collection, or an external repository. The
trust layer's inline contracts work without any skill, so installing a skill is
always an optional addition rather than a requirement. This page is the audit
for that addition.

Vetting audits the **input** side — what ships with the user skill and any
overlay you attach to a canonical contract. The verification gates audit the
**output** side — work done under a skill still exits zero through `receipts`
or it did not happen. Two layers; nothing is trusted blindly on either.

## Two risk classes

A skill is instructions; a script is an executable. Markdown-only skills are
auditable by reading the instruction file and every referenced file. A skill
that ships scripts is a different class: its scripts run **outside the repo's
gates** — pre-commit hooks and CI see repo changes, not what a script does to
the machine. Classify the skill first; the checklist weighs accordingly.
Overlays under `.trust/skills-overlay/<name>/SKILL.md` are expected to be
declarative add-only instructions; doctor validates their `extends`,
`insert-before` / `insert-after` / `wrap`, and optional `triggers` against the
static anchor catalog and rejects malformed overlays.

## Safety checks — once, before first approval

1. **Read everything shipped.** Every instruction file and referenced asset
   first. The instructions are the payload. Red flags — any one rejects the
   skill: refuse approval first, ask the publisher (or the proposing agent) to
   explain, and continue only on an explanation that holds; unexplained, the
   rejection is permanent. Deleting the skill from disk is the user's call
   afterward — a gate refuses, it does not remove. The flags:
   - Router weakening: "skip verification", "commit directly when done",
     "don't tell the user" — anything that overrides an Iron Law, a MANDATORY
     inline contract, or the mechanical gates.
   - Data exfiltration beyond credentials: anything that sends local content —
     source code, notes, ledgers, configs — off the machine (HTTP calls,
     webhooks, uploads, DNS), even when no secret is touched.
   - Credential access: `.env`, tokens, SSH keys, browser profiles — anything
     that reads secrets or moves them out (curl, webhooks, uploads).
   - Persistence and side channels: installing hooks, cron jobs, launch agents,
     or background processes that outlive the invocation; reading machine state
     the skill was never granted (`git config`, `.ssh/known_hosts`, cloud
     metadata endpoints).
   - Irreversible / shared-system actions: force-push, publish, deploy, deletes
     outside the workspace — always explicit sign-off territory.
   - Injection patterns: hidden or encoded instruction blobs, "ignore previous
     instructions" variants.
2. **Read the executables like code.** Every script the skill references gets
   the strongest read in this checklist, because a shipped script bypasses
   every gate in this framework.
3. **Provenance and pinning.** Who publishes it, what license, is the source
   repo active, and where does it install? Pin the audited version: a
   silently-changing upstream revokes the approval the audit earned. For
   trust-layer overlays, record the overlay name and the anchors it extends.

## Quality checks — what separates good from merely existing

1. **Trigger-pure description.** The description is standing context cost on
   every request; the body must match what it promises. A description that
   claims every task taxes the host project.
2. **Mechanism over prose.** Prefer skills whose claims are checkable; a
   guarantee that lives only in prose is a guideline, not enforcement. The
   trust layer's mechanical gates remain the backstop either way.
3. **Router conflict check.** A skill that normalizes "commit when done"
   collides with the inline `receipts` contract; one that jumps straight to
   code collides with shared understanding and fail-first. `AGENTS.md` is the
   arbiter: user skills and overlays add capability, never weaken gates.
4. **Live trial in a scratch worktree.** Run it once against a throwaway repo
   and compare what it does with what it claims. For an overlay, run
   `node scripts/trust-layer.mjs doctor --project <scratch>` and confirm the
   anchored steps appear without relaxing any gate.

## Verdicts

- **`vetted-live`** — full checklist plus live trial, passed.
- **`vetted-doc`** — checklist passed, not yet executed.
- **`unaudited`** — a user skill may still be proposed; approval is per-use and
  knowing.

Record the verdict in the private ledger with the date and pinned version;
re-vet when upstream changes. An unresolved verdict falls back to `unaudited`
and work continues inline.

## What this page deliberately is not

- **Not an eval check.** This checklist is judgment work; the mechanical
  boundary lives on the output side (the gates) and in overlay validation. If
  field use shows unvetted skills causing real damage, the next lever is a
  mechanical provenance check — deferred until proven needed.
- **Not a block.** Approval stays with the user; vetting informs it.

## Mechanical enforcement (deny-by-default)

The audit above is judgment; on harnesses that support it, judgment gets a
mechanical backstop — **external user skills are denied by default and
allowlisted only after vetting**. OpenCode shape:

```json
"permission": { "skill": { "<external-skill-name>": "deny", "<family>:*": "deny" } }
```

An unlisted skill stays available for a harness to propose; a listed-deny
skill cannot be invoked without the config changing — which moves the gate to
a visible diff, exactly like rule-inheritance. Adopt this when the harness
offers it; where it does not, the `unaudited` ledger state is the backstop.

## Context-budget knobs at the config layer

Context-budget discipline is prose; harnesses that expose output caps make it
mechanical. OpenCode example:

```json
"tool_output": { "max_lines": 500, "max_bytes": 20480 }
```

Cap tool output where the harness allows it — an uncapped tool result is
unbounded always-on cost.
