import type { Result } from '@tooling/lib/errors';
import type { GitHubRepository } from '@tooling/monorepo/model';
import type {
  PostMode,
  ReviewEvent,
  RoundMode,
} from '@tooling/monorepo/model/github/reviews/ledger';

import type { SubmitReviewInputError } from './errors.mts';
import type { OriginReadingSubmissionDependencies } from '../../command-options.mts';

/**
 * Defines the submit-review command line, as {@link parseSubmitReviewArguments} parses it.
 */
export interface SubmitReviewArguments {
  readonly confirmedAbsent: boolean;
  readonly confirmedEvent: null | ReviewEvent;
  readonly event: null | ReviewEvent;
  readonly force: boolean;
  readonly itemsFile: null | string;
  readonly mode: RoundMode;
  readonly post: null | PostMode;
  readonly pullRequest: number;
  readonly repository: GitHubRepository | null;
  readonly selectionFile: string;
}

/**
 * Defines what the submit-review command runs against: the submission's clients and ledger, and
 * the reader of its input files.
 */
export interface SubmitReviewEnvironment {
  readonly dependencies: OriginReadingSubmissionDependencies;
  readonly readText: (path: string) => Result<string, SubmitReviewInputError>;
}
