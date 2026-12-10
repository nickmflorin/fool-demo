import ts from 'typescript';

/**
 * Defines where a module specifier sits in a file's text, without its quotes.
 */
export interface SpecifierRange {
  readonly end: number;
  readonly start: number;
  readonly text: string;
}

export interface SpecifiersArgs {
  readonly fileName: string;
  readonly text: string;
}

const MockMembers = new Set([
  'doMock',
  'importActual',
  'importMock',
  'mock',
  'requireActual',
  'unmock',
]);

const rangeOf = (node: ts.Node, sourceFile: ts.SourceFile): null | SpecifierRange =>
  ts.isStringLiteralLike(node)
    ? { end: node.getEnd() - 1, start: node.getStart(sourceFile) + 1, text: node.text }
    : null;

const isSpecifierCall = (node: ts.CallExpression): boolean =>
  node.expression.kind === ts.SyntaxKind.ImportKeyword ||
  (ts.isIdentifier(node.expression) && node.expression.text === 'require') ||
  (ts.isPropertyAccessExpression(node.expression) &&
    (MockMembers.has(node.expression.name.text) ||
      (node.expression.name.text === 'resolve' && ts.isMetaProperty(node.expression.expression))));

const nodeRangeOf = (node: ts.Node, sourceFile: ts.SourceFile): null | SpecifierRange => {
  if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
    return rangeOf(node.moduleSpecifier, sourceFile);
  }
  if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
    return rangeOf(node.argument.literal, sourceFile);
  }
  const first = (ts.isCallExpression(node) && isSpecifierCall(node) ? node.arguments : []).at(0);
  return first === undefined ? null : rangeOf(first, sourceFile);
};

/**
 * Lists the module specifiers a file names, found in its syntax tree rather than by matching text.
 *
 * These forms name a specifier:
 *
 * 1. A static import.
 * 2. A re-export.
 * 3. An `import()` call.
 * 4. A `require()` call.
 * 5. An `import type` expression.
 * 6. `import.meta.resolve`.
 * 7. A test runner's `mock`-family call.
 *
 * A string that merely looks like one, such as a fixture or an expected message, is not a
 * specifier.
 *
 * @param {SpecifiersArgs} args The file's name, which decides how it is parsed, and its text.
 *
 * @returns {SpecifierRange[]} The specifiers in source order, each with the span of its text.
 */
export const specifierRangesOf = ({ fileName, text }: SpecifiersArgs): SpecifierRange[] => {
  const sourceFile = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true);
  const ranges: SpecifierRange[] = [];
  const visit = (node: ts.Node): void => {
    const range = nodeRangeOf(node, sourceFile);
    if (range !== null) {
      ranges.push(range);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return ranges;
};
