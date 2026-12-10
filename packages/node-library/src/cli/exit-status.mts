import type { ArgumentsError } from './errors.mts';

import { ArgumentsErrorKind } from './errors.mts';

/**
 * Defines the two sinks an {@link ArgumentsError} is written to, one for each output stream.
 */
export interface ArgumentsWriter {
  readonly error: (text: string) => void;
  readonly out: (text: string) => void;
}

/**
 * Writes an {@link ArgumentsError} to the matching sink of the writer and returns the exit status
 * for it: 0 for a help request, written to the output sink, and 2 for invalid input, written to the
 * error sink.
 */
export const exitStatusOf = (error: ArgumentsError, write: ArgumentsWriter): 0 | 2 => {
  switch (error.kind) {
    case ArgumentsErrorKind.Help:
      write.out(error.message);
      return 0;
    case ArgumentsErrorKind.Invalid:
      write.error(error.message);
      return 2;
  }
};
