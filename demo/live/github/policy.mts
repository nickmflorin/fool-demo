import type { DocumentNode, SelectionNode, ValueNode } from '../../fake-github/graphql/parser.mts';

import { parseDocument } from '../../fake-github/graphql/parser.mts';

/**
 * Describes one request to GitHub's API, as it reaches the proxy.
 */
export interface ApiRequest {
  body: string;
  method: string;
  /**
   * The path with its query, as "/repos/owner/name/pulls?state=open".
   */
  url: string;
}

export type Refusal = null | string;

/**
 * Describes one field at the top of a GraphQL operation, with its arguments worked out.
 */
interface RootField {
  arguments: Readonly<Record<string, unknown>>;
  name: string;
}

/**
 * Defines the reads outside the repository that `gh` and the skills need.
 */
const OtherReads: readonly RegExp[] = [
  /^\/user$/,
  /^\/users\/[\w-]+$/,
  /^\/rate_limit$/,
  /^\/meta$/,
];

/**
 * Defines what is not even read under the repository: how it is set up and who can do what there.
 */
const Settings =
  /^\/(?:(?:actions|dependabot|codespaces)\/(?:secrets|variables|runners|permissions)|autolinks|collaborators|deployments|environments|hooks|installation|invitations|keys|rulesets|teams|branches\/[^/]+\/protection)(?:\/|$)/;

/**
 * Defines what a session may write under the repository, by the path below it. Everything else,
 * its settings, its secrets and the repository itself included, is read only.
 */
const Writes = [
  ['PATCH', /^\/(?:issues|pulls)\/(?:comments\/)?\d+$/],
  ['POST', /^\/(?:issues|pulls)$/],
  ['POST', /^\/issues\/\d+\/(?:assignees|comments|labels)$/],
  ['POST', /^\/pulls\/\d+\/(?:comments|requested_reviewers|reviews)$/],
  ['POST', /^\/pulls\/\d+\/comments\/\d+\/replies$/],
  ['POST', /^\/pulls\/\d+\/reviews\/\d+\/events$/],
  ['POST', /^\/statuses\/[0-9a-f]+$/],
  ['PUT', /^\/pulls\/\d+\/(?:merge|update-branch|reviews\/\d+(?:\/dismissals)?)$/],
  ['DELETE', /^\/(?:issues|pulls)\/comments\/\d+$/],
  ['DELETE', /^\/issues\/\d+\/(?:assignees|labels(?:\/[^/]+)?)$/],
  ['DELETE', /^\/pulls\/\d+\/(?:requested_reviewers|reviews\/\d+)$/],
  ['DELETE', /^\/git\/refs\/heads\/(?!(?:main|master)$).+$/],
] as const satisfies readonly (readonly [string, RegExp])[];

/**
 * Defines the mutations a session may send. Each names what it changes by an id GitHub gave it, and
 * the proxy answers reads of this repository alone, so a session learns no other repository's ids.
 */
const Mutations: ReadonlySet<string> = new Set([
  'addAssigneesToAssignable',
  'addComment',
  'addLabelsToLabelable',
  'addPullRequestReview',
  'addPullRequestReviewComment',
  'addPullRequestReviewThread',
  'addPullRequestReviewThreadReply',
  'addReaction',
  'closeIssue',
  'closePullRequest',
  'convertPullRequestToDraft',
  'createIssue',
  'createPullRequest',
  'deleteIssueComment',
  'deletePullRequestReview',
  'deletePullRequestReviewComment',
  'markPullRequestReadyForReview',
  'mergePullRequest',
  'minimizeComment',
  'removeLabelsFromLabelable',
  'requestReviews',
  'requestReviewsByLogin',
  'resolveReviewThread',
  'submitPullRequestReview',
  'unresolveReviewThread',
  'updateIssue',
  'updateIssueComment',
  'updatePullRequest',
  'updatePullRequestBranch',
  'updatePullRequestReview',
  'updatePullRequestReviewComment',
]);

