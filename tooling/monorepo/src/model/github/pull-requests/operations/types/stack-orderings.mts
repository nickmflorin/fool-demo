import type { IPullRequestStatesGitHub } from '../../state/types.mts';
import type { RebaseOrder } from '../constants.mts';

/**
 * Defines a pull request stacked directly on another.
 */
export interface OperationStackPair {
  /**
   * The number of the pull request below.
   */
  readonly lower: number;
  /**
   * The number of the pull request stacked on it.
   */
  readonly upper: number;
}

/**
 * Defines a pull request in a stack and one below it, with the files the upper changes that carry
 * the lower's open review findings.
 */
export interface StackOrdering {
  /**
   * The number of a pull request below the upper in its stack.
   */
  readonly lower: number;
  /**
   * The paths, sorted, that the upper changes and that an unresolved review thread on the lower
   * names.
   */
  readonly sharedFiles: readonly string[];
  /**
   * The number of the pull request stacked above the lower.
   */
  readonly upper: number;
}

/**
 * Defines what {@link StackOrderings.of} builds the orderings from.
 */
export interface StackOrderingsOptions {
  /**
   * The paths each pull request changes, keyed by its number.
   */
  readonly changedFiles: ReadonlyMap<number, readonly string[]>;
  /**
   * The paths each lower pull request's unresolved review threads name, outdated threads included,
   * keyed by its number.
   */
  readonly openFindingPaths: ReadonlyMap<number, readonly string[]>;
  /**
   * The pairs of a pull request and the pull request stacked directly on it.
   */
  readonly pairs: readonly OperationStackPair[];
}

/**
 * Defines the repository and the client {@link StackOrderings.read} reads review threads through,
 * beside what it builds the orderings from.
 */
export interface ReadStackOrderingsOptions extends Omit<StackOrderingsOptions, 'openFindingPaths'> {
  readonly github: Pick<IPullRequestStatesGitHub, 'getReviewThreads'>;
  readonly owner: string;
  readonly repo: string;
}

/**
 * Defines the stack orderings an operation plan resolves what a unit waits on from.
 */
export interface IStackOrderings {
  /**
   * The lines of the overlap report, one block per ordering.
   */
  readonly lines: readonly string[];
  /**
   * Lists the pull requests below the upper in its stack whose open findings touch files the upper
   * changes.
   *
   * @throws {Error} Where the orderings were given no paths for a pull request in the pairs.
   */
  lowersSharingFilesWith(upper: number): readonly number[];
  /**
   * The ordering of each pull request in a stack against each pull request below it.
   */
  readonly members: readonly StackOrdering[];
  /**
   * Resolves the pull request the upper is stacked directly on, or `null` where it is stacked on
   * none.
   */
  parentOf(upper: number): null | number;
  /**
   * Resolves where the upper's rebase falls against the address of its findings.
   *
   * @throws {Error} Where the orderings were given no paths for a pull request in the pairs.
   */
  rebaseOrderOf(upper: number): RebaseOrder;
}
