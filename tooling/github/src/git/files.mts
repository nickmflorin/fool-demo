import { existsSync, lstatSync, readdirSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';

import { hasLocalMarker } from '@tooling/lib/local-files';

import { git, gitOrNull, linesOf } from './runner.mts';

/**
 * Defines the git index modes naming a regular file.
 *
 * The index also holds symlinks as `120000` and submodules as `160000`, and a tool handed either by
 * name tends to reject it: Prettier reports `is a symbolic link` for the first and
 * `No supported files were found in the directory` for the second.
 */
const RegularFileModes = new Set(['100644', '100755']);

/**
 * Splits a null-delimited listing into its entries.
 *
 * A listing is taken with `-z` because a newline-delimited one is not a list of paths: git C-quotes
 * any path carrying a byte outside ASCII, wrapping it in quotes and escaping the bytes, so
 * `café.json` arrives as `"caf\303\251.json"`, a string naming no file on disk.
 *
 * @param {string} listing What git printed under `-z`.
 *
 * @returns {string[]} The entries, in order, with no empty one.
 */
export const entriesOf = (listing: string): string[] =>
  listing.split('\0').filter(entry => entry !== '');

/**
 * Returns every path git tracks under a directory, relative to it.
 *
 * @param {string} cwd The directory to list from, which also scopes the listing.
 * @param {readonly string[]} [pathspecs] The pathspecs narrowing the listing, none by default.
 *
 * @throws {CommandError} If the directory is not inside a work tree git can read.
 *
 * @returns {string[]} The tracked paths, as git spells them on disk.
 */
export const trackedFiles = (cwd: string, pathspecs: readonly string[] = []): string[] =>
  entriesOf(git(['ls-files', '-z', '--', ...pathspecs], { cwd }));

/**
 * Returns every path git tracks under a directory, relative to it, as {@link trackedFiles} lists
 * them, or null where git cannot answer, as in a tree extracted from an archive.
 *
 * @param {string} cwd The directory to list from, which also scopes the listing.
 *
 * @returns {null | string[]} The tracked paths, as git spells them on disk, or null.
 */
export const trackedFilesOrNull = (cwd: string): null | string[] => {
  const listing = gitOrNull(['ls-files', '-z'], { cwd });
  return listing === null ? null : entriesOf(listing);
};

/**
 * Returns every file git would carry under a directory, relative to it, or null where git cannot
 * answer. The set holds each tracked file and each untracked one the ignore rules do not match.
 *
 * A walk of the disk held to this set sees what a clone holds, plus the working tree's new files,
 * and nothing a gitignored directory happens to contain on this machine.
 *
 * @param {string} cwd The directory to list from, which also scopes the listing.
 *
 * @returns {null | string[]} The paths, as git spells them on disk, or null.
 */
export const unignoredFilesOrNull = (cwd: string): null | string[] => {
  const listing = gitOrNull(['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    cwd,
  });
  return listing === null ? null : entriesOf(listing);
};

/**
 * Returns the extensions, each with its leading dot, of every file git would carry under a
 * directory, as {@link unignoredFilesOrNull} lists them, or none where the directory does not exist
 * or git cannot answer.
 *
 * @param {string} cwd The directory to list from, which also scopes the listing.
 *
 * @returns {Set<string>} The extensions, such as `.tsx`.
 */
export const unignoredExtensionsIn = (cwd: string): Set<string> =>
  new Set(
    (existsSync(cwd) ? (unignoredFilesOrNull(cwd) ?? []) : [])
      .map(file => extname(file))
      .filter(extension => extension !== ''),
  );

/**
 * Returns every regular file git tracks under a directory, relative to it, leaving out the symlinks
 * and submodules the index also holds.
 *
 * @param {string} cwd The directory to list from, which also scopes the listing.
 * @param {readonly string[]} [pathspecs] The pathspecs narrowing the listing, none by default.
 *
 * @throws {CommandError} If the directory is not inside a work tree git can read.
 *
 * @returns {string[]} The tracked regular-file paths, as git spells them on disk.
 */
export const trackedRegularFiles = (cwd: string, pathspecs: readonly string[] = []): string[] =>
  entriesOf(git(['ls-files', '-s', '-z', '--', ...pathspecs], { cwd }))
    .filter(entry => RegularFileModes.has(entry.slice(0, 6)))
    .map(entry => entry.slice(entry.indexOf('\t') + 1));

const LineSearchTimeoutMs = 5_000;

const LineSearchOutputBytes = 32 * 1024 * 1024;

interface LinesPresentInOptions {
  readonly exclude: string;
}

/**
 * Returns which of the given lines appear in the tracked and untracked files of a checkout, outside
 * one excluded path.
 *
 * A search that fails or times out returns an empty set, so a caller reads the text as new rather
 * than as moved.
 *
 * @param {string} root The checkout to search.
 * @param {readonly string[]} lines The lines to look for, each matched as a fixed string.
 * @param {LinesPresentInOptions} options The path, relative to the root, left out of the search.
 *
 * @returns {Set<string>} The lines found, trimmed.
 */
export const linesPresentIn = (
  root: string,
  lines: readonly string[],
  { exclude }: LinesPresentInOptions,
): Set<string> =>
  new Set(
    linesOf(
      gitOrNull(
        [
          'grep',
          '--untracked',
          '--fixed-strings',
          '--no-color',
          '-h',
          '-f',
          '-',
          '--',
          '.',
          `:(exclude,literal)${exclude}`,
        ],
        {
          cwd: root,
          input: lines.join('\n'),
          maxBuffer: LineSearchOutputBytes,
          timeout: LineSearchTimeoutMs,
        },
      ),
    ).map(line => line.trim()),
  );

const isDirectory = (path: string): boolean =>
  statSync(path, { throwIfNoEntry: false })?.isDirectory() === true;

/**
 * Lists the files at or beneath a path, following a link to a directory.
 *
 * Git lists a link as one entry and never descends into it, and a worktree holds most of its local
 * corpus as links to the main checkout's directories.
 */
const filesAt = (cwd: string, path: string): string[] => {
  const absolute = join(cwd, path);
  if (!isDirectory(absolute)) {
    return [path];
  }
  return readdirSync(absolute, { encoding: 'utf8', recursive: true })
    .filter(entry => !isDirectory(join(absolute, entry)))
    .map(entry => `${path}/${entry}`);
};

/**
 * Defines the pathspec that keeps every dependency tree out of a listing of ignored files.
 *
 * A dependency tree holds most of a checkout's ignored files, and a package can ship a path that
 * carries the local marker, such as its own `.claude/settings.local.json`, which is no file of this
 * checkout's.
 */
const DependencyTreeExclusion = ':(exclude,glob)**/node_modules/**';

/**
 * Returns every local file under a directory, relative to it: each file git ignores and does not
 * track that carries the local marker or sits beneath a directory that does, outside every
 * dependency tree.
 *
 * An embedded repository, which git lists as one entry ending in a slash, is another checkout, so
 * nothing beneath it is this checkout's local file. A link to a directory is followed only where
 * the link itself carries the marker.
 *
 * @param {string} cwd The directory to list from, which also scopes the listing.
 * @param {readonly string[]} [pathspecs] The pathspecs narrowing the listing, none by default.
 *
 * @throws {CommandError} If the directory is not inside a work tree git can read.
 *
 * @returns {string[]} The local files, sorted.
 */
export const localFiles = (cwd: string, pathspecs: readonly string[] = []): string[] =>
  entriesOf(
    git(
      [
        'ls-files',
        '-z',
        '--others',
        '--ignored',
        '--exclude-standard',
        '--',
        ...pathspecs,
        DependencyTreeExclusion,
      ],
      { cwd },
    ),
  )
    .filter(path => !path.endsWith('/') && hasLocalMarker(path))
    .flatMap(path => filesAt(cwd, path))
    .sort();

/**
 * Returns the object id git would store a file's current contents under, whether or not the file is
 * tracked.
 *
 * @param {string} cwd The directory the path resolves against.
 * @param {string} path The file to hash.
 *
 * @throws {CommandError} If the file cannot be read.
 *
 * @returns {string} The object id.
 */
export const hashObject = (cwd: string, path: string): string =>
  git(['hash-object', '--', path], { cwd }).trim();

const isSymlink = (path: string): boolean =>
  lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() === true;

/**
 * Returns the symlink a path is reached through, or the path itself where it crosses none.
 *
 * Git refuses a pathspec that goes beyond a symlink, the link spelled with a trailing slash
 * included, and one refusal fails the whole `check-ignore` batch the path sits in. Git treats the
 * link as a leaf and never adds a path beyond it, so the link's answer stands for every path
 * reached through it, and a rule that matches only beneath the link never applies.
 */
const askedPathOf = (cwd: string, path: string): string => {
  const segments = path.replace(/\/+$/, '').split('/');
  const link = segments
    .map((_, index) => segments.slice(0, index + 1).join('/'))
    .find(prefix => prefix !== path && isSymlink(join(cwd, prefix)));
  return link ?? path;
};

/**
 * Returns the paths among those given that the ignore rules match, answered from the rules alone,
 * so a path that does not exist or is already tracked is answered all the same.
 *
 * A pattern ending in a slash matches only a directory, and with nothing on disk git cannot tell a
 * bare path is one, so a caller asking about a directory that may not exist asks with the slash. A
 * path reached through a symlink is answered for the link.
 *
 * @param {string} cwd The directory the paths and the ignore rules resolve against.
 * @param {readonly string[]} paths The paths to ask about.
 *
 * @returns {string[]} The ignored paths, spelled as they were given; none where git cannot answer.
 */
export const ignoredAmong = (cwd: string, paths: readonly string[]): string[] => {
  const queries = paths.map(path => ({ asked: askedPathOf(cwd, path), path }));
  const ignored = new Set(
    linesOf(
      gitOrNull(['check-ignore', '--no-index', '--stdin'], {
        cwd,
        input: queries.map(({ asked }) => asked).join('\n'),
      }),
    ),
  );
  return queries.filter(({ asked }) => ignored.has(asked)).map(({ path }) => path);
};

interface IsIgnoredOptions {
  /**
   * The directory the path and the ignore rules resolve against.
   */
  readonly cwd: string;
}

/**
 * Reports whether the ignore rules match a path git does not track.
 *
 * Unlike {@link ignoredAmong}, the answer reads the index, so a file force-added past an ignore
 * rule is not ignored: it sits on a branch whatever the rules say. A path reached through a symlink
 * is answered for the link, as {@link ignoredAmong} answers it.
 *
 * @returns {boolean} Whether the path is ignored and untracked; false where git cannot answer.
 */
export const isIgnored = (path: string, { cwd }: IsIgnoredOptions): boolean =>
  gitOrNull(['check-ignore', '--quiet', '--', askedPathOf(cwd, path)], { cwd }) !== null;

/**
 * Reports whether a path is a local file of the checkout it is relative to, by the test
 * {@link localFiles} lists them with: git ignores and does not track it, and it or a directory
 * above it carries the local marker.
 *
 * @param {string} checkoutPath The path, relative to the checkout's root.
 * @param {IsIgnoredOptions} options The checkout's root, as `cwd`.
 *
 * @returns {boolean} Whether the path is a local file.
 */
export const isLocalPath = (checkoutPath: string, { cwd }: IsIgnoredOptions): boolean =>
  hasLocalMarker(checkoutPath) && isIgnored(checkoutPath, { cwd });
