import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync } from 'node:fs';
import { join, relative } from 'node:path';

import { workTreeRootOf } from '@tooling/github/checkouts';
import { entriesOf, isLocalPath, localFiles } from '@tooling/github/git';
import { git } from '@tooling/github/git/runner';
import { resolveLocalBinary } from '@tooling/lib/fs';
import { LocalFindingsHeading } from '@tooling/lib/local-files';
import { Repository } from '@tooling/monorepo/model';

import type { SpawnSyncOptionsWithStringEncoding, SpawnSyncReturns } from 'node:child_process';

/**
 * Defines the ceiling on the argument bytes handed to one Prettier invocation.
 *
 * A branch that renames a directory can change thousands of files against a 1 MB `ARG_MAX` that the
 * environment and per-argument overhead draw on as well, so a list of paths is split rather than
 * passed whole. Nothing reports crossing that limit but a spawn failure.
 */
export const ArgumentByteBudget = 256_000;

/**
 * Defines the name of the cache file a cached run keeps in the directory it runs from.
 *
 * The location is passed explicitly because Prettier deletes the cache at the location a run
 * resolves whenever that run is not cached, and every other Prettier call in the repository is
 * uncached and resolves the default location.
 */
export const CacheFileName = '.prettiercache';

/**
 * Defines the most output one Prettier invocation may print before the spawn is cut off.
 *
 * Every unformatted file is a line, and a check over a whole checkout can list thousands.
 */
const OutputByteBudget = 64 * 1024 * 1024;

/**
 * Returns the `--ignore-path` arguments every run takes, both resolved from the repository root so
 * that a workspace invocation sees the same set the root invocation does.
 *
 * The file `.prettierignore.local` is gitignored and means "never format this, on this machine",
 * which is a different question from whether a file is held to the check: a local file is formatted
 * and checked like any other, and only its findings are kept apart from the exit status.
 *
 * Prettier accepts an `--ignore-path` naming a file that is not there and carries on, which is what
 * lets the optional one be passed unconditionally.
 *
 * @param {string} repoRoot The repository root the ignore files sit at.
 *
 * @returns {string[]} The flag-and-value pairs, ready to spread into the argument list.
 */
export const ignoreArgs = (repoRoot: string): string[] =>
  [join(repoRoot, '.prettierignore'), join(repoRoot, '.prettierignore.local')].flatMap(path => [
    '--ignore-path',
    path,
  ]);

/**
 * Returns the path of the one Prettier binary, hoisted at the repository root.
 *
 * Named by path rather than resolved from the invoking directory, because `packages/cms` sits
 * outside the yarn workspace toolchain with its own lockfile and its own `node_modules`. Resolving
 * per-directory there would pick up a second Prettier that `yarn constraints` never inspects, and
 * two versions reading one `.prettierrc.yaml` produce two different formattings.
 *
 * @param {string} repoRoot The repository root the binary is hoisted at.
 *
 * @returns {string} The absolute path of the Prettier executable.
 */
export const prettierBinary = (repoRoot: string): string =>
  resolveLocalBinary(repoRoot, 'prettier');

/**
 * Splits a list of paths into batches whose argument width stays inside {@link ArgumentByteBudget}.
 *
 * @param {readonly string[]} paths The paths to batch.
 *
 * @returns {string[][]} The batches, in order, each within the budget.
 */
export const batch = (paths: readonly string[]): string[][] => {
  const filled: string[][] = [];
  let current: string[] = [];
  let width = 0;
  for (const path of paths) {
    if (width > 0 && width + path.length + 1 > ArgumentByteBudget) {
      filled.push(current);
      current = [];
      width = 0;
    }
    current.push(path);
    width += path.length + 1;
  }
  return [...filled, current];
};

