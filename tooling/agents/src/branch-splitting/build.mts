import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { git, gitOrNull } from '@tooling/github/git/runner';

import type { PathChange } from './changes.mts';
import type { TreeEntries, TreeEntry } from './tree.mts';

import { changesFor, entriesAfter } from './changes.mts';
import { applyHunks, hunksBetween } from './hunks.mts';
import { danglingReferences } from './references.mts';
import { treeEntriesOf } from './tree.mts';

const NullObject = '0'.repeat(40);

const TextByteCeiling = 512 * 1024;

/**
 * Defines one text replacement a branch makes in a file it takes from the source.
 */
export interface Rewrite {
  readonly from: string;
  readonly path: string;
  readonly to: string;
}

/**
 * Defines one branch to cut: where it starts, what it takes from the source and how it reads.
 */
export interface BranchSpec {
  /**
   * The paths whose references to missing files are accepted as they are.
   */
  readonly allowDangling?: readonly string[];
  readonly message: string;
  readonly name: string;
  /**
   * The ref the branch starts from, which a stacked branch names as the branch before it.
   */
  readonly parent: string;
  /**
   * The files the branch takes only some of the source's changes to.
   *
   * Each file holds the parent's version with the listed hunks of the change from the parent to the
   * source applied.
   */
  readonly partials?: readonly PartialFile[];
  /**
   * The paths the branch takes from the source, where a path ending in a slash selects every path
   * beneath it.
   */
  readonly paths: readonly string[];
  readonly rewrites?: readonly Rewrite[];
}

export interface PartialFile {
  /**
   * The indices of the hunks to take, as `hunks` lists them for the file.
   */
  readonly hunks: readonly number[];
  readonly path: string;
}

/**
 * Defines the checkout and the ref a branch is cut from.
 */
export interface BuildArgs {
  readonly cwd: string;
  /**
   * Whether a branch of the same name is replaced, where it is refused otherwise.
   */
  readonly force?: boolean;
  readonly source: string;
  readonly spec: BranchSpec;
}

export interface BuiltBranch {
  readonly changed: number;
  readonly commit: string;
}

/**
 * Thrown when a file a branch takes names a path the branch would not hold.
 */
export class DanglingReferencesError extends Error {
  public readonly dangling: Readonly<Record<string, readonly string[]>>;

  constructor(dangling: Readonly<Record<string, readonly string[]>>, options?: ErrorOptions) {
    super(
      `Files name paths the branch lacks: ${Object.entries(dangling)
        .map(([path, missing]) => `${path} -> ${missing.join(', ')}`)
        .join('; ')}`,
      options,
    );
    this.name = 'DanglingReferencesError';
    this.dangling = dangling;
  }
}

const blobText = (cwd: string, object: string): null | string => {
  const size = Number(git(['cat-file', '-s', object], { cwd }));
  if (size > TextByteCeiling) {
    return null;
  }
  const text = git(['cat-file', 'blob', object], { cwd });
  return text.includes('\0') ? null : text;
};

const rewrittenEntry = (cwd: string, entry: TreeEntry, rewrites: readonly Rewrite[]): TreeEntry => {
  let text = git(['cat-file', 'blob', entry.object], { cwd });
  for (const { from, to } of rewrites) {
    if (!text.includes(from)) {
      throw new Error(`The rewrite of "${from}" matches nothing.`);
    }
    text = text.replaceAll(from, () => to);
  }
  return {
    mode: entry.mode,
    object: git(['hash-object', '-w', '--stdin'], { cwd, input: text }).trim(),
  };
};

const textOf = (cwd: string, entry: TreeEntry | undefined): string =>
  entry === undefined ? '' : git(['cat-file', 'blob', entry.object], { cwd });

