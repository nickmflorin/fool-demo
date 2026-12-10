import type { PlanSurface } from '../../../config/rules.mts';
import type { RuleTreeKey, TreePath } from '../trees.mts';
import type { RulePaths, SeverityDeclaration } from '../types.mts';

import { Paths } from '../../../config/paths.mts';
import {
  PlanSurfaceDirectories,
  PlanSurfaces,
  ReviewFocusStem,
  RuleGenre,
} from '../../../config/rules.mts';
import { CardTree, RuleTrees } from '../trees.mts';

import { DefaultSeverityByGenre, RuleStemTrees } from './constants.mts';
import { treeOffsetOf } from './stems.mts';

/**
 * Holds a rule's stem, its library-relative path without the suffix, and answers what the stem
 * alone decides.
 */
export class RuleStem {
  readonly #value: string;

  private constructor(value: string) {
    this.#value = value;
  }

  /**
   * The genre the stem's position in the library gives the rule: a lens under the review-focus
   * directory, and a rule anywhere else.
   */
  public get genre(): RuleGenre {
    return this.#value.startsWith(`${ReviewFocusStem}/`) ? RuleGenre.Lens : RuleGenre.Rule;
  }

  public get isLens(): boolean {
    return this.genre === RuleGenre.Lens;
  }

  /**
   * The stem with the library file suffix appended.
   */
  public get libraryRelativePath(): string {
    return `${this.#value}${RuleTrees.rules.suffix}`;
  }

  /**
   * The paths the stem takes in the index, the library, the Copilot mirror and the wiki.
   */
  public get paths(): RulePaths {
    return {
      index: `${Paths.rules.path}/${this.#value}.md`,
      library: this.pathIn('rules'),
      mirror: this.pathIn('instructions'),
      wiki: this.pathIn('wiki'),
    };
  }

  /**
   * The plan surface whose library directories the stem sits under, or undefined where it sits
   * under none.
   */
  public get planSurface(): PlanSurface | undefined {
    return PlanSurfaces.find(surface =>
      PlanSurfaceDirectories[surface].some(directory => this.#value.startsWith(directory)),
    );
  }

  public static of(stem: string): RuleStem {
    return new RuleStem(stem);
  }

  /**
   * Resolves the stem a card file's repository-relative path names, or null where the path is not a
   * card file.
   */
  public static ofCardPath(repoPath: string): null | string {
    return repoPath.startsWith(`${CardTree.dir}/`) && repoPath.endsWith(CardTree.suffix)
      ? repoPath.slice(CardTree.dir.length + 1, -CardTree.suffix.length)
      : null;
  }

  /**
   * Resolves the stem a library file's or a card file's repository-relative path names, or null
   * where the path is neither.
   */
  public static ofLibraryOrCardPath(repoPath: string): null | string {
    const tree = [RuleTrees.rules, CardTree].find(
      ({ dir, suffix }) => repoPath.startsWith(`${dir}/`) && repoPath.endsWith(suffix),
    );
    return tree === undefined ? null : repoPath.slice(tree.dir.length + 1, -tree.suffix.length);
  }

  /**
   * Resolves the stem a path inside any rule tree names, or null where the path is in none.
   */
  public static ofTreePath(path: string): null | string {
    const anchored = `/${path}`;
    for (const { dir, suffix } of RuleStemTrees) {
      const at = treeOffsetOf(path, dir);
      if (at !== -1 && path.endsWith(suffix)) {
        return anchored.slice(at + dir.length + 2, -suffix.length);
      }
    }
    return null;
  }

  /**
   * Resolves the severity the stem's genre gives a rule that governs the paths.
   */
  public defaultSeverity(paths: readonly string[]): SeverityDeclaration {
    return DefaultSeverityByGenre[this.genre](paths);
  }

  /**
   * Builds the stem's path in one rule tree.
   */
  public pathIn<Tree extends RuleTreeKey>(tree: Tree): TreePath<Tree> {
    return `${RuleTrees[tree].dir}/${this.#value}${RuleTrees[tree].suffix}` as TreePath<Tree>;
  }
}
