# NOTICE — inspiration and attribution

trust-no-agent was built for our own daily work. Its design draws inspiration
from publicly available, MIT-licensed agent-skill collections. This file
records that inspiration: what informed the design, and what is original to
this project.

This fork ships a trust layer only and contains **no bundled skill payloads**.
The credited collections are design influences for named disciplines and
protocols; their implementations are not bundled, copied into a skill catalog,
or claimed as part of this repository.

## What inspired this project

The MIT-licensed collections credited below informed the design of several
disciplines and inline contracts. The implementation, wording, and structure
are our own; the credit is given because ideas have origins worth naming.

## Inspiration by source

### superpowers — Jesse Vincent (MIT)

Inspiration for four discipline concepts:

- `expect-fail` — the enforcement of test-first development: a test that has
  never been seen to fail proves nothing (superpowers' TDD discipline)
- `root-cause` — debugging as phase-ordered investigation: find the cause
  before proposing the fix (superpowers' systematic-debugging)
- review feedback as verified claims, never commands to obey (the trust
  layer's review-feedback boundary; superpowers' receiving-code-review)
- `receipts` — completion claims require fresh verification evidence
  (superpowers' verification-before-completion)

### mattpocock-skills — Matt Pocock (MIT)

Inspiration for workflow design concepts:

- `roast-my-code` — structured review against a named smell baseline with
  independent parallel reviewers (mattpocock's code-review)
- work decomposition into vertically-sliced, dependency-ordered tickets
  approved before execution (mattpocock's to-tickets)
- the canonical spec artifact: user stories, decisions made, acceptance
  criteria, out-of-scope (mattpocock's spec format)

These concepts are recorded as design lineage and optional bring-your-own
workflow guidance; no bundled implementation ships here.

### agent-skills — Addy Osmani (MIT)

- Inspiration for the repo's trigger/behavior measurement approach: measuring
  whether workflow instructions actually fire when expected.

### Industry maxims

- "Make the change easy, then make the easy change" — Kent Beck's widely
  quoted aphorism, used as design guidance.

## What is original to this project

The enforcement machinery — the local contamination gate, the evidence/receipt
ledger pipeline, the veto hooks, the parity pins, the doctor, the eval
battery — has no external ancestor. Neither do the trust-layer product shape,
the Iron Laws as formulated here, the `.trust` ledger system, the inline
router composition, nor the engineering-floor synthesis.

## License texts of credited sources

All three credited collections are MIT-licensed:

```
MIT License

Copyright (c) 2025 Jesse Vincent
Copyright (c) 2026 Matt Pocock
Copyright (c) 2025 Addy Osmani

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
