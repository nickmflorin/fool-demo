// <--- DEMO ONLY ---> autopilot: answers AskUserQuestion during an unattended run
import type { AutopilotAction } from './constants.mts';
import type { DateTime } from 'luxon';

/**
 * Defines the parsed command line of the autopilot command.
 */
export interface AutopilotArguments {
  readonly action: AutopilotAction;
  readonly sessionId: string;
  readonly takeovers: readonly number[];
}

/**
 * Defines the process inputs the autopilot command runs with.
 */
export interface AutopilotEnvironment {
  readonly now: DateTime<true>;
  readonly primaryCheckoutRoot: string;
}
