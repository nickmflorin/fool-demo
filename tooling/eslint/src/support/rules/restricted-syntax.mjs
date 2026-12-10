/**
 * Builds the 'no-restricted-syntax' rule entry, one of the two rules whose options ESLint's flat
 * config replaces wholesale rather than merging. Routing every assignment through a builder keeps
 * the shape of an assignment uniform, so a restriction the shared configuration adds later composes
 * with a workspace's own instead of being clobbered by it.
 *
 * Nothing is restricted repo-wide under this id. A ban binding every workspace on every framework
 * gets a rule of its own in the larder plugin, with a severity no workspace's migration can
 * soften. The one that exists is `plugins/larder/rules/no-runtime-type-only-import.mjs`.
 */

/**
 * @typedef {{
 *   readonly message: string;
 *   readonly selector: string;
 * }} RestrictedSyntaxEntry
 */

/**
 * Constructs the 'no-restricted-syntax' rule entry from what a workspace or an overlay restricts.
 *
 * @param {object} [config]
 * @param {RestrictedSyntaxEntry[]} [config.restrictions] The syntax this config restricts.
 * @param {'error' | 'warn'} [config.severity='error']
 *   The severity the rule is assigned. Defaults to 'error'.
 *
 * @returns {import('eslint').Linter.RuleEntry} The composed rule entry, ready to be assigned.
 */
export const constructRestrictedSyntaxRule = config => [
  config?.severity ?? 'error',
  ...(config?.restrictions ?? []),
];
