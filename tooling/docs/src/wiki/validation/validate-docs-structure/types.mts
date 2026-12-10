import type { IRepository } from '@tooling/monorepo/model';

/**
 * Defines what one walk of the working tree collected.
 */
export interface RepositoryWalk {
  /**
   * Every CLAUDE.md and SKILL.md, relative to the root.
   */
  readonly docs: readonly string[];
  /**
   * Every symlink, relative to the root.
   */
  readonly links: readonly string[];
  /**
   * Every markdown page that is not a symlink, relative to the root.
   */
  readonly pages: readonly string[];
  /**
   * Every markdown page under `.claude/skills/` other than a SKILL.md, relative to the root.
   */
  readonly skillPages: readonly string[];
}

/**
 * Defines what one pass of the validator found.
 */
export interface ValidationResult {
  readonly errors: readonly string[];
  /**
   * The rows, directories and links passed over rather than judged, each with its reason.
   */
  readonly notes: readonly string[];
}

/**
 * Defines what every documentation check reads: the repository, and one walk of it shared by every
 * check a run selects.
 */
export interface CheckInput {
  readonly repository: IRepository;
  readonly walk: RepositoryWalk;
}
