import type { ClosingIssue, Milestone, PullRequestLinks } from './verdict.mts';

const field = (value: unknown, key: string): unknown => {
  if (typeof value !== 'object' || value === null || !Object.hasOwn(value, key)) {
    return undefined;
  }
  const member: unknown = Reflect.get(value, key);
  return member;
};

const nodesOf = (connection: unknown): readonly unknown[] => {
  const nodes = field(connection, 'nodes');
  return Array.isArray(nodes) ? nodes : [];
};

const unexpected = (what: string): TypeError =>
  new TypeError(`unexpected GraphQL response: ${what}`);

const toMilestone = (value: unknown): Milestone | null => {
  if (value === null || value === undefined) {
    return null;
  }
  const number = field(value, 'number');
  const title = field(value, 'title');
  if (typeof number !== 'number' || typeof title !== 'string') {
    throw unexpected('a milestone without a number and a title');
  }
  return { number, title };
};

const toClosingIssue = (node: unknown): ClosingIssue => {
  const number = field(node, 'number');
  if (typeof number !== 'number') {
    throw unexpected('a closing issue without a number');
  }
  return { milestone: toMilestone(field(node, 'milestone')), number };
};

const toLabel = (node: unknown): string => {
  const name = field(node, 'name');
  if (typeof name !== 'string') {
    throw unexpected('a label without a name');
  }
  return name;
};

/**
 * Normalizes the `gh api graphql` response the `issue-link` job in pr-issue-link.yml writes.
 *
 * The response is validated rather than trusted, so a change to the query surfaces as a thrown
 * error rather than as an empty issue list, which would read as "no link" and fail every pull
 * request.
 *
 * @throws {TypeError} When the response carries no pull request, or a node of an unexpected shape.
 */
export const fromGraphQL = (payload: unknown): PullRequestLinks => {
  const pullRequest = field(field(field(payload, 'data'), 'repository'), 'pullRequest');
  if (typeof pullRequest !== 'object' || pullRequest === null) {
    throw unexpected('no data.repository.pullRequest');
  }
  const title = field(pullRequest, 'title');
  return {
    closingIssues: nodesOf(field(pullRequest, 'closingIssuesReferences')).map(toClosingIssue),
    labels: nodesOf(field(pullRequest, 'labels')).map(toLabel),
    title: typeof title === 'string' ? title : '',
  };
};
