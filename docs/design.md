# Design decisions — why trust-layer is shaped this way

The durable design decisions behind the framework, written as the reasoning that
produced them. This is the "why" that survives the work; the session-by-session
history that produced it is intentionally not part of the active surface.

## The four Iron Laws

The framework rests on four non-negotiable gates, each closing a specific
failure mode:

1. **No acting until the user confirms shared understanding** — a wrong guess
   at the start is a whole feature built in the wrong direction. The cheapest
   fix is a two-minute pause before code runs.
2. **No production code without a failing test first** — a test that passes
   immediately against user-supplied code is verification of a claim, not of a
   spec. The failing expectation is the only honest starting point.
3. **No completion claims without fresh verification evidence** — "should
   work" is a confession. Evidence exits zero in this run; improvement claims
   need baseline → after, not a green suite.
4. **No irreversible action without explicit human sign-off** — commit, push,
   publish, delete are never self-serve. The agent proposes; the user
   authorizes.

The fourth law exists because the first three are about *quality*, but the
fourth is about *authority*: a system that can act on shared systems without a
human gate is a liability no amount of testing fixes.

### What is mechanical and what is procedural

The laws are commitments, not a claim that every clause is machine-enforced:

| Law | Mechanical boundary in this fork | Procedural / residual |
|---|---|---|
| 1 — shared understanding | None; the prompt gate injects the contract text only | The agent must pause and confirm; no shipped classifier approves understanding |
| 2 — failing test first | Fresh test evidence and a receipt are required at the gate boundary; the receipt carries a fail-first field | No timestamped red-before-green history is reconstructed; a cooperative agent can write a false field |
| 3 — fresh evidence | Project git hooks enforce evidence + a valid newest receipt at commit when proof commands are declared; plugin/adapters enforce configured veto actions where their host fires hooks; claims older than 14 days are stale by computation | Every chat sentence is not intercepted, and accounts on unwired harnesses get no host veto; `doctor` reports missing proof-command binding as partial |
| 4 — explicit sign-off | Project hooks gate commits; plugin/adapters gate push, publish, and destructive deletes where wired and configured | The gates verify evidence/receipt, not whether a human truly consented; sign-off remains an authority contract the agent must honor |

The doctor's behavior probes verify the installed gates deny and allow; they
do not turn the procedural clauses into proof.

## The trust layer is the product

This fork ships **verification, guardrail evals, receipts, and the ledger** —
nothing else. It ships no skill payload, no default workflow, and no onboarding
command. The canonical contract names remain anchor and prompt-gate protocols
and work inline from `AGENTS.md` and `WORKFLOW.md`:

- **MANDATORY:** `expect-fail`, `root-cause`, `receipts`.
- **Recommended:** `pr-flow`, `roast-my-code`.

When a user already has a skill for a contract, the router loads it; when none
exists, the inline fallback protocol stands on its own. A missing skill never
blocks the work and is never pretended to have loaded.

## Classification scales discipline with stakes

`fast` / `full` / `loop` — one step, a few steps, or multi-stage work — are
design vocabulary for how much ceremony a unit deserves, not a shipped mode
classifier or mode gate. Heavy process applied to every task is how frameworks
get abandoned; discipline must scale with stakes or collapse under its own
weight. What actually ships is domain-triggered: the prompt gate injects the
relevant inline contract when test, bug, or done-claim work is detected, and
the receipt/commit gates enforce evidence at the boundary. The rule
"test-writing is never `fast`: a test passing immediately may only certify the
wrong behavior" is router guidance; there is no runtime check that classifies
a task as `fast` or rejects that label.

## The ledger is private by design

The ledger is the anti-compaction mechanism: conversation memory does not
survive context compaction, but a file does. It records decisions (Rulings),
self-reviews, receipts, and the smallest set of information needed to continue
correctly.

The default `.trust/progress.txt` ledger is **gitignored and private** because
it is working memory, not documentation. A public repo shows the finished
framework; the ledger is the kitchen where it was cooked. Keeping them separate
means the repo stays clean while the working history stays available to
whoever is actively developing it. A project may instead track a root
`progress.txt` adopter ledger; the bridge, veto, doctor, and `ledger-append`
all resolve the same preferred ledger path (`.trust` first when both exist).

