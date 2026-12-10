/**
 * Defines why a run compiles a library.
 */
export const LibraryCompileReason = Object.freeze({
  Dependency: 'dependency',
  Stale: 'stale',
  Unbuilt: 'unbuilt',
} as const);

export type LibraryCompileReason = (typeof LibraryCompileReason)[keyof typeof LibraryCompileReason];

/**
 * Defines the label a run prints for each {@link LibraryCompileReason}.
 */
export const LibraryCompileReasonLabels = Object.freeze({
  [LibraryCompileReason.Dependency]: 'A dependency was rebuilt after it',
  [LibraryCompileReason.Stale]: 'Stale',
  [LibraryCompileReason.Unbuilt]: 'Unbuilt',
} as const satisfies Record<LibraryCompileReason, string>);

/**
 * Defines the flag that limits a library compile to the named libraries, built or not.
 */
export const OnlyLibraryCompileFlag = '--only';

/**
 * Defines the ways a library compile selects the compiles it makes among the libraries in scope.
 */
export const LibraryCompileMode = Object.freeze({
  /**
   * Every library in scope, built or not.
   */
  All: 'all',
  /**
   * The named libraries alone, built or not.
   */
  Only: 'only',
  /**
   * The unbuilt and stale libraries in scope, and each one whose compiled dependency the run
   * recompiles or that changed after it was built.
   */
  Planned: 'planned',
} as const);

export type LibraryCompileMode = (typeof LibraryCompileMode)[keyof typeof LibraryCompileMode];

/**
 * Defines the command that compiles libraries through each one's compile script.
 */
export const LibraryCompileCommand = 'yarn libs:compile';

/**
 * Defines the command that compiles libraries through each one's fast compile script.
 */
export const FastLibraryCompileCommand = 'yarn libs:compile:fast';
