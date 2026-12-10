import type { Result } from '@tooling/lib/errors';
import type { MarkdownSectionMeasure } from '@tooling/lib/markdown';

import type { SectionStructureKind } from '../../../config/section-structure.mts';
import type { UnparsedPageError } from '../../../errors/index.mts';

/**
 * Defines one section-structure test: what it finds in a section, and how a finding of it is
 * worded.
 */
export interface SectionStructureCheck {
  /**
   * The measure of each breach of the test a section holds, empty where it holds none.
   */
  readonly breachesOf: (section: MarkdownSectionMeasure) => readonly number[];
  readonly describe: (measure: number) => string;
}

/**
 * Defines what a section-structure finding is built from.
 */
export interface SectionStructureFindingOptions {
  readonly headingPath: readonly string[];
  readonly kind: SectionStructureKind;
  readonly measure: number;
  readonly path: string;
}

/**
 * Defines a markdown text and the repository-relative path it is read as.
 */
export interface SectionStructureDocumentSource {
  readonly path: string;
  readonly text: string;
}

/**
 * Defines a page by its repository-relative path, the base revision its findings are counted
 * against and the path it had at that revision.
 */
export interface SectionStructurePageLocation {
  readonly base: string;
  /**
   * The path the page had at the base revision, equal to its current path where it was not moved.
   */
  readonly basePath: string;
  readonly path: string;
}

/**
 * Defines one breach of a section-structure test in a section of a page.
 */
export interface ISectionStructureFinding {
  /**
   * The headings below level 1 that lead to the section, outermost first, empty for text under no
   * heading or a level-1 heading alone.
   */
  readonly headingPath: readonly string[];
  /**
   * The identity a finding keeps between the base revision and the change: its kind and its heading
   * path.
   */
  readonly key: string;
  readonly kind: SectionStructureKind;
  /**
   * The line that reports the finding, naming the page, the section and the breach.
   */
  readonly line: string;
  readonly measure: number;
  readonly path: string;
}

/**
 * Defines a changed markdown page and the findings its change introduced.
 */
export interface ISectionStructurePage {
  /**
   * The lines that report the page's findings, or the one line that reports why it cannot be
   * parsed.
   */
  readonly defectLines: readonly string[];
  readonly findings: Result<readonly ISectionStructureFinding[], UnparsedPageError>;
  readonly path: string;
}

/**
 * Defines the changed markdown pages the section-structure rule governs.
 */
export interface ISectionStructurePages {
  readonly defectLines: readonly string[];
  readonly members: readonly ISectionStructurePage[];
}
