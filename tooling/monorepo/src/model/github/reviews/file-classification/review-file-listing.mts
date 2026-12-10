import type { Result } from '@tooling/lib/errors';
import { FileNotFoundError, hasCode, UnreadableFileError } from '@tooling/lib/errors';

import { Lazy } from '../../../base/index.mts';

/**
 * Reads the paths a listing file names, one to a line, skipping blank lines.
 */
export class ReviewFileListing {
  readonly #paths: Lazy<string[]>;

  private constructor(text: string) {
    this.#paths = new Lazy(() =>
      text.split('\n').flatMap(line => {
        const trimmed = line.trim();
        return trimmed === '' ? [] : [trimmed];
      }),
    );
  }

  public get paths(): string[] {
    return this.#paths.value;
  }

  public static of(text: string): ReviewFileListing {
    return new ReviewFileListing(text);
  }

  /**
   * Reads the listing file at a path.
   *
   * @param {string} path Where the file listing one changed path per line sits.
   * @param {(path: string) => string} readListing
   *   The reader that draws the file's text from its path.
   *
   * @returns {Result<ReviewFileListing, FileNotFoundError | UnreadableFileError>}
   *   The listing, or the error of a file that does not exist or cannot be read.
   */
  public static read(
    path: string,
    readListing: (path: string) => string,
  ): Result<ReviewFileListing, FileNotFoundError | UnreadableFileError> {
    try {
      return { data: new ReviewFileListing(readListing(path)) };
    } catch (error: unknown) {
      return hasCode(error, 'ENOENT')
        ? { error: new FileNotFoundError({ cause: error, path }) }
        : { error: new UnreadableFileError({ cause: error, path }) };
    }
  }
}
