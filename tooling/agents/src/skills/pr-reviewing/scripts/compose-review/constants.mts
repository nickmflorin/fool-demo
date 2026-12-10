import { PartStatus } from '@tooling/monorepo/config/pull-requests/composition';

/**
 * Defines the file argument that names standard input in place of a path.
 */
export const StdinPath = '-';

/**
 * Defines the exit statuses the compose-review command ends with.
 */
export const ExitStatus = Object.freeze({
  Failed: 1,
  Succeeded: 0,
  /**
   * The status of a composition that was written but not recorded in the review procedure log.
   */
  Unrecorded: 3,
} as const);

/**
 * Defines one exit status of the compose-review command.
 */
export type ExitStatus = (typeof ExitStatus)[keyof typeof ExitStatus];

/**
 * Defines the flag that passes the review's lead section.
 */
export const LeadFileFlag = '--lead-file';

/**
 * Defines the guidance that follows the refusal of an item carrying a relation to the lead where no
 * lead section is passed.
 */
export const UnledFeedbackGuidance = `Pass the lead section through ${LeadFileFlag}, or remove relationToLead from each item.`;

/**
 * Defines the guidance that follows the refusal of a correctness draft no feedback-triager returned
 * in the session.
 */
export const UnprovenCorrectnessGuidance =
  "To proceed, dispatch a feedback-triager over the correctness source's output and write the " +
  'drafts it returns to --correctness-file. Pass an item the developer asked for directly, ' +
  'with no review behind it, through --requested-file instead, where it is marked as the ' +
  "developer's request. A run with CLAUDE_CODE_SESSION_ID unset reads no transcript, so it " +
  'proves no triaged draft.';

/**
 * Defines the part statuses a part's status flag accepts.
 */
export const PartStatusChoices = [
  PartStatus.Returned,
  PartStatus.TurnedOff,
  PartStatus.Failed,
] as const satisfies readonly PartStatus[];

/**
 * Defines one part status a part's status flag accepts.
 */
export type PartStatusChoice = (typeof PartStatusChoices)[number];