const partialChange = (
  { cwd }: BuildArgs,
  { hunks: chosen, path }: PartialFile,
  trees: { readonly parent: TreeEntries; readonly source: TreeEntries },
): PathChange => {
  const wanted = trees.source.get(path);
  if (wanted === undefined) {
    throw new Error(`The source holds no ${path}, so no hunk of it can be taken.`);
  }
  const before = textOf(cwd, trees.parent.get(path));
  const after = textOf(cwd, wanted);
  const hunks = hunksBetween({ after, before, cwd });
  const unknown = chosen.filter(index => index < 0 || index >= hunks.length);
  if (unknown.length > 0) {
    throw new Error(`${path} has ${String(hunks.length)} hunks, not ${unknown.join(', ')}.`);
  }
  const text = applyHunks(before, hunks, chosen, after);
  return {
    entry: {
      mode: wanted.mode,
      object: git(['hash-object', '-w', '--stdin'], { cwd, input: text }).trim(),
    },
    path,
  };
};

const rewrittenChanges = (args: BuildArgs, changes: readonly PathChange[]): PathChange[] =>
  changes.map(({ entry, path }) => {
    const rewrites = (args.spec.rewrites ?? []).filter(rewrite => rewrite.path === path);
    return entry === null || rewrites.length === 0
      ? { entry, path }
      : { entry: rewrittenEntry(args.cwd, entry, rewrites), path };
  });

const danglingOf = (
  args: BuildArgs,
  changes: readonly PathChange[],
  trees: { readonly result: TreeEntries; readonly source: TreeEntries },
): Record<string, string[]> => {
  const allowed = new Set(args.spec.allowDangling ?? []);
  const dangling: Record<string, string[]> = {};
  for (const { entry, path } of changes) {
    const text =
      entry === null || entry.mode === '160000' || allowed.has(path)
        ? null
        : blobText(args.cwd, entry.object);
    const missing = text === null ? [] : danglingReferences({ ...trees, text });
    if (missing.length > 0) {
      dangling[path] = missing;
    }
  }
  return dangling;
};

const repeatedPathsOf = (partials: readonly PartialFile[]): string[] => {
  const paths = partials.map(({ path }) => path);
  return [...new Set(paths.filter((path, index) => paths.indexOf(path) !== index))];
};

const unreachedRewritesOf = (
  rewrites: readonly Rewrite[],
  changes: readonly PathChange[],
): Rewrite[] =>
  rewrites.filter(
    ({ path }) => !changes.some(change => change.path === path && change.entry !== null),
  );

const CheckedOutPrefix = 'branch refs/heads/';

const checkedOutBranchesOf = (cwd: string): Set<string> =>
  new Set(
    git(['worktree', 'list', '--porcelain'], { cwd })
      .split('\n')
      .filter(line => line.startsWith(CheckedOutPrefix))
      .map(line => line.slice(CheckedOutPrefix.length)),
  );

const indexLinesOf = (changes: readonly PathChange[]): string =>
  changes
    .map(({ entry, path }) =>
      entry === null ? `0 ${NullObject}\t${path}\n` : `${entry.mode} ${entry.object}\t${path}\n`,
    )
    .join('');

/**
 * Cuts one branch from a source ref through git's object store, with no checkout and no commit
 * hook: it reads the parent into a scratch index, sets the selected paths to the source's content,
 * writes the tree and commits it as a child of the parent.
 *
 * @param {BuildArgs} args The checkout, the source ref and the branch to cut.
 *
 * @throws {DanglingReferencesError} If a file the branch takes names a path the branch would lack.
 *
 * @returns {BuiltBranch} The commit the branch now points at, and the number of paths it set.
 */
