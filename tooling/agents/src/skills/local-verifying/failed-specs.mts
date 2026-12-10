import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { z } from 'zod';
import { readJsonFile } from '@tooling/lib/json-file';
import { LocalVerifyingCache } from '@tooling/monorepo/config/local-verifying';

import { digest } from './ledger.mts';
import { CheckRecordSchema, TestRunScope } from './schemas.mts';

const TestCheckVariable = 'LOCAL_VERIFYING_TEST_CHECK';

const TestReportSchema = z.object({
  testResults: z.array(
    z.object({
      assertionResults: z.array(z.object({ status: z.string() })).default([]),
      name: z.string(),
      status: z.string(),
    }),
  ),
});

const NarrowingSchema = z.object({ narrowedFrom: z.string() });

const CoverageGapsSchema = z.object({ coverageGaps: z.array(z.string()) });

const ScopeSchema = z.object({ scope: z.nativeEnum(TestRunScope) });

/**
 * Defines the part of a test check's record that execute hands the coverage delta through the
 * environment.
 *
 * The delta runs as a child process, and it may not import the records the entry folder owns, so
 * the slice it needs travels with it. The slice carries the run's command because a record from a
 * differently scoped run, a `--since` round or a full measurement, would otherwise narrow a
 * whole-branch rerun past files that run never covered, and comparing the recorded command to the
 * current check's is how the two are told apart.
 */
export const PriorTestRunSchema = CheckRecordSchema.pick({
  at: true,
  command: true,
  coverageGaps: true,
  failedSpecs: true,
  namedSpecRun: true,
  passed: true,
  status: true,
  tree: true,
});

export type PriorTestRun = z.infer<typeof PriorTestRunSchema>;

const TestCheckSchema = z.object({
  command: z.string(),
  id: z.string(),
  prior: PriorTestRunSchema.optional(),
});

/**
 * Defines what execute hands the coverage delta for one test check: the check's id, its command,
 * and its prior run where one was recorded.
 *
 * The delta runs as a child process with no other way to learn which command it reruns for, and
 * that command is what tells a prior run of the same scope from one of another.
 */
export type TestCheck = z.infer<typeof TestCheckSchema>;

/**
 * Defines which check's report files a lookup reads or writes, and the checkout they sit under.
 */
export interface TestReportQuery {
  readonly id: string;
  readonly root: string;
}

/**
 * Defines the Vitest arguments that write a check's JSON report, and the path they write it to.
 */
export interface TestReporter {
  readonly args: readonly string[];
  readonly report: string;
}

const testReportPathOf = ({ id, root }: TestReportQuery): string =>
  join(root, LocalVerifyingCache.reports, `${digest([id])}.json`);

const narrowingPathOf = ({ id, root }: TestReportQuery): string =>
  join(root, LocalVerifyingCache.reports, `${digest([id])}.narrowed.json`);

const coverageGapsPathOf = ({ id, root }: TestReportQuery): string =>
  join(root, LocalVerifyingCache.reports, `${digest([id])}.gaps.json`);

const scopePathOf = ({ id, root }: TestReportQuery): string =>
  join(root, LocalVerifyingCache.reports, `${digest([id])}.scope.json`);

/**
 * Builds the environment that carries a {@link TestCheck} to the coverage delta.
 *
 * An environment variable rather than a flag leaves the delta's command unchanged, and with it the
 * fingerprint the check is recorded under.
 */
export const testCheckEnvOf = (check: TestCheck): Readonly<Record<string, string>> => ({
  [TestCheckVariable]: JSON.stringify(check),
});

/**
 * Reads the {@link TestCheck} an environment carries, or `null` where it carries none.
 *
 * Only execute writes the value, so a malformed one is a defect rather than input to tolerate.
 *
 * @param {NodeJS.ProcessEnv} env The environment the delta runs in.
 *
 * @throws {TypeError} If the variable does not hold JSON.
 *
 * @returns {null | TestCheck} The check, or `null` where the variable is unset or empty.
 */
export const testCheckIn = (env: NodeJS.ProcessEnv): null | TestCheck => {
  const text = env[TestCheckVariable];
  if (text === undefined || text === '') {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new TypeError(`${TestCheckVariable} does not hold JSON: ${text}`, { cause: error });
  }
  return TestCheckSchema.parse(parsed);
};

/**
 * Builds the Vitest reporter arguments that keep the default output and write a check's JSON report
 * beside it.
 *
 * With two reporters set, `--outputFile.json` is the form that names the JSON reporter's file
 * unambiguously. The file is named by a digest of the check's id because a module-root file cannot
 * import `safeName` from the entry folder.
 */
export const testReporterOf = (query: TestReportQuery): TestReporter => {
  const report = testReportPathOf(query);
  return {
    args: ['--reporter=default', '--reporter=json', `--outputFile.json=${report}`],
    report,
  };
};

