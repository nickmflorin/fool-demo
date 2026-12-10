import type { IGitClient } from '@tooling/github/client';
import type { Result } from '@tooling/lib/errors';
import type { PartStatus } from '@tooling/monorepo/config/pull-requests/composition';
import type {
  CompositionFileError,
  CompositionFileText,
  CorrectnessProvenance,
  IOpenEarlierFindingsGitHub,
  OpenEarlierFindingsReadOptions,
  RecordComposedOptions,
} from '@tooling/monorepo/model';

import type { PartStatusChoice } from './constants.mts';
import type { ComposeReviewFileError } from './errors.mts';

/**
 * Defines the arguments of one part: its status, and the file a returned part requires and any
 * other part may name.
 */
export type ComposePartArgument =
  | {
      readonly file: string;
      readonly status: typeof PartStatus.Returned;
    }
  | {
      readonly file?: string;
      readonly status: Exclude<PartStatusChoice, typeof PartStatus.Returned>;
    };

/**
 * Defines the parsed compose-review command line.
 */
export interface ComposeReviewArguments {
  /**
   * The arguments of the correctness part, which fills the `defects` composition part.
   */
  readonly correctness: ComposePartArgument;
  readonly defectsSource: null | string;
  /**
   * The markdown file holding the review's lead section, or `null` where none is named.
   */
  readonly leadFile: null | string;
  readonly lenses: ComposePartArgument;
  readonly outputFile: string;
  readonly pullRequest: number;
  /**
   * The file holding drafts the developer asked for directly, or `null` where none is named.
   */
  readonly requestedFile: null | string;
  readonly rules: ComposePartArgument;
}

/**
 * Defines a file the compose-review script writes.
 */
export interface ComposedFile {
  readonly path: string;
  readonly text: string;
}

/**
 * Defines what the compose-review flow takes from its caller.
 */
export interface ComposeReviewEnvironment {
  /**
   * The provenance of the session's triaged drafts, or `null` outside a session, where every
   * correctness draft is refused.
   */
  readonly correctnessProvenance: () => CorrectnessProvenance | null;
  /**
   * The read of the origin remote, which names the pull request's repository.
   */
  readonly git: Pick<IGitClient, 'getOriginUrl'>;
  /**
   * The read of the pull request's review state, which its open earlier findings are counted from.
   */
  readonly github: IOpenEarlierFindingsGitHub;
  /**
   * The read of the pull request's review ledger, with the reason it could not be read where it
   * could not.
   */
  readonly readLedger: OpenEarlierFindingsReadOptions['readLedger'];
  readonly readText: (path: string) => Result<string, ComposeReviewFileError>;
  /**
   * The record of the composition in the review procedure log, answering `false` where nothing was
   * recorded.
   */
  readonly recordComposed: (options: RecordComposedOptions) => boolean;
  readonly writeText: (file: ComposedFile) => Result<string, ComposeReviewFileError>;
}

/**
 * Defines a failure to read or to parse one of the compose-review command's input files.
 */
export type ComposeReviewFailure = ComposeReviewFileError | CompositionFileError;

/**
 * Defines how a compose-review input file is read, and how its text is parsed into its model.
 */
export interface CompositionFileReadOptions<Model> {
  readonly readText: ComposeReviewEnvironment['readText'];
  readonly toModel: (file: CompositionFileText) => Result<Model, CompositionFileError>;
}

/**
 * Defines the arguments of a part that names a file: the file's path and the status the part ended
 * with.
 */
export interface FiledPartArgument {
  readonly path: string;
  readonly status: PartStatusChoice;
}