/**
 * Returns the paths that sit under no directory the root manifest declares as a workspace, so a run
 * from the root covers only the files no workspace's own run reaches.
 *
 * @param {string} cwd The directory the paths are relative to, inside a work tree.
 * @param {readonly string[]} paths The paths to filter.
 *
 * @throws {CommandError} If the directory is not inside a work tree git can read.
 * @throws {FileNotFoundError} If the work tree's root holds no manifest.
 * @throws {InvalidFileError} If the manifest cannot be read, or is not valid JSON or a manifest.
 * @throws {WorkspaceGlobError}
 *   If an entry is a glob, which the root-scope pass cannot tell from a path: answering with no
 *   directories would hand every workspace file to that pass, which is meant to leave it alone.
 *
 * @returns {string[]} The paths outside every workspace, in their given order.
 */
export const pathsOutsideWorkspaces = (cwd: string, paths: readonly string[]): string[] => {
  const { workspacePaths } = Repository.at(workTreeRootOf(cwd));
  return paths.reduce<string[]>((outside, path) => {
    if (!workspacePaths.some(directory => path.startsWith(`${directory}/`))) {
      outside.push(path);
    }
    return outside;
  }, []);
};

/**
 * Defines what {@link filesToCheckUnder} leaves out.
 */
export interface FilesToCheckOptions {
  /**
   * Whether every directory the root manifest declares as a workspace is left out, so the root
   * covers only the files no workspace's own run reaches.
   *
   * @default false
   */
  readonly outsideWorkspaces?: boolean;
}

/**
 * Reports whether a path names a regular file on disk, which neither a symlink nor a missing path
 * is.
 *
 * @param {string} path The path to inspect.
 *
 * @returns {boolean} Whether the path is a regular file.
 */
export const isRegularFile = (path: string): boolean =>
  lstatSync(path, { throwIfNoEntry: false })?.isFile() === true;

/**
 * Lists the files a whole-directory run checks: every file git would carry under the directory, and
 * every local file beneath it, as paths relative to it.
 *
 * The list is built from git rather than by walking the directory, because a walk reaches every
 * gitignored file the ignore file does not name, such as a scratch directory or a generated tree,
 * and a check failing on a file that is on no branch is one its reader learns to skip. A symlink
 * and a tracked file deleted from disk are left out, since Prettier refuses the first and cannot
 * read the second.
 *
 * @param {string} cwd The directory the run covers, inside a work tree.
 * @param {FilesToCheckOptions} [options] What is left out.
 *
 * @throws {CommandError} If the directory is not inside a work tree git can read.
 *
 * @returns {string[]} The files, sorted.
 */
