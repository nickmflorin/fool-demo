import type { DocumentNode, SelectionNode, ValueNode } from './parser.mts';

import { parseDocument } from './parser.mts';

/**
 * A value in the resolver graph: a scalar, a list, or an object whose fields are values or
 * functions of the field's arguments. An object names its type in `__typename`, which inline
 * fragments match.
 */
export type GraphValue = unknown;

export type Resolver = (args: Readonly<Record<string, unknown>>) => GraphValue;

export interface GraphQLResponse {
  readonly data?: unknown;
  readonly errors?: readonly { readonly message: string; readonly path?: readonly (number | string)[]; readonly type?: string }[];
}

/**
 * An error a resolver throws to report a GraphQL error, as GitHub's `NOT_FOUND` and the like.
 */
export class GraphQLFieldError extends Error {
  public override readonly name = 'GraphQLFieldError';
  public readonly type: string;

  public constructor(message: string, type = 'UNPROCESSABLE') {
    super(message);
    this.type = type;
  }
}

/**
 * Defines the interfaces and unions an inline fragment may name, mapped to the concrete types that
 * satisfy each.
 */
const AbstractTypes: Readonly<Record<string, readonly string[]>> = {
  Actor: ['User', 'Bot'],
  Assignee: ['User', 'Bot'],
  Closable: ['Issue', 'PullRequest'],
  Comment: ['IssueComment', 'PullRequestReviewComment', 'PullRequestReview', 'Issue', 'PullRequest'],
  GitObject: ['Commit', 'Blob', 'Tree'],
  IssueOrPullRequest: ['Issue', 'PullRequest'],
  Minimizable: ['IssueComment', 'PullRequestReviewComment'],
  Node: [],
  RequestedReviewer: ['User', 'Team', 'Bot'],
  SearchResultItem: ['Issue', 'PullRequest'],
  StatusCheckRollupContext: ['CheckRun', 'StatusContext'],
  UniformResourceLocatable: ['Issue', 'PullRequest', 'User'],
};

const matchesType = (typename: unknown, condition: null | string): boolean => {
  if (condition === null || condition === 'Node') return true;
  if (typename === condition) return true;
  return AbstractTypes[condition]?.includes(String(typename)) ?? false;
};

class Execution {
  readonly #document: DocumentNode;
  readonly #variables: Readonly<Record<string, unknown>>;
  public readonly errors: { message: string; path: (number | string)[]; type: string }[] = [];

  public constructor(document: DocumentNode, variables: Readonly<Record<string, unknown>>) {
    this.#document = document;
    this.#variables = variables;
  }

  public object(value: GraphValue, selections: readonly SelectionNode[], path: (number | string)[]): unknown {
    if (value === null || value === undefined) return null;
    if (Array.isArray(value)) {
      return value.map((item, index) => this.object(item, selections, [...path, index]));
    }
    const source = value as Record<string, unknown>;
    const output: Record<string, unknown> = {};
    for (const field of this.#collect(source.__typename, selections)) {
      const fieldPath = [...path, field.alias];
      try {
        let raw: unknown;
        if (field.name === '__typename') {
          raw = source.__typename;
        } else {
          raw = source[field.name];
          if (typeof raw === 'function') {
            raw = (raw as Resolver)(this.#arguments(field.arguments));
          }
          if (raw === undefined) {
            throw new GraphQLFieldError(
              `Field '${field.name}' doesn't exist on type '${String(source.__typename ?? 'Object')}'`,
              'undefinedField',
            );
          }
        }
        output[field.alias] = field.selections === null ? raw : this.object(raw, field.selections, fieldPath);
      } catch (error) {
        output[field.alias] = null;
        this.errors.push({
          message: error instanceof Error ? error.message : String(error),
          path: fieldPath,
          type:
            error instanceof GraphQLFieldError
              ? error.type
              : error instanceof Error && 'status' in error
                ? 'UNPROCESSABLE'
                : 'INTERNAL',
        });
      }
    }
    return output;
  }

