import { pullRequestBaseRef } from '../pull-requests/index.mts';

import { entriesOf } from './files.mts';
import { git, gitOrNull, linesOf } from './runner.mts';

/**
 * Defines the ref a change is measured against where the base its pull request targets cannot be
 * established: no pull request, no `gh`, or an answer that did not parse.
 */
export const DefaultBaseRef = 'origin/main';

/**
 * Defines one entry of a raw listing read with renames off.
 */
export interface RawChange {
  /**
   * The entry's mode once the change is made, `000000` where the change deletes it.
   */
  readonly mode: string;
  readonly path: string;
  /**
   * The letter git gives the change, such as `A` for an addition or `T` for a change of type.
   */
  readonly status: string;
}

const RawModesField = /^:\d{6} (\d{6}) \S+ \S+ ([A-Z])$/;

/**
 * Reads a `--raw -z --no-renames` listing into its entries, from `git diff` or from `git log`,
 * whose listing leaves an empty field between two commits.
 *
 * @param {string} listing The NUL-separated listing as git printed it.
 *
 * @throws {TypeError} If a field where git prints an entry's modes is not one.
 *
 * @returns {RawChange[]} Each path with its new mode and the letter of its change, in order.
 */
export const rawChangesOf = (listing: string): RawChange[] => {
  const fields = listing.split('\0').filter(field => field !== '');
  return fields.flatMap((modes, index) => {
    const path = fields.at(index + 1);
    if (index % 2 === 1 || path === undefined) {
      return [];
    }
    const parsed = RawModesField.exec(modes);
    const mode = parsed?.at(1);
    const status = parsed?.at(2);
    if (mode === undefined || status === undefined) {
      throw new TypeError(`Expected the modes of a raw git entry, received '${modes}'.`);
    }
    return [{ mode, path, status }];
  });
};

/**
 * Answers whether a change letter adds a path, deletes one or swaps the kind of entry at it, the
 * changes that alter which files exist rather than what a file holds.
 *
 * @param {string} status
 *   The letter of a change read with renames off, so a rename arrives as the deletion and the
 *   addition it is.
 */
export const altersWhatExists = (status: string): boolean =>
  status === 'A' || status === 'D' || status === 'T';

/**
 * Returns the commit `HEAD` forked from a ref at, or null where the two share no history or either
 * cannot be resolved.
 *
 * @param {string} root The checkout root to ask in.
 * @param {string} ref The ref the branch is measured against.
 *
 * @returns {null | string} The merge base's commit hash, or null.
 */
export const mergeBase = (root: string, ref: string): null | string =>
  gitOrNull(['merge-base', 'HEAD', ref], { cwd: root })?.trim() ?? null;

/**
 * Defines what a branch is measured against.
 */
export interface BranchBase {
  /**
   * The commit `HEAD` forked from the ref at, or null where the two share no history or either
   * cannot be resolved.
   */
  readonly commit: null | string;
  readonly ref: string;
}

/**
 * Defines the ref {@link baseOf} measures from in place of the one it would look up.
 */
export interface BaseOfOptions {
  /**
   * The ref to measure from, taken as given and with no `gh` lookup; where absent, the base the
   * checkout's pull request targets, else {@link DefaultBaseRef}.
   */
  readonly ref?: string;
}

/**
 * Resolves what the branch checked out at a checkout root is measured against, and the commit
 * `HEAD` forked from it.
 *
 * A stacked branch shares a merge base with `main` that sits below the branch beneath it, so
 * measuring from `main` counts that branch's work as this one's. A ref with no merge base is
 * therefore answered with a null commit rather than replaced by the next candidate.
 *
 * @param {string} root The checkout root to ask in.
 * @param {BaseOfOptions} [options] The ref to measure from.
 *
 * @returns {BranchBase} The ref, and the commit `HEAD` forked from it.
 */
export const baseOf = (root: string, { ref }: BaseOfOptions = {}): BranchBase => {
  const resolved = ref ?? pullRequestBaseRef(root) ?? DefaultBaseRef;
  return { commit: mergeBase(root, resolved), ref: resolved };
};

/**
 * Defines what {@link branchChangedFiles} takes beside the directory it lists from.
 */
export interface BranchChangedFilesOptions {
  /**
   * The ref the branch is measured from, in place of the branch its pull request targets, or
   * {@link DefaultBaseRef} where no pull request answers.
   */
  readonly base?: string;
}

/**
 * Lists the files a branch changed under a directory, relative to it: each one its commits changed
 * since the merge base with the ref it is measured from, and each one the working tree changed or
 * added, deletions left out.
 *
 * A stacked branch is measured from the branch its pull request targets, so it counts its own
 * commits rather than the branch's beneath it as well.
 *
 * @param {string} cwd The directory to list from, which also scopes the listing.
 * @param {BranchChangedFilesOptions} [options] The ref to measure from.
 *
 * @returns {string[]} The changed paths, each once, the committed ones first.
 */
