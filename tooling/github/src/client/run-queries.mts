const PullRequestFields = [
  'number title state isDraft mergeable baseRefName headRefName reviewDecision author { login }',
  'reviews { totalCount } reviewThreads(first: 100) { nodes { isResolved } }',
  'closingIssuesReferences(first: 10) { nodes { number } }',
  'commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }',
].join(' ');

const IssueFields = 'number title state author { login } labels(first: 20) { nodes { name } }';

const LatestFirst = 'orderBy: { field: UPDATED_AT, direction: ASC }';

/**
 * Defines the GraphQL query that reads the signed-in user's login with the repository's fifty most
 * recently updated issues and pull requests, in whatever state each is.
 */
export const RunSnapshotQuery = [
  'query($owner: String!, $repo: String!)',
  '{ viewer { login } repository(owner: $owner, name: $repo)',
  `{ issues(last: 50, ${LatestFirst}) { nodes { ${IssueFields} } }`,
  `pullRequests(last: 50, ${LatestFirst}) { nodes { ${PullRequestFields} } } } }`,
].join(' ');
