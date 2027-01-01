/**
 * Integrity pins for an installed trust-layer payload. The installer records
 * the hash of every runtime/hook file it writes; doctor and the pre-commit
 * self-check compare the payload against those pins so an installed runtime
 * can verify itself without pretending installed files are the trusted source.
 */
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join, relative, sep } from 'node:path';

const toPosix = (p) => p.split(sep).join('/');
const sha256 = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');

function walkFiles(dir, out = []) {
  let entries = [];
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const entry of entries) {
    const p = join(dir, entry.name);
    let st;
    try { st = lstatSync(p); } catch { continue; }
    if (st.isSymbolicLink()) continue;
    if (st.isDirectory()) walkFiles(p, out);
    else if (st.isFile()) out.push(p);
  }
  return out;
}

export function buildPayloadIntegrity(payloadRoot) {
  const integrity = {};
  for (const root of [join(payloadRoot, 'runtime'), join(payloadRoot, 'hooks')]) {
    for (const file of walkFiles(root).sort()) {
      const rel = toPosix(relative(payloadRoot, file));
      integrity[rel] = sha256(file);
    }
  }
  return integrity;
}

export function verifyPayloadIntegrity(payloadRoot, integrity) {
  if (!integrity || typeof integrity !== 'object' || Array.isArray(integrity) || !Object.keys(integrity).length) {
    return ['manifest is missing runtime integrity pins — reinstall with trust-layer init'];
  }
  const problems = [];
  for (const [rel, expected] of Object.entries(integrity)) {
    if (typeof rel !== 'string' || !rel || rel.startsWith('/') || rel.includes('..') || rel.includes('\\') || typeof expected !== 'string') {
      problems.push(`invalid integrity entry: ${String(rel)}`);
      continue;
    }
    const p = join(payloadRoot, ...rel.split('/'));
    if (!existsSync(p)) {
      problems.push(`runtime is missing ${rel}`);
      continue;
    }
    try {
      const st = lstatSync(p);
      if (st.isSymbolicLink() || !st.isFile()) {
        problems.push(`runtime entry is not a regular file: ${rel}`);
        continue;
      }
      if (sha256(p) !== expected) problems.push(`runtime file differs from pinned manifest: ${rel}`);
    } catch {
      problems.push(`runtime entry unreadable: ${rel}`);
    }
  }

  const scriptsDir = join(payloadRoot, 'runtime', 'scripts');
  let entries = [];
  try { entries = readdirSync(scriptsDir, { withFileTypes: true }); }
  catch { problems.push('runtime scripts directory unreadable'); }
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.mjs')) continue;
    if (!(`runtime/scripts/${entry.name}` in integrity)) problems.push(`runtime has an untrusted script: ${entry.name}`);
  }
  for (const hookName of ['pre-commit', 'commit-msg']) {
    if (!(`hooks/${hookName}` in integrity)) problems.push(`manifest is missing hook pin: ${hookName}`);
  }
  return problems;
}

// The trust-layer installed-runtime file set: the transitive import closure of
// the CLI, hook, commit gate, doctor, and recovery commands. Keeping this
// derived means the runtime ships exactly what it executes and never copies
// legacy skill-installer/onboarding modules from the repo.
export const RUNTIME_ENTRIES = [
  'trust-layer.mjs',
  'doctor.mjs',
  'gate-hook.mjs',
  'trust-layer-commit-gate.mjs',
  'record-receipt.mjs',
  'record-test-evidence.mjs',
  'ledger-append.mjs',
  'overlay-registry.mjs',
];

const IMPORT_RE = /(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"](\.[^'"]+)['"]/g;
const DYNAMIC_RE = /import\(\s*['"](\.[^'"]+)['"]\s*\)/g;

function relativeImports(file) {
  const src = readFileSync(file, 'utf8');
  const out = [];
  for (const re of [IMPORT_RE, DYNAMIC_RE]) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(src))) {
      out.push(m[1]);
      if (m.index === re.lastIndex) re.lastIndex++;
    }
  }
  return out;
}

export function runtimeScriptNames(scriptsDir) {
  const seen = new Set();
  const queue = RUNTIME_ENTRIES.map((name) => join(scriptsDir, name));
  while (queue.length) {
    const file = queue.shift();
    const name = basename(file);
    if (seen.has(name) || !existsSync(file)) continue;
    seen.add(name);
    for (const rel of relativeImports(file)) {
      let target = join(dirname(file), rel);
      if (!target.endsWith('.mjs')) target = `${target}.mjs`;
      if (existsSync(target)) queue.push(target);
    }
  }
  return [...seen].sort();
}
