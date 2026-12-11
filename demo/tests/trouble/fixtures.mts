export const SampleSource = `import type { PantryItem } from './item.mts';

import { isExpired } from './expiry.mts';

const MillisecondsPerDay = 86_400_000;

/**
 * Defines the number of days an opened item keeps until it should be used.
 */
export const OpenedShelfLifeDays = 5;

/**
 * Counts the whole days from today until the item's expiry date, negative once it has passed.
 */
export const daysUntilExpiry = (item: PantryItem, today: string): null | number => {
  if (item.expiresOn === undefined) {
    return null;
  }
  const difference = Date.parse(item.expiresOn) - Date.parse(today);
  return Math.round(difference / MillisecondsPerDay);
};

export const expiredCount = (items: readonly PantryItem[], today: string): number =>
  items.filter(item => isExpired(item, today) === true).length;
`;

export const SampleSpec = `import { daysUntilExpiry } from '../src/expiry.mts';

describe('daysUntilExpiry', () => {
  it('counts the days left', () => {
    expect(daysUntilExpiry({ expiresOn: '2026-01-03' } as never, '2026-01-01')).toBe(2);
  });
});
`;

/**
 * Defines a commit refusal as the pre-commit runner printed it in a real probe.
 */
export const CommitRefusal = `rule-diff: 5 rules over 7 files (7 judged), 18.5s, 88047 tokens
check-runner timings: eslint-typed 1.2s, cspell 0.6s, jsdoc 0.4s, rule-diff 18.8s, validators 1.4s.
check-runner rewrote and re-staged 2 file(s):
eslint-typed: packages/pantry/src/a.mts
eslint-typed: packages/pantry/src/b.mts
eslint-typed: 2 finding(s).
packages/pantry/src/c.mts:16:22 Expected '===' and instead saw '=='. (eqeqeq)
packages/pantry/src/d.mts:16:9 'draftTotal' is assigned a value but never used. Allowed unused vars must match /^_/u. (@typescript-eslint/no-unused-vars)
Resolve each ESLint finding in the file it names. Whatever a fixer could resolve at this
trigger was rewritten already; what is listed is resolved by hand, on the terms of
docs/wiki/practices/monorepo/eslint.md and never by a disable directive.
cspell: 1 finding(s).
packages/pantry/src/e.mts:8:52 - Unknown word (untill) fix: (until)
Per word, in this order; the full rule is
docs/wiki/practices/code-quality/guardrails/spelling.md:
1. A misspelling: fix it.
jsdoc: 1 finding(s).
packages/pantry/src/f.mts:7 a constant opens on \`Defines…\`
Each finding names the shape the block breaks; the leaf that fixes it is
rule-diff: 1 finding(s).
packages/pantry/src/g.mts: code-quality/variable-economy: The local \`draftTotal\` is bound to 0 and never read. (requirement: **A binding stays only where it is read.**)
Change the diff so it meets the quoted requirement of the named rule.
check-runner (at-commit) refuses the commit on 5 finding(s). Resolve them, or move the cell to warn or off in checks.config.local.mts.`;
