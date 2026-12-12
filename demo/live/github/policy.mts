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
 * Defines what is decided of a request: why it is not forwarded, or null with the ids that have to
 * be of the repository for it to be.
 */
export interface Judgement {
  ids: readonly string[];
  refusal: Refusal;
}

/**
 * Defines how many levels of a query are read, past which it is refused.
 */
const DeepestQuery = 30;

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

/**
 * Defines the fields that lead from one thing on GitHub to others beside this repository, which are
 * refused wherever in a query they stand. A `repository` with arguments is one too.
 */
const LeadingOut: ReadonlySet<string> = new Set([
  'enterprise',
  'enterprises',
  'followers',
  'following',
  'forks',
  'gist',
  'gists',
  'issueComments',
  'members',
  'organization',
  'organizations',
  'packages',
  'pinnedItems',
  'projectsV2',
  'repositories',
  'repositoriesContributedTo',
  'repositoryDiscussions',
  'repositoryOwner',
  'savedReplies',
  'starredRepositories',
  'teams',
  'topRepositories',
  'watching',
]);

/**
 * Defines the arguments and input fields that hold the id of something on GitHub.
 */
const IdName = /(?:^id|Ids?)$|^ids$/;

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
  const isWhole = !/\b(?:OR|NOT)\b|[()]/.test(query);
  return isWhole &&
    scopes.length > 0 &&
    scopes.every(([scope, name]) => /^repo:/i.test(scope) && isSame(name, repository))
    ? null
    : `a search has to name repo:${repository} and nothing else, with no OR in it`;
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
 * Returns the fields of a selection, those inside its fragments included.
 */
const fieldsOf = (
  selections: readonly SelectionNode[],
  document: DocumentNode,
): Extract<SelectionNode, { kind: 'field' }>[] =>
  selections.flatMap(selection => {
    switch (selection.kind) {
      case 'field':
        return [selection];
      case 'inline':
        return fieldsOf(selection.selections, document);
      case 'spread':
        return fieldsOf(document.fragments.get(selection.name)?.selections ?? [], document);
    }
  });

/**
 * Returns the ids in a value, wherever in it they are.
 */
const idsIn = (value: unknown, name = ''): string[] => {
  if (typeof value === 'string') {
    return IdName.test(name) ? [value] : [];
  }
  if (Array.isArray(value)) {
    return value.flatMap(entry => idsIn(entry, name));
  }
  return isRecord(value) ? Object.entries(value).flatMap(([key, entry]) => idsIn(entry, key)) : [];
};

/**
 * True where all a query asks of a field is what it is called, as `gh` asks of a reviewing team's
 * organization.
 */
const asksNameAlone = (
  { arguments: input, selections }: Extract<SelectionNode, { kind: 'field' }>,
  document: DocumentNode,
): boolean =>
  selections !== null &&
  Object.keys(input).length === 0 &&
  fieldsOf(selections, document).every(
    field => field.selections === null && /^(?:__typename|id|login|name)$/.test(field.name),
  );

/**
 * Returns the first field below the top of a query that leads out of the repository, or null.
 */
const leadsOut = (
  { selections }: Extract<SelectionNode, { kind: 'field' }>,
  document: DocumentNode,
  depth = 0,
): null | string => {
  if (depth > DeepestQuery) {
    return 'a query this deep';
  }
  for (const field of fieldsOf(selections ?? [], document)) {
    if (
      (LeadingOut.has(field.name) && !asksNameAlone(field, document)) ||
      (field.name === 'repository' && Object.keys(field.arguments).length > 0)
    ) {
      return field.name;
    }
    const below = leadsOut(field, document, depth + 1);
    if (below !== null) {
      return below;
    }
  }
  return null;
};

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

const refusedFor = (refusal: string): Judgement => ({ ids: [], refusal });

/**
 * Judges a GraphQL request by everything in it: what each field at its top asks for, where the
 * fields below lead, and the ids it names.
 */