/**
 * Removes a check's report, narrowing, coverage-gap and scope files ahead of its run.
 *
 * A run killed by a timeout writes no report, and it must not then read the previous run's failures
 * as its own.
 */
export const clearTestReports = (query: TestReportQuery): void => {
  mkdirSync(join(query.root, LocalVerifyingCache.reports), { recursive: true });
  rmSync(testReportPathOf(query), { force: true });
  rmSync(narrowingPathOf(query), { force: true });
  rmSync(coverageGapsPathOf(query), { force: true });
  rmSync(scopePathOf(query), { force: true });
};

/**
 * Writes the coverage gaps a check's run left, for execute to record.
 *
 * Vitest's `reportOnFailure` is off by default, so without the gaps a failing run measured nothing,
 * and a narrowed pass would vouch for coverage no run measured.
 */
export const writeCoverageGaps = (
  query: TestReportQuery,
  coverageGaps: readonly string[],
): void => {
  mkdirSync(join(query.root, LocalVerifyingCache.reports), { recursive: true });
  writeFileSync(coverageGapsPathOf(query), `${JSON.stringify({ coverageGaps })}\n`);
};

/**
 * Reads the coverage gaps a check's run wrote, or undefined where it wrote none.
 *
 * @see {@link writeCoverageGaps} for why the gaps are kept.
 */
export const coverageGapsOf = (query: TestReportQuery): string[] | undefined =>
  readJsonFile(coverageGapsPathOf(query), { schema: CoverageGapsSchema }).data?.coverageGaps;

/**
 * Reads the spec files a check's run failed, relative to the checkout and sorted, or `undefined`
 * where the run left no report.
 *
 * A rerun after one failing spec would otherwise rerun whole suites of hundreds to thousands of
 * tests, and Vitest's JSON reporter is the only structured source of which specs failed.
 */
export const failedSpecsOf = (query: TestReportQuery): string[] | undefined =>
  readJsonFile(testReportPathOf(query), { schema: TestReportSchema })
    .data?.testResults.flatMap(result =>
      result.status === 'failed' ? [relative(query.root, result.name)] : [],
    )
    .toSorted();

/**
 * Reads the spec files a check's run passed, relative to the checkout and sorted, or undefined
 * where the run left no report.
 */
export const passedSpecsOf = (query: TestReportQuery): string[] | undefined =>
  readJsonFile(testReportPathOf(query), { schema: TestReportSchema })
    .data?.testResults.flatMap(result =>
      result.status === 'passed' ? [relative(query.root, result.name)] : [],
    )
    .toSorted();

const RanAssertionStatuses = new Set(['failed', 'passed']);

/**
 * Reads the spec files in which a check's run passed or failed at least one test, relative to the
 * checkout and sorted, or undefined where the run left no report.
 *
 * Vitest lists a file whose tests are all skipped or todo in its report, so a listed file is no
 * evidence that any of its tests ran.
 */
export const ranSpecsOf = (query: TestReportQuery): string[] | undefined => {
  const { data } = readJsonFile(testReportPathOf(query), { schema: TestReportSchema });
  return data?.testResults
    .flatMap(result =>
      result.assertionResults.some(assertion => RanAssertionStatuses.has(assertion.status))
        ? [relative(query.root, result.name)]
        : [],
    )
    .toSorted();
};

/**
 * Writes the earlier run a check's narrowed run rests on, for execute to record.
 *
 * The coverage delta runs as a child process while execute writes the record, so the narrowing
 * reaches the record through this file.
 */
export const writeTestNarrowing = (query: TestReportQuery, narrowedFrom: string): void => {
  mkdirSync(join(query.root, LocalVerifyingCache.reports), { recursive: true });
  writeFileSync(narrowingPathOf(query), `${JSON.stringify({ narrowedFrom })}\n`);
};

/**
 * Removes a check's narrowing file, for a narrowed run whose outcome a further run settles, which
 * rests on no earlier run.
 */
export const clearTestNarrowing = (query: TestReportQuery): void =>
  rmSync(narrowingPathOf(query), { force: true });

/**
 * Reads the earlier run a check's narrowed run rests on, or undefined where the run was not
 * narrowed.
 */
export const testNarrowingOf = (query: TestReportQuery): string | undefined =>
  readJsonFile(narrowingPathOf(query), { schema: NarrowingSchema }).data?.narrowedFrom;

export const writeTestScope = (query: TestReportQuery, scope: TestRunScope): void => {
  mkdirSync(join(query.root, LocalVerifyingCache.reports), { recursive: true });
  writeFileSync(scopePathOf(query), `${JSON.stringify({ scope })}\n`);
};

/**
 * Reads the scope a check's run wrote, or undefined where it wrote none.
 *
 * @see {@link writeTestScope} for why the scope is kept.
 */
export const testScopeOf = (query: TestReportQuery): TestRunScope | undefined =>
  readJsonFile(scopePathOf(query), { schema: ScopeSchema }).data?.scope;