export const buildBranch = (args: BuildArgs): BuiltBranch => {
  if (args.force === true && checkedOutBranchesOf(args.cwd).has(args.spec.name)) {
    throw new Error(`${args.spec.name} is checked out in a worktree, so it is not replaced.`);
  }
  const repeated = repeatedPathsOf(args.spec.partials ?? []);
  if (repeated.length > 0) {
    throw new Error(`${repeated.join(', ')} is taken in part more than once.`);
  }
  const parent = treeEntriesOf({ cwd: args.cwd, ref: args.spec.parent });
  const sourceTree = treeEntriesOf({ cwd: args.cwd, ref: args.source });
  const whole = changesFor({ parent, paths: args.spec.paths, source: sourceTree });
  const partial = (args.spec.partials ?? []).map(file =>
    partialChange(args, file, { parent, source: sourceTree }),
  );
  const doubled = partial.filter(({ path }) => whole.some(change => change.path === path));
  if (doubled.length > 0) {
    throw new Error(`${doubled.map(({ path }) => path).join(', ')} is taken whole and in part.`);
  }
  const taken = [...whole, ...partial];
  const unreached = unreachedRewritesOf(args.spec.rewrites ?? [], taken);
  if (unreached.length > 0) {
    throw new Error(
      `A rewrite names ${unreached.map(({ path }) => path).join(', ')}, a path the branch does ` +
        'not set.',
    );
  }
  const changes = rewrittenChanges(args, taken);
  const result = entriesAfter(parent, changes);
  const dangling = danglingOf(args, changes, { result, source: sourceTree });
  if (Object.keys(dangling).length > 0) {
    throw new DanglingReferencesError(dangling);
  }
  const scratch = mkdtempSync(join(tmpdir(), 'split-index-'));
  try {
    const env = { GIT_INDEX_FILE: join(scratch, 'index') };
    git(['read-tree', args.spec.parent], { cwd: args.cwd, env });
    git(['update-index', '--index-info'], { cwd: args.cwd, env, input: indexLinesOf(changes) });
    const tree = git(['write-tree'], { cwd: args.cwd, env }).trim();
    const parentCommit = git(['rev-parse', `${args.spec.parent}^{commit}`], {
      cwd: args.cwd,
    }).trim();
    const commit = git(['commit-tree', tree, '-p', parentCommit, '-m', args.spec.message], {
      cwd: args.cwd,
    }).trim();
    git(
      [
        'update-ref',
        `refs/heads/${args.spec.name}`,
        commit,
        ...(args.force === true ? [] : [NullObject]),
      ],
      { cwd: args.cwd },
    );
    return { changed: changes.length, commit };
  } finally {
    rmSync(scratch, { force: true, recursive: true });
  }
};

/**
 * Defines the checkout, the source ref and the branches a build cuts together, in stack order.
 */
export interface BuildAllArgs {
  readonly cwd: string;
  /**
   * Whether a branch of the same name is replaced, where it is refused otherwise.
   */
  readonly force?: boolean;
  readonly source: string;
  readonly specs: readonly BranchSpec[];
}

/**
 * Cuts each branch of a stack in order, and leaves every branch as it was where one of them fails.
 *
 * A stacked branch starts from the one before it, so a failure partway through would leave a stack
 * that stops short and branch names the next run must force.
 *
 * @throws {DanglingReferencesError} If a file a branch takes names a path the branch would lack.
 *
 * @returns {BuiltBranch[]} The commit each branch now points at, in the order cut.
 */
export const buildBranches = ({
  cwd,
  force = false,
  source,
  specs,
}: BuildAllArgs): BuiltBranch[] => {
  const previous = new Map(
    specs.map(({ name }) => [
      name,
      gitOrNull(['rev-parse', '--verify', '--quiet', `refs/heads/${name}`], { cwd })?.trim() ??
        null,
    ]),
  );
  const built: BuiltBranch[] = [];
  try {
    for (const spec of specs) {
      built.push(buildBranch({ cwd, force, source, spec }));
    }
  } catch (error) {
    for (const { name } of specs.slice(0, built.length)) {
      const sha = previous.get(name) ?? null;
      git(
        sha === null
          ? ['update-ref', '-d', `refs/heads/${name}`]
          : ['update-ref', `refs/heads/${name}`, sha],
        { cwd },
      );
    }
    throw error;
  }
  return built;
};
