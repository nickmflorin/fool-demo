import type { ChangedLinesDocument } from '@tooling/monorepo/model';
import { isExemptFromChangedLines } from '@tooling/monorepo/model';

import type { Finding } from './types.mts';

const HunkHeaderPattern = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

/**
 * Defines the counter's value before a hunk header has set it.
 *
 * A file's lines are numbered from one, so zero is unreachable once a header has been read, and a
 * body line arriving before one is content the patch does not place: counting it would annotate
 * line zero, which the Checks API rejects for the whole request rather than for that annotation.
 */
const BeforeFirstHunk = 0;

/**
 * Defines what a file's patch says about its changed lines.
 *
 * A `null` distinguishes a file whose patch the API declined to send from one whose patch added
 * nothing, and the two are scoped in opposite directions: an absent patch publishes everything
 * rather than dropping findings nobody was told about.
 */
export type AddedLines = null | ReadonlySet<number>;

/**
 * Reads the lines a patch adds, numbered against the file's new revision.
 *
 * @param {string} patch The unified diff for one file, as the pull request files API returns it.
 *
 * @returns {ReadonlySet<number>} Every line number the patch introduces or rewrites.
 */
export const addedLines = (patch: string): ReadonlySet<number> => {
  const added = new Set<number>();
  let line = BeforeFirstHunk;
  for (const text of patch.split('\n')) {
    const header = HunkHeaderPattern.exec(text);
    if (header !== null) {
      line = Number(header[1]);
    } else if (line === BeforeFirstHunk) {
      continue;
    } else if (text.startsWith('+')) {
      added.add(line);
      line += 1;
    } else if (text.startsWith(' ') || text === '') {
      line += 1;
    }
  }
  return added;
};

const linesIn = ([start, end]: readonly [number, number]): readonly number[] =>
  Array.from({ length: end - start + 1 }, (_slot, offset) => start + offset);

/**
 * Reads each file's changed lines out of a changed-lines document, where an `all` entry marks every
 * line of the file as changed.
 *
 * @param {ChangedLinesDocument} document
 *   Each file's changed lines as inclusive ranges, keyed by repository-relative path.
 * @param {(path: string) => number} lineCountOf
 *   Counts the lines of the file at a repository-relative path, which an `all` entry spans.
 *
 * @returns {ReadonlyMap<string, ReadonlySet<number>>} Each file the document names, and its lines.
 */
export const changedLinesFromDocument = (
  document: ChangedLinesDocument,
  lineCountOf: (path: string) => number,
): ReadonlyMap<string, ReadonlySet<number>> =>
  new Map(
    Object.entries(document.files).map(
      ([path, lines]) =>
        [
          path,
          new Set(
            typeof lines === 'string'
              ? linesIn([1, lineCountOf(path)])
              : lines.flatMap(range => linesIn(range)),
          ),
        ] as const,
    ),
  );

/**
 * Defines whether each level is published wherever it occurs, rather than only on the branch's own
 * lines.
 *
 * An error fails the job whoever wrote it, and someone fixing one needs every occurrence rather
 * than the subset their branch happens to touch.
 */
const IsUnscopedLevel = {
  failure: true,
  notice: false,
  warning: false,
} as const satisfies Record<Finding['level'], boolean>;

/**
 * Drops the advisory findings that fall outside the lines the branch changed.
 *
 * @param {readonly Finding[]} findings Every finding the linter reported.
 * @param {ReadonlyMap<string, AddedLines>} changed
 *   The branch's changed files, each mapped to the lines it adds. A path the map does not hold was
 *   not touched by the branch at all.
 *
 * @returns {Finding[]} The findings worth publishing, in the order they were reported.
 */
export const scopeToDiff = (
  findings: readonly Finding[],
  changed: ReadonlyMap<string, AddedLines>,
): Finding[] =>
  findings.filter(finding => {
    if (IsUnscopedLevel[finding.level]) {
      return true;
    }
    const lines = changed.get(finding.path);
    if (lines === undefined) {
      return false;
    }
    return lines === null || lines.has(finding.line);
  });

/**
 * Selects the findings that fail the run: those {@link scopeToDiff} publishes, less the advisory
 * findings of a rule exempt from failing on a changed line.
 *
 * @param {readonly Finding[]} findings Every finding the linter reported.
 * @param {ReadonlyMap<string, AddedLines>} changed
 *   The branch's changed files, each mapped to the lines it adds, on the terms
 *   {@link scopeToDiff} reads them.
 *
 * @returns {Finding[]} The findings that fail the run, in the order they were reported.
 */
export const blockingFindings = (
  findings: readonly Finding[],
  changed: ReadonlyMap<string, AddedLines>,
): Finding[] =>
  scopeToDiff(findings, changed).filter(
    finding => IsUnscopedLevel[finding.level] || !isExemptFromChangedLines(finding.rule),
  );
