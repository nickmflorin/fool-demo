import type { ChangedFileStatusEntry } from '@tooling/monorepo/model';
import { ChangedFileStatus } from '@tooling/monorepo/model';

import type { SetGitAttributeValue } from './constants.mts';

import {
  GrepRecord,
  NameStatusLetter,
  PureRenameStatus,
  SetGitAttributeValues,
  TrailingCarriageReturn,
} from './constants.mts';

const pathAfter = (remaining: Iterator<string>, status: string): string => {
  const next = remaining.next();
  if (next.done === true) {
    throw new TypeError(`Expected a path after the git status "${status}".`);
  }
  return next.value;
};

/**
 * Parses the fields of `git diff --name-status -z` into one entry per changed file, a renamed or
 * copied file under its new path and a copy as an added file.
 *
 * Git's `-z` output follows an `R` or a `C` with two paths, the old one and then the new, and every
 * other letter with one.
 *
 * @throws {TypeError}
 *   If a field where a status belongs opens on none of git's name-status letters, or the fields end
 *   before a path that status takes.
 */
export const changedFileStatusEntriesOf = (fields: readonly string[]): ChangedFileStatusEntry[] => {
  const entries: ChangedFileStatusEntry[] = [];
  const remaining = fields.values();
  for (const status of remaining) {
    switch (status.charAt(0)) {
      case NameStatusLetter.Added:
        entries.push({ path: pathAfter(remaining, status), status: ChangedFileStatus.Added });
        break;
      case NameStatusLetter.Copied:
        pathAfter(remaining, status);
        entries.push({ path: pathAfter(remaining, status), status: ChangedFileStatus.Added });
        break;
      case NameStatusLetter.Deleted:
        entries.push({ path: pathAfter(remaining, status), status: ChangedFileStatus.Deleted });
        break;
      case NameStatusLetter.Modified:
      case NameStatusLetter.TypeChanged:
        entries.push({ path: pathAfter(remaining, status), status: ChangedFileStatus.Modified });
        break;
      case NameStatusLetter.Renamed:
        pathAfter(remaining, status);
        entries.push({
          path: pathAfter(remaining, status),
          pureRename: status === PureRenameStatus,
          status: ChangedFileStatus.Renamed,
        });
        break;
      default:
        throw new TypeError(`Expected a git name-status letter, received "${status}".`);
    }
  }
  return entries;
};

/**
 * Selects the paths that the fields of `git check-attr -z` output mark `linguist-generated`.
 *
 * Git's `check-attr -z` prints the path, the attribute and its value for each path it was asked
 * about, and {@link SetGitAttributeValues} holds the values that mark a file.
 */
export const linguistGeneratedPathsOf = (fields: readonly string[]): ReadonlySet<string> =>
  new Set(
    fields.filter(
      (_field, index) =>
        index % 3 === 0 &&
        SetGitAttributeValues.has((fields.at(index + 2) ?? '') as SetGitAttributeValue),
    ),
  );

/**
 * Splits a file's text into its first lines, up to a count, each without a trailing carriage
 * return.
 */
export const leadingLinesOf = (content: string, count: number): readonly string[] =>
  content.split('\n', count).map(line => line.replace(TrailingCarriageReturn, ''));

/**
 * Groups the matching lines of `git grep -z -n` output by path, keeping those that fall within a
 * file's first lines, up to a count, each without a trailing carriage return.
 */
export const leadingLineMatchesOf = (
  output: string,
  count: number,
): ReadonlyMap<string, readonly string[]> =>
  new Map(
    [
      ...Map.groupBy(
        [...output.matchAll(GrepRecord)].flatMap(record => {
          const path = record.at(1);
          const text = record.at(3);
          return path !== undefined && text !== undefined && Number(record.at(2)) <= count
            ? [{ path, text: text.replace(TrailingCarriageReturn, '') }]
            : [];
        }),
        ({ path }) => path,
      ),
    ].map(([path, matches]) => [path, matches.map(({ text }) => text)]),
  );
