import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { relative } from 'node:path';

import { resolveLocalBinary } from '@tooling/lib/fs';

import type { ChildProcessWithoutNullStreams } from 'node:child_process';

/**
 * Defines the function that starts the Prettier binary inside a checkout.
 */
export type SpawnPrettierWrite = (
  binary: string,
  args: readonly string[],
  options: { readonly cwd: string },
) => ChildProcessWithoutNullStreams;

/**
 * Defines one checkout's share of a Prettier write, whose files all sit inside its root.
 */
export interface WriteInCheckoutOptions {
  /**
   * The checkout whose `node_modules` supplies the binary when the root's own carries none.
   */
  readonly fallbackRoot: string;
  readonly files: readonly string[];
  /**
   * Whether the machine's `.prettierignore.local` is passed beside the committed ignore file.
   *
   * @default true
   */
  readonly honorsLocalIgnore?: boolean;
  readonly root: string;
  readonly spawn?: SpawnPrettierWrite;
}

/**
 * Defines what a Prettier write did: the files it formatted and the ones among them it rewrote,
 * relative to the checkout it ran in, or why it did not run.
 */
export type PrettierWriteResult =
  | {
      /**
       * The files Prettier formatted, rewritten or already formatted; a file an ignore entry
       * covered, or one Prettier has no parser for, is not among them.
       */
      readonly processed: readonly string[];
      readonly rewrote: readonly string[];
      readonly status: 'written';
      readonly stderr?: never;
    }
  | {
      /**
       * The files Prettier formatted before or beside the one it failed on, because a failure on
       * one file stops nothing else in the run.
       */
      readonly processed: readonly string[];
      readonly rewrote: readonly string[];
      readonly status: 'failed';
      readonly stderr: string;
    }
  | {
      readonly processed?: never;
      readonly rewrote?: never;
      readonly status: 'no-binary';
      readonly stderr?: never;
    };

const FormattedFileLine = /^.+? \d+ms(?: \(unchanged\))?$/;

interface FormattedFiles {
  readonly processed: string[];
  readonly rewrote: string[];
}

/**
 * Reads the files a `--write` run formatted off its standard output, each line naming one file with
 * its timing and, where nothing changed, an `(unchanged)` suffix.
 */
const formattedFilesOf = (stdout: string): FormattedFiles => {
  const lines = stdout.split('\n').filter(line => FormattedFileLine.test(line));
  return {
    processed: lines.map(line => line.replace(/ \d+ms(?: \(unchanged\))?$/, '')),
    rewrote: lines
      .filter(line => !line.endsWith('(unchanged)'))
      .map(line => line.replace(/ \d+ms$/, '')),
  };
};

/**
 * Formats files with the root Prettier, from inside the checkout that holds them.
 *
 * Prettier resolves its configuration by walking up from each file but takes its ignore file from
 * wherever it was started, and `.prettierignore` lists `.claude/worktrees/` at every checkout root.
 * A run from the main checkout therefore skips every file inside a worktree without a word, even
 * one named by absolute path, so the run is made from the files' own checkout with that checkout's
 * ignore files.
 *
 * The local ignore file, `.prettierignore.local`, is passed beside the committed one on a
 * developer's machine, the scope that file governs, and left out at a commit, because what a commit
 * records is shared and one machine's ignores must not decide it.
 *
 * @returns {Promise<PrettierWriteResult>}
 *   The files formatted and rewritten, or why the write did not run.
 */
export const writeInCheckout = ({
  fallbackRoot,
  files,
  honorsLocalIgnore = true,
  root,
  spawn: spawnPrettier = spawn,
}: WriteInCheckoutOptions): Promise<PrettierWriteResult> => {
  const binary = [root, fallbackRoot]
    .map(checkout => resolveLocalBinary(checkout, 'prettier'))
    .find(candidate => existsSync(candidate));
  if (binary === undefined) {
    return Promise.resolve({ status: 'no-binary' });
  }
  return new Promise<PrettierWriteResult>(resolve => {
    const child = spawnPrettier(
      binary,
      [
        '--write',
        '--ignore-path',
        '.prettierignore',
        ...(honorsLocalIgnore ? ['--ignore-path', '.prettierignore.local'] : []),
        '--ignore-unknown',
        ...files.map(file => relative(root, file)),
      ],
      { cwd: root },
    );
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk;
    });
    child.on('error', error => {
      resolve({ processed: [], rewrote: [], status: 'failed', stderr: error.message });
    });
    child.on('close', code => {
      resolve(
        code === 0
          ? { ...formattedFilesOf(stdout), status: 'written' }
          : { ...formattedFilesOf(stdout), status: 'failed', stderr: stderr.trim() },
      );
    });
  });
};
