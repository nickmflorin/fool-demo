/**
 * Defines the year-first calendar date that a plan's facts and notes carry.
 */
export const PlanDatePattern = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Defines the pull request number a squash-merged commit's subject ends in.
 */
export const TrailingPullRequestNumber = /\(#(\d+)\)\s*$/;

/**
 * Defines the mention of an integration branch that marks a commit as landing a batch of pull
 * requests.
 */
export const IntegrationBatchMention = /\bintegration branch\b/i;

/**
 * Defines a commit body line that closes or advances an issue, whose numbers name issues rather
 * than pull requests.
 */
export const ClosingKeywordLine = /^\s*(?:closes|fixes|resolves|part of)\b/i;

/**
 * Defines the conventional commit header that opens a line of a commit body.
 *
 * A squash-merged batch's body lists each original commit's header, and the header's scope holds
 * an issue number rather than a pull request's.
 */
export const ConventionalCommitHeader = /^\s*(?:[*-]\s+)?[a-z]+\([^)]*\)!?:/i;

/**
 * Defines the plan-relative path of the root page of a plan kept as a directory.
 */
export const PlanIndexPage = 'index.md';

/**
 * Defines the operator that joins a search query's phrases, so an issue matching any one of them
 * is found.
 */
export const IssueSearchQueryJoiner = ' OR ';

/**
 * Defines a word of a lowercased title.
 */
export const PlanTitleWord = /[a-z0-9]+/g;
