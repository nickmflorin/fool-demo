/**
 * Recognizes a `const x: never = init` declaration and finds its initializer.
 *
 * @param {Exclude<import('estree').Statement, import('estree').VariableDeclaration> | {
 *   declarations: readonly {
 *     id: { type: string, typeAnnotation?: { typeAnnotation: { type: string } } },
 *     init?: import('estree').Expression | null,
 *   }[],
 *   kind: import('estree').VariableDeclaration['kind'],
 *   type: 'VariableDeclaration',
 * }} statement The statement to test.
 *
 * @returns {import('estree').Expression | null | undefined}
 *   The initializer expression, or undefined where the statement is not a single `const`
 *   declaration of an identifier annotated `never`.
 */
export const neverDeclarationInitOf = statement => {
  if (statement.type !== 'VariableDeclaration' || statement.kind !== 'const') {
    return undefined;
  }
  if (statement.declarations.length !== 1) {
    return undefined;
  }
  const [{ id, init }] = statement.declarations;
  const isNeverAnnotated =
    id.type === 'Identifier' && id.typeAnnotation?.typeAnnotation.type === 'TSNeverKeyword';
  return isNeverAnnotated ? init : undefined;
};
