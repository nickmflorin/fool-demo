import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { messageOf } from '@larder/node-lib/errors';
import { stdout } from '@larder/node-lib/output/stdout';
import { workTreeRootOrNull } from '@tooling/github/checkouts';

import type { SentinelOptions } from '../sessions/index.mts';

/**
 * Describes one line of the doc-debt ledger: a top-level declaration a context outside the prose
 * audience touched, whose block may now be stale or which has none yet.
 */
export interface DocDebtEntry {
  /**
   * The `agent_id` of the context that made the write, or `main` for the main thread.
   */
  readonly agentId: string;
  /**
   * The top level of the checkout the write landed in, or empty where it could not be resolved.
   *
   * A missing or empty root matches every checkout, so a line recorded without one still holds.
   */
  readonly checkoutRoot?: string;
  /**
   * The declared name, or `default` for an anonymous default export.
   */
  readonly declaration: string;
  /**
   * Whether the declaration carries a JSDoc block, which the write may have left stale; false where
   * it is exported and the write introduced it without one.
   */
  readonly hasBlock: boolean;
  /**
   * The declaration's form: `function`, `class`, `interface`, `type`, `enum`, `const`, `let`, `var`
   * or `default`.
   */
  readonly kind: string;
  /**
   * The file's path, relative to the checkout {@link DocDebtEntry.checkoutRoot} names.
   */
  readonly repoPath: string;
}

type DocDebtOptions = Pick<SentinelOptions, 'sessionId' | 'stateDir'>;

type ClearDocDebtOptions = DocDebtOptions & { readonly repoPath?: string };

type DocDebtKey = Pick<DocDebtEntry, 'agentId' | 'declaration' | 'repoPath'>;

/**
 * Defines the key that identifies one declaration in the ledger: the agent id, the file's path and
 * the declared name, joined by tabs.
 */
export type DocDebtKeyText = `${string}\t${string}\t${string}`;

/**
 * Defines what a `-cleared` line names: an agent, or `all` for every agent, and a file, or `''` for
 * every file, but no declaration.
 */
type Tombstone = Pick<DocDebtKey, 'agentId' | 'repoPath'>;

interface RecordedDocDebtEntry extends DocDebtEntry {
  readonly line: number;
}

/**
 * Defines the key that identifies one recording of a declaration in the ledger: the number of the
 * ledger line that recorded it, then the declaration's {@link DocDebtKeyText}, joined by a tab.
 *
 * A declaration cleared and then recorded again takes a new key.
 */
export type DocDebtRecordingKey = `${number}\t${DocDebtKeyText}`;

interface LedgerReplay {
  /**
   * The outstanding entries by key, in ledger order, each with the number of the line that recorded
   * it: its first recording since the last tombstone that voided its key.
   */
  readonly entries: Map<DocDebtKeyText, RecordedDocDebtEntry>;
  /**
   * The reported marks by key, which a tombstone voids by agent and file.
   */
  readonly reported: Map<DocDebtKeyText, DocDebtKey>;
}

/**
 * Defines the suffix the ledger's file name carries after the session id, which the command that
 * lists the state directory selects ledgers by.
 */
export const DocDebtLedgerSuffix = '-doc-debt';

const ledgerPathOf = ({ sessionId, stateDir }: DocDebtOptions): string =>
  join(stateDir, `${sessionId}${DocDebtLedgerSuffix}`);

export const docDebtKeyOf = (key: DocDebtKey): DocDebtKeyText =>
  `${key.agentId}\t${key.repoPath}\t${key.declaration}`;

const lineOf = (fields: readonly string[]): string =>
  fields.map(field => field.replaceAll(/[\t\n]/g, ' ')).join('\t');

const entryLineOf = (entry: DocDebtEntry): string =>
  lineOf([
    entry.agentId,
    entry.repoPath,
    entry.declaration,
    entry.kind,
    String(entry.hasBlock),
    ...(entry.checkoutRoot === undefined ? [] : [entry.checkoutRoot]),
  ]);

/**
 * Builds the {@link DocDebtEntry.checkoutRoot} field for a write in a directory, or no field where
 * the directory sits in no checkout git can resolve, so the ledger line keeps its five-field form
 * and matches every checkout.
 */
export const checkoutRootFieldOf = (directory: string): Pick<DocDebtEntry, 'checkoutRoot'> => {
  const root = workTreeRootOrNull(directory);
  return root === null ? {} : { checkoutRoot: root };
};

const noteFailure = (what: string, error: unknown): void => {
  stdout.warn(`The write-scope-reminder hook could not ${what} doc debt: ${messageOf(error)}`);
};

const appendLines = (what: string, lines: readonly string[], options: DocDebtOptions): void => {
  if (lines.length === 0) {
    return;
  }
  try {
    mkdirSync(options.stateDir, { recursive: true });
    appendFileSync(ledgerPathOf(options), `${lines.join('\n')}\n`);
  } catch (error) {
    noteFailure(what, error);
  }
};

const LedgerFieldCount = 5;

const RootedLedgerFieldCount = 6;

const ClearedMarker = '-cleared';

