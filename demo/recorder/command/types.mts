import type { LiveSession } from '@tooling/monorepo/model';

import type { RecordAction } from './constants.mts';
import type { IRunGitHub } from '../model/index.mts';
import type { DateTime } from 'luxon';

/**
 * Defines the parsed command line of the record command.
 */
export interface RecordArguments {
  readonly action: RecordAction;
  readonly agentCap: number;
  /**
   * Whether `status` prints its one `record.status` line as JSON.
   */
  readonly json: boolean;
  /**
   * The file the run's events are written to, or null for one named for the run under the store.
   */
  readonly out: null | string;
  readonly product: string;
  readonly scenario: string;
  /**
   * The session that conducts the run, or null to take the first session a hook reports.
   */
  readonly session: null | string;
  readonly teammate: string;
}

/**
 * Defines the process inputs the record command runs with.
 */
export interface RecordEnvironment {
  readonly github: IRunGitHub;
  readonly isAlive: (pid: number) => boolean;
  readonly now: () => DateTime<true>;
  readonly pid: number;
  readonly primaryCheckoutRoot: string;
  readonly readSessions: () => readonly LiveSession[];
  /**
   * The signal that ends a recording, raised when the process is interrupted.
   */
  readonly signal: AbortSignal;
  readonly wait: (milliseconds: number) => Promise<void>;
}
