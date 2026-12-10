import ts from 'typescript';

import type { ReadChangedFileText, StrictLines } from './types/index.mts';

const isTemplateLiteral = (
  node: ts.Node,
): node is ts.NoSubstitutionTemplateLiteral | ts.TemplateExpression =>
  ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateExpression(node);

const containsTemplateLiteral = (node: ts.Node): boolean =>
  ts.forEachChild(node, child => isTemplateLiteral(child) || containsTemplateLiteral(child)) ??
  false;

const lineOf = ({ line }: ts.LineAndCharacter): number => line;

const headLinesOf = (source: ts.SourceFile, { end, pos }: ts.ReadonlyTextRange): number[] => {
  const first = lineOf(source.getLineAndCharacterOfPosition(pos));
  return Array.from(
    { length: lineOf(source.getLineAndCharacterOfPosition(end)) - first + 1 },
    (_, offset) => first + offset + 1,
  );
};

/**
 * Reads which head lines of a JavaScript or TypeScript file a formatting-only comparison holds
 * strictly, as exact or as trimmed.
 */
export const scriptStrictLinesOf = ({ path, text }: ReadChangedFileText): StrictLines => {
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest);
  const exact = new Set<number>();
  const trimmed = new Set<number>();

  const visit = (node: ts.Node): void => {
    if (ts.isStringLiteral(node) || isTemplateLiteral(node)) {
      const lines = headLinesOf(source, { end: node.getEnd(), pos: node.getStart(source) });
      if (lines.length > 1 || containsTemplateLiteral(node)) {
        for (const line of lines) {
          exact.add(line);
        }
      }
      return;
    }
    if (ts.isJsxText(node) && !node.containsOnlyTriviaWhiteSpaces) {
      for (const line of headLinesOf(source, node)) {
        trimmed.add(line);
      }
      return;
    }
    ts.forEachChild(node, visit);
  };

  visit(source);
  return { exact, trimmed };
};
