import type { LintDigest, RuleTally } from '@tooling/monorepo/model';

import { LintDigestDefaults } from './defaults.mts';

/**
 * Writes a count with its noun, made plural where the count is not one.
 */
export const countOf = (count: number, noun: string): string =>
  `${String(count)} ${noun}${count === 1 ? '' : 's'}`;

/**
 * Lists a rule's areas with each one's warning count, naming as many as {@link LintDigestDefaults}
 * shows and counting the rest.
 */
export const areasOf = (tally: RuleTally): string => {
  const shown = tally.areas
    .slice(0, LintDigestDefaults.areasShown)
    .map(({ area, warnings }) => `${area} (${String(warnings)})`);
  const hidden = tally.areas.length - shown.length;
  return hidden === 0
    ? shown.join(', ')
    : `${shown.join(', ')}, and ${countOf(hidden, 'more area')}`;
};

/**
 * Writes a digest's totals of errors, warnings and files on one line, with the warnings on changed
 * lines where those are tracked.
 */
export const totalsOf = (digest: LintDigest, tracksChangedLines: boolean): string =>
  [
    countOf(digest.counts.errors, 'error'),
    countOf(digest.counts.warnings, 'warning'),
    ...(tracksChangedLines ? [`${String(digest.counts.changedWarnings)} on changed lines`] : []),
    countOf(digest.counts.files, 'file'),
  ].join(', ');

/**
 * Tests whether a digest holds no error and no warning.
 */
export const isClean = (digest: LintDigest): boolean =>
  digest.counts.errors === 0 && digest.counts.warnings === 0;
