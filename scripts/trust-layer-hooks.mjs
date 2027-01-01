/**
 * Generated git hook bodies for a trust-layer install. Kept in one module so
 * the installer, the self-check, and doctor compare the exact bytes that make
 * the hooks enforce the gate instead of trusting a runnable filename.
 */
export const RUNTIME_REL = '.trust/trust-layer/runtime';

export function preCommitScript() {
  return `#!/bin/sh
# trust-layer pre-commit — verify the install, then apply the evidence/receipt gate.
root="$(git rev-parse --show-toplevel)" || exit 1
engine="$root/${RUNTIME_REL}/scripts/trust-layer.mjs"
gate="$root/${RUNTIME_REL}/scripts/trust-layer-commit-gate.mjs"
if [ ! -f "$engine" ] || [ ! -f "$gate" ]; then
  echo "trust-layer: runtime missing — reinstall per project with the trust-layer CLI" >&2
  exit 1
fi
node "$engine" check --project "$root" || exit 1
exec node "$gate" --project "$root"
`;
}

export function commitMsgScript() {
  return `#!/bin/sh
# trust-layer commit-msg — a commit needs a non-empty message.
msg="$(cat "$1" 2>/dev/null)"
if [ -z "$(printf '%s' "$msg" | tr -d '[:space:]')" ]; then
  echo "trust-layer: empty commit message" >&2
  exit 1
fi
exit 0
`;
}
