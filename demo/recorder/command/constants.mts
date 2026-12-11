/**
 * Defines the actions the record command takes.
 */
export const RecordAction = Object.freeze({
  Run: 'run',
  Status: 'status',
  Stop: 'stop',
} as const);

export type RecordAction = (typeof RecordAction)[keyof typeof RecordAction];

/**
 * Defines the format of the time a run's log file is named for.
 */
export const RunLogStampFormat = "yyyyLLdd'T'HHmmss";
