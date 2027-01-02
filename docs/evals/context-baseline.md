# Context baseline — 2027-01-02

Measured by `node scripts/context-budget.mjs --report`. Estimator: chars/4,
the same coarse convention as `file-budget` and `agents-size`; this is not a
tokenizer count.

| Component | Chars | What it contains |
|---|---:|---|
| Router | 3274 | `AGENTS.md` + `WORKFLOW.md`, with a canonical managed self-install block deduplicated |
| Skills | 0 | no bundled skills; user-owned skills stay outside the always-on surface |
| Floor | 1641 | `buildReinject` output (Iron Laws + MANDATORY) |
| **Total** | **4915** | ~1229 estimated tokens |

The total is deliberately conservative: the floor is counted even when a
harness injects it only after compaction. The baseline pins every component,
so a shrink in the router cannot hide growth elsewhere and any reintroduced
bundled skill payload makes the budget fail. Re-pin only with a deliberate
diff review.

Earlier pre-fork baselines measured a bundled skill surface; their numbers are
historical and do not describe this zero-skill fork. The fork keeps every
always-on component in the table above and leaves user skills owned by the
user.

## Droid Read benchmark

Run `node evals/agentic/bench-hooks.mjs` on a quiet machine. On this Linux
host (Node 24.24.0), 21 sequential Read events with fresh processes per hook
measured the following. A Read runs two command processes: one PreToolUse gate
and one PostToolUse gate. No model or network is involved.

| Manifest | Processes/Read | First ms | Median ms | P95 ms | Max ms |
|---|---:|---:|---:|---:|---:|
| Combined | 2 | 157 | 120 | 169 | 201 |

This measures serial command time, not host scheduling or interaction latency.
The pre-tool entry checks churn before spending evidence; a review denial
requires a retry that still faces the normal evidence gate. Post-tool recording
is unchanged. Other harnesses keep their own dispatch.

Historical arm artifacts measured earlier skill text and old hook layouts. Do
not attribute their pass rates or costs to the current zero-skill router.
Compare matched cases, model, and trial count before claiming a per-pass saving.

Harness-owned and therefore documented, not gated here: cache hit ratio, effort
level, compaction/clear policy, MCP deferral, and actual billable tokens. Those
are reported when the harness exposes them; the gate only owns what the repo
can measure from its own files.
