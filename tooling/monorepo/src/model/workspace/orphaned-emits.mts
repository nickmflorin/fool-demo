import { existsSync, readdirSync, readFileSync, rmdirSync, rmSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

import { filesUnder } from '@tooling/lib/fs';

import { Lazy } from '../base/index.mts';

import {
  EmitExtensions,
  EmitFormatDirectories,
  EmittedSuffixes,
  SourceMapSuffix,
} from './constants.mts';

/**
 * Owns the compiled modules, declarations and source maps in each module format's directory under a
 * package's `dist` that no source under its `src` emits now. A file the compile copies from `src`
 * as it stands, such as a hand-listed declaration, is not one of them.
 *
 * The command `tsc -b` never removes the output of a deleted or moved source, and a leftover
 * `types.js` or `types.d.ts` wins module resolution over a new `types/` folder.
 */
export class OrphanedEmits {
  private readonly directory: string;
  readonly #paths = new Lazy(() => {
    if (!existsSync(join(this.directory, 'src'))) {
      return [];
    }
    return EmitFormatDirectories.flatMap(format => {
      const formatDirectory = join(this.directory, 'dist', format);
      return filesUnder(formatDirectory).filter(file => {
        const formatPath = relative(formatDirectory, file);
        return this.isOrphaned(formatPath) && !this.isCopiedSource(formatPath, file);
      });
    });
  });

  private constructor(directory: string) {
    this.directory = directory;
  }

  /**
   * The absolute paths of the orphaned outputs, as the first read finds them.
   */
  public get paths(): readonly string[] {
    return this.#paths.value;
  }

  private isCopiedSource(formatPath: string, output: string): boolean {
    const source = join(this.directory, 'src', formatPath);
    return existsSync(source) && readFileSync(source).equals(readFileSync(output));
  }

  private isOrphaned(formatPath: string): boolean {
    const emitted = formatPath.endsWith(SourceMapSuffix)
      ? formatPath.slice(0, -SourceMapSuffix.length)
      : formatPath;
    const suffix = EmittedSuffixes.find(candidate => emitted.endsWith(candidate));
    if (suffix === undefined) {
      return false;
    }
    const stem = join(this.directory, 'src', emitted.slice(0, -suffix.length));
    return !EmitExtensions.some(
      ({ declaration, module, source }) =>
        [declaration, module].some(output => output === suffix) && existsSync(`${stem}${source}`),
    );
  }

  public static at(directory: string): OrphanedEmits {
    return new OrphanedEmits(directory);
  }

  /**
   * Deletes the orphaned outputs, and every directory the deletions leave empty below `dist`.
   */
  public remove(): void {
    const dist = join(this.directory, 'dist');
    for (const orphan of this.paths) {
      rmSync(orphan, { force: true });
      for (
        let current = dirname(orphan);
        current !== dist && existsSync(current) && readdirSync(current).length === 0;
        current = dirname(current)
      ) {
        rmdirSync(current);
      }
    }
  }
}
