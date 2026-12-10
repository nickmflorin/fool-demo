import { escapeRegExp } from '@tooling/lib/regexp';

const GraphQlToken = /"(?:[^"\\]|\\.)*"|[A-Za-z_]\w*|[{}():]/g;

const MutationOperation = 'mutation';

const MutationKeyword = /\bmutation\b/;

const GraphQlName = /[A-Za-z_]\w*/g;

interface MutationField {
  readonly name: string;
  readonly start: number;
}

interface MutationToken {
  readonly start: number;
  readonly text: string;
}

interface MutationScan {
  braceDepth: number;
  readonly fields: MutationField[];
  isMutation: boolean;
  operation: null | string;
  parenDepth: number;
}

const scanParenthesized = (scan: MutationScan, token: string): void => {
  if (token === '(') {
    scan.parenDepth += 1;
  } else if (token === ')') {
    scan.parenDepth -= 1;
  }
};

const scanOpenBrace = (scan: MutationScan): void => {
  if (scan.braceDepth === 0) {
    scan.isMutation = scan.operation === MutationOperation;
  }
  scan.braceDepth += 1;
};

const scanCloseBrace = (scan: MutationScan): void => {
  scan.braceDepth -= 1;
  if (scan.braceDepth === 0) {
    scan.isMutation = false;
    scan.operation = null;
  }
};

const scanName = (scan: MutationScan, { start, text }: MutationToken): void => {
  if (scan.braceDepth === 0) {
    scan.operation ??= text;
  } else if (scan.braceDepth === 1 && scan.isMutation) {
    scan.fields.push({ name: text, start });
  }
};

const scanToken = (scan: MutationScan, token: MutationToken): void => {
  if (scan.parenDepth > 0) {
    scanParenthesized(scan, token.text);
    return;
  }
  switch (token.text) {
    case '(':
      scan.parenDepth = 1;
      return;
    case ')':
      return;
    case ':':
      if (scan.braceDepth === 1 && scan.isMutation) {
        scan.fields.pop();
      }
      return;
    case '{':
      scanOpenBrace(scan);
      return;
    case '}':
      scanCloseBrace(scan);
      return;
    default:
      if (!token.text.startsWith('"')) {
        scanName(scan, token);
      }
  }
};

const mutationScanOf = (query: string): MutationScan =>
  [...query.matchAll(GraphQlToken)].reduce<MutationScan>(
    (scan, { 0: text, index }) => {
      scanToken(scan, { start: index, text });
      return scan;
    },
    { braceDepth: 0, fields: [], isMutation: false, operation: null, parenDepth: 0 },
  );

/**
 * Lists the root fields of every mutation operation in a GraphQL query, each by its field name
 * rather than an alias such as `x: createPullRequest`.
 *
 * GraphQL writes an object argument in braces inside the argument parentheses, so a brace there is
 * an object literal rather than a selection set and does not count toward depth.
 */
export const graphQlMutationsIn = (query: string): string[] => {
  const { fields } = mutationScanOf(query);
  return fields.map(({ name }) => name);
};

/**
 * Defines one root field of a mutation operation, with the part of the query that belongs to it.
 */
export interface GraphQlMutationText {
  readonly name: string;
  readonly query: string;
}

/**
 * Lists the root fields of every mutation operation in a GraphQL query, each with the text from its
 * own start to the next field's.
 *
 * One mutation operation can run several root fields, so an argument read across the whole query
 * would give a later field the body and event of an earlier one.
 */
export const graphQlMutationTextsIn = (query: string): GraphQlMutationText[] => {
  const { fields } = mutationScanOf(query);
  const ends = fields.slice(1).map(({ start }) => start);
  return fields.map(({ name, start }, index) => ({
    name,
    query: query.slice(start, ends.at(index)),
  }));
};

/**
 * Lists every name that follows the first `mutation` keyword in a text, as the fallback for a
 * request whose body could not be read.
 */
export const graphQlNamesAfterMutationIn = (text: string): string[] => {
  const start = text.search(MutationKeyword);
  return start === -1
    ? []
    : [...new Set([...text.slice(start).matchAll(GraphQlName)].map(([name]) => name))];
};

/**
 * Defines the argument {@link graphQlArgumentIn} looks for, and the query it looks in.
 */
export interface GraphQlArgumentLookup {
  readonly name: string;
  readonly query: string;
}

/**
 * Defines the value a GraphQL query gives one argument.
 */
export interface GraphQlArgument {
  /**
   * Whether the value is a bare `$name` variable reference that no supplied variable resolved.
   *
   * A quoted string that starts with `$` is a string literal in GraphQL, never a variable
   * reference.
   */
  readonly isUnresolvedReference: boolean;
  /**
   * The argument's value, or the `$name` reference itself where it is unresolved.
   */
  readonly value: string;
}

/**
 * Finds the first value a GraphQL query gives the named argument, marking a bare `$name` as an
 * unresolved reference, or returns null where it gives none.
 *
 * The query is scanned as text rather than parsed, because a hook loads on every tool call and the
 * `graphql` parser would add its load to each one.
 *
 * A name directly after `$` or a word character is never taken as the argument, because a variable
 * definition or reference such as `$base` carries the argument's own name, and
 * `mutation($base: String!)` would otherwise read `String!` as the base branch.
 */
export const graphQlArgumentIn = ({
  name,
  query,
}: GraphQlArgumentLookup): GraphQlArgument | null => {
  const match = new RegExp(
    `(?<![\\w$])${escapeRegExp(name)}["']?\\s*:\\s*(?:"((?:[^"\\\\]|\\\\.)*)"|([^\\s,(){}"]+))`,
  ).exec(query);
  const literal = match?.at(1);
  if (literal !== undefined) {
    return { isUnresolvedReference: false, value: literal };
  }
  const token = match?.at(2);
  return token === undefined
    ? null
    : { isUnresolvedReference: token.startsWith('$'), value: token };
};
