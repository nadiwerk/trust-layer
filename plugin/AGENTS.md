# Trust Layer — AGENTS.md

## MANDATORY discipline skills

These three canonical contracts are MANDATORY in every session. When the user
already has a skill for a contract, load it; otherwise follow the inline
fallback protocol below. A missing skill never blocks the work.

- **`expect-fail`** — before tests or behavior-changing code, write the failing expectation first, run it and observe the failure for the right reason, then add the minimum production change and rerun green. Inline fallback: apply this exact sequence even when no installed skill exists.
- **`root-cause`** — before proposing any fix for a bug, failure or surprise, reproduce the symptom, isolate the cause with evidence, then make the minimum fix and rerun the failing check. Inline fallback: do not patch symptoms before naming the cause.
- **`receipts`** — before any done, shipped or fixed claim, commit or pull request, rerun the verification and close with the four-block Verdict / Evidence / Open / Next receipt plus a ledger entry. Inline fallback: verbatim fresh evidence and a recorded close are required even without an installed skill.

## Recommended contracts

- **`pr-flow`** — pull requests stay problem-first, target the right base, wait for required checks, and merge only when authorized. Inline fallback: write the problem and evidence first, confirm the base and existing review comments, wait for required checks, and merge or close only with explicit user sign-off.
- **`roast-my-code`** — broad improvement passes inspect evidence first, measure before and after, and keep behavior-preserving refactors separate. Inline fallback: audit read-only with a repeatable baseline, report findings and rejected candidates before editing, measure again after an approved change, and never bundle fixes with cleanup.

## Bring your own workflow

Any existing workflow or skill collection is welcome alongside the trust layer.
Add optional steps through `.trust/skills-overlay/<name>/SKILL.md` overlays
(`extends`, `insert-before` / `insert-after` / `wrap`, optional `triggers`);
overlays add steps and never relax a gate. When none applies, the inline
contract above stands on its own.

## Boundaries

- Never write into the user's skill roots or plugin caches.
- Never pretend an absent or unconfirmed skill was loaded; use the inline fallback and say so.
- Installation and uninstall only touch files named in `.trust/trust-layer/manifest.json`, the managed router block, and project hook configuration.
