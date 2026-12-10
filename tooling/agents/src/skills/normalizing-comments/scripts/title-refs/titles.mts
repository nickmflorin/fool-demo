import ts from 'typescript';

import { stripRefs } from '../../../../sweeps/comments/index.mts';

/**
 * Defines a test title that ends in a tracker reference, located by offsets into the source text.
 */
export interface TitleRef {
  readonly end: number;
  readonly line: number;
  readonly removed: string;
  readonly start: number;
  readonly title: string;
}

interface TitleSource {
  readonly path: string;
  readonly text: string;
}

type TitleLiteral = ts.NoSubstitutionTemplateLiteral | ts.StringLiteral;

const TestCallNames: ReadonlySet<string> = new Set(['describe', 'it', 'test']);

const rootNameOf = (callee: ts.Expression): string | undefined => {
  if (ts.isIdentifier(callee)) {
    return callee.text;
  }
  return ts.isPropertyAccessExpression(callee) ? rootNameOf(callee.expression) : undefined;
};

const lastLiteralOf = (argument: ts.Expression): TitleLiteral | undefined => {
  if (ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument)) {
    return argument;
  }
  return ts.isBinaryExpression(argument) && argument.operatorToken.kind === ts.SyntaxKind.PlusToken
    ? lastLiteralOf(argument.right)
    : undefined;
};

const trailingRefOf = (inner: string): null | string => {
  if (inner !== inner.trimStart()) {
    return null;
  }
  const stripped = stripRefs(inner, true);
  return stripped.count === 1 && inner.startsWith(stripped.text)
    ? inner.slice(stripped.text.length)
    : null;
};

/**
 * Lists the test titles in a source file whose last string segment ends in a single tracker
 * reference.
 */
export const titleRefsOf = ({ path, text }: TitleSource): TitleRef[] => {
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const found: TitleRef[] = [];

  const visit = (node: ts.Node): void => {
    const title = ts.isCallExpression(node) ? node.arguments.at(0) : undefined;
    const literal = title === undefined ? undefined : lastLiteralOf(title);
    const rootName = ts.isCallExpression(node) ? rootNameOf(node.expression) : undefined;
    if (literal !== undefined && rootName !== undefined && TestCallNames.has(rootName)) {
      const start = literal.getStart(source);
      const end = literal.getEnd();
      const removed = trailingRefOf(text.slice(start + 1, end - 1));
      if (removed !== null) {
        found.push({
          end,
          line: source.getLineAndCharacterOfPosition(start).line + 1,
          removed,
          start,
          title: text.slice(start + 1, end - 1),
        });
      }
    }
    ts.forEachChild(node, visit);
  };

  visit(source);
  return found;
};

/**
 * Removes the given trailing references from their titles in a source text, leaving every other
 * byte unchanged.
 */
export const withoutTitleRefs = (text: string, refs: readonly TitleRef[]): string =>
  refs
    .toSorted((first, second) => second.start - first.start)
    .reduce(
      (current, { end, removed }) =>
        current.slice(0, end - 1 - removed.length) + current.slice(end - 1),
      text,
    );
