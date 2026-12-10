import { Paths } from '../../config/paths.mts';

/**
 * Defines the keys of the three rule trees, in the order the parity checker walks and reports them.
 */
export const RuleTreeKeys = ['instructions', 'rules', 'wiki'] as const;

/**
 * Defines the key of one rule tree, as error messages spell it.
 */
export type RuleTreeKey = (typeof RuleTreeKeys)[number];

/**
 * Defines where one tree sits and what its files are called.
 */
export interface RuleTreeSpec {
  /**
   * The tree's repository-relative directory.
   */
  readonly dir: string;
  /**
   * The text a stem gains to become a real path, and the whole reason the trees can be compared.
   */
  readonly suffix: string;
}

/**
 * Defines the three trees, keyed by the name used in error messages.
 *
 * The tree `rules` is the library rather than the index: the index holds symlinks into it at the
 * same stem, so a walk over the library sees every rule whether or not it attaches on read, and the
 * index is checked against the library rather than walked as a tree of its own.
 */
export const RuleTrees = {
  instructions: { dir: Paths.github.instructions.path, suffix: '.instructions.md' },
  rules: { dir: Paths['rule-library'].path, suffix: '.md' },
  wiki: { dir: Paths.docs.practices.path, suffix: '.md' },
} as const satisfies Record<RuleTreeKey, RuleTreeSpec>;

/**
 * Defines where the generated requirements cards sit and what their files are called.
 */
export const CardTree = { dir: Paths['rule-cards'].path, suffix: '.md' } as const;

/**
 * Defines the path a stem takes in the card tree, relative to the repository root.
 *
 * @template Stem The stem, which a caller holding only a `string` leaves as `string`.
 */
export type CardPath<Stem extends string = string> =
  `${typeof CardTree.dir}/${Stem}${typeof CardTree.suffix}`;

/**
 * Defines the path a stem takes in one tree, relative to the repository root.
 *
 * @template Tree The tree the stem sits in.
 * @template Stem The stem, which a caller holding only a `string` leaves as `string`.
 */
export type TreePath<
  Tree extends RuleTreeKey,
  Stem extends string = string,
> = `${(typeof RuleTrees)[Tree]['dir']}/${Stem}${(typeof RuleTrees)[Tree]['suffix']}`;

/**
 * Defines the path of a stem's symlink in the index the harness scans, relative to the repository
 * root.
 *
 * The index holds one symlink per rule that attaches on read, at the rule's own stem, pointing into
 * the library.
 *
 * @template Stem The stem, which a caller holding only a `string` leaves as `string`.
 */
export type IndexPath<Stem extends string = string> = `${typeof Paths.rules.path}/${Stem}.md`;
