/**
 * Writes one line about the fence to the error stream, with the reason an error carried.
 *
 * The fence is reconciled inside an install, where `@tooling/lib` does not resolve, so a line goes
 * to the stream directly instead of through the output module the rest of the tooling prints with.
 *
 * @param {string} message What the fence found and what it did about it.
 * @param {unknown} [error] The error the fence caught, whose message is appended.
 */
export const reportFence = (message: string, error?: unknown): void => {
  const reason = error instanceof Error ? ` (${error.message})` : '';
  process.stderr.write(`${message}${reason}\n`);
};
