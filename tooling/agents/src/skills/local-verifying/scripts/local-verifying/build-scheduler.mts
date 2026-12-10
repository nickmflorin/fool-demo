/**
 * Defines the build that stopped a check from running, and the exit code it ended with.
 */
export interface BlockedPrerequisite {
  readonly exitCode: number;
  readonly id: string;
}

/**
 * Defines the builds one plan has started, each started once however many checks need it.
 */
export interface BuildScheduler {
  /**
   * The run of each level's builds at once, a level at a time, which stops after the first level in
   * which a build failed.
   */
  readonly buildLevels: (
    levels: readonly (readonly string[])[],
  ) => Promise<BlockedPrerequisite | null>;
  /**
   * The build of one id, started by the first call and joined by every later one.
   */
  readonly buildOnce: (id: string) => Promise<number>;
}

/**
 * Creates the scheduler a plan's library builds run through.
 *
 * @param {(id: string) => Promise<number>} build
 *   The build of one library, settling to its exit code.
 *
 * @returns {BuildScheduler} A scheduler that has started nothing.
 */
export const createBuildScheduler = (build: (id: string) => Promise<number>): BuildScheduler => {
  const started = new Map<string, Promise<number>>();
  const buildOnce = (id: string): Promise<number> => {
    const known = started.get(id);
    if (known !== undefined) {
      return known;
    }
    const pending = build(id);
    started.set(id, pending);
    return pending;
  };
  return {
    buildLevels: async levels => {
      for (const level of levels) {
        const outcomes = await Promise.all(
          level.map(async id => ({ exitCode: await buildOnce(id), id })),
        );
        const blocked = outcomes.find(outcome => outcome.exitCode !== 0);
        if (blocked !== undefined) {
          return blocked;
        }
      }
      return null;
    },
    buildOnce,
  };
};