const ReportedMarker = '-reported';

/**
 * Defines the agent name a clear line carries to void every agent's entries, which the ledger's
 * replay and the `--clear` command both read.
 */
export const DocDebtAllAgents = 'all';

const voidMatching = <Key extends DocDebtKey>(
  keys: Map<DocDebtKeyText, Key>,
  tombstone: Tombstone,
): void => {
  for (const [text, key] of keys) {
    if (
      (tombstone.agentId === DocDebtAllAgents || key.agentId === tombstone.agentId) &&
      (tombstone.repoPath === '' || key.repoPath === tombstone.repoPath)
    ) {
      keys.delete(text);
    }
  }
};

const replayLine = (replay: LedgerReplay, line: string, index: number): void => {
  const fields = line.split('\t');
  if (fields.length !== LedgerFieldCount && fields.length !== RootedLedgerFieldCount) {
    return;
  }
  const [first, second, third, fourth, fifth] = fields;
  if (first === ClearedMarker) {
    voidMatching(replay.entries, { agentId: second, repoPath: third });
    voidMatching(replay.reported, { agentId: second, repoPath: third });
    return;
  }
  if (first === ReportedMarker) {
    const key = { agentId: second, declaration: fourth, repoPath: third };
    replay.reported.set(docDebtKeyOf(key), key);
    return;
  }
  const unrooted = {
    agentId: first,
    declaration: third,
    hasBlock: fifth === 'true',
    kind: fourth,
    line: index,
    repoPath: second,
  };
  const checkoutRoot = fields.at(LedgerFieldCount);
  const entry: RecordedDocDebtEntry =
    checkoutRoot === undefined ? unrooted : { ...unrooted, checkoutRoot };
  if (!replay.entries.has(docDebtKeyOf(entry))) {
    replay.entries.set(docDebtKeyOf(entry), entry);
  }
};

const ledgerContentOf = (options: DocDebtOptions): string => {
  const path = ledgerPathOf(options);
  if (!existsSync(path)) {
    return '';
  }
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    noteFailure('read', error);
    return '';
  }
};

const replayOf = (options: DocDebtOptions): LedgerReplay => {
  const replay: LedgerReplay = { entries: new Map(), reported: new Map() };
  for (const [index, line] of ledgerContentOf(options).split('\n').entries()) {
    replayLine(replay, line, index);
  }
  return replay;
};

const entryOf = ({ line, ...entry }: RecordedDocDebtEntry): DocDebtEntry => entry;

/**
 * Reads the session's ledger, empty where the ledger is missing or cannot be read.
 */
export const docDebtOf = (options: DocDebtOptions): DocDebtEntry[] =>
  [...replayOf(options).entries.values()].map(entryOf);

/**
 * Reads the session's outstanding entries keyed by recording, empty where the ledger is missing or
 * cannot be read.
 */
export const docDebtRecordingsOf = (
  options: DocDebtOptions,
): ReadonlyMap<DocDebtRecordingKey, DocDebtEntry> =>
  new Map(
    [...replayOf(options).entries].map(([text, recorded]): [DocDebtRecordingKey, DocDebtEntry] => [
      `${recorded.line}\t${text}`,
      entryOf(recorded),
    ]),
  );

/**
 * Defines the suffix the file name of a session's record of announced ledger keys carries after the
 * session id.
 */
export const DocDebtNotifiedSuffix = '-doc-debt-notified';

export const recordDocDebt = (entries: readonly DocDebtEntry[], options: DocDebtOptions): void => {
  appendLines('record', entries.map(entryLineOf), options);
};

/**
 * Appends a tombstone that removes one agent's entries from the session's ledger, of one file where
 * the options name it, and voids the reported marks of the same entries, so a declaration recorded
 * again afterwards is reported again.
 *
 * @param {string} agentId The agent whose entries are removed, or `all` for every agent's.
 * @param {ClearDocDebtOptions} options
 *   The session and state directory the ledger sits under, and the one file whose entries are
 *   removed, where only that file's are.
 */
export const clearDocDebt = (agentId: string, options: ClearDocDebtOptions): void => {
  appendLines('clear', [lineOf([ClearedMarker, agentId, options.repoPath ?? '', '', ''])], options);
};

/**
 * Reads one agent's ledger entries that have not yet been handed back to the dispatching session.
 */
export const unreportedDocDebtOf = (agentId: string, options: DocDebtOptions): DocDebtEntry[] => {
  const { entries, reported } = replayOf(options);
  return [...entries]
    .filter(([text, entry]) => entry.agentId === agentId && !reported.has(text))
    .map(([, entry]) => entryOf(entry));
};

/**
 * Records one agent's entries as handed back, so each is reported once however many times the agent
 * stops.
 */
export const markDocDebtReported = (
  agentId: string,
  entries: readonly DocDebtEntry[],
  options: DocDebtOptions,
): void => {
  appendLines(
    'mark',
    entries
      .filter(entry => entry.agentId === agentId)
      .map(entry => lineOf([ReportedMarker, entry.agentId, entry.repoPath, entry.declaration, ''])),
    options,
  );
};
