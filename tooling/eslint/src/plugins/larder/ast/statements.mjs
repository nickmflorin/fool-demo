const ExitingTypes = new Set([
  'BreakStatement',
  'ContinueStatement',
  'ReturnStatement',
  'ThrowStatement',
]);

/**
 * Tests whether a statement ends in a break, continue, return or throw, looking through a block to
 * its last statement.
 *
 * @param {import('estree').Statement | undefined} statement The statement to test.
 *
 * @returns {boolean} Whether the statement leaves the flow it sits in.
 */
export const exitsControlFlow = statement => {
  if (statement === undefined) {
    return false;
  }
  if (statement.type === 'BlockStatement') {
    return exitsControlFlow(statement.body.at(-1));
  }
  return ExitingTypes.has(statement.type);
};

/**
 * Finds the only statement in a list, looking through nested blocks.
 *
 * @param {readonly import('estree').Statement[]} statements The statements to read.
 *
 * @returns {import('estree').Statement | undefined}
 *   The sole statement, or undefined where the list does not hold exactly one.
 */
export const soleStatementOf = statements => {
  if (statements.length !== 1) {
    return undefined;
  }
  const [statement] = statements;
  return statement.type === 'BlockStatement' ? soleStatementOf(statement.body) : statement;
};
