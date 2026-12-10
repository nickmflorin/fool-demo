import ts from 'typescript';

/**
 * Reports whether a statement is a static import or re-export that names its module by a string
 * literal.
 *
 * TypeScript's parser recovers a specifier written as a template literal or an identifier without a
 * diagnostic, and such a statement names no module.
 */
export const isStaticImportStatement = (statement: ts.Statement): boolean =>
  (ts.isImportDeclaration(statement) &&
    statement.importClause !== undefined &&
    ts.isStringLiteral(statement.moduleSpecifier)) ||
  (ts.isExportDeclaration(statement) &&
    statement.moduleSpecifier !== undefined &&
    ts.isStringLiteral(statement.moduleSpecifier));
