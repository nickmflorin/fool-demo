import type { ReviewCorpusKind } from '@tooling/monorepo/config/rules';
import type {
  IReviewProcedureLog,
  ReviewCorpusReaderName,
  StoppedReviewCause,
} from '@tooling/monorepo/model';

import type { ReaderOption } from '../../reader-option.mts';
import type { DateTime } from 'luxon';

/**
 * Defines the arguments the stop command is run with.
 */
export interface StopReviewArguments {
  readonly cause: StoppedReviewCause;
  /**
   * The corpora the review wrote as chunk files, empty where it wrote none.
   */
  readonly corpora: readonly ReviewCorpusKind[];
  /**
   * The file holding the correctness source's returned text, undefined where the source did not
   * return.
   */
  readonly correctness: string | undefined;
  /**
   * The directory the review wrote its chunk files and plans to, as it was typed.
   */
  readonly directory: string;
  /**
   * The readers whose report was bad, each owed as having no report, empty where none failed.
   */
  readonly failed: readonly ReviewCorpusReaderName[];
  /**
   * The full sha of the head the review was pinned to.
   */
  readonly head: string;
  readonly pullRequest: number;
  /**
   * Each reader name and the agent that read under it.
   */
  readonly readers: readonly ReaderOption[];
}

/**
 * Defines what the stop command reads beyond its arguments.
 */
export interface StopReviewEnvironment {
  /**
   * The branch the checkout is on, null where it is on none.
   */
  readonly branch: null | string;
  /**
   * The root of the checkout the command runs in, which the handoff names.
   */
  readonly checkoutRoot: string;
  /**
   * The review procedure log of a session, which names the sessions whose transcripts are read and
   * records the stop.
   */
  readonly logOf: (
    sessionId: string,
  ) => Pick<IReviewProcedureLog, 'readerSessionIds' | 'recordStopped'>;
  /**
   * The moment of the stop, which dates the record and the handoff.
   */
  readonly now: DateTime<true>;
  /**
   * The root of the main checkout, whose store the handoff is filed in.
   */
  readonly primaryCheckoutRoot: string;
  /**
   * The directory Claude Code files session transcripts under.
   */
  readonly projectsDirectory: string;
  /**
   * The id of the session running the command, undefined where the environment carries none.
   */
  readonly sessionId: string | undefined;
  /**
   * The directory the command was run from, which a relative `<directory>` and `--correctness`
   * resolve against.
   */
  readonly workingDirectory: string;
  /**
   * The worktree the command runs in, null where it runs in the main checkout.
   */
  readonly worktree: null | string;
}
