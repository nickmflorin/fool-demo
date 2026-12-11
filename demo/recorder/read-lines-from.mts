import { closeSync, fstatSync, openSync, readSync } from 'node:fs';

import { hasCode } from '@tooling/lib/errors';

/**
 * Defines the complete lines a file holds past an offset, and the offset after the last of them.
 */
export interface LinesRead {
  readonly lines: readonly string[];
  readonly offset: number;
}

const NewLine = '\n';

/**
 * Reads the complete lines a file gained since a byte offset.
 *
 * A line still being written, one with no newline after it, is left for the next read, and a file
 * shorter than the offset is read again from its start.
 *
 * @returns {LinesRead} The lines and the offset to read from next, or no lines and the same offset
 *   where no file exists at the path.
 */
export const readLinesFrom = (path: string, offset: number): LinesRead => {
  try {
    const descriptor = openSync(path, 'r');
    try {
      const { size } = fstatSync(descriptor);
      const start = size < offset ? 0 : offset;
      const buffer = Buffer.alloc(size - start);
      readSync(descriptor, buffer, 0, buffer.length, start);
      const end = buffer.lastIndexOf(NewLine);
      return end === -1
        ? { lines: [], offset: start }
        : {
            lines: buffer.subarray(0, end).toString('utf8').split(NewLine).filter(Boolean),
            offset: start + end + 1,
          };
    } finally {
      closeSync(descriptor);
    }
  } catch (error) {
    if (hasCode(error, 'ENOENT') || hasCode(error, 'ENOTDIR')) {
      return { lines: [], offset };
    }
    throw error;
  }
};
