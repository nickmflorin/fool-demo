import { randomUUID } from 'node:crypto';
import { renameSync, rmSync, writeFileSync } from 'node:fs';

import { hasCode } from '../errors/index.mts';

/**
 * Defines the file {@link writeAtomically} writes and the text it writes there.
 */
export interface WriteAtomicallyOptions {
  readonly path: string;
  readonly text: string;
}

/**
 * Writes a file so that a reader sees either its old text or its new text, never a partial one.
 *
 * The temporary file sits beside the target because a rename is atomic only within one filesystem.
 */
export const writeAtomically = ({ path, text }: WriteAtomicallyOptions): void => {
  const temporaryPath = `${path}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporaryPath, text);
    renameSync(temporaryPath, path);
  } finally {
    rmSync(temporaryPath, { force: true });
  }
};

/**
 * Creates a file only where none exists at its path.
 *
 * @returns {boolean} Whether the file was created, which is `false` where one already existed.
 */
export const tryCreateFile = (path: string, text: string): boolean => {
  try {
    writeFileSync(path, text, { flag: 'wx' });
    return true;
  } catch (error) {
    if (hasCode(error, 'EEXIST')) {
      return false;
    }
    throw error;
  }
};