const PlainFields: ReadonlySet<string> = new Set([
  '__schema',
  '__type',
  '__typename',
  'node',
  'nodes',
  'rateLimit',
  'user',
  'viewer',
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const parsedOf = (body: string): null | Record<string, unknown> => {
  try {
    const value: unknown = JSON.parse(body);
    return isRecord(value) ? value : null;
  } catch {
    return null;
  }
};

/**
 * Returns why a search may not be made, or null where it covers the repository alone.
 */
const searchRefusal = (query: string, repository: string): Refusal => {
  const scopes = [...query.matchAll(/(?<![\w-])-?(?:repo|org|user|owner):"?([^\s"]+)/gi)];
  return scopes.length > 0 &&
    scopes.every(([scope, name]) => /^repo:/i.test(scope) && isSame(name, repository))
    ? null
    : `a search has to name repo:${repository} and nothing else`;
};

const isSame = (one: string, other: string): boolean => one.toLowerCase() === other.toLowerCase();

const valueOf = (node: ValueNode, variables: Readonly<Record<string, unknown>>): unknown => {
  switch (node.kind) {
    case 'enum':
    case 'scalar':
      return node.value;
    case 'list':
      return node.values.map(value => valueOf(value, variables));
    case 'object':
      return Object.fromEntries(
        Object.entries(node.fields).map(([name, value]) => [name, valueOf(value, variables)]),
      );
    case 'variable':
      return variables[node.name];
  }
};

/**
 * Returns the fields at the top of an operation, those inside a fragment included.
 */
const rootFieldsOf = (
  selections: readonly SelectionNode[],
  document: DocumentNode,
  variables: Readonly<Record<string, unknown>>,
): RootField[] =>
  selections.flatMap(selection => {
    switch (selection.kind) {
      case 'field':
        return [
          {
            arguments: Object.fromEntries(
              Object.entries(selection.arguments).map(([name, value]) => [
                name,
                valueOf(value, variables),
              ]),
            ),
            name: selection.name,
          },
        ];
      case 'inline':
        return rootFieldsOf(selection.selections, document, variables);
      case 'spread':
        return rootFieldsOf(
          document.fragments.get(selection.name)?.selections ?? [],
          document,
          variables,
        );
    }
  });

const fieldRefusal = (
  { arguments: input, name }: RootField,
  kind: 'mutation' | 'query',
  repository: string,
): Refusal => {
  switch (kind) {
    case 'mutation':
      return Mutations.has(name) ? null : `the mutation ${name} is not one this session may send`;
    case 'query':
      break;
  }
  if (PlainFields.has(name)) {
    return null;
  }
  if (name === 'repository') {
    const asked = `${String(input.owner)}/${String(input.name)}`;
    return isSame(asked, repository) ? null : `it reads ${asked}`;
  }
  return name === 'search'
    ? searchRefusal(String(input.query), repository)
    : `the query field ${name} is not one this session may read`;
};

const graphqlRefusal = (body: string, repository: string): Refusal => {
  const request = parsedOf(body);
  if (typeof request?.query !== 'string') {
    return 'it is not a GraphQL request';
  }
  const variables = isRecord(request.variables) ? request.variables : {};
  let document: DocumentNode;
  try {
    document = parseDocument(request.query);
  } catch {
    return 'its GraphQL could not be read';
  }
  for (const operation of document.operations) {
    const given = Object.fromEntries(
      operation.variables.map(({ defaultValue, name }) => [
        name,
        variables[name] ?? (defaultValue === null ? null : valueOf(defaultValue, {})),
      ]),
    );
    for (const field of rootFieldsOf(operation.selections, document, given)) {
      const refusal = fieldRefusal(field, operation.kind, repository);
      if (refusal !== null) {
        return refusal;
      }
    }
  }
  return null;
};

