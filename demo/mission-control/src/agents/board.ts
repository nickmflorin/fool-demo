import type { LiveSource } from './live.ts';

import { BoardError, prepareBoard } from '../../../scenario/prepare-board.mts';

const asSentence = (text: string): string => (/[.!?]$/.test(text) ? text : `${text}.`);

/**
 * Builds what puts a board back to its start before the agents open on it. Its errors say in one
 * line what failed, what to do about it, and whether the board was touched.
 *
 * @param {readonly string[]} target The arguments that choose the repository, as `scenario` takes
 *   them.
 */
export const boardPreparer =
  (checkoutRoot: string, target: readonly string[]): NonNullable<LiveSource['prepareBoard']> =>
  async (onLine, signal) => {
    try {
      await prepareBoard({
        checkoutRoot,
        onLine: line => {
          switch (line.kind) {
            case 'done':
            case 'failed':
            case 'plan':
            case 'status':
            case 'step':
              onLine(line);

            case 'issues':
          }
        },
        signal,
        target,
      });
    } catch (error) {
      if (error instanceof BoardError) {
        throw new Error(
          `${asSentence(error.message)} ${asSentence(error.fix)}` +
            (error.isBoardChanged ? '' : ' Nothing on the board was changed.'),
          { cause: error },
        );
      }
      throw error;
    }
  };
