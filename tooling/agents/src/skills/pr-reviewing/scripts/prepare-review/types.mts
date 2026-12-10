import type {
  IReviewCorpusGit,
  IReviewPreparationGit,
  ReviewConfigRequest,
  ReviewPreparationEvent,
  ReviewPreparationReadOptions,
} from '@tooling/monorepo/model';

import type { ReviewPreparationArguments } from '../../index.mts';

/**
 * Defines the `prepare-review` command line as parsed, for the one pull request it reviews.
 */
export interface PrepareReviewArguments extends ReviewPreparationArguments {
  readonly number: number;
}

/**
 * Defines what the `prepare-review` command takes from the process that runs it rather than from
 * its command line.
 */
export interface PrepareReviewEnvironment extends Omit<
  ReviewPreparationReadOptions,
  'git' | 'mode' | 'number'
> {
  readonly callerDirectory: string;
  readonly config: ReviewConfigRequest;
  readonly git: IReviewCorpusGit & IReviewPreparationGit;
  readonly recordEvent: (event: ReviewPreparationEvent) => void;
}
