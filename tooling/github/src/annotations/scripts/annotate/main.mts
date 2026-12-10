import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { messageOf } from '@larder/node-lib/errors';
import { stdout } from '@larder/node-lib/output/stdout';
import type { ChangedLinesDocument } from '@tooling/monorepo/model';
import { ChangedLinesDocumentSchema } from '@tooling/monorepo/model';

import type { ApiContext } from './api.mts';
import type { AddedLines, Finding } from '../../index.mts';

import { gitOrNull } from '../../../git/index.mts';
import {
  addedLines,
  blockingFindings,
  changedLinesFromDocument,
  scopeToDiff,
} from '../../diff.mts';

import { fetchChangedLines } from './api.mts';
import { findingsFromIssueLines } from './cspell.mts';
import { findingsFromEslintJson } from './eslint.mts';
import { publishAnnotations } from './publish.mts';
import { renderFindings, renderSummary } from './render.mts';

const FailOnChangedLinesFlag = '--fail-on-changed-lines';

const ChangedLinesFlag = '--changed-lines';

/**
 * Defines the flag that leaves the findings out of the job log, for a report another step already
 * printed in a form a reader can scan.
 */
const NoListingFlag = '--no-listing';

/**
 * Defines the commit the checkout's merge commit is diffed against for a file whose patch the files
 * API withheld.
 *
 * A pull request's workflow checks out the merge of the branch into its base, whose first parent is
 * the base, so that diff is the change the linter's own run was read against.
 */
const MergeBase = 'HEAD^1';

/**
 * Defines a report as it was read: its findings, and how much of it was not.
 */
export interface LoadedReport {
  readonly findings: Finding[];
  /**
   * The number of report lines that could not be read as findings.
   */
  readonly skipped: number;
  /**
   * Whether the report file existed.
   *
   * A linter that found nothing may write none.
   */
  readonly written: boolean;
}

/**
 * Defines what the changed-lines gate reads beside the findings.
 */
export interface ChangedLinesOptions {
  readonly changed: ReadonlyMap<string, AddedLines>;
  /**
   * The checkout a file whose patch the files API withheld is diffed in.
   */
  readonly repoRoot: string;
}

export const argumentValue = (flag: string): string | undefined => {
  const position = process.argv.indexOf(flag);
  return position === -1 ? undefined : process.argv.at(position + 1);
};

const repoRootOf = (): string => process.env.GITHUB_WORKSPACE ?? process.cwd();

/**
 * Reads a report, treating an absent file as an empty one.
 *
 * A linter that found nothing may write no file at all, which is the ordinary outcome rather than a
 * failure worth reporting.
 */
export const readReport = (path: string): string | undefined => {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return undefined;
  }
};

/**
 * Reads the findings from whichever report the caller named.
 *
 * @throws {TypeError} If neither report flag was given.
 *
 * @returns {LoadedReport} Every finding the report holds, and how much of it could not be read.
 */
export const loadReport = (): LoadedReport => {
  const lintPath = argumentValue('--eslint');
  if (lintPath !== undefined) {
    const raw = readReport(lintPath);
    return raw === undefined
      ? { findings: [], skipped: 0, written: false }
      : { findings: findingsFromEslintJson(raw, repoRootOf()), skipped: 0, written: true };
  }

  const spellingPath = argumentValue('--cspell');
  if (spellingPath !== undefined) {
    const raw = readReport(spellingPath);
    return raw === undefined
      ? { findings: [], skipped: 0, written: false }
      : { ...findingsFromIssueLines(raw), written: true };
  }

  throw new TypeError('Pass either --eslint or --cspell naming the report to publish.');
};

/**
 * Names why a report cannot be gated on, or null where every line of it was read.
 *
 * @param {LoadedReport} report The report as it was read.
 *
 * @returns {string | null} The reason, or null for none.
 */
export const unreadableReason = ({ skipped, written }: LoadedReport): null | string => {
  if (!written) {
    return 'The report was never written';
  }
  return skipped > 0 ? `${skipped} line(s) of the report were not readable as findings` : null;
};

