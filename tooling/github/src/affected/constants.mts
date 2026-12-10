/**
 * Defines the kinds of check a tooling workspace runs, in the order the checks run.
 */
export const ToolingCheckKinds = ['lint', 'tests', 'typecheck'] as const;

/**
 * Defines the name of a kind of check a tooling workspace runs.
 */
export type ToolingCheckKind = (typeof ToolingCheckKinds)[number];

/**
 * Defines the workspace scripts each kind of check runs.
 */
export const ToolingCheckScripts = {
  lint: ['eslint', 'prettier'],
  tests: ['test:cov'],
  typecheck: ['typecheck'],
} as const satisfies Record<ToolingCheckKind, readonly string[]>;
