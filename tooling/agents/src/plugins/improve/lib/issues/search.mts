import { CommandError, gh } from '@tooling/github/git';

import { isPlainObject } from '../guards.mts';

/**
 * Describes one row of the JSON that `gh issue list` prints for an issue search.
 */
export interface IssueMatch {
  readonly number: number;
  readonly state: string;
  readonly title: string;
  readonly url: string;
}

/**
 * Defines the outcome of an issue search, either the matches found or the reason the search could
 * not run.
 *
 * A search that cannot run comes back as a value rather than a thrown error, because the check must
 * never block staging a candidate.
 */
export type IssueSearchResult =
  | { readonly matches: readonly IssueMatch[]; readonly ok: true; readonly reason?: never }
  | { readonly matches?: never; readonly ok: false; readonly reason: string };

/**
 * Defines the search that looks up existing issues for a query before a candidate is staged.
 */
export type IssueSearch = (query: string) => IssueSearchResult;

/**
 * Defines how long the `gh` search may run before it is abandoned, in milliseconds.
 *
 * A live session waits on this search before it stages a candidate, so the timeout caps the latency
 * that session pays.
 */
const IssueSearchTimeoutMillis = 5000;
const IssueSearchLimit = 5;
const NonAlphanumericRun = /[^a-zA-Z0-9]+/g;

const isIssueMatch = (value: unknown): value is IssueMatch =>
  isPlainObject(value) &&
  typeof value.number === 'number' &&
  typeof value.title === 'string' &&
  typeof value.state === 'string' &&
  typeof value.url === 'string';

const failed = (reason: string): IssueSearchResult => ({ ok: false, reason });

const reasonOf = (error: unknown): string => {
  if (error instanceof CommandError) {
    return error.detail;
  }
  return error instanceof Error ? error.message : String(error);
};

const parseMatches = (text: string): IssueSearchResult => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return failed(`gh printed invalid JSON (${reasonOf(error)})`);
  }
  if (!Array.isArray(parsed) || !parsed.every(isIssueMatch)) {
    return failed('gh printed an unexpected shape');
  }
  return {
    matches: parsed.map(({ number, state, title, url }) => ({ number, state, title, url })),
    ok: true,
  };
};

export const issueQueryFromTitle = (title: string): string =>
  title.replaceAll(NonAlphanumericRun, ' ').trim().toLowerCase();

/**
 * Builds the issue search that asks GitHub through `gh`, returning a failed result rather than
 * throwing.
 *
 * Setting `IMPROVE_ISSUE_SEARCH=off` skips the search, so hooks and CI can run the candidate check
 * without `gh` credentials or network access.
 */
export const createGhIssueSearch =
  (cwd: string, environment: NodeJS.ProcessEnv): IssueSearch =>
  query => {
    if (environment.IMPROVE_ISSUE_SEARCH === 'off') {
      return failed('disabled by IMPROVE_ISSUE_SEARCH=off');
    }
    let stdout: string;
    try {
      stdout = gh(
        [
          'issue',
          'list',
          '--search',
          query,
          '--state',
          'all',
          '--limit',
          String(IssueSearchLimit),
          '--json',
          'number,title,state,url',
        ],
        { cwd, timeout: IssueSearchTimeoutMillis },
      );
    } catch (error) {
      return failed(reasonOf(error));
    }
    return parseMatches(stdout);
  };
