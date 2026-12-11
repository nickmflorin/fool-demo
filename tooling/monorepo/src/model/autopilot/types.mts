// <--- DEMO ONLY ---> autopilot: answers AskUserQuestion during an unattended run
import type { AskedQuestionSchema, AutopilotStateSchema } from './schemas.mts';
import type { AutopilotRefusal } from '../../config/autopilot.mts';
import type { z } from 'zod';

export type AskedQuestion = z.infer<typeof AskedQuestionSchema>;

export type AutopilotState = z.infer<typeof AutopilotStateSchema>;

export type AutopilotDecision = AutopilotState['decisions'][number];

export type ParkedQuestion = AutopilotState['parked'][number];

/**
 * Defines what autopilot makes of one question: the answer it would give, and why it gives none
 * where it refuses.
 */
export interface AutopilotVerdict {
  /**
   * The pull requests the question names.
   */
  readonly pullRequests: readonly number[];
  readonly question: string;
  /**
   * The recommended labels joined as the dialog's answer, or null where no option is recommended.
   */
  readonly recommended: null | string;
  readonly refusal: AutopilotRefusal | null;
}

/**
 * Defines where a session's autopilot state is kept.
 */
export interface AutopilotSessionLocation {
  readonly primaryCheckoutRoot: string;
  readonly sessionId: string;
}

/**
 * Defines what starting autopilot for a session records.
 */
export interface AutopilotStart {
  readonly at: string;
  readonly takeovers: readonly number[];
}
