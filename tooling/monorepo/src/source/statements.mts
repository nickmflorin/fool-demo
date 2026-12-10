import ts from 'typescript';

import { isJsxPath, isScriptPath } from '../config/extensions.mts';

export const sourceFileOf = (text: string, repoPath: string): ts.SourceFile =>
  ts.createSourceFile(
    repoPath,
    text,
    ts.ScriptTarget.Latest,
    false,
    isJsxPath(repoPath) ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );

export const statementStartsOf = (text: string, repoPath: string): number[] => [
  0,
  ...sourceFileOf(text, repoPath)
    .statements.slice(1)
    .map(statement => statement.pos),
];

/**
 * Defines the words {@link topLevelDeclarationsOf} gives a declaration's kind.
 *
 * It is unrelated to the `DeclarationKind` in `@tooling/monorepo/config/jsdoc`.
 */
export type DeclarationKind =
  | 'class'
  | 'const'
  | 'default'
  | 'enum'
  | 'function'
  | 'interface'
  | 'let'
  | 'type'
  | 'var';

export interface TopLevelDeclaration {
  /**
   * The offset one past the end of the statement.
   */
  readonly end: number;
  readonly exported: boolean;
  /**
   * Whether a JSDoc block sits directly before the statement.
   */
  readonly hasBlock: boolean;
  readonly kind: DeclarationKind;
  /**
   * The declared name, or `default` for an anonymous default export.
   */
  readonly name: string;
  /**
   * The offset the statement starts at, its leading comments included.
   */
  readonly start: number;
}

const hasBlockBefore = (text: string, statement: ts.Statement): boolean => {
  const last = ts.getLeadingCommentRanges(text, statement.pos)?.at(-1);
  return last !== undefined && text.slice(last.pos, last.end).startsWith('/**');
};

const namedDeclarationOf = (
  statement: ts.Statement,
): null | { readonly kind: DeclarationKind; readonly name?: ts.Node } => {
  if (ts.isFunctionDeclaration(statement)) {
    return { kind: 'function', name: statement.name };
  }
  if (ts.isClassDeclaration(statement)) {
    return { kind: 'class', name: statement.name };
  }
  if (ts.isInterfaceDeclaration(statement)) {
    return { kind: 'interface', name: statement.name };
  }
  if (ts.isTypeAliasDeclaration(statement)) {
    return { kind: 'type', name: statement.name };
  }
  return ts.isEnumDeclaration(statement) ? { kind: 'enum', name: statement.name } : null;
};

const variableKindOf = (list: ts.VariableDeclarationList): DeclarationKind => {
  if (list.flags & ts.NodeFlags.Const) {
    return 'const';
  }
  return list.flags & ts.NodeFlags.Let ? 'let' : 'var';
};

/**
 * Lists the top-level declarations of a script: each function, class, interface, type alias and
 * enum, each declarator of a variable statement, and a default export.
 *
 * @param {string} text The script's text.
 * @param {string} repoPath The script's path, relative to its checkout.
 *
 * @returns {TopLevelDeclaration[]}
 *   The declarations in source order, empty for a file that is not a script.
 */
export const topLevelDeclarationsOf = (text: string, repoPath: string): TopLevelDeclaration[] => {
  if (!isScriptPath(repoPath)) {
    return [];
  }
  const file = sourceFileOf(text, repoPath);
  return file.statements.flatMap(statement => {
    const modifiers = ts.canHaveModifiers(statement) ? (ts.getModifiers(statement) ?? []) : [];
    const common = {
      end: statement.end,
      exported: modifiers.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword),
      hasBlock: hasBlockBefore(text, statement),
      start: statement.pos,
    };
    if (ts.isExportAssignment(statement)) {
      return [{ ...common, exported: true, kind: 'default', name: 'default' }];
    }
    if (ts.isVariableStatement(statement)) {
      const kind = variableKindOf(statement.declarationList);
      return statement.declarationList.declarations.map(declarator => ({
        ...common,
        kind,
        name: declarator.name.getText(file),
      }));
    }
    const named = namedDeclarationOf(statement);
    return named === null
      ? []
      : [{ ...common, kind: named.kind, name: named.name?.getText(file) ?? 'default' }];
  });
};
