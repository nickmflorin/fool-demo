import { readFileSync } from 'node:fs';

import { fromGraphQL } from './graphql.mts';
import { evaluate } from './verdict.mts';

export interface CommandIo {
  readonly error: (line: string) => void;
  readonly log: (line: string) => void;
  /**
   * The stream read when no path is given.
   */
  readonly stdin: AsyncIterable<Buffer | string>;
}

const readInput = async (path: string | undefined, stdin: CommandIo['stdin']): Promise<string> => {
  if (path !== undefined) {
    return readFileSync(path, 'utf8');
  }
  const chunks: Buffer[] = [];
  for await (const chunk of stdin) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
};

/**
 * Runs the gate over the response at the path in `argv`, or on stdin, and resolves to the exit
 * code.
 *
 * A failure is written as a workflow annotation with its newlines escaped, because GitHub keeps
 * only the first line of an unescaped one and that would drop every instruction on the fix.
 */
export const main = async (argv: readonly string[], io: CommandIo): Promise<number> => {
  const payload: unknown = JSON.parse(await readInput(argv.at(0), io.stdin));
  const result = evaluate(fromGraphQL(payload));
  if (result.ok) {
    io.log(`✅ ${result.message}`);
    return 0;
  }
  io.error(`::error title=Linked issue required::${result.message.replace(/\n/g, '%0A')}`);
  io.error(`\n${result.message}\n`);
  return 1;
};
