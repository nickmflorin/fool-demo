const ActivityFields = 'author { login } createdAt url';

const PageInfoFields = 'pageInfo { hasNextPage endCursor }';

type ContextsArguments = 'first: 100' | 'first: 100, after: $cursor';

const checkRollupSelectionOf = (contextsArguments: ContextsArguments): string =>
  [
    `statusCheckRollup { contexts(${contextsArguments}) { ${PageInfoFields} nodes {`,
    '__typename',
    '... on CheckRun { name status conclusion startedAt',
    'checkSuite { workflowRun { workflow { name } } } }',
    '... on StatusContext { context state createdAt }',
    '} } }',
  ].join(' ');

const ChecksSelection = [
  'commits(last: 1) { nodes { commit { oid',
  checkRollupSelectionOf('first: 100'),
  '} } }',
].join(' ');

/**
 * Defines the query for a page of one commit's check contexts, with the commit named by its oid.
 *
 * A push moves a pull request's last commit, so a page read through the pull request again could
 * come from a newer head than the page before it and mix two commits' checks.
 */
export const CommitCheckContextsQuery = [
  'query($owner: String!, $repo: String!, $oid: GitObjectID!, $cursor: String)',
  '{ repository(owner: $owner, name: $repo) { object(oid: $oid) { ... on Commit',
  `{ ${checkRollupSelectionOf('first: 100, after: $cursor')} } } } }`,
].join(' ');

export const PullRequestStatusQuery = [
  'query($owner: String!, $repo: String!, $number: Int!)',
  '{ viewer { login } repository(owner: $owner, name: $repo)',
  '{ pullRequest(number: $number) { number state isDraft baseRefName baseRefOid headRefName',
  'headRefOid mergeable reviewDecision',
  'latestOpinionatedReviews(first: 50) { nodes { author { login } state } }',
  `comments(last: 20) { nodes { ${ActivityFields} } }`,
  `reviews(last: 20) { nodes { ${ActivityFields} state submittedAt } }`,
  `reviewThreads(last: 50) { nodes { comments(last: 1) { nodes { ${ActivityFields} } } } }`,
  `${ChecksSelection} } } }`,
].join(' ');
