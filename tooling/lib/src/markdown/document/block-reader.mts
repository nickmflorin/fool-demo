import type {
  BlockLine,
  BlockScan,
  MarkdownSectionMeasure,
  MarkdownTextMeasure,
  OpenBlockItem,
} from './types.mts';

import { FenceLineKind, fenceLineKindsOf } from '../fences.mts';
import { collapsed } from '../sentence.mts';

import {
  AbbreviationEnd,
  Autolink,
  BareUrl,
  CodeSpan,
  CodeSpanPlaceholder,
  CommentClosingMark,
  CommentOpeningMark,
  EmphasisMarks,
  EveryIndent,
  FrontmatterFence,
  HeadingClosing,
  HeadingPattern,
  HtmlBlock,
  InlineComment,
  InlineLink,
  LeadingTabs,
  ListMarkerPattern,
  QuoteLine,
  SentenceEnd,
  TableRow,
  ThematicBreak,
  TrailingCarriageReturn,
  WordCharacter,
} from './constants.mts';

/**
 * Measures the sections of a markdown text: the sentences each paragraph and list item holds, the
 * paragraphs that run in a row, and whether a subheading follows a section's heading directly.
 */
export class BlockReader {
  static readonly #InitialScan: BlockScan = {
    afterBlank: false,
    headings: [],
    openComment: false,
    paragraph: [],
    pendingLevel: null,
    run: 0,
    section: BlockReader.#sectionUnder([]),
    sections: [],
    stack: [],
  };

  /**
   * The measurements of each section of the text, in document order.
   */
  public get sections(): readonly MarkdownSectionMeasure[] {
    const lines = this.#text.split('\n');
    const kinds = fenceLineKindsOf(this.#text);
    const skipped = BlockReader.frontmatterLengthOf(lines);
    return BlockReader.#finish(
      lines.slice(skipped).reduce(
        (state, line, index) =>
          BlockReader.#lineApplied(state, {
            isFenced: kinds.at(index + skipped) !== FenceLineKind.None,
            text: BlockReader.#normalized(line),
          }),
        BlockReader.#InitialScan,
      ),
    );
  }

  readonly #text: string;

  private constructor(text: string) {
    this.#text = text;
  }

  /**
   * Returns the text a regular expression match captured in a group, or an empty string where the
   * group took no part in the match.
   */
  public static captureOf(match: RegExpExecArray, group: number): string {
    return match.at(group) ?? '';
  }

  /**
   * Returns how many leading lines make up a YAML frontmatter block, closing fence included, or
   * zero where the lines open with none or the opening fence is never closed.
   */
  public static frontmatterLengthOf(lines: readonly string[]): number {
    if (lines.at(0)?.trim() !== FrontmatterFence) {
      return 0;
    }
    const closing = lines.findIndex((line, index) => index > 0 && line.trim() === FrontmatterFence);
    return closing === -1 ? 0 : closing + 1;
  }

  /**
   * Builds a reader over a markdown text, which is measured only when {@link BlockReader.sections}
   * is first read.
   */
  public static of(text: string): BlockReader {
    return new BlockReader(text);
  }

  static #contentApplied(state: BlockScan, line: string): BlockScan {
    if (line.trim() === '') {
      return { ...BlockReader.#paragraphClosed(state), afterBlank: true };
    }
    const heading = HeadingPattern.exec(line);
    if (heading !== null) {
      return BlockReader.#headingApplied(state, heading);
    }
    const closed = BlockReader.#itemsClosedAbove(
      BlockReader.#paragraphClosed(state),
      BlockReader.#indentOf(line),
    );
    if (ThematicBreak.test(line) || HtmlBlock.test(line)) {
      return { ...closed, afterBlank: false };
    }
    if (TableRow.test(line) || QuoteLine.test(line)) {
      return { ...BlockReader.#runBroken(closed), afterBlank: false, pendingLevel: null };
    }
    const marker = ListMarkerPattern.exec(line);
    return marker === null
      ? BlockReader.#textApplied(state, line)
      : BlockReader.#itemOpened(state, marker);
  }

  static #fencedApplied(state: BlockScan): BlockScan {
    return {
      ...BlockReader.#runBroken(BlockReader.#paragraphClosed(state)),
      afterBlank: false,
      pendingLevel: null,
    };
  }

  static #finish(state: BlockScan): readonly MarkdownSectionMeasure[] {
    const closed = BlockReader.#sectionClosed(state);
    return [...closed.sections, closed.section];
  }

  static #headingApplied(state: BlockScan, heading: RegExpExecArray): BlockScan {
    const level = BlockReader.captureOf(heading, 1).length;
    const title = BlockReader.captureOf(heading, 2);
    const closed = BlockReader.#sectionClosed(state);
    const parented =
      closed.pendingLevel !== null && level > closed.pendingLevel
        ? { ...closed, section: { ...closed.section, subheadingFollowsDirectly: true } }
        : closed;
    if (level === 1 && parented.section.headingPath.length === 0) {
      return { ...parented, afterBlank: false, headings: [], pendingLevel: null };
    }
    const headings =
      level === 1
        ? []
        : [
            ...parented.headings.filter(open => open.level < level),
            { level, text: title.replace(HeadingClosing, '').trim() },
          ];
    return {
      ...parented,
      afterBlank: false,
      headings,
      pendingLevel: level === 1 ? null : level,
      section: BlockReader.#sectionUnder(headings.map(open => open.text)),
      sections: [...parented.sections, parented.section],
    };
  }

  static #indentOf(line: string): number {
    return line.length - line.trimStart().length;
  }

  static #itemClosed(state: BlockScan, top: OpenBlockItem): BlockScan {
    return {
      ...state,
      section: {
        ...state.section,
        items: [...state.section.items, BlockReader.#measureOf(top.lines)],
      },
      stack: state.stack.slice(0, -1),
    };
  }

  static #itemOpened(state: BlockScan, marker: RegExpExecArray): BlockScan {
    const indent = BlockReader.captureOf(marker, 1);
    const bullet = BlockReader.captureOf(marker, 2);
    const spaces = BlockReader.captureOf(marker, 3);
    const text = BlockReader.captureOf(marker, 4);
    const closed = BlockReader.#itemsClosedAbove(
      BlockReader.#runBroken(BlockReader.#paragraphClosed(state)),
      indent.length,
    );
    return {
      ...closed,
      afterBlank: false,
      pendingLevel: null,
      stack: [
        ...closed.stack,
        {
          lines: [text],
          offset:
            indent.length +
            bullet.length +
            (spaces.length === 0 || spaces.length > 4 ? 1 : spaces.length),
        },
      ],
    };
  }

  static #itemsClosedAbove(state: BlockScan, indent: number): BlockScan {
    const top = state.stack.at(-1);
    return top !== undefined && top.offset > indent
      ? BlockReader.#itemsClosedAbove(BlockReader.#itemClosed(state, top), indent)
      : state;
  }

  static #lineApplied(state: BlockScan, line: BlockLine): BlockScan {
    if (line.isFenced) {
      return BlockReader.#fencedApplied(state);
    }
    if (!state.openComment) {
      return BlockReader.#visibleApplied(state, line.text);
    }
    const closing = line.text.indexOf(CommentClosingMark);
    if (closing === -1) {
      return state;
    }
    const rest = line.text.slice(closing + CommentClosingMark.length);
    return rest.trim() === ''
      ? { ...state, openComment: false }
      : BlockReader.#visibleApplied({ ...state, openComment: false }, rest);
  }

  static #measureOf(lines: readonly string[]): MarkdownTextMeasure {
    const text = lines.join(' ');
    return { sentenceCount: BlockReader.#sentenceCountOf(text), text: collapsed(text) };
  }

  static #normalized(line: string): string {
    return line
      .replace(TrailingCarriageReturn, '')
      .replace(LeadingTabs, tabs => '    '.repeat(tabs.length));
  }

  static #paragraphClosed(state: BlockScan): BlockScan {
    return state.paragraph.length === 0
      ? state
      : {
          ...state,
          paragraph: [],
          pendingLevel: null,
          run: state.run + 1,
          section: {
            ...state.section,
            paragraphs: [...state.section.paragraphs, BlockReader.#measureOf(state.paragraph)],
          },
        };
  }

  static #runBroken(state: BlockScan): BlockScan {
    return state.run === 0
      ? state
      : {
          ...state,
          run: 0,
          section: {
            ...state.section,
            longestParagraphRun: Math.max(state.section.longestParagraphRun, state.run),
          },
        };
  }

  static #sectionClosed(state: BlockScan): BlockScan {
    return BlockReader.#runBroken(
      BlockReader.#itemsClosedAbove(BlockReader.#paragraphClosed(state), EveryIndent),
    );
  }

  static #sectionUnder(headingPath: readonly string[]): MarkdownSectionMeasure {
    return {
      headingPath,
      items: [],
      longestParagraphRun: 0,
      paragraphs: [],
      subheadingFollowsDirectly: false,
    };
  }

  static #sentenceCountOf(text: string): number {
    const plain = collapsed(
      text
        .replace(CodeSpan, CodeSpanPlaceholder)
        .replace(InlineLink, '$1')
        .replace(Autolink, '')
        .replace(BareUrl, '')
        .replace(EmphasisMarks, ''),
    );
    const ends = [...plain.matchAll(SentenceEnd)].flatMap(end =>
      AbbreviationEnd.test(plain.slice(0, end.index)) ? [] : [end.index + end[0].length],
    );
    return ends.length + (WordCharacter.test(plain.slice(ends.at(-1) ?? 0)) ? 1 : 0);
  }

  static #textApplied(state: BlockScan, line: string): BlockScan {
    const base = state.afterBlank
      ? BlockReader.#itemsClosedAbove(state, BlockReader.#indentOf(line))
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

  static #visibleApplied(state: BlockScan, line: string): BlockScan {
    const uncommented = line.replace(InlineComment, '');
    const opening = uncommented.indexOf(CommentOpeningMark);
    const visible = opening === -1 ? uncommented : uncommented.slice(0, opening);
    const next = opening === -1 ? state : { ...state, openComment: true };
    return visible.trim() === '' && line.trim() !== ''
      ? next
      : BlockReader.#contentApplied(next, visible);
  }
}
