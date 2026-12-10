/**
 * Reads the message a caught value carries, for a report line: an `Error`'s own message, or the
 * value itself rendered as a string when something other than an `Error` was thrown.
 */
export const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * Reads the `code` a Node system error carries, or undefined for anything else thrown.
 */
export const errorCodeOf = (error: unknown): unknown =>
  error instanceof Error && 'code' in error ? error.code : undefined;

/**
 * Defines the outcome of a function whose contract admits an expected failure: its data, or the
 * error it expected, which a consumer narrows on before reading either.
 */
export type Result<T, E extends Error> =
  | { readonly data: T; readonly error?: never }
  | { readonly data?: never; readonly error: E };
