import type { IssuesLine, Line, PlanLine, StatusLine, StepLine } from './types.mts';

const StepMarks = Object.freeze({
  done: 'done',
  failed: 'FAILED',
  skipped: 'skipped',
  started: '...',
} as const);

const listOf = (values: readonly (number | string)[]): string =>
  values.length === 0 ? 'none' : values.join(', ');

const stepTextOf = ({ detail, label, state }: StepLine): string =>
  `[${StepMarks[state]}] ${label}${detail === undefined ? '' : ` (${detail})`}`;

const ShortShaLength = 7;

const commitTextOf = ({ sha, subject }: PlanLine['discardsCommits'][number]): string =>
  `${sha.slice(0, ShortShaLength)} ${subject}`;

const pullRequestsTextOf = ({ pullRequests: { closed, merged, open } }: StatusLine): string =>
  `${open} open, ${merged} merged, ${closed} closed`;

const peerTextOf = ({ peer: { collaborator, login, tokenPresent } }: StatusLine): string =>
  [
    login,
    collaborator ? 'a collaborator' : 'not a collaborator yet',
    `token ${tokenPresent ? 'present' : 'missing'}`,
  ].join(', ');

const ciTextOf = ({ ci: { lastConclusion, workflowRegistered } }: StatusLine): string =>
  [
    `workflow ${workflowRegistered ? 'registered' : 'not registered'}`,
    `last run ${lastConclusion ?? 'none'}`,
  ].join(', ');

const statusTextOf = (status: StatusLine): string =>
  [
    `Seeded:            ${status.seeded ? 'yes' : 'no'}`,
    `Base (seed-base):  ${status.base === '' ? 'not marked' : status.base}`,
    `main ahead of it:  ${status.mainAheadOfBase} commit(s)`,
    `Issues:            ${status.issues.open} open, ${status.issues.closed} closed`,
    `Pull requests:     ${pullRequestsTextOf(status)}`,
    `Branches:          ${status.branches} besides main`,
    `Teammate:          ${peerTextOf(status)}`,
    `CI:                ${ciTextOf(status)}`,
  ].join('\n');

const moveTextOf = ({ movesMain }: PlanLine): string =>
  movesMain === null ? 'no' : `back to ${movesMain.to.slice(0, ShortShaLength)}`;

const planTextOf = (plan: PlanLine): string =>
  [
    'A reset would:',
    `  close pull requests: ${listOf(plan.closes.pullRequests.map(number => `#${number}`))}`,
    `  close issues:        ${listOf(plan.closes.issues.map(number => `#${number}`))}`,
    `  delete branches:     ${listOf(plan.deletesBranches)}`,
    `  move main:           ${moveTextOf(plan)}`,
    `  discard from main:   ${listOf(plan.discardsCommits.map(commitTextOf))}`,
    `  left alone:          ${listOf([
      ...plan.leavesAlone.pullRequests.map(number => `#${number}`),
      ...plan.leavesAlone.branches,
    ])}`,
    'Run it again with --yes to do this.',
  ].join('\n');

const issuesTextOf = ({ issues }: IssuesLine): string =>
  issues
    .map(({ key, number, title }) => `${number === null ? '-' : `#${number}`}  ${key}  ${title}`)
    .join('\n');

const textOf = (line: Line): string => {
  switch (line.kind) {
    case 'done': {
      return line.summary;
    }
    case 'failed': {
      return [`Failed: ${line.error}`, ...(line.fix === undefined ? [] : [line.fix])].join('\n');
    }
    case 'issues': {
      return issuesTextOf(line);
    }
    case 'plan': {
      return planTextOf(line);
    }
    case 'status': {
      return statusTextOf(line);
    }
    case 'step': {
      return stepTextOf(line);
    }
  }
};

export interface ReporterOptions {
  readonly json: boolean;
  /**
   * Values no line may carry, which are struck from every line before it is written.
   */
  readonly secrets: readonly string[];
  readonly write: (text: string) => void;
}

/**
 * Builds the function that writes one output line, as a JSON line or as text for a person.
 */
export const reporterOf =
  ({ json, secrets, write }: ReporterOptions) =>
  (line: Line): void => {
    const text = json ? JSON.stringify(line) : textOf(line);
    write(secrets.reduce((struck, secret) => struck.replaceAll(secret, '[redacted]'), text));
  };
