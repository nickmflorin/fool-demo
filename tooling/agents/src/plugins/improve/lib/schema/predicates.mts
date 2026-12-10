import { DatePattern, SessionIdPattern, SlugPattern, TimestampPattern } from './constants.mts';

/**
 * Checks whether a value is a well-formed observation id.
 */
export const isSlug = (value: unknown): boolean =>
  typeof value === 'string' && value.length >= 3 && value.length <= 60 && SlugPattern.test(value);

/**
 * Checks whether a value is a well-formed focus-area id.
 */
export const isFocusId = (value: unknown): boolean =>
  typeof value === 'string' && value.length >= 3 && value.length <= 40 && SlugPattern.test(value);

export const isSessionId = (value: unknown): boolean =>
  typeof value === 'string' && SessionIdPattern.test(value);

/**
 * Checks whether a value is an ISO 8601 timestamp with an offset that names a real instant.
 */
export const isTimestamp = (value: unknown): boolean =>
  typeof value === 'string' && TimestampPattern.test(value) && !Number.isNaN(Date.parse(value));

/**
 * Checks whether a value is an ISO calendar date that names a real day.
 */
export const isDate = (value: unknown): boolean =>
  typeof value === 'string' &&
  DatePattern.test(value) &&
  !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
