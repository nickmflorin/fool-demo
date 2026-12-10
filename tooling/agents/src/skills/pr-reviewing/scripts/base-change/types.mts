import type { IReviewBaseChangeGit, ReviewBaseChangeInputs } from '@tooling/monorepo/model';

/**
 * Defines the base-change command line, as parsed.
 */
export interface BaseChangeArguments extends Omit<ReviewBaseChangeInputs, 'files' | 'git'> {
  /**
   * The path of the file listing the review's files, one per line.
   */
  readonly filesPath: string;
  /**
   * The decision is printed as JSON rather than as text.
   */
  readonly json: boolean;
}

/**
 * Defines what the base-change command takes from its process.
 */
export interface BaseChangeEnvironment {
  readonly git: IReviewBaseChangeGit;
}
