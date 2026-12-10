import { git } from './runner.mts';

const Whitespace = /\s+/;

/**
 * Defines how far a checkout's `HEAD` and another revision have diverged, in commits.
 */
export interface Divergence {
  /**
   * The commits `HEAD` holds that the other revision does not.
   */
  readonly ahead: number;
  /**
   * The commits the other revision holds that `HEAD` does not.
   */
  readonly behind: number;
}

interface AheadBehindOptions {
  /**
   * A directory inside the checkout to count in.
   */
  readonly cwd: string;
}

/**
 * Counts the commits a checkout's `HEAD` and another revision each hold that the other does not.
 *
 * @param {string} upstream The revision `HEAD` is measured against, such as a remote branch.
 * @param {AheadBehindOptions} options The checkout to count in.
 *
 * @throws {CommandError} If git cannot resolve either revision, or cannot run in the directory.
 *
 * @returns {Divergence} The two counts.
 */
export const aheadBehind = (upstream: string, { cwd }: AheadBehindOptions): Divergence => {
  const counts = git(['rev-list', '--left-right', '--count', `${upstream}...HEAD`], { cwd })
    .trim()
    .split(Whitespace);
  return { ahead: Number(counts.at(1)), behind: Number(counts.at(0)) };
};
