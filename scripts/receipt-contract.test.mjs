#!/usr/bin/env node
/**
 * Fail-first test for the single receipt/evidence contract (P0.3/K4):
 * one canonical shape validated identically at chat settlement, ledger append,
 * receipt-enforcement, and the generator. Legacy shapes remain accepted with a
 * migration path; a bare word in ordinary prose is not a completion boundary.
 *
 * Run: node scripts/receipt-contract.test.mjs
 */
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validateReceipt } from './receipt-enforcement.mjs';
import { validateLedgerAppend } from './gate-veto.mjs';
import { evaluateSettlement } from './settlement.mjs';

let failures = 0;
const check = (label, cond, detail = '') => {
  if (cond) console.log(`ok - ${label}`);
  else { failures++; console.log(`FAIL - ${label}${detail ? ` :: ${detail}` : ''}`); }
};

const root = mkdtempSync(join(tmpdir(), 'trust-layer-receipt-contract-'));
mkdirSync(join(root, '.trust'), { recursive: true });
writeFileSync(join(root, 'AGENTS.md'), '# fixture\n\n```proof-commands\nnode scripts/validate.mjs\n```\n');

const CANONICAL = [
  '#### Receipt',
  '**Verdict** — selesai: kontrak receipt tunggal terpasang',
  '- constraints satisfied — satu bentuk lolos empat permukaan',
  '- evidence fresh — `node scripts/validate.mjs` → 0, this turn',
  '- scope held — receipt contract only, no gate widening',
  '- subject verified — validator output from this checkout',
  '- fail-first proven — RED: duplicate parsers disagreed before the contract',
  '**Evidence** — node scripts/validate.mjs → 0, this turn',
  '**Open** — none',
  '**Next** — continue with item 6',
  '- Loaded: receipts',
  '- Next: continue with item 6',
].join('\n');

// C1 — the same canonical receipt passes all four surfaces.
{
  const enforcement = validateReceipt(CANONICAL, { root });
  check('C1 the canonical receipt passes receipt-enforcement',
    enforcement.errors.length === 0 && enforcement.commands.includes('node scripts/validate.mjs'),
    JSON.stringify(enforcement));

  const ledger = validateLedgerAppend(CANONICAL, { cwd: root });
  check('C1b the same receipt passes ledger append validation', ledger.ok === true, JSON.stringify(ledger));

  const settled = evaluateSettlement({
    text: CANONICAL,
    commandRuns: [{ command: 'node scripts/validate.mjs', ok: true }],
    cwd: root,
    mode: 'block',
  });
  check('C1c the same receipt passes chat settlement with its cited gate',
    settled.allow === true && settled.commands?.includes('node scripts/validate.mjs') !== false,
    JSON.stringify(settled).slice(0, 500));
}

// C2 — one generator feeds the same shape into every surface.
{
  const mod = await import('./receipt-contract.mjs').catch(() => null);
  check('C2 a shared receipt contract module exists', !!mod, 'scripts/receipt-contract.mjs missing');
  if (mod) {
    const generated = mod.renderReceipt({
      verdict: 'selesai: kontrak receipt tunggal terpasang',
      evidence: 'node scripts/validate.mjs → 0, this turn',
      open: 'none',
      next: 'continue with item 6',
      booleans: {
        'constraints satisfied': 'satu bentuk lolos empat permukaan',
        'evidence fresh': 'node scripts/validate.mjs → 0, this turn',
        'scope held': 'receipt contract only',
        'subject verified': 'validator output from this checkout',
        'fail-first proven': 'RED: duplicate parsers disagreed before the contract',
      },
      gates: new Set(['node scripts/validate.mjs']),
      root,
    });
    const generatedText = typeof generated === 'string' ? generated : generated?.text ?? '';
    check('C2b generated receipt passes receipt-enforcement',
      validateReceipt(generatedText, { root }).errors.length === 0,
      JSON.stringify(validateReceipt(generatedText, { root }).errors));
    check('C2c generated receipt passes ledger append',
      validateLedgerAppend(`${generatedText}\n- Loaded: receipts\n- Next: continue\n`, { cwd: root }).ok === true,
      JSON.stringify(validateLedgerAppend(`${generatedText}\n- Loaded: receipts\n- Next: continue\n`, { cwd: root })));
    const genSettled = evaluateSettlement({
      text: `${generatedText}\n- Loaded: receipts\n- Next: continue\n`,
      commandRuns: [{ command: 'node scripts/validate.mjs', ok: true }],
      cwd: root,
      mode: 'block',
    });
    check('C2d generated receipt passes chat settlement', genSettled.allow === true, JSON.stringify(genSettled).slice(0, 500));
  }
}

// C3 — migration: legacy chat/ledger shapes stay accepted.
{
  const legacyChat = [
    '**✅ DONE R1 — settlement receipt**',
    '**Evidence:** `node scripts/validate.mjs` → 0, this turn',
    '**Open:** none',
    '**Next:** none',
  ].join('\n');
  const legacySettled = evaluateSettlement({
    text: legacyChat,
    commandRuns: [{ command: 'node scripts/validate.mjs', ok: true }],
    cwd: root,
    mode: 'block',
  });
  check('C3 the legacy compact chat receipt remains accepted', legacySettled.allow === true, JSON.stringify(legacySettled).slice(0, 400));

  const legacyLedger = [
    '**Verdict** — constraints satisfied: yes · evidence fresh: yes · scope held: yes',
    'constraints satisfied — old shape',
    'evidence fresh — node scripts/validate.mjs → 0',
    'scope held — old shape',
    'subject verified — old shape',
    'fail-first proven — RED before green',
    '**Evidence** — node scripts/validate.mjs → 0',
    '**Open** — none',
    '**Next** — none',
  ].join('\n');
  check('C3b a legacy ledger receipt without a heading still validates',
    validateReceipt(legacyLedger, { root }).errors.length === 0,
    JSON.stringify(validateReceipt(legacyLedger, { root }).errors));
}

// C4 — a claim word in ordinary prose is not a boundary: no gate fires.
{
  for (const text of [
    'The fixed-width layout renders as documented; the audit continues.',
    'That paragraph explains how the parser handles a fixed token count.',
  ]) {
    const v = evaluateSettlement({
      text,
      commandRuns: [{ command: 'node scripts/validate.mjs', ok: true }],
      cwd: root,
      mode: 'block',
    });
    check(`C4 prose mention without a claim boundary stays open (${text.slice(0, 28)})`,
      v.allow === true && v.claim === null,
      JSON.stringify(v).slice(0, 400));
  }
}

rmSync(root, { recursive: true, force: true });
process.exit(failures ? 1 : 0);
