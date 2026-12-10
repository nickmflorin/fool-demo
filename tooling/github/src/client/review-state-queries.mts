const PageInfoFields = 'pageInfo { hasNextPage endCursor }';

const ReviewCommentFields =
  'databaseId body path originalLine originalCommit { oid } replyTo { id }';

/**
 * Builds a GraphQL query that selects the given fields of one pull request.
 *
 * GraphQL rejects a query that declares a variable it never uses, so a query declares only the
 * variables its own selection reads.
 */
const pullRequestQueryOf = (selection: string, variables = '$cursor: String'): string =>
  [
    `query($owner: String!, $repo: String!, $number: Int!, ${variables})`,
    '{ repository(owner: $owner, name: $repo) { pullRequest(number: $number)',
    `{ ${selection} } } }`,
  ].join(' ');

/**
 * Defines the GraphQL query that reads the signed-in viewer's login and the header of the pull
 * request whose review state is read.
 */
export const ReviewStateHeaderQuery = [
  'query($owner: String!, $repo: String!, $number: Int!)',
  '{ viewer { login } repository(owner: $owner, name: $repo)',
  '{ pullRequest(number: $number) { author { login } state isDraft',
  'headRefOid baseRefOid updatedAt } } }',
].join(' ');

/**
 * Defines the GraphQL query that reads one page of a pull request's requested reviewers.
 *
 * GitHub lets a reviewer that is not a user be requested, and such a reviewer has no user login.
 */
export const ReviewRequestsQuery = pullRequestQueryOf(
  [
    'reviewRequests(first: 100, after: $cursor)',
    `{ ${PageInfoFields} nodes { requestedReviewer { ... on User { login } } } }`,
  ].join(' '),
);

/**
 * Defines the GraphQL query that reads one page of one author's reviews on a pull request, with
 * their comments.
 *
 * The REST API cannot see a pending review's comments, so a read that must include the viewer's
 * pending review goes through GraphQL.
 */
export const ViewerReviewsQuery = pullRequestQueryOf(
  [
    'reviews(first: 100, after: $cursor, author: $author)',
    `{ ${PageInfoFields} nodes { id databaseId state body submittedAt commit { oid }`,
    `comments(first: 100) { ${PageInfoFields} nodes { ${ReviewCommentFields} } } } }`,
  ].join(' '),
  '$cursor: String, $author: String',
);

/**
 * Defines the GraphQL query that reads one page of a review's comments.
 */
export const ViewerReviewCommentsQuery = [
  'query($id: ID!, $cursor: String)',
  '{ node(id: $id) { ... on PullRequestReview',
  `{ comments(first: 100, after: $cursor) { ${PageInfoFields}`,
  `nodes { ${ReviewCommentFields} } } } } }`,
].join(' ');