export const branchChangedFiles = (
  cwd: string,
  options: BranchChangedFilesOptions = {},
): string[] => {
  const refs =
    options.base === undefined ? [pullRequestBaseRef(cwd), DefaultBaseRef] : [options.base];
  const diffBase =
    refs
      .filter(ref => ref !== null)
      .map(ref => mergeBase(cwd, ref))
      .find(base => base !== null) ?? 'HEAD';
  return [
    ...new Set([
      ...entriesOf(
        git(['diff', '--name-only', '-z', '--relative', '--diff-filter=d', diffBase], { cwd }),
      ),
      ...entriesOf(git(['ls-files', '-z', '--others', '--exclude-standard'], { cwd })),
    ]),
  ];
};

/**
 * Defines what {@link branchOwnPathsSince} takes beside the checkout root.
 */
export interface BranchOwnPathsOptions {
  /**
   * The ref the branch is measured from, in place of the branch its pull request targets, or
   * {@link DefaultBaseRef} where no pull request answers.
   */
  readonly base?: string;
  /**
   * The commit the branch's own commits are listed after, itself left out.
   */
  readonly since: string;
  /**
   * The snapshot tree whose differences from `HEAD` count as the branch's own uncommitted work.
   */
  readonly tree: string;
}

/**
 * Lists the paths the branch's own commits changed after a commit, beside every path a snapshot
 * tree differs from `HEAD` on.
 *
 * A two-tree diff from the same commit would also count every file a later merge of the base
 * brought in, which can be many times the branch's own change. The edits a merge commit makes in
 * resolving a conflict are left out as well.
 *
 * @param {string} root The checkout root to ask in, which the paths are relative to.
 * @param {BranchOwnPathsOptions} options The commit to list after, the tree and the base ref.
 *
 * @throws {CommandError} If git cannot compare the tree with `HEAD`.
 *
 * @returns {null | ReadonlySet<string>}
 *   The paths, each once, or null where git cannot list the commits, as where the base ref or the
 *   commit does not resolve.
 */
export const branchOwnPathsSince = (
  root: string,
  { base, since, tree }: BranchOwnPathsOptions,
): null | ReadonlySet<string> => {
  const committed = gitOrNull(
    [
      'log',
      '--no-merges',
      '--name-only',
      '--format=',
      '--no-renames',
      `^${base ?? pullRequestBaseRef(root) ?? DefaultBaseRef}`,
      `${since}..HEAD`,
    ],
    { cwd: root },
  );
  if (committed === null) {
    return null;
  }
  return new Set([
    ...linesOf(committed),
    ...linesOf(
      git(['diff-tree', '-r', '--no-renames', '--name-only', 'HEAD', tree], { cwd: root }),
    ),
  ]);
};

/**
 * Defines what {@link changedFiles} compares the working tree against, and which paths it lists.
 */
export interface ChangedFilesOptions {
  /**
   * Whether a path the working tree no longer holds is listed.
   *
   * @default false
   */
  readonly deletions?: boolean;
  /**
   * A git diff filter letter set naming the kinds of change to list, such as added, copied,
   * modified and deleted, which overrides `deletions`.
   */
  readonly diffFilter?: string;
  /**
   * The commit or ref the working tree is compared against.
   */
  readonly since: string;
  /**
   * Whether each untracked file the ignore rules do not match is listed.
   *
   * @default true
   */
  readonly untracked?: boolean;
}

const diffFilterFlagsOf = (filter: string | undefined): string[] =>
  filter === undefined ? [] : [`--diff-filter=${filter}`];

/**
 * Lists every path under a directory that the working tree differs from a commit on, relative to
 * it: committed, staged and unstaged changes alike, and the untracked files unless they are left
 * out. A path the working tree no longer holds is listed only where deletions are asked for, unless
 * a `diffFilter` is given, which decides the kinds of change listed in place of `deletions`.
 *
 * @param {string} cwd The directory to list from, which also scopes the listing.
 * @param {ChangedFilesOptions} options What the working tree is compared against.
 *
 * @throws {CommandError} If git cannot run in the directory or resolve the commit.
 *
 * @returns {string[]} The paths, sorted and each once, as git spells them on disk.
 */
