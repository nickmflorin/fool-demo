/**
 * @typedef {{
 *   readonly importNames?: string[];
 *   readonly message?: string;
 *   readonly name: string;
 * }} DeprecatedImportPath
 */

/**
 * Defines the link imports a React Router application is migrating off, for a workspace to compose
 * into its own entry.
 *
 * It is deliberately not a base every workspace inherits. A router import means nothing in the api,
 * the agents or the shared libraries, and a framework-specific ban sitting in the
 * framework-agnostic composition is one nobody reviewing that composition can weigh. The same
 * reasoning keeps the React 19 backstop in its overlay rather than in the shared base.
 *
 * @type {DeprecatedImportPath[]}
 */
export const DeprecatedLinkImports = [
  {
    importNames: ['Link'],
    message:
      "Import 'Link' from '@ui/base/components/buttons', which renders through the consumer " +
      "link an application registers — so the destination is resolved against the reader's " +
      'locale and a shared component can render an internal destination without depending on ' +
      'the router. Registering a ConsumerLinkProvider is a prerequisite: without one the shared ' +
      'link renders a plain anchor and this navigation becomes a full document load.',
    name: 'react-router',
  },
];

/**
 * Defines the import of the legacy badge, for a workspace to compose into its own entry.
 *
 * The legacy badge stays importable while its call sites migrate, so the entry reports the import
 * as grandfathered debt rather than forbidding the subpath outright.
 *
 * @type {DeprecatedImportPath[]}
 */
export const DeprecatedBadgeImports = [
  {
    message:
      "Import 'Badge' from '@ui/base/components/badges', the badge with color roles, sizes and " +
      'variants. The legacy badge is kept only until its call sites migrate, so a new import of ' +
      'it adds to that migration.',
    name: '@ui/base/components/badges/legacy',
  },
];

/**
 * Defines the import of the legacy card, for a workspace to compose into its own entry.
 *
 * @type {DeprecatedImportPath[]}
 */
export const DeprecatedCardImports = [
  {
    message:
      "Import 'Card' from '@ui/base/components/cards', the owned card that collapses, takes a " +
      'title and actions and renders its content with a lazily loaded animation. The legacy card ' +
      'is kept only until its call sites migrate, so a new import of it adds to that migration.',
    name: '@ui/base/components/cards/legacy',
  },
];

/**
 * Defines the import of the legacy button, for a workspace to compose into its own entry.
 *
 * @type {DeprecatedImportPath[]}
 */
export const DeprecatedButtonImports = [
  {
    message:
      "Import 'Button' or 'IconButton' from '@ui/base/components/buttons'. The legacy button is " +
      'kept only until its call sites migrate, so a new import of it adds to that migration.',
    name: '@ui/base/components/buttons/legacy',
  },
];

/**
 * Builds the entry that assigns the deprecated-imports rule its severity and restricted imports.
 *
 * ESLint replaces a rule's options wholesale rather than merging them across config entries, so a
 * second assignment in one workspace deletes the first.
 *
 * @param {object} [config]
 * @param {DeprecatedImportPath[]} [config.paths]
 *   The restricted module paths, inserted directly into the rule's 'paths' option.
 * @param {{ readonly group: string[]; readonly message?: string }[]} [config.patterns]
 *   The restricted patterns, inserted directly into the rule's 'patterns' option.
 * @param {'error' | 'warn'} [config.severity='error']
 *   The severity the rule is assigned. Defaults to 'error'.
 *
 * @returns {import('eslint').Linter.RuleEntry} The composed rule entry, ready to be assigned.
 */
export const constructDeprecatedImportsRule = config => [
  config?.severity ?? 'error',
  {
    paths: [...(config?.paths ?? [])],
    patterns: [...(config?.patterns ?? [])],
  },
];
