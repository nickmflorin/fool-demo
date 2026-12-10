import picomatch from 'picomatch';

interface RuleMatcherOptions {
  /**
   * The globs a matching path must not match, a rule's `excludePaths`.
   *
   * Claude Code's read attachment and Copilot's `applyTo` cannot subtract a glob, so only the
   * readers that compose the matcher honor the exclusion.
   */
  readonly excluded?: readonly string[];
}

/**
 * Compiles one or more rule globs into a predicate over repository-relative paths.
 *
 * Every reader of a rule's `paths` composes this rather than constructing its own: two `picomatch`
 * calls disagreeing on `dot` decide every rule globbed at `.github/**` or `.husky/**` differently,
 * and neither call fails when they do.
 *
 * @param {readonly string[] | string} globs The globs a path must match, a rule's `paths`.
 * @param {RuleMatcherOptions} [options] The exclusions applied to the match.
 */
export const ruleMatcher = (
  globs: readonly string[] | string,
  { excluded = [] }: RuleMatcherOptions = {},
): ((path: string) => boolean) =>
  picomatch(typeof globs === 'string' ? globs : [...globs], { dot: true, ignore: [...excluded] });

/**
 * Reports whether a glob names no folder: every segment before the last is `**`.
 */
export const isFolderlessGlob = (glob: string): boolean =>
  glob
    .split('/')
    .slice(0, -1)
    .every(segment => segment === '**');

/**
 * Lists the globs that name no folder, every segment before the last being `**`, compiled against a
 * bare file name.
 *
 * A markdown code block has a file type and no path, so only such a glob can match one: a folder in
 * a glob is a scope the block cannot be placed in, and dropping it would hold every block of the
 * type on a rule written for one workspace.
 *
 * @param {readonly string[]} globs A rule's `paths`.
 * @param {RuleMatcherOptions} [options] The exclusions applied to the match.
 *
 * @returns {((fileName: string) => boolean)[]} One predicate per glob that names no folder.
 */
export const folderlessMatchers = (
  globs: readonly string[],
  { excluded = [] }: RuleMatcherOptions = {},
): ((fileName: string) => boolean)[] =>
  globs
    .filter(isFolderlessGlob)
    .map(glob =>
      picomatch(glob.slice(glob.lastIndexOf('/') + 1), { dot: true, ignore: [...excluded] }),
    );
