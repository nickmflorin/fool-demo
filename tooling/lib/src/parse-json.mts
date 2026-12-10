import type { Result } from './errors/index.mts';

/**
 * Parses JSON text, returning a malformed text's syntax error as a failure rather than throwing it.
 */
export const parseJson = (text: string): Result<unknown, SyntaxError> => {
  try {
    return { data: JSON.parse(text) };
  } catch (error) {
    if (error instanceof SyntaxError) {
      return { error };
    }
    throw error;
  }
};
