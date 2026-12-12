import type { Result } from '@larder/node-lib/errors';

import type { Author } from './content.mts';
import type { LockData } from './lock.mts';

import { Issues } from './content.mts';
import { issueLockKey } from './lock.mts';

export interface SeededIssue {
  readonly assignee: Author | null;
  /**
   * The key of the issue this one builds on, or null where it stands alone.
   */
  readonly dependsOn: null | string;
  /**
   * The name that stays the same across seeds, while GitHub gives the issue a new number each time.
   */
  readonly key: string;
  /**
   * The number GitHub gave the issue, or null where the last seed did not file it.
   */
  readonly number: null | number;
  readonly title: string;
}

/**
 * Lists every issue of the scenario with the number the last seed filed it under, in seeding order.
 */
export const seededIssuesOf = (lock: LockData | null): readonly SeededIssue[] => {
  const items = new Map(Object.entries(lock?.items ?? {}));
  return Issues.map(({ assignee, dependsOn, key, title }) => ({
    assignee,
    dependsOn: dependsOn?.key ?? null,
    key,
    number: items.get(issueLockKey(key))?.number ?? null,
    title,
  }));
};

const IssuePlaceholder = /\{\{([^{}]*)\}\}/g;

/**
 * Replaces each `{{<issue key>}}` of a text with the issue's bare number, so "issue {{<key>}}"
 * reads "issue 81", and fails on a key no issue has or an issue with no number.
 */
export const withIssueNumbers = (
  text: string,
  issues: readonly Pick<SeededIssue, 'key' | 'number'>[],
): Result<string, Error> => {
  const numbers = new Map(issues.map(({ key, number }) => [key, number]));
  const keys = [...text.matchAll(IssuePlaceholder)].map(match => match.at(1) ?? '');
  const unknown = keys.find(key => !numbers.has(key));
  if (unknown !== undefined) {
    return { error: new Error(`No seeded issue has the key "${unknown}".`) };
  }
  const missing = keys.find(key => numbers.get(key) === null);
  if (missing !== undefined) {
    return { error: new Error(`The issue "${missing}" has no number. Seed the scenario first.`) };
  }
  return {
    data: text.replaceAll(IssuePlaceholder, (_placeholder, key: string) =>
      String(numbers.get(key)),
    ),
  };
};
