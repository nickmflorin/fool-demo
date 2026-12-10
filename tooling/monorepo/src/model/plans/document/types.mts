import type { Result } from '@tooling/lib/errors';

import type { PlanPage } from './plan-page.mts';
import type {
  PlanPart,
  PlanPhaseStatus,
  PlanScaffoldKind,
  PlanSequencingConflictKind,
} from '../../../config/plans.mts';
import type { RevisionFileOptions } from '../../rebase/types.mts';
import type { DateTime } from 'luxon';

/**
 * Defines the reads of a git tree that a plan's pages are read through.
 */
export interface IPlanTree {
  /**
   * Reads the text of the file at a path in a ref's tree, or null where git cannot read it, as for
   * a path that the tree does not hold.
   */
  getFileTextAt(options: RevisionFileOptions): null | string;
  /**
   * Lists the path of every file in a ref's tree, each relative to the repository root, or returns
   * an error where git cannot read the tree.
   */
  getTrackedPaths(ref: string): Result<readonly string[], Error>;
}

/**
 * Defines the plan path, the ref and the tree that {@link Plan.at} reads a plan from.
 */
export interface PlanAtOptions {
  readonly path: string;
  readonly ref: string;
  readonly tree: IPlanTree;
}

/**
 * Defines the id of a page's Today statement, which a verdict names it by.
 */
export type PlanStatementId = `${string}:today`;

/**
 * Defines a page's Today statement as an entry an agent judges.
 */
export interface PlanStatement {
  readonly id: PlanStatementId;
  readonly page: PlanPage;
  readonly text: string;
}

/**
 * Defines a request to scaffold one engineering-journal document.
 */
export interface PlanScaffoldRequest {
  readonly issue: null | number;
  readonly kind: PlanScaffoldKind;
  readonly now: DateTime;
  readonly parts: readonly PlanPart[];
  readonly slug: string;
  readonly title: string;
}

/**
 * Defines one page a scaffold writes, with the template it is copied from.
 */
export interface PlanScaffoldPage {
  readonly path: string;
  readonly template: string;
}

/**
 * Defines a list item nested under a plan item, with the lines its own text spans.
 */
export interface PlanSubItem {
  readonly endLine: number;
  readonly line: number;
  readonly text: string;
}

/**
 * Defines a plan item as a page scan finds it, before its occurrence among the page's items of
 * the same key is counted.
 */
export interface PlanItemDraft {
  readonly blockEndLine: number;
  readonly childIndent: number;
  readonly endLine: number;
  readonly indent: number;
  readonly isChecked: boolean;
  readonly line: number;
  /**
   * The list items that are direct children of the item, a nested checkbox excepted.
   */
  readonly nestedItems: readonly PlanSubItem[];
  readonly page: string;
  readonly pagePath: string;
  readonly section: null | string;
  /**
   * The text of every list item nested under the item at any depth, outside a nested checkbox.
   */
  readonly subItems: readonly string[];
  readonly text: string;
}

/**
 * Defines a list item nested under a plan item, with whether it is a direct child of the item.
 */
export interface PlanNestedLine {
  readonly isDirect: boolean;
  readonly subItem: PlanSubItem;
}

/**
 * Defines a scanned plan item with its occurrence among the page's items of the same key.
 */
export interface PlanItemOptions extends PlanItemDraft {
  readonly occurrence: number;
}

/**
 * Defines a markdown heading as a page scan reads it.
 */
export interface PlanHeading {
  readonly level: number;
  readonly text: string;
}

/**
 * Defines the lines a page scan searches for the list items nested under an item.
 */
export interface PlanLineRange {
  readonly from: number;
  readonly indent: number;
  readonly to: number;
}

/**
 * Defines the line a list item opens on, with the item's indent.
 */
export interface PlanLineStart {
  readonly indent: number;
  readonly index: number;
}

/**
 * Defines the sections a line of a plan page falls in.
 */
export interface PlanLineSections {
  /**
   * The level-two heading whose section holds the line, or null where no level-two heading opens
   * the section the line sits in.
   */
  readonly levelTwoSection: null | string;
  /**
   * The nearest heading above the line, at any level, or null above the page's first heading.
   */
  readonly section: null | string;
}

export interface PlanTableRow {
  readonly cells: readonly string[];
  readonly line: number;
}

export interface PlanTable {
  readonly header: readonly string[];
  readonly rows: readonly PlanTableRow[];
}

export interface PlanSourceLine {
  readonly line: number;
  readonly text: string;
}

/**
 * Defines a page's path beside the path of the plan it belongs to.
 */
export interface PlanPagePlacement {
  readonly pagePath: string;
  readonly planPath: string;
}

/**
 * Defines the lines a list item's own text spans, with the text its first line carries after its
 * marker.
 */
export interface PlanTextRange {
  readonly first: string;
  readonly from: number;
  readonly to: number;
}

/**
 * Defines one line of a plan page, read with the fenced code block it falls in.
 */
export interface PlanScanLine {
  readonly governing: string;
  readonly markdown: null | string;
  readonly original: string;
}

/**
 * Defines one plan page as it was read from its source.
 */
export interface PlanPageOptions {
  readonly path: string;
  readonly relativePath: string;
  readonly text: string;
}

/**
 * Defines a phase table row that links a phase page and states its status.
 */
export interface PlanPhaseRow {
  readonly line: number;
  readonly pagePath: string;
  readonly phaseId: string;
  readonly status: string;
  readonly statusColumn: number;
}

/**
 * Defines a phase row whose stated status differs from the status its page's items derive.
 */
export interface PlanStatusDrift {
  readonly derived: PlanPhaseStatus;
  readonly isRewritable: boolean;
  readonly row: PlanPhaseRow;
}

export interface PlanSequencingConflict {
  readonly kind: PlanSequencingConflictKind;
  readonly line: number;
  readonly page: string;
  readonly phase: string;
}

export interface PlanSequencedPhase {
  readonly issue: null | number;
  readonly line: number;
  readonly phase: string;
}

/**
 * Defines a phase a plan's phase table lists, with the page its row links.
 */
export interface PlanTablePhase extends PlanSequencedPhase {
  readonly pagePath: string;
}

/**
 * Defines a row of a plan's roadmap table, with the phase page its phase cell links where it links
 * one.
 */
export interface PlanRoadmapRow {
  readonly issue: null | number;
  readonly line: number;
  readonly pagePath: null | string;
  readonly phaseCell: string;
}

/**
 * Defines the pages a {@link Plan} is built from, and the plan's path.
 */
export interface PlanOptions {
  readonly pages: readonly PlanPage[];
  readonly path: string;
}

/**
 * Defines the plan path and the checkout root that {@link Plan.inWorkTree} reads a plan from.
 */
export interface PlanInWorkTreeOptions {
  readonly path: string;
  readonly root: string;
}

/**
 * Defines the page paths of a plan and how each page's text is read.
 */
export interface PlanPageSourceOptions {
  readonly pagePaths: readonly string[];
  readonly path: string;
  readonly textOf: (pagePath: string) => null | string;
}
