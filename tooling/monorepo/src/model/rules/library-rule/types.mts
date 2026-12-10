import type { ILibraryRule, LibraryRuleLocation } from '../types.mts';

/**
 * Defines what a rule is built over besides its markdown and its location.
 */
export interface LibraryRuleOptions {
  /**
   * The checkout the rule's file, its wiki page and its mirror are read from, or null for a rule
   * built from markdown alone.
   *
   * @default null
   */
  readonly root?: null | string;
  readonly rules?: (() => readonly ILibraryRule[]) | null;
}

export type RuleCorpusLocation = Pick<LibraryRuleLocation, 'corpus' | 'stem'>;
