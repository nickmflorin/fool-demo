import type { PushedHeadsOptions } from './types.mts';

import {
  PushAppliedRefPattern,
  PushFailurePattern,
  PushRefLinePattern,
  PushRefUpdatePattern,
} from './constants.mts';

/**
 * Resolves, from the output `git push` left, the head each branch held before the push and whether
 * the push applied each branch's update.
 */
export class PushedHeads {
  readonly #appliedBranches: ReadonlySet<string>;
  readonly #commandFailed: boolean;
  readonly #previousHeads: ReadonlyMap<string, string>;
  readonly #showsFailure: boolean;

  private constructor({
    appliedBranches,
    commandFailed,
    previousHeads,
    showsFailure,
  }: {
    readonly appliedBranches: ReadonlySet<string>;
    readonly commandFailed: boolean;
    readonly previousHeads: ReadonlyMap<string, string>;
    readonly showsFailure: boolean;
  }) {
    this.#appliedBranches = appliedBranches;
    this.#commandFailed = commandFailed;
    this.#previousHeads = previousHeads;
    this.#showsFailure = showsFailure;
  }

  public static of(
    output: string,
    { commandFailed = false }: PushedHeadsOptions = {},
  ): PushedHeads {
    return new PushedHeads({
      appliedBranches: new Set(
        [...output.matchAll(PushAppliedRefPattern)].map(([, branch]) => branch),
      ),
      commandFailed,
      previousHeads: new Map(
        [...output.matchAll(PushRefUpdatePattern)].map(([, previousHead, branch]) => [
          branch,
          previousHead,
        ]),
      ),
      showsFailure: PushFailurePattern.test(output) || PushRefLinePattern.test(output),
    });
  }

  /**
   * Decides whether the push applied its update to a branch, counting output that shows neither a
   * ref line nor a failure as applied.
   *
   * Claude Code's Bash payload can carry no captured output for a push that succeeded.
   */
  public appliedTo(branch: string): boolean {
    return this.#appliedBranches.has(branch) || !(this.#commandFailed || this.#showsFailure);
  }

  /**
   * Finds the head a branch held before the push, or null where the push's output did not show it.
   */
  public previousHeadOf(branch: string): null | string {
    return this.#previousHeads.get(branch) ?? null;
  }
}