export const filesToCheckUnder = (
  cwd: string,
  { outsideWorkspaces = false }: FilesToCheckOptions = {},
): string[] => {
  const unignored = entriesOf(
    git(['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd }),
  );
  const listed = [...new Set([...unignored, ...localFiles(cwd)])];
  return (outsideWorkspaces ? pathsOutsideWorkspaces(cwd, listed) : listed)
    .filter(path => isRegularFile(join(cwd, path)))
    .sort();
};

interface PrettierReport {
  /**
   * The error output Prettier printed for each file it could not format, keyed by the file.
   */
  readonly failedFiles: ReadonlyMap<string, readonly string[]>;
  /**
   * The files Prettier listed: unformatted ones on a check, rewritten ones on a write.
   */
  readonly listed: readonly string[];
  /**
   * The error output naming no file, such as a configuration Prettier could not load.
   */
  readonly unattributed: readonly string[];
}

interface PrettierOutput {
  readonly cwd: string;
  readonly stderr: string;
  readonly stdout: string;
}

/**
 * Reads Prettier's error output into the lines each file produced, a line opening
 * `[error] <file>: ` beginning a new file's block wherever the file is on disk.
 */
const reportOf = ({ cwd, stderr, stdout }: PrettierOutput): PrettierReport => {
  const failedFiles = new Map<string, string[]>();
  const unattributed: string[] = [];
  let current: string[] = unattributed;
  for (const line of stderr.split('\n').filter(entry => entry !== '')) {
    const file = /^\[error\] (.+?): /.exec(line)?.at(1);
    if (file !== undefined && existsSync(join(cwd, file))) {
      current = failedFiles.get(file) ?? [];
      failedFiles.set(file, current);
    }
    current.push(line);
  }
  return {
    failedFiles,
    listed: stdout.split('\n').filter(entry => entry !== ''),
    unattributed,
  };
};

/**
 * Reads a Prettier invocation that never reached an exit status as one error naming no file.
 *
 * Whatever it printed before it stopped can list a file as unformatted and report every other one
 * as passing, so none of its output is read.
 */
const failedRun = (message: string): PrettierReport => ({
  failedFiles: new Map<string, readonly string[]>(),
  listed: [],
  unattributed: [`[error] ${message}`],
});

/**
 * Defines the function that starts the Prettier binary for one batch of targets.
 */
export type SpawnPrettier = (
  binary: string,
  args: readonly string[],
  options: SpawnSyncOptionsWithStringEncoding,
) => SpawnSyncReturns<string>;

/**
 * Defines what a Prettier command runs over, and how.
 */
export interface RunPrettierOptions {
  /**
   * Whether each file's result is cached by its content, so a repeat run reads only what changed.
   *
   * @default false
   */
  readonly cache?: boolean;
  /**
   * The directory the targets resolve against.
   */
  readonly cwd: string;
  readonly spawn?: SpawnPrettier;
  readonly targets: readonly string[];
  /**
   * Whether files are rewritten in place rather than checked.
   */
  readonly write: boolean;
}

/**
 * Checks or formats the targets and prints what Prettier reported, the local files' findings under
 * a heading of their own.
 *
 * A local file is on no branch, so nothing found in it can fail a pull request, and it never fails
 * the command either.
 *
 * @param {RunPrettierOptions} options What to run over, and how.
 *
 * @returns {number}
 *   The exit status: 2 where Prettier could not format a committed file, could not start or ended
 *   on a signal, 1 where a check found a committed file unformatted, otherwise 0.
 */
export const runPrettier = ({
  cache = false,
  cwd,
  spawn = spawnSync,
  targets,
  write,
}: RunPrettierOptions): number => {
  if (targets.length === 0) {
    return 0;
  }
  const root = workTreeRootOf(cwd);
  const isLocal = (file: string): boolean =>
    isLocalPath(relative(root, join(cwd, file)), { cwd: root });
  const reports = batch(targets).map((paths): PrettierReport => {
    const run = spawn(
      prettierBinary(root),
      [
        ...(write ? ['--write'] : []),
        ...(cache
          ? ['--cache', '--cache-strategy', 'content', '--cache-location', join(cwd, CacheFileName)]
          : []),
        '--list-different',
        '--ignore-unknown',
        ...ignoreArgs(root),
        ...paths,
      ],
      { cwd, encoding: 'utf8', maxBuffer: OutputByteBudget },
    );
    if (run.error !== undefined) {
      return failedRun(run.error.message);
    }
    if (run.status === null || run.signal !== null) {
      return failedRun(`Prettier was ended by ${String(run.signal)} before it exited`);
    }
    return reportOf({ cwd, stderr: run.stderr, stdout: run.stdout });
  });
  const listed = reports.flatMap(report => report.listed);
  const failed = reports.flatMap(report => [...report.failedFiles]);
  const unattributed = reports.flatMap(report => report.unattributed);
  const committedListed = listed.filter(file => !isLocal(file));
  const committedFailed = failed.filter(([file]) => !isLocal(file));
  const localListed = listed.filter(file => isLocal(file));
  const localFailed = failed.filter(([file]) => isLocal(file));
  const describeListed = (file: string): string => (write ? file : `[warn] ${file}`);
  process.stdout.write(committedListed.map(file => `${describeListed(file)}\n`).join(''));
  process.stderr.write(
    [...committedFailed.flatMap(([, lines]) => lines), ...unattributed]
      .map(line => `${line}\n`)
      .join(''),
  );
  if (localListed.length > 0 || localFailed.length > 0) {
    process.stdout.write(
      [
        '',
        LocalFindingsHeading,
        ...localListed.map(describeListed),
        ...localFailed.flatMap(([, lines]) => lines),
      ]
        .map(line => `${line}\n`)
        .join(''),
    );
  }
  if (committedFailed.length > 0 || unattributed.length > 0) {
    return 2;
  }
  return !write && committedListed.length > 0 ? 1 : 0;
};
