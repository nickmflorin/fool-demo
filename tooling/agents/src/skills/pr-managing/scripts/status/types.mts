import type { PullRequestStatusEntryInput } from '@tooling/monorepo/model';

import type { StatusAction } from './constants.mts';
import type { DateTime } from 'luxon';

/**
 * Defines the parsed command line of the status command, one shape per action.
 */
export type StatusArguments =
  | {
      readonly action: typeof StatusAction.Drop;
      readonly input?: never;
      readonly number: number;
      readonly sessionId: string;
    }
  | {
      readonly action: typeof StatusAction.Record;
      readonly input: PullRequestStatusEntryInput;
      readonly number?: never;
      readonly sessionId: string;
    }
  | {
      readonly action: typeof StatusAction.Show;
      readonly input?: never;
      readonly number?: never;
      readonly sessionId: string;
    };

/**
 * Defines the process inputs the status command runs with.
 */
export interface StatusEnvironment {
  readonly now: DateTime<true>;
  readonly primaryCheckoutRoot: string;
}
