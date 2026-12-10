/**
 * Defines the import pattern that reaches `@ui/base`'s generated shadcn files through the `@/`
 * alias, for a workspace consuming the package to compose into its own entry.
 *
 * @type {import('./restricted-imports.mjs').RestrictedImportPattern}
 */
export const ShadcnAliasImportPattern = {
  group: ['@/shadcn', '@/shadcn/*'],
  message:
    'Import the component from the @ui/base component group that exports it, such as ' +
    "'@ui/base/components/dialogs'. The '@/' alias exists so the package's generated files " +
    'compile, and a module of this workspace never imports through it.',
};
