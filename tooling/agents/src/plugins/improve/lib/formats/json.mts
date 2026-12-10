import type { JsonParse } from './types.mts';

/**
 * Parses JSON text, returning a failed result that carries the parser's message rather than
 * throwing.
 */
export const parseJson = (text: string): JsonParse => {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (error) {
    return { message: String(Reflect.get(Object(error), 'message')), ok: false };
  }
};
