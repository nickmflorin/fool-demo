import type { PlanIssueSearch } from '@tooling/monorepo/model';

import { PlanIssueSearchScope } from './constants.mts';

const PageInfoFields = 'pageInfo { hasNextPage endCursor }';

const MilestoneFields = 'milestone { number title }';

const IssueFields = [
  `number title state stateReason body ${MilestoneFields}`,
  'subIssues(first: 100) { pageInfo { hasNextPage } nodes { number } }',
].join(' ');

const PullRequestIssueFields = `number title state body ${MilestoneFields}`;

const RepositoryVariables = '$owner: String!, $repo: String!';

/**
 * Defines the most issues one read of issues by number asks GitHub for.
 */
export const PlanIssuesPerQuery = 50;

/**
 * Defines the states GitHub's GraphQL API gives an issue or a pull request.
 */
export const PlanWireStateNames = ['CLOSED', 'MERGED', 'OPEN'] as const;

/**
 * Defines the `gh api graphql` arguments that fill a query's owner and repository from the
 * repository `gh` runs in.
 */
export const PlanRepositoryVariables = Object.freeze([
  '-F',
  'owner={owner}',
  '-F',
  'repo={repo}',
] as const);

/**
 * Defines the GraphQL query that reads one page of the repository's open pull requests, with the
 * first page of the paths each changes.
 */
export const PlanOpenPullRequestsQuery = [
  `query(${RepositoryVariables}, $cursor: String)`,
  '{ repository(owner: $owner, name: $repo)',
  `{ pullRequests(states: OPEN, first: 50, after: $cursor) { ${PageInfoFields}`,
  'nodes { number title body isDraft baseRefName headRefName',
  `files(first: 100) { ${PageInfoFields} nodes { path } }`,
  'closingIssuesReferences(first: 50) { pageInfo { hasNextPage } nodes { number } } } } } }',
].join(' ');

/**
 * Defines the GraphQL query that reads whether a pull request merged, with one page of the paths it
 * changes.
 */
export const PlanPullRequestChangesQuery = [
  `query(${RepositoryVariables}, $number: Int!, $cursor: String)`,
  '{ repository(owner: $owner, name: $repo) { pullRequest(number: $number) { merged',
  `files(first: 100, after: $cursor) { ${PageInfoFields} nodes { path } } } } }`,
].join(' ');

/**
 * Defines the GraphQL query that reads one page of an issue search.
 */
export const PlanIssueSearchQuery = [
  'query($search: String!, $cursor: String)',
  `{ search(query: $search, type: ISSUE, first: 100, after: $cursor) { ${PageInfoFields}`,
  `nodes { ... on Issue { ${IssueFields} } } } }`,
].join(' ');

/**
 * Defines the GraphQL query that reads one page of a milestone's issues.
 */
export const PlanMilestoneIssuesQuery = [
  `query(${RepositoryVariables}, $milestone: Int!, $cursor: String)`,
  '{ repository(owner: $owner, name: $repo) { milestone(number: $milestone)',
  `{ issues(first: 100, after: $cursor) { ${PageInfoFields} nodes { ${IssueFields} } } } } }`,
].join(' ');

/**
 * Builds the GraphQL query that reads each numbered issue or pull request of the repository in one
 * request.
 */
export const planIssuesQueryOf = (numbers: readonly number[]): string =>
  [
    `query(${RepositoryVariables}) { repository(owner: $owner, name: $repo) {`,
    ...numbers.map(
      number =>
        `n${number}: issueOrPullRequest(number: ${number}) { ... on Issue { ${IssueFields} }` +
        ` ... on PullRequest { ${PullRequestIssueFields} } }`,
    ),
    '} }',
  ].join(' ');

/**
 * Builds the search for the repository's issues whose body holds the text.
 *
 * GitHub's search splits a path into tokens, so a result's body need not hold the text as written.
 */
export const planIssueSearchOf = (text: string): string =>
  `${PlanIssueSearchScope} in:body "${text}"`;

/**
 * Builds the two searches each query of a plan's term search runs, one among the repository's open
 * issues and one among those closed since the search's date.
 *
 * The open and the closed issues are searched apart rather than joined with `OR`, because a query
 * may already hold the 5 boolean operators and the 256 characters GitHub's search accepts.
 */
export const planMatchingIssueSearchesOf = ({ closedSince, queries }: PlanIssueSearch): string[] =>
  queries.flatMap(query => [
    `${PlanIssueSearchScope} ${query} is:open`,
    `${PlanIssueSearchScope} ${query} is:closed closed:>=${closedSince.toISODate()}`,
  ]);