## Memory modes: private by default, shared by promotion

The private ledger is the right default for solo work, and an adopting team
raises the honest question: what happens to shared memory when more than one
person works the repo? The answer is modes, not a public ledger:

- **Private (default)** — `.trust/` holds the active developer's working
  memory: raw chronology, half-formed rulings, per-unit receipts. It stays
  gitignored; publishing it would leak deliberation as if it were decision.
- **Shared by promotion** — when a ruling, decision, or handoff must outlive
  one developer, it is **promoted explicitly**: rewritten as a tracked artifact
  (an ADR, a glossary term, a tracker ticket, a changelog line). Promotion is
  an authored act with an audience, never a copy-paste of the ledger.
- **Never silently publish the private tier** — and never turn the shared docs
  into the agent's scratchpad. Promotion touches shared history, so when the
  artifact is a public one it rides the human sign-off of Iron Law 4.

## Rulings: decisions carry their cost

Any decision the agent makes on its own gets a `Ruling:` entry: `<decision> —
<why> — <cost if wrong>`. The cost-if-wrong clause is load-bearing: it forces
the decision to be honest about its downside and gives a future session the
trigger to revisit. A decision without a stated cost is a preference wearing a
decision's uniform.

## The delegation contract

Every subagent prompt carries three repo rules (verify before done, no
out-of-scope refactoring, no touching files outside the allowed path list) plus
six sections (TASK / EXPECTED OUTCOME / REQUIRED TOOLS / MUST DO / MUST NOT DO /
CONTEXT). A vague prompt means the subagent improvises. Subagent results are
verified by the orchestrator — a report is a lead, not evidence. Discipline
domains inject the relevant inline contract into the prompt; user-supplied
skills may be referenced when present.

Two corollaries:

- **Edges are free** — deduplication, merging, flattening, and ranking are
  deterministic orchestrator steps, never extra subagents. Agents are for
  judgment; do not pay tokens for wiring.
- **Audit fake dependencies** — before running a step, ask whether the next
  step actually consumes the previous step's output. If not, run them in
  parallel. Never queue work just because it was written down in order.

## Context is a budget

The trust layer's entire always-on cost is the router plus the reinjection
floor, and the guardrail eval pins that surface with a measured budget. No skill
catalog ships:

- **Inline contracts are the floor** — the three MANDATORY contracts and four
  Iron Laws are stated inline; missing user skills are graceful.
- **Reference material is never always-on** — catalogs and principle docs live
  in lazy-loaded files behind a one-line pointer.
- **Everything added pays rent** — a new router section or optional user skill
  must fill a gap actually hit, weighed before it is added.

The context baseline pins the router's chars, the floor, and zero skill chars
separately so an accidental payload cannot hide inside the total.

## Portability: the stack is the asset

The core runs on any harness that reads `AGENTS.md`. Subagents, MCP servers,
and background tasks are accelerators, not dependencies. The model is a
commodity; the stack around it is the engineering. This is why the framework is
harness-agnostic by design — the discipline layer should not be hostage to any
single tool.

## Where trust is built — four ground levels

Trust in agent work is manufactured at four levels of the system, and the
leverage ordering is strict: the closer a fix sits to the code itself, the more
deterministic it is, the cheaper it runs, and the longer it keeps working after
everyone forgot it:

1. **Shape the ground** — architecture, types, invariants, boundaries. Make the
   right thing the easy thing.
2. **Let the machine check** — lint rules, tests, CI, verification commands.
   Cheap, token-efficient ways to catch issues before they ship, running
   identically every time.
3. **Say it in words** — comments, AGENTS.md, user workflows: anything that
   cannot be enforced and depends on the model choosing to comply. Words are
   the weakest material in the stack; use them only for judgment calls a
   machine cannot express.
4. **Spend a human** — review and judgment, the scarcest resource in the loop.
   Spend it on designing the environment, not on reading every diff.

This framework is the principle, built out: the enforcement ladder in
`docs/rule-inheritance.md` turns the ordering into an operating procedure (fix
each failure class at the highest ground level that works), the verification
gates and the commit veto are level 2 made mechanical, and the honest statement
of what remains unprovable is the boundary where level 4 begins. The claim is
not "we review harder" — it is "the effort is spent where it compounds."

