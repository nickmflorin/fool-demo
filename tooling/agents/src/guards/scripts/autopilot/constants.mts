// <--- DEMO ONLY ---> autopilot: answers AskUserQuestion during an unattended run
/**
 * Defines the actions the autopilot command takes on a session's state.
 */
export const AutopilotAction = Object.freeze({
  Show: 'show',
  Start: 'start',
  Stop: 'stop',
} as const);

export type AutopilotAction = (typeof AutopilotAction)[keyof typeof AutopilotAction];
