/**
 * Defines the actions the status command takes on the board.
 */
export const StatusAction = Object.freeze({
  Drop: 'drop',
  Record: 'record',
  Show: 'show',
} as const);

export type StatusAction = (typeof StatusAction)[keyof typeof StatusAction];

/**
 * Defines the usage line a record that fails to parse is refused with.
 */
export const StatusRecordUsage =
  'record needs --pull-request, --operation, a --step of that operation and --event';