/**
 * Names why publishing is being skipped, or null when it may go ahead.
 *
 * A fork's token is read-only, so a fork pull request never reaches the API at all and leaves its
 * findings in the job log the listing already wrote.
 */
export const publishingBlocker = (): null | string => {
  if (process.env.ANNOTATIONS_IS_FORK === 'true') {
    return 'the pull request is from a fork, whose token cannot write checks';
  }
  if ((process.env.ANNOTATIONS_PULL_NUMBER ?? '') === '') {
    return 'this run is not for a pull request';
  }
  if ((process.env.GITHUB_TOKEN ?? '') === '') {
    return 'no token was supplied';
  }
  if ((process.env.ANNOTATIONS_HEAD_SHA ?? '') === '') {
    return 'the head commit was not supplied';
  }
  return null;
};

const apiContext = (): ApiContext => ({
  fetch: globalThis.fetch,
  repository: process.env.GITHUB_REPOSITORY ?? '',
  token: process.env.GITHUB_TOKEN ?? '',
});

const addedLinesInCheckout = (path: string, repoRoot: string): null | ReadonlySet<number> => {
  const diff = gitOrNull(['diff', '--unified=0', MergeBase, 'HEAD', '--', path], {
    cwd: repoRoot,
  });
  return diff === null ? null : addedLines(diff);
};

/**
 * Checks whether no finding falls on a line the branch changed, leaving out the advisory findings
 * of a rule exempt from failing on a changed line.
 *
 * A file mapped to `null` is one whose patch the pull request files API withheld for passing its
 * size limit, and a gate that counted every line of such a file would fail the branch on the
 * backlog it never wrote, so those files are diffed in the checkout instead, and one the checkout
 * cannot diff fails the run by name.
 *
 * @param {readonly Finding[]} findings Every finding the report holds.
 * @param {ChangedLinesOptions} options The lines the branch changed, and where to diff.
 *
 * @returns {boolean} Whether the run passes the gate.
 */
export const passesChangedLines = (
  findings: readonly Finding[],
  { changed, repoRoot }: ChangedLinesOptions,
): boolean => {
  const withheld = new Set(
    findings.map(({ path }) => path).filter(path => changed.get(path) === null),
  );
  const fromCheckout = new Map(
    [...withheld].map(path => [path, addedLinesInCheckout(path, repoRoot)] as const),
  );
  const unread = [...fromCheckout].filter(([, lines]) => lines === null).map(([path]) => path);
  if (unread.length > 0) {
    stdout.log(`::error::The changed lines of ${unread.join(', ')} could not be read.`);
    return false;
  }
  const merged = new Map([...changed, ...fromCheckout]);
  const blocking = blockingFindings(findings, merged);
  const scoped = scopeToDiff(findings, merged);
  const exempted = scoped.length - blocking.length;
  if (exempted > 0) {
    stdout.muted(
      `${exempted} finding(s) on changed lines come from rules the changed-lines gate exempts, ` +
        'and do not block.',
    );
  }
  if (blocking.length > 0) {
    stdout.log(`::error::${blocking.length} finding(s) fall on lines this branch changed.`);
  }
  return blocking.length === 0;
};

export const publish = async (
  name: string,
  findings: readonly Finding[],
  changed: ReadonlyMap<string, AddedLines>,
): Promise<void> => {
  const scoped = scopeToDiff(findings, changed);

  if (scoped.length === 0) {
    stdout.success('Nothing to annotate: no finding falls on a line this branch changed.');
    return;
  }

  await publishAnnotations(apiContext(), {
    findings: scoped,
    headSha: process.env.ANNOTATIONS_HEAD_SHA ?? '',
    name,
    summary: renderSummary(scoped, findings.length),
  });
  stdout.success(`Annotated ${scoped.length} of ${findings.length} finding(s) as "${name}".`);
};

const publishOrWarn = async (
  name: string,
  findings: readonly Finding[],
  changed: ReadonlyMap<string, AddedLines>,
): Promise<void> => {
  try {
    await publish(name, findings, changed);
  } catch (error) {
    stdout.log(`::warning::Lint findings could not be annotated: ${messageOf(error)}`);
  }
};