export const changedFiles = (
  cwd: string,
  { deletions = false, diffFilter, since, untracked = true }: ChangedFilesOptions,
): string[] =>
  [
    ...new Set([
      ...entriesOf(
        git(
          [
            'diff',
            '--name-only',
            '-z',
            '--no-renames',
            '--relative',
            ...diffFilterFlagsOf(diffFilter ?? (deletions ? undefined : 'd')),
            since,
          ],
          { cwd },
        ),
      ),
      ...(untracked
        ? entriesOf(git(['ls-files', '-z', '--others', '--exclude-standard'], { cwd }))
        : []),
    ]),
  ].toSorted();

/**
 * Defines one run of changed lines in a zero-context diff.
 */
export interface DiffHunk {
  /**
   * The number of lines the run replaces at the commit compared against.
   */
  readonly baseCount: number;
  /**
   * The number of working-tree lines the run holds, zero where it only deletes.
   */
  readonly headCount: number;
  /**
   * The 1-based working-tree line the run starts at, or the line a deletion-only run follows.
   */
  readonly headStart: number;
}

/**
 * Defines the lines one file's working tree added or changed.
 */
export interface LineChanges {
  /**
   * The path the file had at the commit compared against: the path a rename moved it from, or its
   * own path where no rename moved it.
   */
  readonly basePath: string;
  /**
   * The runs of changed lines, in the order the file holds them.
   */
  readonly hunks: readonly DiffHunk[];
  /**
   * Whether a 1-based working-tree line falls inside a run the working tree added or changed.
   */
  readonly isChanged: (line: number) => boolean;
}

/**
 * Defines which files {@link changedLines} reads, and what their working tree is compared against.
 */
export interface ChangedLinesOptions {
  /**
   * The files to read, relative to the checkout root.
   */
  readonly files: readonly string[];
  /**
   * The commit or ref the working tree is compared against.
   */
  readonly since: string;
}

/**
 * Defines the diff every file is read with: no context lines, and no color or external driver,
 * under `core.quotePath=false` so a header spells a non-ASCII path as it is on disk.
 */
const ZeroContextDiff = [
  '-c',
  'core.quotePath=false',
  'diff',
  '-U0',
  '--no-color',
  '--no-ext-diff',
];

/**
 * Defines the characters git C-quotes in a diff header even under `core.quotePath=false`, where a
 * header no longer spells the path it names.
 */
