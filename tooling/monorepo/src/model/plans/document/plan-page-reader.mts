import { posix } from 'node:path';

import { collapsed, FenceLineKind, fenceLineKindsOf } from '@tooling/lib/markdown';

import type {
  PlanHeading,
  PlanItemDraft,
  PlanLineRange,
  PlanLineSections,
  PlanLineStart,
  PlanNestedLine,
  PlanPageOptions,
  PlanPhaseRow,
  PlanScanLine,
  PlanSourceLine,
  PlanTable,
  PlanTableRow,
  PlanTextRange,
} from './types.mts';

import { Lazy } from '../../base/index.mts';

import {
  AmendmentLogHeading,
  CheckboxLine,
  HeadingClosingMarks,
  HeadingLine,
  LinkAnchor,
  LinkedCell,
  ListMarkerLine,
  MarkdownFileExtension,
  StatusHeader,
  TableCellDivider,
  TableEdgePipes,
  TableRowLine,
  TableSeparatorLine,
  TickedMark,
} from './constants.mts';
import { PlanItem } from './plan-item.mts';

/**
 * Parses a plan page's text, outside its fenced code, into its items, its phase table rows, its
 * title and the text of its level-two sections. A checkbox in the level-two Amendment Log section,
 * its subsections included, is a line of the log rather than an item.
 *
 * A checkbox nested under an item is an item of its own, so none of its lines is read as a list
 * item nested under the item above it.
 */
