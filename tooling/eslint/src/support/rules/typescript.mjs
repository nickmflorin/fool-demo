/**
 * Builds the config entry that lints files sitting outside every tsconfig in their workspace, such
 * as a '.storybook/main.ts' or a 'vitest.setup.ts' the workspace's tsconfig does not include.
 *
 * With `projectService: true`, each file resolves against the nearest tsconfig, so a file no
 * tsconfig includes fails to parse at all ("was not found by the project service"). The project
 * service's escape hatch is `allowDefaultProject`, which types such files through a default project
 * instead. The helper is the sanctioned way for a workspace to use it: the patterns double as the
 * entry's `files` scope, so the override touches exactly the orphaned files and nothing else.
 *
 * The package typescript-eslint constrains the patterns:
 *
 * 1. They may not contain '**'.
 * 2. Each should match only files genuinely absent from every tsconfig, since a file that is both
 *    in a project and in this list is its own error.
 * 3. The default project is slower per file, so the right long-term fix is widening the workspace's
 *    type-check tsconfig, at which point the allowance comes back out.
 *
 * @param {string[]} patterns The '**'-free globs, relative to the workspace root.
 *
 * @returns {import('eslint').Linter.Config} The scoped parser-option override.
 */
export const allowDefaultProjectFor = patterns => ({
  files: patterns,
  languageOptions: {
    parserOptions: {
      projectService: {
        allowDefaultProject: patterns,
      },
    },
  },
});
