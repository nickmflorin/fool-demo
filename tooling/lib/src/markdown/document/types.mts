import type { MarkdownParseCode } from './constants.mts';
import type { MarkdownParseError } from './markdown-parse-error.mts';
import type { ToolingErrorConfig } from '../../errors/index.mts';

/**
 * Defines one step of a path into a markdown document: a string key or a numeric index.
 */
export type MarkdownPathSegment = number | string;

/**
 * Defines the code and the location a {@link MarkdownParseError} carries.
 */
export interface MarkdownParseErrorConfig extends ToolingErrorConfig {
  readonly code: MarkdownParseCode;
  readonly path: readonly MarkdownPathSegment[];
}

/**
 * Defines a list item as its collapsed text, its leading bold run, its first sentence and the items
 * nested beneath it.
 *
 * The leading bold run is null when the item does not open on one.
 */
export interface MarkdownListItem {
  readonly firstSentence: string;
  readonly items: readonly MarkdownListItem[];
  readonly strongLead: null | string;
  readonly text: string;
}

/**
 * Defines the list items that sit directly under one heading of level 2 to 6, or under the
 * preamble, whose heading is null and whose level is 0.
 */
export interface MarkdownSection {
  readonly heading: null | string;
  readonly items: readonly MarkdownListItem[];
  readonly level: number;
}

/**
 * Defines the options a {@link MarkdownDocument} is constructed with.
 */
export interface MarkdownDocumentOptions {
  readonly lead: readonly string[];
  readonly sections: readonly MarkdownSection[];
  readonly text: string;
  readonly title: null | string;
}

export interface MarkdownTextMeasure {
  readonly sentenceCount: number;
  readonly text: string;
}

export interface MarkdownSectionMeasure {
  readonly headingPath: readonly string[];
  readonly items: readonly MarkdownTextMeasure[];
  readonly longestParagraphRun: number;
  readonly paragraphs: readonly MarkdownTextMeasure[];
  readonly subheadingFollowsDirectly: boolean;
}

export interface BlockHeading {
  readonly level: number;
  readonly text: string;
}

export interface BlockLine {
  readonly isFenced: boolean;
  readonly text: string;
}

export interface OpenBlockItem {
  readonly lines: readonly string[];
  readonly offset: number;
}

export interface BlockScan {
  readonly afterBlank: boolean;
  readonly headings: readonly BlockHeading[];
  readonly openComment: boolean;
  readonly paragraph: readonly string[];
  readonly pendingLevel: null | number;
  readonly run: number;
  readonly section: MarkdownSectionMeasure;
  readonly sections: readonly MarkdownSectionMeasure[];
  readonly stack: readonly OpenBlockItem[];
}

export interface OpenItem {
  readonly children: readonly MarkdownListItem[];
  readonly lines: readonly string[];
  readonly offset: number;
}

export interface ScanState {
  readonly afterBlank: boolean;
  readonly error: MarkdownParseError | null;
  readonly hasSecondLevel: boolean;
  readonly lead: readonly string[];
  readonly lineIndex: number;
  readonly openComment: null | number;
  readonly paragraph: readonly string[];
  readonly section: MarkdownSection;
  readonly sections: readonly MarkdownSection[];
  readonly stack: readonly OpenItem[];
  readonly title: null | string;
}
