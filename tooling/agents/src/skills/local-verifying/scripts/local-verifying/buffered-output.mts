import type { stdout } from '@larder/node-lib/output/stdout';

/**
 * Defines the lines a check's run reports through, as the writer the CLI prints with offers them.
 */
export type CheckOutput = Pick<typeof stdout, 'error' | 'heading' | 'success' | 'warn' | 'write'>;

/**
 * Defines an output that holds every line written to it until it is flushed.
 */
export interface BufferedOutput extends CheckOutput {
  /**
   * The call that writes every held line to the target in the order it was written, holding none
   * after.
   */
  readonly flush: (target: CheckOutput) => void;
}

/**
 * Creates an output that holds its lines and writes them whole on a flush, so the reports of checks
 * running at once each print as one block rather than interleaved line by line.
 *
 * Each line is replayed through the target's own method, so it keeps its role and the stream that
 * role writes to.
 *
 * @returns {BufferedOutput} An output holding no lines yet.
 */
export const createBufferedOutput = (): BufferedOutput => {
  const held: ((target: CheckOutput) => void)[] = [];
  return {
    error: (...args) => {
      held.push(target => target.error(...args));
    },
    flush: target => {
      for (const line of held.splice(0)) {
        line(target);
      }
    },
    heading: (...args) => {
      held.push(target => target.heading(...args));
    },
    success: (...args) => {
      held.push(target => target.success(...args));
    },
    warn: (...args) => {
      held.push(target => target.warn(...args));
    },
    write: (...args) => {
      held.push(target => target.write(...args));
    },
  };
};
