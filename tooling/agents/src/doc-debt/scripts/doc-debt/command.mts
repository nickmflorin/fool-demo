import { stdout } from '@larder/node-lib/output/stdout';

import type { DocDebtEntry } from '../../ledger.mts';

import { sentinelOptionsOf } from '../../../sessions/index.mts';
import { clearDocDebt, docDebtOf } from '../../ledger.mts';

const DocDebtFlag = Object.freeze({
  Agent: '--agent',
  Clear: '--clear',
  File: '--file',
  Session: '--session',
} as const);

/**
 * Defines one run of the command, as the command line spells it.
 */
export interface DocDebtCommandOptions {
  /**
   * The agent whose entries alone are listed, or undefined for every agent's.
   */
  readonly agent?: string;
  /**
   * The agent whose entries are removed instead of listed, or `all` for every agent's.
   */
  readonly clear?: string;
  /**
   * The one file whose entries `clear` removes, or undefined for every file of that agent; taken
   * only beside `clear`.
   */
  readonly file?: string;
  /**
   * The session whose ledger is read.
   *
   * Every session on the machine keeps its ledger in one state directory, and the newest ledger
   * there can belong to another live session, so a run that guessed the session could clear that
   * session's debt and let its commit check pass with the prose unwritten.
   */
  readonly session: string;
}

/**
 * Reads the command line's flags, each of which takes a value.
 *
 * @param {readonly string[]} args The arguments after the script's path.
 *
 * @throws {RangeError}
 *   If an argument is not a known flag, a flag has no value, `--file` is given without `--clear`,
 *   or `--session` is missing.
 *
 * @returns {DocDebtCommandOptions} The options the flags set.
 */
export const docDebtOptionsOf = (args: readonly string[]): DocDebtCommandOptions => {
  const values = new Map<string, string>();
  for (const [index, flag] of args.entries()) {
    if (index % 2 === 1) {
      continue;
    }
    const known = Object.values(DocDebtFlag).find(candidate => candidate === flag);
    if (known === undefined) {
      throw new RangeError(`${flag} is not a flag this command takes.`);
    }
    const value = args.at(index + 1);
    if (value === undefined || value.startsWith('-')) {
      throw new RangeError(`${known} takes a value.`);
    }
    values.set(known, value);
  }
  if (values.has(DocDebtFlag.File) && !values.has(DocDebtFlag.Clear)) {
    throw new RangeError('--file is taken only with --clear.');
  }
  const session = values.get(DocDebtFlag.Session);
  if (session === undefined || session === '') {
    throw new RangeError(
      '--session is required: copy the full command from the DOC DEBT context, or from the Doc ' +
        'debt heading of a subagent hand-back.',
    );
  }
  return {
    agent: values.get(DocDebtFlag.Agent),
    clear: values.get(DocDebtFlag.Clear),
    file: values.get(DocDebtFlag.File),
    session,
  };
};

const entryLineOf = (entry: DocDebtEntry): string => {
  const block = entry.hasBlock ? 'block stale' : 'no block';
  return `  ${entry.declaration} (${entry.kind}, ${block}) agent ${entry.agentId}`;
};

const linesOf = (entries: readonly DocDebtEntry[]): string[] =>
  [...Map.groupBy(entries, entry => entry.repoPath)]
    .toSorted(([first], [second]) => first.localeCompare(second))
    .flatMap(([repoPath, group]) => [repoPath, ...group.map(entryLineOf)]);

/**
 * Lists the ledger grouped by file, one indented line per declaration, and returns nothing where no
 * ledger exists; where `clear` is set, it removes entries instead, of one file where `file` is set,
 * and confirms the clear without a count.
 *
 * Other agents of the session append to the ledger while the command runs, so a count taken before
 * the clear lands can differ from what the clear removed.
 */
export const docDebtLines = ({ agent, clear, file, session }: DocDebtCommandOptions): string[] => {
  const { sessionId } = sentinelOptionsOf({ session_id: session });
  const { stateDir } = sentinelOptionsOf({});
  const ledger = { sessionId, stateDir };
  if (clear !== undefined) {
    clearDocDebt(clear, { ...ledger, repoPath: file });
    return ['Cleared the matching entries.'];
  }
  return linesOf(docDebtOf(ledger).filter(entry => agent === undefined || entry.agentId === agent));
};

/**
 * Runs the command and reports a usage error on stderr as exit code 1.
 */
export const docDebtExitCode = (args: readonly string[]): number => {
  try {
    for (const line of docDebtLines(docDebtOptionsOf(args))) {
      stdout.log(line);
    }
    return 0;
  } catch (error) {
    if (error instanceof RangeError) {
      stdout.error(error.message);
      return 1;
    }
    throw error;
  }
};
