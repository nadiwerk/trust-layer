#!/usr/bin/env node
/**
 * Fail-first test for ownership migration repair (v1.1.2 hardening T03,
 * upstream gap report 2026-12-13, P1), using the shipped pi adapter as the
 * installer-owned file resource. The trust-layer fork ships no skill payload,
 * so the old skill-directory fixture is gone; the three-way invariant applies
 * to adapter files and generic ownership-registry resources:
 *
 *   A. installed == recorded (old)      → replace with shipped, update record
 *   B. installed == shipped, record old → heal the record, never replace
 *   C. installed differs from both      → preserve as locally modified
 *   D. multi-owner resources keep every live owner through repair
 *   E. dead-owner pruning never deletes live-owner claims
 *
 * Seam: installer CLI as a subprocess against temporary trees with isolated
 * HOME, same idiom as upgrade-migration.test.mjs.
 *
 * Zero dependencies. Run: node scripts/ownership-migration.test.mjs
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serializeStamp } from './onboarding-stamp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const ONB = join(HERE, 'onboarding.mjs');
const SHIPPED = readFileSync(join(ROOT, 'veto-hooks', 'pi', 'trust-layer-veto.ts'));
const sha = (value) => createHash('sha256').update(value).digest('hex');
const fileKey = (path) => `file:${resolve(path).replace(/\\/g, '/')}`;

let failures = 0;
const check = (label, cond, detail = '') => {
  if (cond) console.log(`ok - ${label}`);
  else { failures++; console.log(`FAIL - ${label}${detail ? ` :: ${detail}` : ''}`); }
};

function runRefresh(dir, home) {
  const r = spawnSync(process.execPath, [ONB, '--refresh'], {
    cwd: dir, input: '', encoding: 'utf8', timeout: 120000,
    env: { ...process.env, HOME: home, USERPROFILE: home, APPDATA: home, CLAUDE_PLUGIN_ROOT: '' },
  });
  return { status: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

function runOnboarding(dir, home, args) {
  const r = spawnSync(process.execPath, [ONB, ...args], {
    cwd: dir, input: '', encoding: 'utf8', timeout: 120000,
    env: { ...process.env, HOME: home, USERPROFILE: home, APPDATA: home, CLAUDE_PLUGIN_ROOT: '' },
  });
  return { status: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

/** A stamped pi-project fixture with .pi/extensions/trust-layer-veto.ts under controlled bytes. */
function fixtureProject(prefix, { owners = null, registryHash = null, bytes = null } = {}) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  const home = join(dir, 'home');
  const veto = join(dir, '.pi', 'extensions', 'trust-layer-veto.ts');
  mkdirSync(dirname(veto), { recursive: true });
  mkdirSync(home, { recursive: true });
  mkdirSync(join(dir, '.trust'), { recursive: true });
  writeFileSync(join(dir, 'AGENTS.md'), '# fixture router\n');
  writeFileSync(join(dir, '.gitignore'), '.trust/\n');
  const content = bytes === null ? SHIPPED : Buffer.from(bytes);
  writeFileSync(veto, content);
  const installedHash = sha(content);
  const ownerKey = resolve(dir).replace(/\\/g, '/');
  const key = fileKey(veto);
  const registryPath = join(home, '.trust-layer', 'ownership.json');
  mkdirSync(dirname(registryPath), { recursive: true });
  writeFileSync(registryPath, JSON.stringify({
    schema: 1,
    resources: {
      [key]: { kind: 'file', owners: owners ?? [ownerKey], hash: registryHash ?? installedHash },
    },
  }, null, 2) + '\n');

  writeFileSync(join(dir, '.trust', 'onboarding.json'), serializeStamp({
    components: { floor: true, hooks: true, overlays: false, evidenceGate: false },
    harness: 'pi',
    routerVersion: '1.1.1',
    consentedAt: '2026-12-10T00:00:00.000Z',
    did: { adapterHashes: { [veto]: registryHash ?? installedHash }, skillsCopied: [] },
  }));
  writeFileSync(join(dir, '.trust', 'trust-layer-version'), '1.1.1\n');

  const readRegistry = () => JSON.parse(readFileSync(registryPath, 'utf8'));
  return { dir, home, veto, key, ownerKey, registryPath, readRegistry, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

const shippedHash = sha(SHIPPED);

// ---- Fixture B (the trap): live bytes == shipped, recorded hash is stale ----
{
  const staleHash = sha('the previous release bytes — no longer on disk');
  const fx = fixtureProject('trust-layer-ownm-b-', { registryHash: staleHash });
  const r = runRefresh(fx.dir, fx.home);
  const registry = fx.readRegistry();
  const resource = registry.resources[fx.key];
  const stamp = JSON.parse(readFileSync(join(fx.dir, '.trust', 'onboarding.json'), 'utf8'));

  check('B0 fixture control: live bytes really are the shipped bytes', sha(readFileSync(fx.veto)) === shippedHash);
  check('B1 refresh exits zero', r.status === 0, r.out.slice(-500));
  check('B2 refresh never calls canonical bytes a local modification',
    !/modified locally/i.test(r.out), r.out.slice(-700));
  check('B3 the ownership record is healed to the live canonical hash',
    resource?.hash === shippedHash, `recorded=${resource?.hash?.slice(0, 12)} canonical=${shippedHash.slice(0, 12)}`);
  check('B4 the stamp adapter hash heals too',
    stamp.did?.adapterHashes?.[fx.veto] === shippedHash, JSON.stringify(stamp.did?.adapterHashes ?? {}).slice(0, 300));
  check('B5 the bytes themselves are untouched (nothing needed replacing)',
    sha(readFileSync(fx.veto)) === shippedHash);
  fx.cleanup();
}

// ---- Fixture A (control): installed == recorded old bytes → replace + update ----
{
  const oldBytes = '# v1.1.0 installer-owned adapter bytes\n';
  const fx = fixtureProject('trust-layer-ownm-a-', { bytes: oldBytes, registryHash: sha(oldBytes) });
  const r = runRefresh(fx.dir, fx.home);
  const resource = fx.readRegistry().resources[fx.key];

  check('A1 refresh exits zero', r.status === 0, r.out.slice(-500));
  check('A2 installer-owned old bytes are replaced with the shipped copy',
    sha(readFileSync(fx.veto)) === shippedHash, `live=${sha(readFileSync(fx.veto)).slice(0, 12)} shipped=${shippedHash.slice(0, 12)}`);
  check('A3 the ownership record follows the refreshed bytes',
    resource?.hash === shippedHash, `recorded=${resource?.hash?.slice(0, 12)}`);
  fx.cleanup();
}

// ---- Fixture C (control): bytes differ from both → preserved as customized ----
{
  const ownerBytes = '# OWNER deliberate adapter customization\n';
  const fx = fixtureProject('trust-layer-ownm-c-', { bytes: ownerBytes, registryHash: sha('some older installer hash') });
  const r = runRefresh(fx.dir, fx.home);
  const resource = fx.readRegistry().resources[fx.key];

  check('C1 refresh exits zero', r.status === 0, r.out.slice(-500));
  check('C2 genuinely customized bytes are preserved',
    readFileSync(fx.veto, 'utf8') === ownerBytes, r.out.slice(-500));
  check('C3 the customization is named, not silently re-registered',
    /modified locally|customized|preserved/i.test(r.out), r.out.slice(-700));
  check('C4 the ownership record is NOT healed over customization',
    resource?.hash !== sha(Buffer.from(ownerBytes)), 'registry was overwritten onto customized bytes');
  fx.cleanup();
}

// ---- Fixture D: multi-owner resources keep every live owner through repair ----
{
  const staleHash = sha('stale shared record');
  const fx = fixtureProject('trust-layer-ownm-d-', { registryHash: staleHash });
  const other = mkdtempSync(join(tmpdir(), 'trust-layer-ownm-d-other-'));
  const otherKey = resolve(other).replace(/\\/g, '/');
  const reg = fx.readRegistry();
  reg.resources[fx.key].owners = [fx.ownerKey, otherKey].sort();
  writeFileSync(fx.registryPath, JSON.stringify(reg, null, 2) + '\n');

  const r = runRefresh(fx.dir, fx.home);
  const resource = fx.readRegistry().resources[fx.key];
  const owners = resource?.owners ?? [];

  check('D1 refresh exits zero', r.status === 0, r.out.slice(-500));
  check('D2 every live owner survives the re-registration repair',
    owners.includes(fx.ownerKey) && owners.includes(otherKey) && owners.length === 2,
    JSON.stringify(owners));
  check('D3 the shared record heals to the canonical hash', resource?.hash === shippedHash);
  fx.cleanup();
  rmSync(other, { recursive: true, force: true });
}

// ---- Fixture E: dead-owner pruning never deletes live-owner claims ----
{
  const fx = fixtureProject('trust-layer-ownm-e-', {});
  const deadOwner = join(fx.dir, 'ghost-project-never-existed');
  const reg = fx.readRegistry();
  reg.resources[fx.key].owners = [fx.ownerKey, deadOwner].sort();
  writeFileSync(fx.registryPath, JSON.stringify(reg, null, 2) + '\n');

  const prune = runOnboarding(fx.dir, fx.home, ['--prune-owner', deadOwner, '--apply']);
  const owners = fx.readRegistry().resources[fx.key]?.owners ?? [];

  check('E1 pruning a dead owner exits zero', prune.status === 0, prune.out.slice(-500));
  check('E2 the dead claim is removed', !owners.includes(deadOwner), JSON.stringify(owners));
  check('E3 the live owner claim survives pruning', owners.includes(fx.ownerKey), JSON.stringify(owners));
  check('E4 the resource itself is never deleted by pruning', existsSync(fx.veto));
  fx.cleanup();
}

// ---- Audit visibility: drifted ownership state is named with its repair ----
{
  const staleHash = sha('stale audit record');
  const fx = fixtureProject('trust-layer-ownm-audit-', { registryHash: staleHash });
  const audit = runOnboarding(fx.dir, fx.home, ['--ownership-audit']);

  check('F1 ownership audit exits zero on a drifted registry', audit.status === 0, audit.out.slice(-500));
  check('F2 audit names the drifted resource state and the repair path',
    /drift|stale|differs/i.test(audit.out) && /--refresh/.test(audit.out),
    audit.out.slice(-700));
  fx.cleanup();
}

console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