const QuotedInHeader = /["\\\p{Cc}]/u;

const DiffHeaderPrefix = 'diff --git a/';

const HunkHeader = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;

const literalPathspec = (path: string): string => `:(literal)${path}`;

/**
 * Maps each path git reads as a rename's destination to the path it came from, over the whole
 * comparison.
 *
 * A diff narrowed to one path cannot pair that path with the one it was renamed from, so the
 * pairing is read once over the whole tree and handed to each renamed file's own diff.
 */
const renameSourcesOf = (root: string, since: string): ReadonlyMap<string, string> => {
  const fields = entriesOf(
    git(['diff', '--name-status', '-z', '--find-renames', '--diff-filter=R', since], {
      cwd: root,
    }),
  );
  return new Map(
    fields.flatMap((source, index) => {
      const destination = fields.at(index + 1);
      return index % 3 === 1 && destination !== undefined ? [[destination, source] as const] : [];
    }),
  );
};

/**
 * Splits a diff of several files into the section each requested file's header opens, header
 * included, leaving out a section for any file that was not requested.
 *
 * With renames off, a header names one path twice, `a/<path> b/<path>`, which is what lets the path
 * be read back without parsing the quoting git does not apply here.
 */
const sectionsOf = (diff: string, files: ReadonlySet<string>): Map<string, string> => {
  const sections = new Map<string, string[]>();
  let current: null | string[] = null;
  for (const line of linesOf(diff)) {
    if (line.startsWith(DiffHeaderPrefix)) {
      const names = line.slice(DiffHeaderPrefix.length);
      const path = names.slice(0, (names.length - ' b/'.length) / 2);
      current = names === `${path} b/${path}` && files.has(path) ? [] : null;
      if (current !== null) {
        sections.set(path, current);
      }
    }
    current?.push(`${line}\n`);
  }
  return new Map([...sections].map(([path, lines]) => [path, lines.join('')]));
};

const lineChangesOf = (diff: string, basePath: string): LineChanges => {
  const hunks = linesOf(diff).flatMap(line => {
    const match = HunkHeader.exec(line);
    return match === null
      ? []
      : [
          {
            baseCount: Number(match.at(1) ?? 1),
            headCount: Number(match.at(3) ?? 1),
            headStart: Number(match.at(2)),
          },
        ];
  });
  return {
    basePath,
    hunks,
    isChanged: line =>
      hunks.some(hunk => line >= hunk.headStart && line < hunk.headStart + hunk.headCount),
  };
};

/**
 * Reads the lines each file's working tree added or changed against a commit, from one zero-context
 * `git diff` over every file rather than one call per file.
 *
 * A file the comparison reads as a rename is paired with the path it came from, so only the lines
 * the move edited count. Every path is a literal pathspec, so `[id].tsx` reads that file rather
 * than every file the pattern matches.
 *
 * @param {string} root The checkout root, which the paths are relative to.
 * @param {ChangedLinesOptions} options The files, and what their working tree is compared against.
 *
 * @throws {CommandError} If git cannot run in the checkout or resolve the commit.
 *
 * @returns {Map<string, LineChanges>} Each requested file's changed lines.
 */
export const changedLines = (
  root: string,
  { files, since }: ChangedLinesOptions,
): Map<string, LineChanges> => {
  if (files.length === 0) {
    return new Map();
  }
  const renames = renameSourcesOf(root, since);
  const needsOwnDiff = (file: string): boolean => QuotedInHeader.test(file) || renames.has(file);
  const batched = files.filter(file => !needsOwnDiff(file));
  const sections =
    batched.length === 0
      ? new Map<string, string>()
      : sectionsOf(
          git([...ZeroContextDiff, '--no-renames', since, '--', ...batched.map(literalPathspec)], {
            cwd: root,
          }),
          new Set(batched),
        );
  const ownDiffOf = (file: string): string => {
    const source = renames.get(file);
    return git(
      [
        ...ZeroContextDiff,
        '--find-renames',
        since,
        '--',
        ...[...(source === undefined ? [] : [source]), file].map(literalPathspec),
      ],
      { cwd: root },
    );
  };
  return new Map(
    files.map(file => [
      file,
      lineChangesOf(
        needsOwnDiff(file) ? ownDiffOf(file) : (sections.get(file) ?? ''),
        renames.get(file) ?? file,
      ),
    ]),
  );
};

/**
 * Lists the commits a working tree is judged against: `HEAD`, and `MERGE_HEAD` while a merge is in
 * progress.
 *
 * A commit that concludes a merge has two parents, and a line identical to either was already
 * checked on that parent's branch.
 *
 * @param {string} root The checkout root to ask in.
 *
 * @returns {readonly [string, ...string[]]} The parent refs, `HEAD` first.
 */
export const workingTreeParentsOf = (root: string): readonly [string, ...string[]] =>
  gitOrNull(['rev-parse', '--verify', '--quiet', 'MERGE_HEAD'], { cwd: root }) === null
    ? ['HEAD']
    : ['HEAD', 'MERGE_HEAD'];

/**
 * Defines which files {@link changedLinesAgainstEvery} reads, and the commits their working tree is
 * compared against.
 */
export interface ChangedLinesAgainstEveryOptions {
  /**
   * The files to read, relative to the checkout root.
   */
  readonly files: readonly string[];
  /**
   * The commits or refs the working tree is compared against, the first of which decides the hunks.
   */
  readonly since: readonly [string, ...string[]];
}

/**
 * Reads the lines each file's working tree added or changed against every one of several commits,
 * as {@link changedLines} reads them against one.
 *
 * Without the intersection, every line a merge imports from `MERGE_HEAD` counts as changed against
 * `HEAD`, so the other branch's existing warnings block the merge commit. The hunks come from the
 * first commit's diff.
 *
 * @param {string} root The checkout root, which the paths are relative to.
 * @param {ChangedLinesAgainstEveryOptions} options The files, and the commits compared against.
 *
 * @throws {CommandError} If git cannot run in the checkout or resolve a commit.
 *
 * @returns {Map<string, LineChanges>} Each requested file's changed lines.
 */
export const changedLinesAgainstEvery = (
  root: string,
  { files, since: [first, ...rest] }: ChangedLinesAgainstEveryOptions,
): Map<string, LineChanges> => {
  const primary = changedLines(root, { files, since: first });
  if (rest.length === 0) {
    return primary;
  }
  const others = rest.map(since => changedLines(root, { files, since }));
  return new Map(
    [...primary].map(([file, { basePath, hunks, isChanged }]) => {
      const otherTests = others.map(other => {
        const changes = other.get(file);
        /* istanbul ignore if -- `changedLines` maps every file it is asked for, so a file in the
           first result is in each of the others, and the throw guards an invariant no type
           expresses. Permanent: the lookup is typed as a possible miss whatever the maps hold. */
        if (changes === undefined) {
          throw new Error(`changedLines returned no entry for the requested file "${file}".`);
        }
        return changes.isChanged;
      });
      return [
        file,
        {
          basePath,
          hunks,
          isChanged: line =>
            isChanged(line) && otherTests.every(isOtherChanged => isOtherChanged(line)),
        },
      ];
    }),
  );
};
