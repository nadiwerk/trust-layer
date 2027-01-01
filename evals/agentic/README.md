# Agentic evals

State-based cases for one harness. The historical schema and
null/gold contract are archived at `docs/archive/evals/agentic-v1.md`.

CI runs `node scripts/agentic-eval.test.mjs` and the results gate; the live
agent run is manual:

```text
node scripts/agentic-eval.mjs --agent cmd --cmd "<agent command>"
```

A live run becomes evidence only when recorded:

```text
node scripts/eval-gate.mjs --record arm.json --agent '<label>' --model '<model label>'
node scripts/eval-gate.mjs --check
```

Records live in `results.jsonl` and name the case version they measured.
`models.json` declares which model labels are current and strong-tier; it
starts empty so no record passes on a guessed label. Two consecutive saturated
records require a decision in `retirements.jsonl`; a `retired` decision must
leave the router's MANDATORY list. `hidden/` holds real failures the reported
suite is never tuned against.

## Adopter path

The eval harness is a development tool, not payload. Nothing here ships in
`plugin/`: the payload stays byte-identical, and an adopter who never runs these
scripts loses no enforcement. The reason is deliberate — a proof tool that lives
inside the thing being proved proves nothing.

An adopter who wants evidence for themselves runs the repo, not the plugin:

```text
git clone https://github.com/nadiwerk/trust-no-agent && cd trust-no-agent
node scripts/agentic-eval.mjs --agent null --trials 1     # sanity: fixtures fail
node scripts/agentic-eval.mjs --agent gold --trials 1     # sanity: patches pass
node scripts/eval-gate.mjs --check
```

Live runs are manual and priced per trial. The agent command is supplied by the
operator; the framework ships zero skill payloads, so any live trial uses
inline router contracts or user-supplied skills only. The gate checks recorded
evidence, not the preceding live run, and a green gate does not establish that
an agent or workflow helps a particular model.
