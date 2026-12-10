import { readFileSync } from 'node:fs';

import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import type { Result } from '@tooling/lib/errors';
import { FileNotFoundError, hasCode, UnreadableFileError } from '@tooling/lib/errors';
import { ReviewBaseChange } from '@tooling/monorepo/model';

import type { BaseChangeEnvironment } from './types.mts';

import { parseBaseChangeArguments } from './arguments.mts';
import { MissingFileCode } from './constants.mts';

const fileTextOf = (path: string): Result<string, FileNotFoundError | UnreadableFileError> => {
  try {
    return { data: readFileSync(path, 'utf8') };
  } catch (error: unknown) {
    return hasCode(error, MissingFileCode)
      ? { error: new FileNotFoundError({ cause: error, path }) }
      : { error: new UnreadableFileError({ cause: error, path }) };
  }
};

/**
 * Runs the base-change command, printing what a running review does about its moved head or base,
 * and returns the exit status.
 */
export const main = (argv: readonly string[], { git }: BaseChangeEnvironment): 0 | 1 | 2 => {
  const parsed = parseBaseChangeArguments(argv);
  if (parsed.error !== undefined) {
    return exitStatusOf(parsed.error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  const { filesPath, json, ...query } = parsed.data;
  const listing = fileTextOf(filesPath);
  if (listing.error !== undefined) {
    stdout.error(listing.error.message);
    return 1;
  }
  const review = ReviewBaseChange.of({
    ...query,
    files: listing.data.split('\n').flatMap(line => {
      const path = line.trim();
      return path === '' ? [] : [path];
    }),
    git,
  });
  const rendered = json ? review.json : review.text;
  if (rendered.error !== undefined) {
    stdout.error(rendered.error.message);
    return 1;
  }
  stdout.write(rendered.data);
  return 0;
};
