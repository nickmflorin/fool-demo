import { appendFileSync, closeSync, mkdirSync, openSync, readFileSync, writeSync } from 'node:fs';
import { dirname, join } from 'node:path';

const FailureRecordPath = ['.store', '.data.local', 'hooks', 'failures.jsonl'] as const;

const FailureTextCeiling = 300;

const AnsweredValueOffset = Buffer.byteLength('{"answeredByLastCommit":');

/**
 * Defines a failed hook run as the failure record takes it.
 */
export interface RecordHookFailureOptions {
  /**
   * The hook's identifier, followed by the arguments the hook was run with.
   */
  readonly argv: readonly string[];
  readonly failure: unknown;
  readonly now: () => Date;
  readonly root: string;
}

interface MarkLineAnsweredOptions {
  readonly path: string;
}

/**
 * Marks a line of the failure record as answered by the last commit.
 *
 * Hook processes can append to the record concurrently, and rewriting the whole file could lose a
 * line appended in the meantime, so only the value's own bytes are overwritten. JSON permits
 * whitespace after a value, so `true` with a trailing space fills the bytes of `false` and the line
 * stays valid.
 */
const markLineAnswered = (line: string, { path }: MarkLineAnsweredOptions): void => {
  try {
    const start = readFileSync(path).lastIndexOf(`${line}\n`);
    if (start === -1) {
      return;
    }
    const descriptor = openSync(path, 'r+');
    try {
      writeSync(descriptor, 'true ', start + AnsweredValueOffset);
    } finally {
      closeSync(descriptor);
    }
  } catch (error) {
    process.stderr.write(
      `The hook failure record could not be marked answered: ${String(error)}\n`,
    );
  }
};

/**
 * Appends a failed hook run to the failure record in the checkout's local store. A record that
 * cannot be written is reported on stderr rather than thrown.
 *
 * The harness can cancel a hook partway through, so a run can be recorded before its outcome is
 * known and marked answered afterwards.
 *
 * @returns {() => void}
 *   Marks the appended line as answered by the last commit, and does nothing where the line could
 *   not be written.
 */
export const recordHookFailure = ({
  argv,
  failure,
  now,
  root,
}: RecordHookFailureOptions): (() => void) => {
  try {
    const path = join(root, ...FailureRecordPath);
    const line = JSON.stringify({
      answeredByLastCommit: false,
      args: argv.slice(1),
      error: String(failure).slice(0, FailureTextCeiling),
      hook: argv.at(0),
      time: now().toISOString(),
    });
    mkdirSync(dirname(path), { recursive: true });
    appendFileSync(path, `${line}\n`);
    return () => {
      markLineAnswered(line, { path });
    };
  } catch (error) {
    process.stderr.write(`The hook failure record could not be written: ${String(error)}\n`);
  }
  return () => undefined;
};
