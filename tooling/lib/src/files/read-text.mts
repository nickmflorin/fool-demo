import { readFileSync } from 'node:fs';

import { hasCode } from '../errors/index.mts';

/**
 * Reads a file as UTF-8 text.
 *
 * @returns {null | string} The file's text, or `null` where no file exists at the path.
 */
export const readText = (path: string): null | string => {
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    if (hasCode(error, 'ENOENT')) {
      return null;
    }
    throw error;
  }
};
