import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import { InvalidFileError } from '@tooling/lib/errors';
import { filesUnder } from '@tooling/lib/fs';
import { readJsonFile } from '@tooling/lib/json-file';

import type { SourceStamp, WorkspaceCompileRun } from './types.mts';

import {
  BuildInfoSuffix,
  CopiedAssetDirectories,
  SourceStampFile,
  StampedSourceFile,
} from './constants.mts';
import { OrphanedEmits } from './orphaned-emits.mts';
import { SourceStampSchema } from './schemas.mts';

const contentHashOf = (path: string): string =>
  createHash('sha256').update(readFileSync(path)).digest('hex');

const emitChangedAtOf = (stamp: SourceStamp): number => stamp.emittedAt ?? stamp.stampedAt;

/**
 * Tracks whether the emit of the library in one directory is current with what it is built from,
 * and when that emit was stamped and last changed.
 */
export class EmitFreshness {
  private readonly directory: string;

  private constructor(directory: string) {
    this.directory = directory;
  }

  /**
   * The time the emit was stamped, or null where the library's `dist` holds no readable source
   * stamp.
   */
  public get builtAt(): null | number {
    return this.stamp?.stampedAt ?? null;
  }

  /**
   * The time the emit last changed, or null where the library's `dist` holds no readable source
   * stamp. A compile that leaves the sources and the build info as the previous stamp recorded them
   * does not move it.
   */
  public get emitChangedAt(): null | number {
    const stamp = this.stamp;
    return stamp === null ? null : emitChangedAtOf(stamp);
  }

  /**
   * Whether the emit is out of step with what it is built from, carries build info other than the
   * build info its stamp records, includes a compiled module, declaration or source map no current
   * source emits, or lacks a record that would show it is current.
   *
   * The command `tsc -b` never removes the output of a deleted or moved source, and a leftover
   * `types.js` wins module resolution over a new `types/` folder, so an emit holding such an output
   * is stale however its stamp reads.
   *
   * TypeScript 6 and TypeScript 7 record different hashes for a source in their build info, so
   * freshness rests on a source stamp rather than on what the compiler records. A modification time
   * does not show what a `dist` restored from a cache or copied into another checkout was compiled
   * from, so the content of a source decides.
   *
   * The command `tsc -b --clean` removes the build info and leaves the stamp, so an emit with no
   * live build info is stale however its stamp reads.
   */
  public get isStale(): boolean {
    const stamp = this.stamp;
    return (
      stamp === null ||
      this.liveBuildInfos.length === 0 ||
      OrphanedEmits.at(this.directory).paths.length > 0 ||
      !isDeepStrictEqual(stamp.buildInfos, this.buildInfoHashes) ||
      !isDeepStrictEqual(stamp.sources, this.sourceHashes) ||
      this.hasStaleCopiedAssets
    );
  }

  private get buildInfoHashes(): SourceStamp['buildInfos'] {
    return Object.fromEntries(
      this.liveBuildInfos.map(path => [basename(path), contentHashOf(path)]),
    );
  }

  private get hasStaleCopiedAssets(): boolean {
    return CopiedAssetDirectories.some(
      name =>
        existsSync(join(this.directory, name)) &&
        readdirSync(join(this.directory, name), { withFileTypes: true }).some(entry => {
          const copy = join(this.directory, 'dist', name, entry.name);
          return (
            entry.isFile() &&
            (!existsSync(copy) ||
              statSync(copy).size !== statSync(join(this.directory, name, entry.name)).size)
          );
        }),
    );
  }

  /**
   * The paths of the build-info files directly in the library's `dist` that an emit config the
   * library still declares writes.
   *
   * The command `tsc -b` names a build-info file after its config and writes it at the top of
   * `dist`, so renaming or deleting the config, or an older layout that wrote it deeper, leaves the
   * old file behind for no compile to rewrite, and counting it would let that leftover stand for a
   * build info the library no longer has.
   */
  private get liveBuildInfos(): string[] {
    const dist = join(this.directory, 'dist');
    if (!existsSync(dist)) {
      return [];
    }
    return readdirSync(dist, { withFileTypes: true }).flatMap(entry =>
      entry.isFile() &&
      entry.name.endsWith(BuildInfoSuffix) &&
      existsSync(join(this.directory, `${entry.name.slice(0, -BuildInfoSuffix.length)}.json`))
        ? [join(dist, entry.name)]
        : [],
    );
  }

  private get sourceHashes(): SourceStamp['sources'] {
    const sourcesRoot = join(this.directory, 'src');
    return Object.fromEntries(
      filesUnder(sourcesRoot).flatMap(path =>
        StampedSourceFile.test(path) ? [[relative(sourcesRoot, path), contentHashOf(path)]] : [],
      ),
    );
  }

  private get stamp(): null | SourceStamp {
    const read = readJsonFile(this.stampPath, { schema: SourceStampSchema });
    if (read.error === undefined) {
      return read.data;
    }
    if (read.error instanceof InvalidFileError || read.error.cause instanceof SyntaxError) {
      return null;
    }
    throw read.error;
  }

  private get stampPath(): string {
    return join(this.directory, 'dist', SourceStampFile);
  }

  public static at(directory: string): EmitFreshness {
    return new EmitFreshness(directory);
  }

  /**
   * Runs a compile of the library in the engine's directory and returns its exit status. A compile
   * that returns 0 stamps the emit with the sources as they stood before it started and the build
   * info as it left them, and any other status leaves the emit with no stamp.
   *
   * The stamp keeps the previous emit-change time where those sources and that build info match
   * the previous stamp's, and records the compile's own time otherwise.
   */
  public compileAndStamp({ now, run }: WorkspaceCompileRun): number {
    const previous = this.stamp;
    rmSync(this.stampPath, { force: true });
    const sources = this.sourceHashes;
    const status = run();
    if (status === 0) {
      const buildInfos = this.buildInfoHashes;
      const stampedAt = now();
      mkdirSync(dirname(this.stampPath), { recursive: true });
      writeFileSync(
        this.stampPath,
        JSON.stringify({
          buildInfos,
          emittedAt:
            previous !== null &&
            isDeepStrictEqual(previous.buildInfos, buildInfos) &&
            isDeepStrictEqual(previous.sources, sources)
              ? emitChangedAtOf(previous)
              : stampedAt,
          sources,
          stampedAt,
        } satisfies SourceStamp),
      );
    }
    return status;
  }

  /**
   * Deletes the build-info files directly in the `dist` of the engine's directory that an emit
   * config the library still declares writes, and leaves every other file there as it is.
   */
  public removeBuildInfos(): void {
    for (const buildInfo of this.liveBuildInfos) {
      rmSync(buildInfo, { force: true });
    }
  }
}
