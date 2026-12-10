const ChangedEntryPrefixes = ['1 ', '2 ', 'u ', '? '] as const;

/**
 * Defines the location of a checkout's local data, relative to the checkout's root.
 */
export const StoreDataDirectory = '.store/.data.local';

/**
 * Defines the number of decisions a session has pending, split into those that block it and those
 * that wait.
 */
export interface PendingDecisionCounts {
  readonly blocking: number;
  readonly waiting: number;
}

/**
 * Defines a reading of whether a checkout holds work that is not saved.
 */
export interface UnsavedReading {
  readonly changedFiles: number;
  readonly hasUpstream: boolean;
  readonly isKnown: boolean;
  readonly isSafe: boolean;
  readonly unpushedCommits: number;
}

export const isString = (value: null | string): value is string => value !== null;

export const pluralize = (count: number, noun: string): string =>
  `${String(count)} ${noun}${count === 1 ? '' : 's'}`;

/**
 * Defines the folder, relative to the data directory, that holds one pending-decisions file for
 * each session.
 */
export const DecisionsDirectory = 'statusline/decisions';

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

/**
 * Resolves the path of a session's pending-decisions file, relative to the data directory.
 */
export const decisionsFileOf = (sessionId: string): string =>
  `${DecisionsDirectory}/${sessionId}.json`;

/**
 * Narrows a value to {@link PendingDecisionCounts}.
 *
 * The VS Code panel's mod runtime provides no Node APIs, so the counts are checked by hand rather
 * than through a schema library.
 */
export const isDecisionCounts = (value: unknown): value is PendingDecisionCounts =>
  typeof value === 'object' &&
  value !== null &&
  'blocking' in value &&
  'waiting' in value &&
  isCount(value.blocking) &&
  isCount(value.waiting);

/**
 * Parses the text of a pending-decisions file into its counts, or into null when the text does not
 * hold valid counts.
 */
export const parseDecisionCounts = (text: string): null | PendingDecisionCounts => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (isDecisionCounts(parsed)) {
    return { blocking: parsed.blocking, waiting: parsed.waiting };
  }
  return null;
};

/**
 * Formats the pending-decision counts as the text the status line shows, or as an unknown count
 * where there is no reading.
 */
export const formatDecisions = (counts: null | PendingDecisionCounts): string => {
  if (counts === null) {
    return 'open decisions: ?';
  }
  const blockingText = counts.blocking > 0 ? ` (${String(counts.blocking)} blocking)` : '';
  return `open decisions: ${String(counts.blocking + counts.waiting)}${blockingText}`;
};

/**
 * Summarizes what an {@link UnsavedReading} leaves unsaved, as text with no label or color.
 */
export const unsavedSummaryOf = (reading: UnsavedReading): string => {
  if (!reading.isKnown) {
    return 'unknown';
  }
  if (reading.isSafe) {
    return 'safe';
  }
  return [
    reading.changedFiles > 0 ? pluralize(reading.changedFiles, 'file') : null,
    reading.unpushedCommits > 0 ? pluralize(reading.unpushedCommits, 'commit') : null,
    reading.hasUpstream ? null : 'no upstream',
  ]
    .filter(isString)
    .join(', ');
};

/**
 * Defines the label that precedes the unsaved-work summary in the status line and the panel.
 */
export const UnsavedLabel = 'work';

export const formatUnsaved = (reading: UnsavedReading): string =>
  `${UnsavedLabel}: ${unsavedSummaryOf(reading)}`;

/**
 * Parses the text of `git status --porcelain=v2 --branch` into the number of changed files, whether
 * the branch has an upstream and how many commits it is ahead of that upstream, or null where the
 * text gives no valid count.
 */
export const parseGitStatus = (
  text: string,
): { aheadOfUpstream: null | number; changedFiles: number; hasUpstream: boolean } => {
  const lines = text.split('\n');
  const ahead = lines
    .find(line => line.startsWith('# branch.ab '))
    ?.split(' ')
    .at(2)
    ?.slice(1);
  const aheadCount = ahead === undefined ? Number.NaN : Number.parseInt(ahead, 10);
  return {
    aheadOfUpstream: Number.isNaN(aheadCount) ? null : aheadCount,
    changedFiles: lines.filter(line =>
      (ChangedEntryPrefixes as readonly string[]).some(prefix => line.startsWith(prefix)),
    ).length,
    hasUpstream: lines.some(line => line.startsWith('# branch.upstream ')),
  };
};
