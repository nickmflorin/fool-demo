import { Duration } from 'luxon';

/**
 * Defines the idle time after which a session file with no `ended` timestamp is treated as
 * abandoned rather than running.
 *
 * The developer chose 24 hours, a threshold that nothing in the code or the session file's format
 * implies.
 */
export const UnendedSessionIdleDuration = Duration.fromObject({ hours: 24 });

export const Statuses = [
  'open',
  'handled',
  'logged',
  'resolved',
  'suppressed',
  'researching',
  'findings',
] as const;
