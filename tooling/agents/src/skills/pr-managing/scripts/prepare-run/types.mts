import type {
  IReviewCorpusGit,
  IReviewPreparationGit,
  ReviewConfigRequest,
  ReviewPreparationEvent,
  ReviewPreparationReadOptions,
  ReviewRunChoices,
} from '@tooling/monorepo/model';

import type { ReviewPreparationArguments } from '../../../pr-reviewing/index.mts';

/**
 * Defines the `prepare-run` command line as parsed.
 */
export interface PrepareRunArguments extends Omit<ReviewPreparationArguments, 'choices'> {
  readonly choices: ReviewRunChoices;
  /**
   * The pull requests to review together, in the order the run lists them.
   */
  readonly numbers: readonly number[];
}

/**
 * Defines what the `prepare-run` command takes from the process that runs it rather than from its
 * command line.
 */
export interface PrepareRunEnvironment extends Omit<
  ReviewPreparationReadOptions,
  'git' | 'mode' | 'number'
> {
  readonly callerDirectory: string;
  readonly config: ReviewConfigRequest;
  readonly git: IReviewCorpusGit & IReviewPreparationGit;
  readonly recordEvent: (event: ReviewPreparationEvent) => void;
}
