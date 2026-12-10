/**
 * Builds the 'no-restricted-imports' rule entry, one of the two rules whose options ESLint's flat
 * config replaces wholesale rather than merging. A workspace config that assigns either rule
 * directly deletes every repo-wide restriction the shared config established, silently and with no
 * error. Routing every assignment through a builder makes a workspace-level addition compose with
 * the base set instead of clobbering it.
 */

/**
 * @typedef {{
 *   readonly importNames?: string[];
 *   readonly message?: string;
 *   readonly name: string;
 * }} RestrictedImportPath
 */

/**
 * @typedef {{
 *   readonly allowTypeImports?: boolean;
 *   readonly message?: string;
 * } & ({ readonly group: string[]; readonly regex?: never } | {
 *   readonly group?: never;
 *   readonly regex: string;
 * })} RestrictedImportPattern
 */

/**
 * Builds the import specifiers that reach a named module through parent-relative traversal, both
 * the module itself and everything beneath it, at a single directory depth.
 *
 * @param {string} name The module name to generate parent-relative specifiers for.
 * @param {number} level The number of parent directories to traverse, at least one.
 *
 * @throws {Error} If the level is present but below one.
 *
 * @returns {string[]} The specifiers reaching the module and its children at that depth.
 */
const generateParentRelativeImportsAtLevel = (name, level) => {
  /* istanbul ignore if -- the sole caller derives the level from a fixed-length array index, so
     the guard states the contract rather than defending a path any caller can reach. */
  if (level < 1) {
    throw new Error("The 'level' must be at least 1.");
  }
  const pathPrefix = '../'.repeat(level);
  return [`${pathPrefix}${name}`, `${pathPrefix}${name}/*`];
};

/**
 * Defines the number of directory levels of parent-relative traversal that
 * {@link generateParentRelativeImports} covers.
 *
 * Five is well past the depth any workspace's source tree reaches, so a ban generated from it
 * cannot be sidestepped by adding another '../'.
 */
const MaxParentRelativeDepth = 5;

/**
 * Builds every parent-relative import specifier that could reach a named module, across all the
 * traversal depths {@link MaxParentRelativeDepth} covers.
 *
 * @param {string} name The module name to generate parent-relative specifiers for.
 *
 * @returns {string[]} The specifiers reaching the module and its children at every covered depth.
 */
const generateParentRelativeImports = name =>
  Array.from({ length: MaxParentRelativeDepth }).flatMap((_, index) =>
    generateParentRelativeImportsAtLevel(name, index + 1),
  );

/**
 * Defines the repo-wide restricted-import patterns, applied in every workspace.
 *
 * Architectural boundaries between layers and the library-discipline bans are deliberately not
 * here. They are per-workspace restrictions, composed through
 * {@link constructRestrictedImportsRule} in the workspace whose boundary they describe.
 *
 * @type {RestrictedImportPattern[]}
 */
const BaseRestrictedImportPatterns = [
  {
    group: ['**/*/index.ts', '**/*/index.tsx', '**/*/index.js', '**/*/index.jsx', '**/*/index'],
    message:
      'Import the concrete module rather than the barrel, so one module does not drag its ' +
      'siblings into the bundle.',
  },
];

/**
 * Constructs the 'no-restricted-imports' rule entry, combining the repo-wide restrictions with
 * whatever a workspace adds on top of them.
 *
 * @param {object} [config]
 * @param {RestrictedImportPattern[]} [config.patterns]
 *   Additional restricted patterns, merged on top of {@link BaseRestrictedImportPatterns}.
 * @param {(RestrictedImportPath | string)[]} [config.paths]
 *   Additional restricted module paths, inserted directly into the rule's 'paths' option.
 * @param {string[]} [config.restrictParentRelativeImportsFrom]
 *   Module names that may not be reached through parent-relative traversal.
 * @param {'error' | 'warn'} [config.severity='error']
 *   The severity the rule is assigned. Defaults to 'error'.
 *
 * @returns {import('eslint').Linter.RuleEntry} The composed rule entry, ready to be assigned.
 */
export const constructRestrictedImportsRule = config => [
  config?.severity ?? 'error',
  {
    paths: [...(config?.paths ?? [])],
    patterns: [
      ...BaseRestrictedImportPatterns,
      ...(config?.restrictParentRelativeImportsFrom ?? []).map(name => ({
        group: generateParentRelativeImports(name),
        message:
          `Parent relative imports from '${name}' are restricted — please use an absolute import ` +
          'instead.',
      })),
      ...(config?.patterns ?? []),
    ],
  },
];