  #arguments(args: Readonly<Record<string, ValueNode>>): Record<string, unknown> {
    return Object.fromEntries(Object.entries(args).map(([name, value]) => [name, this.#value(value)]));
  }

  #collect(typename: unknown, selections: readonly SelectionNode[]): Extract<SelectionNode, { kind: 'field' }>[] {
    const fields: Extract<SelectionNode, { kind: 'field' }>[] = [];
    for (const selection of selections) {
      if (!this.#included(selection.directives)) continue;
      if (selection.kind === 'field') {
        fields.push(selection);
      } else if (selection.kind === 'inline') {
        if (matchesType(typename, selection.typeCondition)) fields.push(...this.#collect(typename, selection.selections));
      } else {
        const fragment = this.#document.fragments.get(selection.name);
        if (fragment === undefined) throw new GraphQLFieldError(`Fragment ${selection.name} was used, but not defined`);
        if (matchesType(typename, fragment.typeCondition)) fields.push(...this.#collect(typename, fragment.selections));
      }
    }
    return fields;
  }

  #included(directives: readonly { readonly arguments: Readonly<Record<string, ValueNode>>; readonly name: string }[]): boolean {
    for (const directive of directives) {
      const condition = directive.arguments.if === undefined ? true : Boolean(this.#value(directive.arguments.if));
      if (directive.name === 'include' && !condition) return false;
      if (directive.name === 'skip' && condition) return false;
    }
    return true;
  }

  #value(node: ValueNode): unknown {
    switch (node.kind) {
      case 'enum':
        return node.value;
      case 'list':
        return node.values.map(value => this.#value(value));
      case 'object':
        return Object.fromEntries(Object.entries(node.fields).map(([name, value]) => [name, this.#value(value)]));
      case 'scalar':
        return node.value;
      case 'variable':
        return this.#variables[node.name] ?? null;
    }
  }
}

/**
 * Runs a GraphQL document against a root query object and a root mutation object, returning the
 * response GitHub's API would: `data` with every field it could resolve and `errors` for the rest.
 */
export const executeGraphQL = (
  source: string,
  variables: Readonly<Record<string, unknown>>,
  roots: { readonly mutation: () => GraphValue; readonly query: () => GraphValue },
  operationName?: string,
): GraphQLResponse => {
  let document: DocumentNode;
  try {
    document = parseDocument(source);
  } catch (error) {
    return { errors: [{ message: error instanceof Error ? error.message : String(error), type: 'PARSE' }] };
  }
  const operation =
    operationName === undefined ? document.operations[0] : document.operations.find(({ name }) => name === operationName);
  if (operation === undefined) {
    return { errors: [{ message: 'No operation to run' }] };
  }
  const withDefaults: Record<string, unknown> = { ...variables };
  for (const variable of operation.variables) {
    if (withDefaults[variable.name] === undefined && variable.defaultValue !== null) {
      withDefaults[variable.name] = valueOf(variable.defaultValue);
    }
  }
  const execution = new Execution(document, withDefaults);
  const root = operation.kind === 'mutation' ? roots.mutation() : roots.query();
  const data = execution.object(root, operation.selections, []);
  return execution.errors.length === 0 ? { data } : { data, errors: execution.errors };
};

const valueOf = (node: ValueNode): unknown => {
  switch (node.kind) {
    case 'enum':
      return node.value;
    case 'list':
      return node.values.map(valueOf);
    case 'object':
      return Object.fromEntries(Object.entries(node.fields).map(([name, value]) => [name, valueOf(value)]));
    case 'scalar':
      return node.value;
    case 'variable':
      return null;
  }
};

/**
 * Pages a list as a GraphQL connection, honouring `first`, `last`, `after` and `before`, with
 * cursors that are the base64 of each item's index.
 */
export const connectionOf = <Item,>(
  items: readonly Item[],
  args: Readonly<Record<string, unknown>>,
  map: (item: Item) => GraphValue = item => item,
): Record<string, unknown> => {
  const cursorOf = (index: number): string => Buffer.from(`cursor:${index}`).toString('base64');
  const indexOf = (cursor: unknown): null | number => {
    if (typeof cursor !== 'string' || cursor === '') return null;
    const decoded = Buffer.from(cursor, 'base64').toString('utf8');
    return decoded.startsWith('cursor:') ? Number(decoded.slice('cursor:'.length)) : null;
  };
  let start = 0;
  let end = items.length;
  const after = indexOf(args.after);
  const before = indexOf(args.before);
  if (after !== null) start = after + 1;
  if (before !== null) end = Math.min(end, before);
  if (typeof args.first === 'number') end = Math.min(end, start + args.first);
  if (typeof args.last === 'number') start = Math.max(start, end - args.last);
  const indexes = Array.from({ length: Math.max(0, end - start) }, (_, offset) => start + offset);
  return {
    edges: indexes.map(index => ({ cursor: cursorOf(index), node: map(items[index] as Item) })),
    nodes: indexes.map(index => map(items[index] as Item)),
    pageInfo: {
      endCursor: indexes.length === 0 ? null : cursorOf(indexes.at(-1) ?? 0),
      hasNextPage: end < items.length,
      hasPreviousPage: start > 0,
      startCursor: indexes.length === 0 ? null : cursorOf(indexes[0] ?? 0),
    },
    totalCount: items.length,
  };
};
