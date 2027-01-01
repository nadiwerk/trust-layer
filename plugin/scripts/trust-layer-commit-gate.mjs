#!/usr/bin/env node
/**
 * Git pre-commit adapter: run the installed gate-hook against a synthesized
 * commit PreToolUse payload so evidence, receipt, and veto rules apply even
 * when the harness did not wire a PreToolUse hook.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const hook = join(HERE, 'gate-hook.mjs');

function parseArgs(argv) {
  let project = process.cwd();
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--project' && argv[i + 1]) project = resolve(argv[++i]);
    else if (argv[i].startsWith('--project=')) project = resolve(argv[i].slice('--project='.length));
  }
  return { project };
}

function parseDecision(stdout) {
  for (const line of String(stdout ?? '').split(/\r?\n/).reverse()) {
    const text = line.trim();
    if (!text.startsWith('{')) continue;
    try {
      const parsed = JSON.parse(text);
      const hso = parsed?.hookSpecificOutput;
      if (hso?.permissionDecision === 'deny') return { deny: true, reason: String(hso.permissionDecisionReason ?? parsed.reason ?? 'denied by trust-layer gate') };
      return { deny: false };
    } catch { /* keep scanning */ }
  }
  return { deny: false };
}

const { project } = parseArgs(process.argv.slice(2));
if (!existsSync(hook)) {
  console.error('trust-layer commit gate: missing gate-hook.mjs — reinstall the runtime');
  process.exit(1);
}
const payload = {
  hook_event_name: 'PreToolUse',
  tool_name: 'Bash',
  tool_input: { command: 'git commit' },
  cwd: project,
};
const result = spawnSync(process.execPath, [hook], {
  cwd: project,
  input: JSON.stringify(payload),
  encoding: 'utf8',
  env: process.env,
  timeout: 60000,
});
if (result.status !== 0) {
  process.stderr.write(`${result.stdout ?? ''}${result.stderr ?? ''}`);
  process.exit(result.status || 1);
}
const decision = parseDecision(result.stdout);
if (decision.deny) {
  console.error(decision.reason);
  process.exit(1);
}
process.exit(0);
