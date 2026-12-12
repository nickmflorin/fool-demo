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
 * Defines what each developer is called in a prompt, which is the name their pull requests show.
 */
export interface PromptNames {
  readonly presenter: string;
  readonly teammate: string;
}

/**
 * Replaces each `{{<issue key>}}` of a text with the issue's bare number, so "issue {{<key>}}"
 * reads "issue 81", and `{{presenter}}` and `{{teammate}}` with the names given. Fails on a key no
 * issue has, an issue with no number, and a developer with no name.
 */
export const withIssueNumbers = (
  text: string,
  issues: readonly Pick<SeededIssue, 'key' | 'number'>[],
  names?: PromptNames,
): Result<string, Error> => {
  const values = new Map<string, null | number | string>([
    ...issues.map(({ key, number }) => [key, number] as const),
    ['presenter', names?.presenter ?? null],
    ['teammate', names?.teammate ?? null],
  ]);
  const keys = [...text.matchAll(IssuePlaceholder)].map(match => match.at(1) ?? '');
  const unknown = keys.find(key => !values.has(key));
  if (unknown !== undefined) {
    return { error: new Error(`No seeded issue has the key "${unknown}".`) };
  }
  const missing = keys.find(key => values.get(key) === null);
  if (missing !== undefined) {
    return {
      error: new Error(
        missing === 'presenter' || missing === 'teammate'
          ? `The prompt names the ${missing}, and no name was given.`
          : `The issue "${missing}" has no number. Seed the scenario first.`,
      ),
    };
  }
  return {
    data: text.replaceAll(IssuePlaceholder, (_placeholder, key: string) => String(values.get(key))),
  };
};
