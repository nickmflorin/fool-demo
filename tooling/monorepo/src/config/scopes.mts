/**
 * Defines every package-name scope a workspace in this repository carries, and the one place they
 * are declared.
 *
 * The import order ranks an import from any of them beside the other first-party imports, and
 * `yarn constraints` rewrites a dependency under any of them to `workspace:*`. A scope missing here
 * is a workspace whose imports sort among the third-party packages and whose dependency is checked
 * against the catalog rather than the workspace graph.
 */
export const InternalScopes = ['@larder', '@tooling'] as const;

/**
 * Defines the module prefixes a config file outside every workspace may take types from, by
 * `import type` alone, beyond the root config packages `tooling/eslint/src/constants.mjs` lists.
 *
 * A type import is erased before the config loads, so it runs no workspace's code, and confining it
 * to one folder keeps the root's reach into that package to the types put there on purpose.
 */
export const RootConfigTypeSurfaces = ['@tooling/agents/public-surface-types/'] as const;

/**
 * Defines the packages behind {@link RootConfigTypeSurfaces}, which the root config files read
 * without the root manifest declaring them, so a change to one reaches the root's own checks
 * although no dependency edge says so.
 */
export const RootConfigTypePackages = RootConfigTypeSurfaces.map(surface =>
  surface.split('/').slice(0, 2).join('/'),
);
