/**
 * Defines the specifier of the one module in the repository published as TypeScript source with no
 * JavaScript beside it.
 */
export const TypeOnlyLibrarySpecifier = '@larder/lib/types';

/**
 * Defines the esquery selector matching every reach for the type-only subpath that survives
 * compilation.
 *
 * The inline `import { type X }` form is in it deliberately: under `verbatimModuleSyntax`, which
 * the React workspaces set, the specifier list is erased and a bare side-effect import of the
 * module is kept, so the emit reaches a module with no JavaScript in it.
 */
export const RuntimeTypeOnlyImportSelector =
  ":matches(ImportDeclaration[importKind='value'], ExportNamedDeclaration[exportKind='value'], " +
  "ExportAllDeclaration[exportKind='value'], " +
  `ImportExpression)[source.value='${TypeOnlyLibrarySpecifier}']`;

/**
 * Defines the rule 'larder/no-runtime-type-only-import': the type-only library subpath is reached
 * with `import type` or `export type`, and never in a form that survives compilation.
 *
 * The subpath's export carries a `types` condition and no `default`, so a reach that outlives the
 * emit fails to resolve at runtime with `ERR_PACKAGE_PATH_NOT_EXPORTED`, at the first request
 * rather than at the build.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export const NoRuntimeTypeOnlyImportRule = {
  create: context => ({
    [RuntimeTypeOnlyImportSelector]: node => {
      context.report({ messageId: 'runtimeReach', node });
    },
  }),
  meta: {
    docs: {
      description:
        'Require the type-only library subpath to be reached with `import type` or `export type`.',
    },
    messages: {
      runtimeReach:
        `${TypeOnlyLibrarySpecifier} publishes types and no JavaScript, so reach it only with ` +
        '`import type` or `export type` — see ' +
        'docs/wiki/reference/workspaces/packages/library/type-only-module.md.',
    },
    schema: [],
    type: 'problem',
  },
};
