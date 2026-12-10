import { AgentId } from '../generated/agent-ids.mts';

/**
 * Defines the parts a reader's or a triager's drafts block divides its drafts into, each numbered
 * and written apart from the others.
 */
export const ReaderDraftsPart = Object.freeze({
  Correctness: 'correctness',
  Lenses: 'lenses',
  Rules: 'rules',
} as const);

export type ReaderDraftsPart = (typeof ReaderDraftsPart)[keyof typeof ReaderDraftsPart];

/**
 * Defines, for each part, the file its drafts are written to, the prefix of the ids they are
 * assigned and the label the draft counts name it by.
 */
export const ReaderDraftsParts = {
  [ReaderDraftsPart.Correctness]: {
    fileName: 'correctness.json',
    idPrefix: 'C',
    label: 'correctness',
  },
  [ReaderDraftsPart.Lenses]: { fileName: 'lenses.json', idPrefix: 'L', label: 'lens' },
  [ReaderDraftsPart.Rules]: { fileName: 'rules.json', idPrefix: 'R', label: 'rules' },
} as const satisfies Record<
  ReaderDraftsPart,
  { readonly fileName: string; readonly idPrefix: string; readonly label: string }
>;

/**
 * Defines the roles an agent whose report carries drafts is named under.
 */
export const ReaderDraftsRole = Object.freeze({ Reader: 'reader', Triager: 'triager' } as const);

export type ReaderDraftsRole = (typeof ReaderDraftsRole)[keyof typeof ReaderDraftsRole];

/**
 * Defines, for each role, the agent types an agent named under it may be and the parts its drafts
 * block holds.
 */
export const ReaderDraftsRoles = {
  [ReaderDraftsRole.Reader]: {
    agentTypes: [AgentId.PrReviewer, AgentId.PrRuleReviewer, AgentId.PrLensReviewer],
    parts: [ReaderDraftsPart.Rules, ReaderDraftsPart.Lenses],
  },
  [ReaderDraftsRole.Triager]: {
    agentTypes: [AgentId.FeedbackTriager],
    parts: [ReaderDraftsPart.Correctness],
  },
} as const satisfies Record<
  ReaderDraftsRole,
  { readonly agentTypes: readonly AgentId[]; readonly parts: readonly ReaderDraftsPart[] }
>;

/**
 * Defines the agent type of a review reader or a feedback triager whose report carries drafts.
 */
export type ReaderDraftsAgentType =
  (typeof ReaderDraftsRoles)[ReaderDraftsRole]['agentTypes'][number];

/**
 * Defines the text of the report heading a reader's or a triager's drafts block sits under, which
 * also opens the heading of a drafts block written for one pull request.
 */
export const ReaderDraftsHeadingText = 'Drafts';

/**
 * Defines the text that joins the drafts heading's text to the number of the pull request a drafts
 * block is written for.
 */
export const ReaderDraftsPullRequestHeadingMark = ': #';

/**
 * Defines the pattern of the report heading a drafts block written for one pull request sits under,
 * capturing that pull request's number.
 */
export const ReaderDraftsPullRequestHeadingPattern = new RegExp(
  `^${ReaderDraftsHeadingText}${ReaderDraftsPullRequestHeadingMark}(\\d+)$`,
);

/**
 * Defines the level of the report heading a reader's or a triager's drafts block sits under.
 */
export const ReaderDraftsHeadingLevel = 2;

/**
 * Defines the info string of the fenced block that holds a reader's or a triager's drafts.
 */
export const ReaderDraftsBlockTag = 'json';

/**
 * Defines the mark before each pull request number a reviewer agent's launch prompt lists.
 */
export const ReviewerLaunchPullRequestMark = '#';

/**
 * Defines the text between two of the pull requests a reviewer agent's launch prompt lists.
 */
export const ReviewerLaunchPullRequestsSeparator = ', ';

/**
 * Defines the pattern of the line in a reviewer agent's launch prompt that lists the several pull
 * requests it reviews, capturing the list.
 */
export const ReviewerLaunchPullRequestsPattern = new RegExp(
  [
    '^\\s*Pull requests: (',
    `${ReviewerLaunchPullRequestMark}\\d+`,
    `(?:${ReviewerLaunchPullRequestsSeparator}${ReviewerLaunchPullRequestMark}\\d+)*`,
    ')\\b',
  ].join(''),
);
