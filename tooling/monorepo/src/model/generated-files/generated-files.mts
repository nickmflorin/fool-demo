import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import type {
  GeneratedFile,
  GeneratedFilesCheckOptions,
  GeneratedFilesCheckOutcome,
} from './types.mts';
import type { IRepository } from '../repository/types.mts';

/**
 * Writes a generator's files into the checkout, and checks the committed copies against them.
 */
export class GeneratedFiles {
  readonly #files: readonly GeneratedFile[];

  private constructor(files: readonly GeneratedFile[]) {
    this.#files = files;
  }

  private static committedText(absolute: string): string {
    return existsSync(absolute) ? readFileSync(absolute, 'utf8') : '';
  }

  public static of(files: readonly GeneratedFile[]): GeneratedFiles {
    return new GeneratedFiles(files);
  }

  /**
   * Checks each committed file against its generated content, counting a file absent from the
   * checkout as stale.
   */
  public check(
    repository: IRepository,
    { ignoresSurroundingWhitespace = false, runCommand, source }: GeneratedFilesCheckOptions,
  ): GeneratedFilesCheckOutcome {
    const stale = this.#files.filter(file => {
      const committed = GeneratedFiles.committedText(repository.resolve(file.path));
      return ignoresSurroundingWhitespace
        ? committed.trim() !== file.content.trim()
        : committed !== file.content;
    });
    return stale.length === 0
      ? {
          code: 0,
          message: this.#files.map(file => `✅ ${file.path} matches ${source}`).join('\n'),
        }
      : {
          code: 1,
          message: stale
            .map(file => `${file.path} is stale. Run \`${runCommand}\` and commit the result.`)
            .join('\n'),
        };
  }

  /**
   * Writes each file into the checkout and lists the path of each, from the checkout root.
   */
  public write(repository: IRepository): string[] {
    return this.#files.map(file => {
      const absolute = repository.resolve(file.path);
      mkdirSync(dirname(absolute), { recursive: true });
      writeFileSync(absolute, file.content);
      return file.path;
    });
  }
}
