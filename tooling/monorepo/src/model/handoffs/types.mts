import type { Handoff } from './handoff.mts';

/**
 * Defines what a handoff carries: its frontmatter fields, its title and the lines of each section.
 */
export interface HandoffContent {
  /**
   * The branch the handoff names, or `null` where it names none.
   */
  readonly branch: null | string;
  /**
   * The time the handoff was created.
   */
  readonly created: string;
  /**
   * The lines of the Done section.
   */
  readonly done: readonly string[];
  /**
   * The lines of the Gotchas section.
   */
  readonly gotchas: readonly string[];
  /**
   * The lines of the Next section.
   */
  readonly next: readonly string[];
  /**
   * The lines of the Open Decisions section.
   */
  readonly openDecisions: readonly string[];
  /**
   * The pull request the handoff names, or `null` where it names none.
   */
  readonly pullRequest: null | string;
  /**
   * The lines of the Read First section.
   */
  readonly readFirst: readonly string[];
  /**
   * The root of the repository the handoff names.
   */
  readonly repository: string;
  /**
   * The title that follows `Handoff:` in the handoff's heading.
   */
  readonly title: string;
  /**
   * The topic the handoff's file is named for, before it is reduced to a slug.
   */
  readonly topic: string;
  /**
   * The worktree the handoff names, or `null` where it names none.
   */
  readonly worktree: null | string;
}

/**
 * Defines where the handoff store saved a handoff.
 */
export interface HandoffPlacement {
  readonly path: string;
  /**
   * The name of the handoff's file, without its extension.
   */
  readonly slug: string;
}

/**
 * Defines what the handoff store takes to save a handoff.
 */
export interface AddHandoffOptions {
  /**
   * The date that opens the handoff's slug.
   */
  readonly date: string;
  readonly handoff: Handoff;
}