const judgeGraphql = (body: string, repository: string): Judgement => {
  const request = parsedOf(body);
  if (typeof request?.query !== 'string') {
    return refusedFor('it is not a GraphQL request');
  }
  // GitHub and this reader end a comment and a block string differently, so neither may hide one.
  if (/"""|[^\n\t\x20-\x7e]/.test(request.query)) {
    return refusedFor('its query has more in it than plain text: pass values as variables');
  }
  const variables = isRecord(request.variables) ? request.variables : {};
  let document: DocumentNode;
  try {
    document = parseDocument(request.query);
  } catch {
    return refusedFor('its GraphQL could not be read');
  }
  const ids: string[] = [];
  for (const operation of document.operations) {
    const given = Object.fromEntries(
      operation.variables.map(({ defaultValue, name }) => [
        name,
        variables[name] ?? (defaultValue === null ? null : valueOf(defaultValue, {})),
      ]),
    );
    for (const field of fieldsOf(operation.selections, document)) {
      const input = Object.fromEntries(
        Object.entries(field.arguments).map(([name, value]) => [name, valueOf(value, given)]),
      );
      const out = leadsOut(field, document);
      const refusal =
        out === null
          ? fieldRefusal({ arguments: input, name: field.name }, operation.kind, repository)
          : `${out} leads out of ${repository}`;
      if (refusal !== null) {
        return refusedFor(refusal);
      }
      ids.push(...idsIn(input));
    }
  }
  return { ids: [...new Set(ids)], refusal: null };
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
 * Returns a path as GitHub reads it, with its percent-encoding undone, or null where it could be
 * read in more than one way.
 */
const plainPathOf = (url: string): null | string => {
  let path: string;
  try {
    path = decodeURIComponent(url.split('?', 1).join(''));
  } catch {
    return null;
  }
  return /%(?:2f|5c)/i.test(url) || /[%\\?#]|[^\x21-\x7e]|\/\/|\/$|(?:^|\/)\.\.?(?:\/|$)/.test(path)
    ? null
    : path;
};

/**
 * Judges a request to GitHub's API: only what concerns the session's own repository is forwarded,
 * once the ids it names have been found to be of that repository.
 */
export const judgeApi = ({ body, method, url }: ApiRequest, repository: string): Judgement => {
  const path = plainPathOf(url);
  if (path === null) {
    return refusedFor('its path is not a plain one');
  }
  return path === '/graphql'
    ? judgeGraphql(body, repository)
    : { ids: [], refusal: restRefusal({ body, method, url }, path, repository) };
};

const restRefusal = (
  { body, method, url }: ApiRequest,
  path: string,
  repository: string,
): Refusal => {
  const isRead = method === 'GET' || method === 'HEAD';
  const own = `/repos/${repository}`;
  if (isSame(path, own) || isSame(path.slice(0, own.length + 1), `${own}/`)) {
    const below = path.slice(own.length);
    if (Settings.test(below)) {
      return `${below} is how the repository is set up`;
    }
    return isRead ? null : writeRefusal(method, below, body);
  }
  if (isRead && path === '/search/issues') {
    const { searchParams } = new URL(url, 'https://api.github.com');
    return searchRefusal(searchParams.get('q') ?? '', repository);
  }
  return isRead && OtherReads.some(allowed => allowed.test(path))
    ? null
    : `${method} ${path} is outside ${repository}`;
};

/**
 * Returns the refs a push creates or moves, read from the commands it opens with, or null where
 * they cannot be read or it deletes one.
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
    const command = /^[0-9a-f]{40,64} ([0-9a-f]{40,64}) (\S+)$/.exec(line);
    const ref = command?.at(2);
    if ((ref === undefined && !line.startsWith('shallow ')) || /^0+$/.test(command?.at(1) ?? '')) {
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
      // Nothing in the path of a git request is ever encoded.
      pathname.includes('%') ? '' : pathname,
    );
  if (found === null || !isSame(found[1], repository)) {
    return `${pathname} is not ${repository}`;
  }
  switch (found[2]) {
    case 'git-receive-pack': {
      const refs = method === 'POST' ? pushedRefs(body) : null;
      if (refs === null) {
        return 'the push deletes a branch, or could not be read';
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
