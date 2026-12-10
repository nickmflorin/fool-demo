import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

import { stdout } from '@larder/node-lib/output/stdout';

import type { Stats } from 'node:fs';

/**
 * Defines where a request body named by path is read from.
 */
export interface BodySource {
  readonly directory: string;
  /**
   * The text a heredoc or here-string feeds the run, which a body path of `-` reads, or null where
   * the run is fed none.
   */
  readonly stdin: null | string;
}

/**
 * Defines the part of a shell run the GitHub API readers take, which a {@link ShellRun} satisfies
 * and a caller can build without parsing a command.
 */
export interface GitHubApiRun extends BodySource {
  readonly words: readonly string[];
}

const StdinPath = '-';

const MaxBodyBytes = 1024 * 1024;

const BodyReadFailure = 'A GitHub API request body file could not be read';

const statsOrNull = (path: string): null | Stats => {
  try {
    return statSync(path, { throwIfNoEntry: false }) ?? null;
  } catch (error) {
    stdout.warn(`${BodyReadFailure}: ${String(error)}`);
    return null;
  }
};

const fileTextOrNull = (path: string): null | string => {
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    stdout.warn(`${BodyReadFailure}: ${String(error)}`);
    return null;
  }
};

const readableFileTextOf = (path: string): null | string => {
  const stats = statsOrNull(path);
  return stats?.isFile() === true && stats.size < MaxBodyBytes ? fileTextOrNull(path) : null;
};

/**
 * Reads the body a request names by path, resolved against the run's directory, or returns null
 * where the file cannot be read or is 1 MB or larger, so the body counts as unknown.
 */
export const bodyTextFrom = (path: string, source: BodySource): null | string =>
  path === StdinPath ? source.stdin : readableFileTextOf(resolve(source.directory, path));
