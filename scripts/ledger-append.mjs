#!/usr/bin/env node
/**
 * ledger-append.mjs — R9: the one writer for the private ledger.
 *
 * Reads the entry from stdin, validates it with the same `validateLedgerAppend`
 * the write gate uses, and appends atomically. A rejected entry writes nothing
 * (the ledger is append-only, so a bad partition is permanent) and exits 1
 * with the named fix.
 *
 *   node scripts/ledger-append.mjs < entry.md
 *   node scripts/ledger-append.mjs --check < entry.md   # validate only
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { validateLedgerAppend } from './gate-veto.mjs';
import { ledgerIndexLine } from './receipt-contract.mjs';
import { pickLedgerPath } from './doctor-checks.mjs';

const ROOT = process.cwd();
// Resolve the same preferred ledger as the veto and doctor: `.trust` wins
// when both exist, a root-ledger adopter appends to progress.txt, and neither
// present defaults to the private `.trust` ledger. Hardcoding `.trust` split
// root-ledger adopters and created a shadowing ledger (B1, 2027-01-01).
const pick = pickLedgerPath({
  hasTrustLedger: existsSync(join(ROOT, '.trust', 'progress.txt')),
  hasRootLedger: existsSync(join(ROOT, 'progress.txt')),
});
const LEDGER = join(ROOT, pick.path ?? '.trust/progress.txt');
const checkOnly = process.argv.includes('--check');

let input = '';
process.stdin.on('data', (c) => { input += c; });
process.stdin.on('end', () => {
  try {
    const verdict = validateLedgerAppend(input, { cwd: ROOT });
    if (!verdict.ok) {
      process.stderr.write(`${verdict.reason}\n`);
      process.exit(1);
    }
    if (checkOnly) {
      process.stdout.write(`${verdict.reason}\n`);
      process.exit(0);
    }
    if (!input.trim()) process.exit(0);
    mkdirSync(dirname(LEDGER), { recursive: true });
    const body = input.startsWith('\n') ? input : `\n${input}`;
    appendFileSync(LEDGER, body.endsWith('\n') ? body : `${body}\n`, 'utf8');
    const indexLine = ledgerIndexLine(input);
    if (indexLine) {
      const indexPath = join(ROOT, '.trust', 'index.md');
      const current = existsSync(indexPath) ? readFileSync(indexPath, 'utf8') : '# Ledger index\n\n';
      if (!current.split('\n').includes(indexLine)) {
        const prefix = current.endsWith('\n') ? current : `${current}\n`;
        writeFileSync(indexPath, `${prefix}${indexLine}\n`, 'utf8');
      }
    }
    process.stdout.write(`ledger appended: ${LEDGER} (${verdict.reason})\n`);
    process.exit(0);
  } catch (error) {
    process.stderr.write(`ledger append failed: ${error.message}\n`);
    process.exit(1);
  }
});
