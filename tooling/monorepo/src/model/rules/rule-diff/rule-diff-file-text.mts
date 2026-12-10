import { existsSync, readFileSync } from 'node:fs';

/**
 * Reads a file's text, or `null` where the file no longer exists.
 */
export const readTextIfPresent = (path: string): null | string =>
  existsSync(path) ? readFileSync(path, 'utf8') : null;
