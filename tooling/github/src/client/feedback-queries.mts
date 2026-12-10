import { SubmittedFeedbackReviewStates } from '@tooling/monorepo/model';

const PageInfoFields = 'pageInfo { hasNextPage endCursor }';

const AuthoredFields = 'id databaseId author { login } body createdAt';

const ThreadCommentFields = `${AuthoredFields} state`;

const PendingCommentFields = `${AuthoredFields} path line originalLine`;

const pullRequestQueryOf = (selection: string): string =>
  [
    'query($owner: String!, $repo: String!, $number: Int!, $cursor: String)',
    '{ repository(owner: $owner, name: $repo) { pullRequest(number: $number)',
    `{ ${selection} } } }`,
  ].join(' ');

/**
 * Defines the GraphQL query for a pull request's author and the signed-in viewer's login.
 */
export const PullRequestHeaderQuery = [
  'query($owner: String!, $repo: String!, $number: Int!)',
  '{ viewer { login } repository(owner: $owner, name: $repo)',
  '{ pullRequest(number: $number) { author { login } } } }',
].join(' ');

/**
 * Defines the GraphQL query for a page of a pull request's review threads and their first comments,
 * which serves both the feedback read and comment placement.
 *
 * GitHub returns `line: null` once a thread is outdated, so the query also selects `originalLine`,
 * the only anchor left. GitHub's GraphQL review comment carries no thread and no diff side, so this
 * sweep is the only source of a comment's thread id, resolution and side.
 *
 * GitHub gives a thread on a whole file no line by design, as it does an outdated thread, so the
 * query selects `subjectType`, the one field that tells the two apart.
 */
export const ReviewThreadsQuery = pullRequestQueryOf(
  [
    'reviewThreads(first: 100, after: $cursor)',
    `{ ${PageInfoFields} nodes { id isResolved isOutdated diffSide path line originalLine`,
    'subjectType resolvedBy { login }',
    `comments(first: 100) { ${PageInfoFields} nodes { ${ThreadCommentFields} } } } }`,
  ].join(' '),
);

/**
 * Defines the GraphQL query for a page of one review thread's comments, by the thread's id.
 */
export const ReviewThreadCommentsQuery = [
  'query($id: ID!, $cursor: String)',
  '{ node(id: $id) { ... on PullRequestReviewThread',
  `{ comments(first: 100, after: $cursor) { ${PageInfoFields}`,
  `nodes { ${ThreadCommentFields} } } } } }`,
].join(' ');

/**
 * Defines the GraphQL query for a page of a pull request's submitted reviews.
 *
 * The query selects the node id beside `databaseId`, because GitHub's GraphQL schema declares
 * `databaseId` nullable while the global node id is always present.
 */
export const SubmittedReviewsQuery = pullRequestQueryOf(
  [
    `reviews(first: 100, after: $cursor, states: [${SubmittedFeedbackReviewStates.join(', ')}])`,
    `{ ${PageInfoFields} nodes { ${AuthoredFields} state submittedAt } }`,
  ].join(' '),
);

/**
 * Defines the GraphQL query for a page of a pull request's conversation comments.
 */
export const ConversationCommentsQuery = pullRequestQueryOf(
  `comments(first: 100, after: $cursor) { ${PageInfoFields} nodes { ${AuthoredFields} } }`,
);

/**
 * Defines the GraphQL query for a page of the viewer's pending reviews on a pull request, with
 * their first comments.
 */
export const PendingReviewsQuery = pullRequestQueryOf(
  [
    'reviews(first: 100, after: $cursor, states: [PENDING])',
    `{ ${PageInfoFields} nodes { id comments(first: 100) { ${PageInfoFields}`,
    `nodes { ${PendingCommentFields} } } } }`,
  ].join(' '),
);

/**
 * Defines the GraphQL query for a page of one pending review's comments, by the review's id, with
 * the review's id returned beside them so each comment is attributed to the review holding it.
 */
export const PendingReviewCommentsQuery = [
  'query($id: ID!, $cursor: String)',
  '{ node(id: $id) { ... on PullRequestReview',
  `{ id comments(first: 100, after: $cursor) { ${PageInfoFields}`,
  `nodes { ${PendingCommentFields} } } } } }`,
].join(' ');
