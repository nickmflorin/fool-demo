/**
 * Defines the glob patterns of the root files and the shared configuration whose change on a
 * rebase's new base calls for verifying the rebased pull request.
 */
export const RootInputPatterns = Object.freeze([
  '.github/actions/**',
  '.github/workflows/**',
  '.prettierrc*',
  '.yarnrc.yml',
  'eslint.config.*',
  'package.json',
  'tooling/eslint/**',
  'tooling/prettier/**',
  'tooling/tsconfig/**',
  'tsconfig*.json',
  'yarn.lock',
] as const);

/**
 * Defines the number of lines of context a conflict brief shows on each side of a conflict hunk.
 */
export const ConflictHunkContextLines = 3;
