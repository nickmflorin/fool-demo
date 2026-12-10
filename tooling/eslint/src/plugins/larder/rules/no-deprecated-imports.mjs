import { builtinRules } from 'eslint/use-at-your-own-risk';

/**
 * Resolves the core 'no-restricted-imports' implementation that 'larder/no-deprecated-imports'
 * republishes.
 *
 * 'eslint/use-at-your-own-risk' carries no compatibility guarantee across an ESLint major, so the
 * lookup is checked rather than left to resolve as `undefined`. A plugin registering that would
 * load cleanly and report nothing, which is the one failure mode a lint rule must not have.
 *
 * @param {Map<string, import('eslint').Rule.RuleModule>} rules ESLint's own rule registry.
 *
 * @throws {Error} If ESLint no longer publishes 'no-restricted-imports' under that name.
 *
 * @returns {import('eslint').Rule.RuleModule} The implementation ESLint ships.
 */
export const resolveDeprecatedImportsRule = rules => {
  const rule = rules.get('no-restricted-imports');
  if (rule === undefined) {
    throw new Error(
      "ESLint no longer publishes 'no-restricted-imports' through 'eslint/use-at-your-own-risk', " +
        "so 'larder/no-deprecated-imports' has no implementation to alias.",
    );
  }
  return rule;
};

/**
 * Defines the rule 'larder/no-deprecated-imports' resolves to: core's own implementation, under a
 * second name.
 *
 * The alias is exact, taking the same options schema and producing the same reports, and the whole
 * of what it buys is a rule id whose severity is decided separately from 'no-restricted-imports'.
 */
export const NoDeprecatedImportsRule = resolveDeprecatedImportsRule(builtinRules);