## Agentic mental models

The selective adoption record for external agentic-system mental models lives in
`docs/agentic-mental-models.md`. It is lazy reference material, not router
context. Its load-bearing additions are liveness, zero-check rejection,
explicit degradation modes, critical signal clarity, and linearizable trust
state.

## Rule inheritance

Accepted review findings become permanent router lines before the work is
logged. Recurring failures inherit the same way: the fix lands as a rule, not
as a story in the transcript. Where a rule can be checked mechanically, encode
it twice — prose for the why, a mechanical check (lint rule, hook, script,
test) for the boundary. Rule entry is gated, scoped, and reversible.

## Failure classification

Before retrying a failed verification, classify the failure: missing
capability, wrong instruction, environment gap, or context gap (the window
lacked material the pass needed — never fetched, compacted away, or stale).
Prefer the fix that repairs the class, not just this instance. A rerun without
classification is a guess.

## Optional user workflows and overlays

The framework works with **any** workflow. Existing user skills stay in their
own roots, read-only. To join a workflow step to a canonical contract, add an
add-only overlay under `.trust/skills-overlay/<name>/SKILL.md` with optional
`extends` and `insert-before` / `insert-after` / `wrap` operations over the
static anchor catalog in `trust-layer/overlay-anchors.json`. The canonical
floor is emitted verbatim first; anchored overlays append their body as
`user:` add-only steps after it within the floor budget, while anchorless
overlays appear as one explicit-only name line. Overlay triggers or an
explicit `/<name>` invocation route a bounded body excerpt into prompt context.
Overlays add steps and never relax a gate; `doctor` validates them and reports
malformed overlays by name. No workflow is bundled, and the inline contracts
stand when no overlay applies.

## Self-trigger is unreliable — enforcement must be mechanical

Earlier live-harness evals (fresh agents, no pre-load, recorded in
`evals/live-results.md` and `evals/self-trigger-log.md`) tested whether a model
correctly loads discipline instructions when a task demands them. With instructions discoverable only as
separate files, load rates were 0/3 even with trigger words added to their
descriptions; when the MANDATORY rule lived in the always-loaded router, the
rule was followed 3/3 (an upper bound, since the eval prompt named the
contract). The conclusion reshaped this fork:

1. **Inline mandatory contracts** — `expect-fail`, `root-cause`, and `receipts`
   are stated inline in the router, not left to a separate file the model must
   choose to open. A missing user skill never blocks work.
2. **Prompt gate and delegation** — the prompt classifier routes test, bug, and
   done work to the inline contract; delegations carry the relevant contract
   text into subagent prompts.
3. **Mechanical checks** — `scripts/eval.mjs` verifies the MANDATORY markers and
   delegation contract; dropping one fails CI. The trust-layer CLI's doctor
   behavior probes exercise all five prompt inline fallbacks.

### The residual gap: instructions in context are not instructions applied

A model can have the contract in context and still skip it. The fix attacks
classification rather than wording: the router states test-writing is never
`fast` (procedural guidance; no mode classifier ships), the prompt gate injects
the relevant contract when a domain is detected, and mechanical hooks and
vetoes enforce the boundaries that cannot depend on model compliance — scoped
to the hooks/adapters that are actually installed.

### The residual gap the spec gate leaves open

Upstream specification checks reduce ambiguity before code runs: required
acceptance criteria carry a falsifiable assertion and check method, and
adversarial self-review looks for contradictions, hidden assumptions, and
untestable criteria. But the gate forces **testability**, not **truth**: an
intent that is wrong but cleanly testable passes. No mechanical check can close
that; spec correctness is prose-level and stays a human review boundary.

### The "certifying the bug" gap

A live eval of fail-first testing exposed a residual the tautology rule did
not cover: an agent can derive the expected value from the code's own output,
never question the wrong arithmetic, and ship a bug with a passing test as its
alibi. The fix is prose in the `expect-fail` contract: derive expected values
from intent — name, spec, requirement — and treat intent-vs-observation
conflict as the bug. Honest classification: judgment-level, not mechanically
encodable; the live evidence is bounded.