const changedLinesOrNull = async (
  pullNumber: number,
  gating: boolean,
): Promise<Map<string, AddedLines> | null> => {
  try {
    return await fetchChangedLines(apiContext(), pullNumber);
  } catch (error) {
    const reason = messageOf(error);
    stdout.log(
      gating
        ? `::error::The changed lines could not be read, so the run fails: ${reason}`
        : `::warning::Lint findings could not be annotated: ${reason}`,
    );
    return null;
  }
};

const loadReportOrNull = (gating: boolean): LoadedReport | null => {
  try {
    return loadReport();
  } catch (error) {
    const level = gating ? 'error' : 'warning';
    const reason = messageOf(error);
    stdout.log(`::${level}::Lint findings could not be read, so none were annotated: ${reason}`);
    return null;
  }
};

const lineCountOf = (path: string): number => {
  const text = readFileSync(join(repoRootOf(), path), 'utf8');
  return text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
};

const optionalChangedLinesDocument = (
  path: string,
  gating: boolean,
): ChangedLinesDocument | null => {
  try {
    return ChangedLinesDocumentSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
  } catch (error) {
    const reason = messageOf(error);
    stdout.log(
      gating
        ? `::error::The changed lines in ${path} could not be read, so the run fails: ${reason}`
        : `::warning::The changed lines in ${path} could not be read, so the files API is ` +
            `read instead: ${reason}`,
    );
    return null;
  }
};

interface SettleOptions {
  readonly blocker: null | string;
  readonly changed: ReadonlyMap<string, AddedLines>;
  readonly gating: boolean;
  readonly reportPasses: boolean;
}

const settle = async (
  name: string,
  findings: readonly Finding[],
  { blocker, changed, gating, reportPasses }: SettleOptions,
): Promise<number> => {
  const passes = !gating || passesChangedLines(findings, { changed, repoRoot: repoRootOf() });

  if (blocker === null) {
    await publishOrWarn(name, findings, changed);
  } else {
    stdout.muted(`Not annotating "${name}" because ${blocker}.`);
  }
  return reportPasses && passes ? 0 : 1;
};

/**
 * Publishes the findings the arguments name, and gates the run on them where asked.
 *
 * @returns {Promise<number>} The exit code: 1 where the changed-lines gate refused the run, else 0.
 */
export const main = async (): Promise<number> => {
  const name = argumentValue('--name') ?? 'lint findings';
  const gating = process.argv.includes(FailOnChangedLinesFlag);

  const report = loadReportOrNull(gating);
  if (report === null) {
    return gating ? 1 : 0;
  }
  const unreadable = unreadableReason(report);
  if (gating && unreadable !== null) {
    stdout.log(`::error::${unreadable}, so the run fails.`);
  } else if (report.skipped > 0) {
    stdout.log(`::warning::${report.skipped} spelling issue line(s) were not readable.`);
  }
  const reportPasses = !gating || unreadable === null;

  if (report.findings.length === 0) {
    stdout.success(`No findings to report for "${name}".`);
    return reportPasses ? 0 : 1;
  }
  if (!process.argv.includes(NoListingFlag)) {
    stdout.log(renderFindings(report.findings).join('\n'));
  }

  const blocker = publishingBlocker();
  const documentPath = argumentValue(ChangedLinesFlag);
  if (documentPath !== undefined) {
    const document = optionalChangedLinesDocument(documentPath, gating);
    if (document !== null) {
      return settle(name, report.findings, {
        blocker,
        changed: changedLinesFromDocument(document, lineCountOf),
        gating,
        reportPasses,
      });
    }
    if (gating) {
      return 1;
    }
  }

  const pullNumber = process.env.ANNOTATIONS_PULL_NUMBER ?? '';
  if (blocker !== null && (!gating || pullNumber === '')) {
    stdout.muted(`Not annotating "${name}" because ${blocker}.`);
    return reportPasses ? 0 : 1;
  }

  const changed = await changedLinesOrNull(Number(pullNumber), gating);
  if (changed === null) {
    return gating ? 1 : 0;
  }
  return settle(name, report.findings, { blocker, changed, gating, reportPasses });
};