export class PlanPageReader {
  readonly #options: PlanPageOptions;
  readonly #lines = new Lazy((): readonly PlanScanLine[] =>
    PlanPageReader.#scanLinesOf(this.#options.text),
  );
  readonly #sections = new Lazy((): readonly PlanLineSections[] => {
    let current: PlanLineSections = { levelTwoSection: null, section: null };
    return this.#lines.value.map(scan => {
      current = PlanPageReader.#sectionsAfter(current, PlanPageReader.#headingOf(scan.markdown));
      return current;
    });
  });
  readonly #items = new Lazy((): readonly PlanItem[] => {
    const drafts = this.#lines.value.flatMap((scan, index) => {
      if (
        scan.markdown === null ||
        this.#sections.value.at(index)?.levelTwoSection === AmendmentLogHeading
      ) {
        return [];
      }
      const checkbox = CheckboxLine.exec(scan.markdown);
      return checkbox === null ? [] : [this.#draftAt(index, checkbox)];
    });
    const keys = drafts.map(draft => PlanItem.keyOf(draft.text));
    return drafts.map((draft, index) =>
      PlanItem.of({
        ...draft,
        occurrence: keys.slice(0, index + 1).filter(key => key === keys.at(index)).length,
      }),
    );
  });
  readonly #tables = new Lazy((): readonly PlanTable[] =>
    this.#lines.value.flatMap((scan, index) => {
      const separator = this.#lines.value.at(index + 1)?.markdown ?? null;
      if (
        scan.markdown === null ||
        !TableRowLine.test(scan.markdown) ||
        separator === null ||
        !TableSeparatorLine.test(separator)
      ) {
        return [];
      }
      const body = this.#lines.value.slice(index + 2);
      const stop = body.findIndex(row => row.markdown === null || !TableRowLine.test(row.markdown));
      return [
        {
          header: PlanPageReader.#cellsOf(scan.markdown),
          rows: (stop === -1 ? body : body.slice(0, stop)).map((row, offset) => ({
            cells: PlanPageReader.#cellsOf(row.original),
            line: index + offset + 3,
          })),
        },
      ];
    }),
  );
  readonly #phaseRows = new Lazy((): readonly PlanPhaseRow[] =>
    this.#tables.value.flatMap(({ header, rows }) => {
      const statusColumn = header.indexOf(StatusHeader);
      return statusColumn === -1 ? [] : rows.flatMap(row => this.#phaseRowOf(row, statusColumn));
    }),
  );

  private constructor(options: PlanPageOptions) {
    this.#options = options;
  }

  public get fencedLines(): readonly PlanSourceLine[] {
    return this.#lines.value.flatMap((scan, index) =>
      scan.markdown === null ? [{ line: index + 1, text: scan.original }] : [],
    );
  }

  public get items(): readonly PlanItem[] {
    return this.#items.value;
  }

  public get listLines(): readonly string[] {
    return this.#lines.value.flatMap(({ markdown }) =>
      markdown !== null && ListMarkerLine.test(markdown) ? [markdown.trim()] : [],
    );
  }

  public get phaseRows(): readonly PlanPhaseRow[] {
    return this.#phaseRows.value;
  }

  public get tables(): readonly PlanTable[] {
    return this.#tables.value;
  }

  public get title(): null | string {
    return (
      this.#lines.value
        .flatMap(scan => {
          const heading = PlanPageReader.#headingOf(scan.markdown);
          return heading?.level === 1 ? [heading.text] : [];
        })
        .at(0) ?? null
    );
  }

  static #belongsToBlock(scan: PlanScanLine, indent: number): boolean {
    return scan.governing.trim() === '' || PlanPageReader.#indentOf(scan.governing) > indent;
  }

  static #captureOf(match: RegExpExecArray, group: number): string {
    return match.at(group) ?? '';
  }

  static #cellsOf(line: string): readonly string[] {
    return line
      .trim()
      .replace(TableEdgePipes, '')
      .split(TableCellDivider)
      .map(cell => cell.trim());
  }

  static #continuesText({ markdown }: PlanScanLine, indent: number): boolean {
    return (
      markdown !== null &&
      markdown.trim() !== '' &&
      PlanPageReader.#indentOf(markdown) > indent &&
      !ListMarkerLine.test(markdown) &&
      !HeadingLine.test(markdown)
    );
  }

  static #headingOf(markdown: null | string): null | PlanHeading {
    const heading = markdown === null ? null : HeadingLine.exec(markdown);
    if (heading === null) {
      return null;
    }
    return {
      level: PlanPageReader.#captureOf(heading, 1).length,
      text: PlanPageReader.#captureOf(heading, 2).replace(HeadingClosingMarks, '').trim(),
    };
  }

  static #indentOf(line: string): number {
    return line.length - line.trimStart().length;
  }

  static #scanLinesOf(text: string): readonly PlanScanLine[] {
    const kinds = fenceLineKindsOf(text);
    let opening = '';
    return text.split('\n').map((line, index): PlanScanLine => {
      /* istanbul ignore next -- `fenceLineKindsOf` answers one kind for each line of the same
         split, so no line is without a kind. */
      const kind = kinds.at(index) ?? FenceLineKind.None;
      switch (kind) {
        case FenceLineKind.Closing:
        case FenceLineKind.Inside:
          return { governing: opening, markdown: null, original: line };
        case FenceLineKind.None:
          return { governing: line, markdown: line, original: line };
        case FenceLineKind.Opening:
          opening = line;
          return { governing: line, markdown: null, original: line };
      }
    });
  }

  static #sectionsAfter(previous: PlanLineSections, heading: null | PlanHeading): PlanLineSections {
    if (heading === null) {
      return previous;
    }
    if (heading.level > 2) {
      return { ...previous, section: heading.text };
    }
    return { levelTwoSection: heading.level === 2 ? heading.text : null, section: heading.text };
  }

  #blockEndOf({ indent, index }: PlanLineStart): number {
    const rest = this.#lines.value.slice(index + 1);
    const stop = rest.findIndex(scan => !PlanPageReader.#belongsToBlock(scan, indent));
    const last = (stop === -1 ? rest : rest.slice(0, stop)).findLastIndex(
      scan => scan.original.trim() !== '',
    );
    return last === -1 ? index : index + 1 + last;
  }

  #draftAt(index: number, checkbox: RegExpExecArray): PlanItemDraft {
    const indent = PlanPageReader.#captureOf(checkbox, 1).length;
    const endIndex = this.#ownTextEndOf({ indent, index });
    const blockEndIndex = this.#blockEndOf({ indent, index });
    const nested = this.#nestedLinesIn({ from: endIndex + 1, to: blockEndIndex });
    return {
      blockEndLine: blockEndIndex + 1,
      childIndent: indent + PlanPageReader.#captureOf(checkbox, 2).length + 1,
      endLine: endIndex + 1,
      indent,
      isChecked: TickedMark.test(PlanPageReader.#captureOf(checkbox, 3)),
      line: index + 1,
      nestedItems: nested.flatMap(({ isDirect, subItem }) => (isDirect ? [subItem] : [])),
      page: this.#options.path,
      pagePath: this.#options.relativePath,
      section: this.#sections.value.at(index)?.section ?? null,
      subItems: nested.map(({ subItem }) => subItem.text),
      text: this.#ownTextOf({
        first: PlanPageReader.#captureOf(checkbox, 4),
        from: index,
        to: endIndex,
      }),
    };
  }

  #nestedLinesIn({ from, to }: Omit<PlanLineRange, 'indent'>): readonly PlanNestedLine[] {
    let childBlockEnd = from - 1;
    let checkboxBlockEnd = from - 1;
    return this.#lines.value.slice(from, to + 1).flatMap((scan, offset) => {
      const index = from + offset;
      const marker = scan.markdown === null ? null : ListMarkerLine.exec(scan.markdown);
      if (marker === null || index <= checkboxBlockEnd) {
        return [];
      }
      const markerIndent = PlanPageReader.#captureOf(marker, 1).length;
      if (CheckboxLine.test(marker.input)) {
        checkboxBlockEnd = this.#blockEndOf({ indent: markerIndent, index });
        return [];
      }
      const isDirect = index > childBlockEnd;
      if (isDirect) {
        childBlockEnd = this.#blockEndOf({ indent: markerIndent, index });
      }
      const endIndex = this.#ownTextEndOf({ indent: markerIndent, index });
      return [
        {
          isDirect,
          subItem: {
            endLine: endIndex + 1,
            line: index + 1,
            text: this.#ownTextOf({
              first: PlanPageReader.#captureOf(marker, 2),
              from: index,
              to: endIndex,
            }),
          },
        },
      ];
    });
  }

  #ownTextEndOf({ indent, index }: PlanLineStart): number {
    const next = this.#lines.value
      .slice(index + 1)
      .findIndex(scan => !PlanPageReader.#continuesText(scan, indent));
    return next === -1 ? this.#lines.value.length - 1 : index + next;
  }

  #ownTextOf({ first, from, to }: PlanTextRange): string {
    return collapsed(
      [first, ...this.#lines.value.slice(from + 1, to + 1).map(scan => scan.original.trim())].join(
        ' ',
      ),
    );
  }

  #phaseRowOf({ cells, line }: PlanTableRow, statusColumn: number): readonly PlanPhaseRow[] {
    /* istanbul ignore next -- Splitting a line always yields at least one cell, so the first
       cell is never absent, which the array type cannot say. */
    const link = LinkedCell.exec(cells.at(0) ?? '');
    const status = cells.at(statusColumn);
    const target = (link?.at(2) ?? '').replace(LinkAnchor, '');
    if (link === null || status === undefined || !target.endsWith(MarkdownFileExtension)) {
      return [];
    }
    return [
      {
        line,
        pagePath: posix.normalize(posix.join(posix.dirname(this.#options.relativePath), target)),
        phaseId: PlanPageReader.#captureOf(link, 1),
        status,
        statusColumn,
      },
    ];
  }

  public static of(options: PlanPageOptions): PlanPageReader {
    return new PlanPageReader(options);
  }

  public sectionListLines(heading: string): readonly string[] {
    return this.#lines.value.flatMap(({ markdown }, index) =>
      markdown !== null &&
      this.#sections.value.at(index)?.levelTwoSection === heading &&
      ListMarkerLine.test(markdown)
        ? [markdown.trim()]
        : [],
    );
  }

  public sectionText(heading: string): null | string {
    const start = this.#lines.value.findIndex(scan => {
      const found = PlanPageReader.#headingOf(scan.markdown);
      return found?.level === 2 && found.text === heading;
    });
    if (start === -1) {
      return null;
    }
    const rest = this.#lines.value.slice(start + 1);
    const end = rest.findIndex(scan => (PlanPageReader.#headingOf(scan.markdown)?.level ?? 3) <= 2);
    const body = collapsed(
      (end === -1 ? rest : rest.slice(0, end))
        .flatMap(scan => (scan.markdown === null ? [] : [scan.markdown]))
        .join(' '),
    );
    return body === '' ? null : body;
  }
}
