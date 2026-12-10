import type {
  MarkdownDocumentOptions,
  MarkdownListItem,
  MarkdownSection,
  MarkdownSectionMeasure,
  OpenItem,
  ScanState,
} from './types.mts';
import type { Result } from '../../errors/index.mts';

import { withoutFencedLines } from '../fences.mts';
import { collapsed, firstSentenceOf } from '../sentence.mts';

import { BlockReader } from './block-reader.mts';
import {
  CommentOpening,
  EveryIndent,
  HeadingClosing,
  HeadingPattern,
  LeadingTabs,
  ListMarkerPattern,
  MarkdownParseCode,
  NonTextBlock,
  SetextUnderline,
  StrongLead,
  StrongLeadEndsSentence,
  ThematicBreak,
  TrailingCarriageReturn,
} from './constants.mts';
import { MarkdownParseError } from './markdown-parse-error.mts';

/**
 * Holds a markdown document read into its title, the paragraphs of its lead before the first
 * level-2 heading, flat sections of list items, and the measurements of each section.
 *
 * Build one with {@link MarkdownDocument.read}, which skips a leading YAML frontmatter block and
 * returns its outcome as data, never throwing on content.
 */
export class MarkdownDocument {
  static readonly #InitialScan: ScanState = {
    afterBlank: false,
    error: null,
    hasSecondLevel: false,
    lead: [],
    lineIndex: 0,
    openComment: null,
    paragraph: [],
    section: { heading: null, items: [], level: 0 },
    sections: [],
    stack: [],
    title: null,
  };
  /**
   * The paragraphs that precede the first level-2 heading, each with its lines joined by a newline.
   */
  public readonly lead: readonly string[];
  /**
   * The flat sections of the document, in order, each a {@link MarkdownSection} holding its
   * heading, its level and its list items.
   */
  public readonly sections: readonly MarkdownSection[];
  /**
   * The text of the first level-1 heading, or null where the document has none.
   */
  public readonly title: null | string;

  /**
   * The {@link MarkdownSectionMeasure} of each section of the document, in document order, with a
   * leading section for the text that precedes the first heading.
   */
  public get sectionMeasures(): readonly MarkdownSectionMeasure[] {
    return this.#blocks.sections;
  }

  readonly #blocks: BlockReader;

  public constructor({ lead, sections, text, title }: MarkdownDocumentOptions) {
    this.lead = lead;
    this.sections = sections;
    this.title = title;
    this.#blocks = BlockReader.of(text);
  }

  /**
   * Reads a markdown text into a {@link MarkdownDocument}, skipping a leading YAML frontmatter
   * block and ignoring fenced code.
   *
   * Returns a {@link MarkdownParseError} in the {@link Result}, never a throw, for a comment that
   * is never closed or for a setext heading, which the reader does not support.
   */
  public static read(text: string): Result<MarkdownDocument, MarkdownParseError> {
    const lines = withoutFencedLines(text, { fill: 'empty' }).split('\n');
    const skipped = BlockReader.frontmatterLengthOf(lines);
    const outcome = MarkdownDocument.#finish(
      lines
        .map((line, index) => (index < skipped ? '' : line))
        .reduce(MarkdownDocument.#step, MarkdownDocument.#InitialScan),
    );
    return outcome.error === undefined
      ? { data: new MarkdownDocument({ ...outcome.data, text }) }
      : { error: outcome.error };
  }

  static #closeBlocks(state: ScanState, indent: number): ScanState {
    return MarkdownDocument.#closeItemsAbove(MarkdownDocument.#closeParagraph(state), indent);
  }

  static #closeItemsAbove(state: ScanState, indent: number): ScanState {
    const top = state.stack.at(-1);
    return top !== undefined && top.offset > indent
      ? MarkdownDocument.#closeItemsAbove(MarkdownDocument.#popItem(state, top), indent)
      : state;
  }

  static #closeParagraph(state: ScanState): ScanState {
    return state.paragraph.length === 0
      ? state
      : {
          ...state,
          lead: state.hasSecondLevel ? state.lead : [...state.lead, state.paragraph.join('\n')],
          paragraph: [],
        };
  }

  static #finish(
    scanned: ScanState,
  ): Result<Omit<MarkdownDocumentOptions, 'text'>, MarkdownParseError> {
    const closed = MarkdownDocument.#closeBlocks(scanned, EveryIndent);
    const error =
      closed.error ??
      (closed.openComment === null
        ? null
        : new MarkdownParseError({
            code: MarkdownParseCode.Malformed,
            path: ['lines', closed.openComment],
          }));
    return error === null
      ? {
          data: {
            lead: closed.lead,
            sections: MarkdownDocument.#sectionsWithCurrent(closed),
            title: closed.title,
          },
        }
      : { error };
  }

  static #headingApplied(state: ScanState, heading: RegExpExecArray): ScanState {
    const level = BlockReader.captureOf(heading, 1).length;
    const text = BlockReader.captureOf(heading, 2).replace(HeadingClosing, '').trim();
    const closed = { ...MarkdownDocument.#closeBlocks(state, EveryIndent), afterBlank: false };
    if (level === 1) {
      return closed.title === null ? { ...closed, title: text } : closed;
    }
    return {
      ...closed,
      hasSecondLevel: closed.hasSecondLevel || level === 2,
      section: { heading: text, items: [], level },
      sections: MarkdownDocument.#sectionsWithCurrent(closed),
    };
  }

  static #indentOf(line: string): number {
    return line.length - line.trimStart().length;
  }

  static #itemOf(open: OpenItem): MarkdownListItem {
    const text = collapsed(open.lines.join(' '));
    const strongLead = StrongLead.exec(text)?.at(0) ?? null;
    return {
      firstSentence:
        strongLead !== null && StrongLeadEndsSentence.test(strongLead)
          ? strongLead
          : firstSentenceOf(text),
      items: open.children,
      strongLead,
      text,
    };
  }

  static #itemOpened(state: ScanState, marker: RegExpExecArray): ScanState {
    const indent = BlockReader.captureOf(marker, 1).length;
    const spaces = BlockReader.captureOf(marker, 3).length;
    const closed = MarkdownDocument.#closeBlocks(state, indent);
    return {
      ...closed,
      afterBlank: false,
      stack: [
        ...closed.stack,
        {
          children: [],
          lines: [BlockReader.captureOf(marker, 4)],
          offset:
            indent +
            BlockReader.captureOf(marker, 2).length +
            (spaces === 0 || spaces > 4 ? 1 : spaces),
        },
      ],
    };
  }

  static #lineApplied(state: ScanState, line: string): ScanState {
    if (state.error !== null) {
      return state;
    }
    if (state.openComment !== null) {
      return line.includes('-->') ? { ...state, openComment: null } : state;
    }
    if (CommentOpening.test(line)) {
      return line.includes('-->') ? state : { ...state, openComment: state.lineIndex };
    }
    if (line.trim() === '') {
      return { ...MarkdownDocument.#closeParagraph(state), afterBlank: true };
    }
    const heading = HeadingPattern.exec(line);
    if (heading !== null) {
      return MarkdownDocument.#headingApplied(state, heading);
    }
    if (state.stack.length === 0 && state.paragraph.length > 0 && SetextUnderline.test(line)) {
      return {
        ...state,
        error: new MarkdownParseError({
          code: MarkdownParseCode.UnsupportedConstruct,
          path: ['lines', state.lineIndex],
        }),
      };
    }
    if (ThematicBreak.test(line) || NonTextBlock.test(line)) {
      return {
        ...MarkdownDocument.#closeBlocks(state, MarkdownDocument.#indentOf(line)),
        afterBlank: false,
      };
    }
    const marker = ListMarkerPattern.exec(line);
    return marker === null
      ? MarkdownDocument.#textApplied(state, line)
      : MarkdownDocument.#itemOpened(state, marker);
  }

  static #normalized(line: string): string {
    return line
      .replace(TrailingCarriageReturn, '')
      .replace(LeadingTabs, tabs => '    '.repeat(tabs.length));
  }

  static #popItem(state: ScanState, top: OpenItem): ScanState {
    const rest = state.stack.slice(0, -1);
    const parent = rest.at(-1);
    return parent === undefined
      ? {
          ...state,
          section: {
            ...state.section,
            items: [...state.section.items, MarkdownDocument.#itemOf(top)],
          },
          stack: rest,
        }
      : {
          ...state,
          stack: [
            ...rest.slice(0, -1),
            { ...parent, children: [...parent.children, MarkdownDocument.#itemOf(top)] },
          ],
        };
  }

  static #sectionsWithCurrent(state: ScanState): readonly MarkdownSection[] {
    return state.section.heading === null && state.section.items.length === 0
      ? state.sections
      : [...state.sections, state.section];
  }

  static #step(this: void, state: ScanState, line: string): ScanState {
    return {
      ...MarkdownDocument.#lineApplied(state, MarkdownDocument.#normalized(line)),
      lineIndex: state.lineIndex + 1,
    };
  }

  static #textApplied(state: ScanState, line: string): ScanState {
    const base = state.afterBlank
      ? MarkdownDocument.#closeItemsAbove(state, MarkdownDocument.#indentOf(line))
      : state;
    const top = base.stack.at(-1);
    return top === undefined
      ? { ...base, afterBlank: false, paragraph: [...base.paragraph, line.trim()] }
      : {
          ...base,
          afterBlank: false,
          stack: [...base.stack.slice(0, -1), { ...top, lines: [...top.lines, line.trim()] }],
        };
  }
}
