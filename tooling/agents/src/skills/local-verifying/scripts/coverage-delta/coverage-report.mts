/**
 * Reads an istanbul coverage report into the files it holds below the bar.
 *
 * The reader sits here rather than beside its schema in `@tooling/testing`, because that package
 * may import no workspace (`@tooling/lib` depends on it), and the reader's error contract is
 * `@tooling/lib`'s `readJsonFile`.
 */
import { relative } from 'node:path';

import { readJsonFile } from '@tooling/lib/json-file';
import type { CoverageGap } from '@tooling/testing/istanbul/coverage-report';
import { CoverageReportSchema, gapsOf } from '@tooling/testing/istanbul/coverage-report';

/**
 * Defines the coverage report {@link coverageGapsIn} reads, and the checkout its files sit in.
 */
export interface GapLinesQuery {
  /**
   * The report's absolute path.
   */
  readonly reportPath: string;
  /**
   * The checkout the report's files are named relative to.
   */
  readonly root: string;
}

/**
 * Reads every file an istanbul `coverage-final.json` holds below the bar.
 *
 * @param {GapLinesQuery} query The report's absolute path, and the checkout its files sit in.
 *
 * @returns {CoverageGap[]} Each short file's repository-relative path and its gaps.
 */
export const coverageGapsIn = ({ reportPath, root }: GapLinesQuery): CoverageGap[] => {
  const report = readJsonFile(reportPath, {
    requireExistence: true,
    schema: CoverageReportSchema,
  });

  if (report.error !== undefined) {
    throw report.error;
  }
  return Object.values(report.data).flatMap(coverage => {
    const gap = gapsOf(coverage);
    return gap === null ? [] : [{ gap, path: relative(root, coverage.path) }];
  });
};
