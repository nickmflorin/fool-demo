import { filesAtRevisions, gitOrNull } from '@tooling/github/git';
import type { JsdocBlock } from '@tooling/monorepo/model';
import { isCheckedFile, parseJsdocBlocks } from '@tooling/monorepo/model';

/**
 * Keys a block by the kind of declaration it sits over and its text.
 *
 * The kind belongs to the key because a sentence that fits a component says something else over a
 * type, so a block reused over another kind of declaration is new wording.
 *
 * @returns {string} The key two blocks share only where both the kind and the text match.
 */
export const blockKeyOf = (block: JsdocBlock): string => `${block.kind}\n${block.text.join('\n')}`;

/**
 * Defines the checkout and the ref a change is measured from.
 */
export interface CarriedBlocksRange {
  /**
   * The keys of the blocks the change touched, which are the only keys the lookup can return.
   */
  readonly among: ReadonlySet<string>;
  /**
   * The absolute root of the checkout.
   */
  readonly root: string;
  /**
   * The ref the working tree is compared with: `HEAD` for the uncommitted change, and the branch
   * point for a whole branch.
   */
  readonly since: string;
}

/**
 * Collects the keys, among the given ones, of the blocks a ref holds in a file the working tree
 * changed or deleted since it.
 *
 * A block whose key is among them was written before the change and has only moved: a file split in
 * two pairs with no rename, so every block of the new files would otherwise be judged as new
 * wording, and a pure move would fail on prose nobody touched.
 *
 * The ref's files are read in one batch, and only a file whose text holds a sought block's opening
 * line is parsed: while a merge is in progress the change since `HEAD` is the whole of the other
 * branch, which can run to thousands of files.
 *
 * @returns {ReadonlySet<string>} The block keys, empty where git cannot list the changes.
 */
export const carriedBlockKeysSince = ({
  among,
  root,
  since,
}: CarriedBlocksRange): ReadonlySet<string> => {
  if (among.size === 0) {
    return new Set();
  }
  const openings = [...among].map(key => key.split('\n').slice(1, 2).join(''));
  const files = (
    gitOrNull(['diff', '--name-only', '--no-renames', '--diff-filter=DM', since], { cwd: root }) ??
    ''
  )
    .split('\n')
    .filter(name => name !== '' && isCheckedFile(name));
  return new Set(
    filesAtRevisions(
      root,
      files.map(path => ({ path, revision: since })),
    ).flatMap(({ content, path }) =>
      content === null || !openings.some(opening => content.includes(opening))
        ? []
        : parseJsdocBlocks(content, { isTsx: path.endsWith('.tsx') })
            .map(blockKeyOf)
            .filter(key => among.has(key)),
    ),
  );
};

/**
 * Defines the checkout and the refs a change is measured from, where it has more than one.
 */
export interface CarriedBlocksFromAnyRange {
  /**
   * The keys of the blocks the change touched, which are the only keys the lookup can return.
   */
  readonly among: ReadonlySet<string>;
  /**
   * The absolute root of the checkout.
   */
  readonly root: string;
  /**
   * The refs the working tree is compared with, one per parent the commit will have.
   */
  readonly since: readonly string[];
}

/**
 * Collects the key of every block that any of several refs holds in a file the working tree changed
 * or deleted since it.
 *
 * During a merge, a block that either parent already holds came in from that parent's branch and
 * was not newly written. The result is the union of {@link carriedBlockKeysSince} over each ref.
 *
 * @returns {ReadonlySet<string>} The block keys, empty where git cannot list the changes.
 */
export const carriedBlockKeysSinceAny = ({
  among,
  root,
  since,
}: CarriedBlocksFromAnyRange): ReadonlySet<string> =>
  new Set(since.flatMap(commit => [...carriedBlockKeysSince({ among, root, since: commit })]));
