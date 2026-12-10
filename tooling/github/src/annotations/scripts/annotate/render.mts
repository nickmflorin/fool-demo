import type { AnnotationLevel } from '@tooling/monorepo/config/annotations';

import type { Finding } from '../../index.mts';

const PositionWidth = 7;

const positionOf = (finding: Finding): string =>
  (finding.column === undefined ? `${finding.line}` : `${finding.line}:${finding.column}`).padEnd(
    PositionWidth,
  );

const groupByPath = (findings: readonly Finding[]): Map<string, Finding[]> => {
  const grouped = new Map<string, Finding[]>();
  for (const finding of findings) {
    const existing = grouped.get(finding.path);
    if (existing === undefined) {
      grouped.set(finding.path, [finding]);
    } else {
      existing.push(finding);
    }
  }
  return grouped;
};

/**
 * Renders findings for the job log, grouped by file.
 *
 * The listing exists because publishing through the Checks API means the linter writes JSON to a
 * file rather than a report to the terminal, and a log that shows nothing would make a red job
 * unreadable without opening the pull request.
 *
 * @returns {string[]} One line per finding, each file's group opening with its path.
 */
export const renderFindings = (findings: readonly Finding[]): string[] =>
  [...groupByPath(findings)].flatMap(([path, group]) => [
    path,
    ...group.map(finding =>
      [`  ${positionOf(finding)}`, finding.level.padEnd('warning'.length), finding.message]
        .concat(finding.rule === undefined ? [] : [finding.rule])
        .join('  '),
    ),
  ]);

/**
 * Counts how many findings sit at each level.
 *
 * @param {readonly Finding[]} findings The findings to count.
 *
 * @returns {Record<AnnotationLevel, number>} The tally, with a zero for a level nothing reported.
 */
export const countByLevel = (findings: readonly Finding[]): Record<AnnotationLevel, number> =>
  findings.reduce((tally, finding) => ({ ...tally, [finding.level]: tally[finding.level] + 1 }), {
    failure: 0,
    notice: 0,
    warning: 0,
  });

/**
 * Renders the sentence the check run carries above its annotations.
 *
 * @param {readonly Finding[]} published The findings the check run annotates.
 * @param {number} reported How many the linter reported in total, before diff scoping.
 *
 * @returns {string} The summary, naming what was dropped so a reader is not left guessing.
 */
export const renderSummary = (published: readonly Finding[], reported: number): string => {
  const tally = countByLevel(published);
  const advisory = tally.warning + tally.notice;
  const levels = `${tally.failure} error(s) and ${advisory} advisory finding(s)`;
  if (published.length === reported) {
    return `${levels}.`;
  }
  return (
    `${levels}. ${reported - published.length} further advisory finding(s) fall on lines this ` +
    'branch did not change and are not annotated.'
  );
};
