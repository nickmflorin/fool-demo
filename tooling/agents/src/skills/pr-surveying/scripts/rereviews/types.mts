import type { IGitClient } from '@tooling/github/client';
import type { Result } from '@tooling/lib/errors';
import type { IReReviewSurveyClient } from '@tooling/monorepo/model';

import type { ReReviewsDocumentFileError } from './errors.mts';

/**
 * Defines the parsed command line of the rereviews command.
 */
export interface ReReviewsArguments {
  readonly author: null | string;
  /**
   * The path the survey document is written to, or null where none is written.
   */
  readonly document: null | string;
  readonly json: boolean;
}

/**
 * Defines the survey document the rereviews command writes.
 */
export interface ReReviewsDocumentFile {
  /**
   * The path the document is written to, as the command line gave it.
   */
  readonly path: string;
  readonly text: string;
}

/**
 * Defines the process inputs the rereviews command runs with.
 */
export interface ReReviewsEnvironment {
  readonly git: Pick<IGitClient, 'getOriginUrl'>;
  readonly github: IReReviewSurveyClient;
  readonly writeDocument: (
    file: ReReviewsDocumentFile,
  ) => Result<string, ReReviewsDocumentFileError>;
}
