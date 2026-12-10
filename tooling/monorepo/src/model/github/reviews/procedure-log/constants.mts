/**
 * Defines what a stop does to the review in progress.
 */
export const ReviewStopAction = Object.freeze({
  Close: 'close',
  Hold: 'hold',
  None: 'none',
} as const);

export type ReviewStopAction = (typeof ReviewStopAction)[keyof typeof ReviewStopAction];

/**
 * Defines what a stop does to a capture the review procedure log has open.
 */
export const CaptureStopAction = Object.freeze({
  Discard: 'discard',
  Hold: 'hold',
  None: 'none',
} as const);

export type CaptureStopAction = (typeof CaptureStopAction)[keyof typeof CaptureStopAction];

/**
 * Defines the path of the notes file a review writes in its pull request's directory.
 */
export const ReviewNotesFilePattern = /\/review-\d+\/notes\.md$/;

/**
 * Defines the names of the Claude Code tools that launch a subagent.
 */
export const SubagentLaunchToolName = Object.freeze({
  Agent: 'Agent',
  Task: 'Task',
} as const);

export type SubagentLaunchToolName =
  (typeof SubagentLaunchToolName)[keyof typeof SubagentLaunchToolName];
