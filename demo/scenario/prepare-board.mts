import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

import type { Line } from './types.mts';

export interface PreparedBoard {
  readonly closedIssues: readonly number[];
  readonly closedPullRequests: readonly number[];
  readonly deletedBranches: readonly string[];
  readonly filedIssues: readonly { readonly key: string; readonly number: number }[];
  readonly summary: string;
}

export interface PrepareBoardOptions {
  readonly checkoutRoot: string;
  /**
   * Receives each line the command prints, the plan before the first change.
   */
  readonly onLine: (line: Line) => void;
  /**
   * Stops the work once the step in progress has ended.
   */
  readonly signal?: AbortSignal;
  /**
   * The arguments that choose the repository, such as `['--profile', 'live']`.
   */
  readonly target: readonly string[];
}

interface BoardErrorFields {
  readonly fix: string;
  readonly isBoardChanged: boolean;
}

/**
 * Reports a board that was not prepared: why, how to fix it, and whether anything had changed.
 */
export class BoardError extends Error {
  public readonly fix: string;
  public readonly isBoardChanged: boolean;

  public constructor(message: string, { fix, isBoardChanged }: BoardErrorFields) {
    super(message);
    this.name = 'BoardError';
    this.fix = fix;
    this.isBoardChanged = isBoardChanged;
  }
}

const targetOf = (id: string, prefix: string): null | string =>
  id.startsWith(`${prefix}:`) ? id.slice(prefix.length + 1) : null;

const boardErrorOf = (lines: readonly Line[], message: string, fix?: string): BoardError => {
  const isBoardChanged = lines.some(line => line.kind === 'step');
  return new BoardError(message, {
    fix:
      fix ??
      (isBoardChanged
        ? 'Run it again: it finishes what is left.'
        : 'Check the network and `gh auth status`, then run it again.'),
    isBoardChanged,
  });
};

/**
 * Reads what was done from the lines of a finished command, or throws why it did not finish.
 */
export const preparedBoardOf = (lines: readonly Line[]): PreparedBoard => {
  const last = lines.at(-1);
  if (last?.kind !== 'done') {
    throw last?.kind === 'failed'
      ? boardErrorOf(lines, last.error, last.fix)
      : boardErrorOf(lines, 'The command ended without a result.');
  }
  const done = lines.flatMap(line => (line.kind === 'step' && line.state === 'done' ? [line] : []));

  const targetsOf = (prefix: string): string[] =>
    done.map(({ id }) => targetOf(id, prefix)).filter(target => target !== null);
  return {
    closedIssues: targetsOf('close-issue').map(Number),
    closedPullRequests: targetsOf('close-pull-request').map(Number),
    deletedBranches: targetsOf('delete-branch'),
    filedIssues: done.flatMap(({ detail, id }) => {
      const key = targetOf(id, 'issue');
      return key === null ? [] : [{ key, number: Number(detail?.replace('#', '')) }];
    }),
    summary: last.summary,
  };
};

const isLine = (value: unknown): value is Line =>
  typeof value === 'object' && value !== null && 'kind' in value;

const lineOf = (text: string): Line | null => {
  try {
    const value: unknown = JSON.parse(text);
    return isLine(value) ? value : null;
  } catch {
    return null;
  }
};

/**
 * Resets the demo's GitHub content and seeds it again with nobody reading the plan first, in a
 * process of its own so the caller's screen keeps drawing.
 *
 * @throws {BoardError} Where a check before the first change fails, a step fails, or the signal
 *   stops it.
 */
export const prepareBoard = async ({
  checkoutRoot,
  onLine,
  signal,
  target,
}: PrepareBoardOptions): Promise<PreparedBoard> => {
  const directory = mkdtempSync(join(tmpdir(), 'larder-board-'));
  const stopFile = join(directory, 'stop');

  const stop = (): void => {
    writeFileSync(stopFile, '');
  };

  if (signal?.aborted === true) {
    stop();
  }
  signal?.addEventListener('abort', stop, { once: true });
  const lines: Line[] = [];
  try {
    const child = spawn(
      'yarn',
      [
        ...['workspace', '@larder/demo', 'scenario', 'restart', '--yes', '--json'],
        ...['--stop-file', stopFile, ...target],
      ],
      { cwd: checkoutRoot, stdio: ['ignore', 'pipe', 'ignore'] },
    );
    child.once('error', () => {
      child.stdout.destroy();
    });
    for await (const text of createInterface({ input: child.stdout })) {
      const line = lineOf(text);
      if (line !== null) {
        lines.push(line);
        onLine(line);
      }
    }
    return preparedBoardOf(lines);
  } finally {
    signal?.removeEventListener('abort', stop);
    rmSync(directory, { force: true, recursive: true });
  }
};