const writeRefusal = (method: string, below: string, body: string): Refusal => {
  if (method === 'POST' && below === '/git/refs') {
    const ref = parsedOf(body)?.ref;
    return typeof ref === 'string' && /^refs\/heads\/(?!(?:main|master)$)/.test(ref)
      ? null
      : 'it creates a ref that is not a branch of its own';
  }
  return Writes.some(([allowed, path]) => allowed === method && path.test(below))
    ? null
    : `${method} ${below === '' ? 'on the repository itself' : below} is not a write it may make`;
};

/**
 * Returns why a request to GitHub's API is not forwarded, or null where it is: only what concerns
 * the session's own repository passes.
 */
export const apiRefusal = ({ body, method, url }: ApiRequest, repository: string): Refusal => {
  const { pathname, searchParams } = new URL(url, 'https://api.github.com');
  if (/%(?:2e|2f|5c)/i.test(url) || /(?:^|\/)\.\.?(?:\/|$)|\/\//.test(url.split('?', 1).join(''))) {
    return 'its path is not a plain one';
  }
  if (pathname === '/graphql') {
    return graphqlRefusal(body, repository);
  }
  const isRead = method === 'GET' || method === 'HEAD';
  const own = `/repos/${repository}`;
  if (isSame(pathname, own) || isSame(pathname.slice(0, own.length + 1), `${own}/`)) {
    const below = pathname.slice(own.length);
    if (Settings.test(below)) {
      return `${below} is how the repository is set up`;
    }
    return isRead ? null : writeRefusal(method, below, body);
  }
  if (isRead && pathname === '/search/issues') {
    return searchRefusal(searchParams.get('q') ?? '', repository);
  }
  return isRead && OtherReads.some(path => path.test(pathname))
    ? null
    : `${method} ${pathname} is outside ${repository}`;
};

/**
 * Returns the refs a push changes, read from the commands it opens with, or null where they cannot
 * be read.
 */
const pushedRefs = (body: Buffer): null | string[] => {
  const refs: string[] = [];
  let at = 0;
  for (;;) {
    const length = Number.parseInt(body.toString('latin1', at, at + 4), 16);
    if (Number.isNaN(length) || (length > 0 && length < 4) || at + length > body.length) {
      return null;
    }
    if (length === 0) {
      return refs;
    }
    const line = body
      .toString('utf8', at + 4, at + length)
      .split('\0', 1)
      .join('')
      .trim();
    const ref = /^[0-9a-f]{40,64} [0-9a-f]{40,64} (\S+)$/.exec(line)?.at(1);
    if (ref === undefined && !/^(?:shallow|push-cert) /.test(line)) {
      return null;
    }
    refs.push(...(ref === undefined ? [] : [ref]));
    at += length;
  }
};

/**
 * Returns why a git request is not forwarded, or null where it is: it fetches from or pushes to the
 * session's own repository, and never pushes to main.
 */
export const gitRefusal = (
  { body, method, url }: { body: Buffer; method: string; url: string },
  repository: string,
): Refusal => {
  const { pathname, searchParams } = new URL(url, 'https://github.com');
  const found =
    /^\/([\w.-]+\/[\w.-]+?)(?:\.git)?\/(info\/refs|git-upload-pack|git-receive-pack)$/.exec(
      pathname,
    );
  if (found === null || !isSame(found[1], repository)) {
    return `${pathname} is not ${repository}`;
  }
  switch (found[2]) {
    case 'git-receive-pack': {
      const refs = method === 'POST' ? pushedRefs(body) : null;
      if (refs === null) {
        return 'the push could not be read';
      }
      const barred = refs.find(ref => !/^refs\/heads\/(?!(?:main|master)$)/.test(ref));
      return barred === undefined ? null : `nothing is pushed to ${barred}; open a pull request`;
    }
    case 'git-upload-pack':
      return method === 'POST' ? null : `${method} is not a fetch`;
    default:
      return method === 'GET' &&
        /^git-(?:upload|receive)-pack$/.test(searchParams.get('service') ?? '')
        ? null
        : 'it is neither a fetch nor a push';
  }
};
