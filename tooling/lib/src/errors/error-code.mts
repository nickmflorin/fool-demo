/**
 * Checks whether a thrown value is an error carrying the given system error code, such as
 * `ENOENT`.
 */
export const hasCode = (error: unknown, code: string): boolean =>
  error instanceof Error && 'code' in error && error.code === code;
