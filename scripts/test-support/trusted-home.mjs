import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function installTrustedHome() {
  const home = mkdtempSync(join(tmpdir(), 'trust-layer-trusted-home-'));
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  process.on('exit', () => { try { rmSync(home, { recursive: true, force: true }); } catch { /* best effort */ } });
  return home;
}
