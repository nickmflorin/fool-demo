/**
 * Tests whether the scope or any scope enclosing it satisfies the predicate.
 *
 * @param {import('eslint').Scope.Scope | null} scope The innermost scope to test.
 * @param {(scope: import('eslint').Scope.Scope) => boolean} predicate
 *   The test applied to each scope, outward.
 *
 * @returns {boolean} Whether any scope on the way out satisfies the predicate.
 */
export const someScopeAbove = (scope, predicate) =>
  scope !== null && (predicate(scope) || someScopeAbove(scope.upper, predicate));