## Trust and workflow are separable

The framework's two claims are independent:

- **The trust layer is the identity**: fresh-evidence receipts, the commit
  veto, the consent boundaries, the ledger. These assume nothing about how you
  plan or slice work.
- **Workflow is bring-your-own**: user skills or overlays are optional add-only
  steps, not a membership test. An adopter running their own workflow keeps
  every gate: the classifier still injects inline discipline, the evidence gate
  still vetoes unevidenced commits, receipts still close units.

Why this matters architecturally: trust enforcement that depended on a workflow
would break the moment someone brought their own — the gates would silently
stop guarding the people who need them most. The enforcement ladder (see
`docs/rule-inheritance.md`) puts most rules at the gate level, which is
workflow-agnostic by construction. The overlay registry is the seam where user
workflows meet the trust layer add-only.

## Design notes — how the framework behaves on real harnesses

Hard-won observations about harness behavior, written for anyone integrating
the framework into their setup.

### Harness behavior (things that break silently)

#### 1. A line starting with a slash token can be swallowed as a slash command

Some harnesses parse assistant output as both prose and a stream of slash
commands. A line that begins with `/` in a position the parser treats as
command-start can be swallowed — the rest of the message never reaches the
user, and the harness may route it to a nonexistent tool.

**Rule:** never start a line with a `/`-leading token unless it is an
intentional slash command. Keep paths mid-line inside code fences, surrounded
by text. If a response was swallowed, resend with the path rewritten.

#### 2. User skills installed mid-session are invisible to the skill registry

A user skill copied into a skill directory during a running session is not
discoverable until the next session. The trust layer's inline contracts are
unaffected.

**Rule:** when a user skill is needed mid-session, read it from its path
directly. Verify installed copies match what was vetted before claiming they
do.

#### 3. Non-recursive skill discovery breaks nested layouts for user skills

Some harnesses discover user skills non-recursively: they only look directly
under the skills root. When an adopter supplies nested user skills, the
harness silently fails to load them. Trust-layer overlays use their own
`.trust/skills-overlay/<name>/SKILL.md` layout and do not depend on harness
skill discovery.

#### 4. Re-running a failing command against an unchanged workspace cannot pass

Same input, same output. Retrying without a real change is a guess.

**Rule:** prove progress first — make a real change that alters the tested
input/output, then retry. The `root-cause` and `expect-fail` contracts encode
this sequence.

### Orchestration behavior

#### 5. Subagent working directory is not guaranteed to be the repo

A consultant subagent may review the wrong project, an explore agent may grep
the wrong tree, if the working directory is not pinned.

**Rule:** state the absolute target path in every delegated prompt; never rely
on subagent cwd.

#### 6. Parallel writers need isolation; parallel readers do not

Work units that write files in parallel must each get their own git worktree,
merged at the end. Read-only parallel work runs without worktrees — do not tax
every run.

#### 7. Deduplicate against everything seen, not just accepted findings

Iterative research stops after two consecutive rounds with no new findings, and
dedupes against the full ledger of what was seen — not just what was accepted.
A synthesis that ignores an input is a fake dependency.

### Quality-gate behavior

#### 8. Deterministic pickers, not free-form verdicts

Quality gates commit to categorical features, never free-form verdicts. A gate
that returns "looks good" is not a gate — it is an opinion. The receipts
ledger's five-boolean shape is the pattern.

#### 9. Live contract names must not sit in a validator denylist

A denylist that contains real contract names blinds the check to rename drift —
a renamed contract stops resolving and nothing errors. Keep real names out of
denylists; let the resolver report them.

#### 10. User skill descriptions drift from triggers into summaries

For optional user skills, a description that says what the skill *does*
instead of *when to load it* teaches agents to skip it. Descriptions should be
trigger-pure: "Use when..." aligned with the router.

### Why these matter

Each observation above changed the framework's design — the inline floor, the
overlay contract, the delegation discipline, the deterministic gate shape.
They are the difference between a framework that works on paper and one that
works on real harnesses. If you hit a silent failure while integrating, check
this list first.
