import type {
  PlanAnalysisReferenceContext,
  PlanAnalysisRefusal,
  PlanAnalysisSplitContext,
  PlanAnalysisVerdict,
  PlanRunSettings,
  PlanRunSettingsContext,
} from './types.mts';
import type { Check } from '../../rules/review-engine.mts';

import {
  PlanIssueTemplate,
  PlanReferenceKind,
  PlanReferenceKinds,
  PlanReorganizationKind,
} from '../../../config/plans.mts';

/**
 * Defines the heading text under which an issue body lists its acceptance criteria.
 */
export const AcceptanceHeading = /^acceptance\b/i;

const PlanAnalysisProposedIssue = {
  body: '<the issue body, written to its template>',
  milestone: 12,
  template: PlanIssueTemplate.Task,
  title: '<the issue title>',
} as const;

const PlanAnalysisExample = {
  coverage: [
    { issues: [{ ...PlanAnalysisProposedIssue, items: ['<item id>'] }], page: '<page path>' },
  ],
  next: [{ page: '<page path>', reason: '<why this page is next>' }],
  related: [{ number: 1234, reason: '<why this candidate belongs to the plan>' }],
  reorganization: [
    {
      issue: 1234,
      keptCriteria: [1],
      kind: PlanReorganizationKind.Split,
      narrowed: { body: '<the body narrowed to what landed>', title: '<the title>' },
      references: [{ kind: PlanReferenceKind.PhaseTable, page: '<page path>', remainder: 1 }],
      remainder: [{ ...PlanAnalysisProposedIssue, criteria: [2, 3] }],
    },
    {
      issue: 1235,
      kind: PlanReorganizationKind.Flagged,
      pullRequest: 1240,
      reason: '<what the pull request closes or covers>',
    },
  ],
} satisfies PlanAnalysisVerdict;

/**
 * Defines the lines of an analysis brief that show the verdict's shape and the terms each of its
 * fields is written on.
 */
export const PlanAnalysisShapeLines = [
  '```json',
  JSON.stringify(PlanAnalysisExample, null, 2),
  '```',
  '',
  '- `related`: the candidates that belong to the plan, each with why. Only a candidate under ' +
    'Candidates may be named.',
  "- `coverage`: for each page, the open items no open issue's body covers, grouped into the " +
    'issues to file. An open issue on a page does not mean it covers every item on the page.',
  `- A proposed issue's \`template\` is one of ${Object.values(PlanIssueTemplate)
    .map(template => `\`${template}\``)
    .join(', ')}, and its \`milestone\` is a number under Milestones.`,
  '- `reorganization`: for each open issue whose work landed only in part, a `split` narrows ' +
    'the issue to what landed, to be closed, and moves the rest into `remainder`, one or more ' +
    'new issues. `keptCriteria` and each `criteria` give the numbers of the acceptance ' +
    'criteria listed under the issue, and every number lands in one of them.',
  '- An issue takes at most one `reorganization` entry, and an item appears in at most one ' +
    'proposed issue.',
  "- A split's `references` are the plan references to repoint to a `remainder` issue, named " +
    `by its position from 1. Their kinds are ${Object.values(PlanReferenceKind)
      .map(kind => `\`${kind}\` (${PlanReferenceKinds[kind].label})`)
      .join(', ')}.`,
  '- An issue an open pull request is set to close, or whose remainder an open pull request ' +
    'covers, takes `flagged` with that pull request, and no split.',
  '- Work that is only in an open or draft pull request never counts as landed.',
  '- `next`: the pages to work on next, best first, each with why: its dependencies, the pull ' +
    'requests in flight, how much it unblocks and its milestone.',
] as const;

/**
 * Defines the checks that refuse a split an analysis verdict proposes for an open issue.
 */
export const PlanAnalysisSplitChecks: readonly Check<
  PlanAnalysisSplitContext,
  PlanAnalysisRefusal
>[] = [
  {
    applies: ({ analysed }) => analysed.closers.length > 0,
    message: ({ analysed, path }) => ({
      message:
        `#${analysed.issue.number} is set to close by ` +
        `${analysed.closers.map(number => `#${number}`).join(', ')}, ` +
        'so it takes `flagged` and no split',
      path: [...path, 'kind'],
    }),
  },
  {
    applies: ({ analysed, placed }) => Math.max(0, ...placed) > analysed.criteria.length,
    message: ({ analysed, path }) => ({
      message:
        `#${analysed.issue.number} has ${analysed.criteria.length} acceptance criteria, ` +
        'so a criterion number past that names none',
      path,
    }),
  },
  {
    applies: ({ analysed, placed }) =>
      analysed.criteria.some((_criterion, index) => !placed.has(index + 1)),
    message: ({ analysed, path, placed }) => ({
      message:
        `acceptance criteria ${analysed.criteria
          .flatMap((_criterion, index) => (placed.has(index + 1) ? [] : [index + 1]))
          .join(', ')} of #${analysed.issue.number} land in neither the closed issue ` +
        'nor a new one',
      path,
    }),
  },
];

/**
 * Defines the checks that refuse a plan reference a proposed split repoints.
 */
export const PlanAnalysisReferenceChecks: readonly Check<
  PlanAnalysisReferenceContext,
  PlanAnalysisRefusal
>[] = [
  {
    applies: ({ pages, reference }) => !pages.has(reference.page),
    message: ({ path, reference }) => ({
      message: `\`${reference.page}\` is not a page of the plan`,
      path: [...path, 'page'],
    }),
  },
  {
    applies: ({ reference, split }) => reference.remainder > split.remainder.length,
    message: ({ path, reference, split }) => ({
      message:
        `remainder ${reference.remainder} names none of the ` +
        `${split.remainder.length} new issues of the split`,
      path: [...path, 'remainder'],
    }),
  },
];

/**
 * Defines the steps a report of a plan run can be at.
 */
export const PlanRunReportStepKind = Object.freeze({
  Analysing: 'analysing',
  Awaiting: 'awaiting',
  Refuting: 'refuting',
} as const);

export type PlanRunReportStepKind =
  (typeof PlanRunReportStepKind)[keyof typeof PlanRunReportStepKind];

/**
 * Defines the states a run's analysis verdict file can be in.
 */
export const PlanAnalysisStateKind = Object.freeze({
  Invalid: 'invalid',
  Missing: 'missing',
  Stale: 'stale',
  Valid: 'valid',
} as const);

export type PlanAnalysisStateKind =
  (typeof PlanAnalysisStateKind)[keyof typeof PlanAnalysisStateKind];

/**
 * Defines the checks that find each setting a command line gives another value than the run
 * records.
 */
export const PlanRunSettingChecks: readonly Check<PlanRunSettingsContext, keyof PlanRunSettings>[] =
  [
    {
      applies: ({ given, recorded }) =>
        given.base !== undefined && given.base !== recorded.facts.base,
      message: () => 'base',
    },
    {
      applies: ({ given, recorded }) =>
        given.pageFilters !== undefined &&
        [...new Set(given.pageFilters)].toSorted().join('\n') !==
          [...new Set(recorded.pageFilters)].toSorted().join('\n'),
      message: () => 'pageFilters',
    },
    {
      applies: ({ given, recorded }) =>
        given.tickedScope !== undefined && given.tickedScope !== recorded.tickedScope,
      message: () => 'tickedScope',
    },
  ];
