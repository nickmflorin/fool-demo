import type {
  OtherFeedbackRow,
  PostedReviewBodyLeadLine,
  PostedReviewBodyRange,
  PostedReviewBodyRepeat,
  PostedReviewBodyRow,
  PostedReviewBodyRowLines,
  PostedReviewBodyRowsRange,
  PostedReviewBodyStructure,
  PostedReviewBodyTable,
  ReviewBodyTableHeading,
} from './types.mts';

import { FeedbackRenderingHeadings } from '../../../../config/pull-requests/feedback/rendering.mts';
import { Lazy } from '../../../base/lazy.mts';

import {
  itemIdPatternOf,
  LeadIdSeparator,
  LeadSectionLabels,
  PlaceLinePattern,
  ReviewBodyCellCodePattern,
  ReviewBodyCellEntities,
  ReviewBodyDetailCellPattern,
  ReviewBodyIdCellPattern,
  ReviewBodyLineBreak,
  ReviewBodyRowspanAttribute,
  ReviewBodyTableClosing,
  ReviewBodyTableHeadings,
  ReviewBodyTableOpening,
} from './constants.mts';

/**
 * Reads a submitted review's body as {@link RenderedReview} renders it.
 */
export class PostedReviewBody {
  readonly #lines: readonly string[];
  readonly #structure = new Lazy(() => PostedReviewBody.#structureOf(this.#lines));
  readonly #otherFeedbackRows = new Lazy((): readonly OtherFeedbackRow[] =>
    this.#structure.value.tables.flatMap(({ heading, rows }) =>
      this.#lines.at(heading) === FeedbackRenderingHeadings.Other
        ? rows.flatMap(row =>
            this.#lines
              .slice(row.start + 1, row.start + 2)
              .flatMap(detail => PostedReviewBody.#otherFeedbackRowsOf(row, detail)),
          )
        : [],
    ),
  );
  readonly #text: string;

  private constructor(text: string) {
    this.#lines = text.replaceAll('\r\n', ReviewBodyLineBreak).split(ReviewBodyLineBreak);
    this.#text = text;
  }

  /**
   * The ids of every item the body lists in its lead section or its tables, each once.
   */
  public get itemIds(): readonly string[] {
    return [
      ...new Set([
        ...this.#structure.value.leadRuns.flat().flatMap(({ ids }) => ids),
        ...this.#structure.value.tables.flatMap(({ rows }) => rows.map(({ id }) => id)),
      ]),
    ];
  }

  public get otherFeedbackRows(): readonly OtherFeedbackRow[] {
    return this.#otherFeedbackRows.value;
  }

  /**
   * The detailed rows of the body's tables that repeat an earlier detailed row in all but the
   * item's id, each paired with the item whose row came first.
   */
  public get repeatedRows(): readonly PostedReviewBodyRepeat[] {
    return this.#structure.value.tables
      .flatMap(({ rows }) => rows)
      .reduce<{
        readonly keptBySignature: ReadonlyMap<string, string>;
        readonly repeats: readonly PostedReviewBodyRepeat[];
      }>(
        ({ keptBySignature, repeats }, row) => {
          if (row.length === 1) {
            return { keptBySignature, repeats };
          }
          const kept = keptBySignature.get(row.signature);
          return kept === undefined
            ? { keptBySignature: new Map(keptBySignature).set(row.signature, row.id), repeats }
            : { keptBySignature, repeats: [...repeats, { kept, repeated: row.id }] };
        },
        { keptBySignature: new Map(), repeats: [] },
      ).repeats;
  }

  /**
   * The forms a posted body may have been stored in: as given, with its line endings made uniform
   * and its trailing whitespace removed, and with a final newline added to that.
   */
  public get sentForms(): string[] {
    const comparable = PostedReviewBody.#comparableOf(this.#text);
    return [...new Set([this.#text, comparable, `${comparable}\n`])];
  }

  /**
   * The indexes of the lines to remove for a block, with the blank line that separates it from its
   * neighbor.
   */
  static #blockOf(
    lines: readonly string[],
    removed: ReadonlySet<number>,
    range: PostedReviewBodyRange,
  ): readonly number[] {
    const block = PostedReviewBody.#rangeOf(range);
    const following = range.last + 1;
    if (lines[following] === '' && following < lines.length - 1) {
      return [...block, following];
    }
    let preceding = range.first - 1;
    while (removed.has(preceding)) {
      preceding -= 1;
    }
    return lines[preceding] === '' ? [...block, preceding] : block;
  }

  static #cellTextOf(html: string): string {
    return ReviewBodyCellEntities.reduce(
      (text, [entity, character]) => text.replaceAll(entity, character),
      html.replaceAll(ReviewBodyCellCodePattern, '`$1`'),
    );
  }

  static #comparableOf(text: string): string {
    return text.replaceAll('\r\n', '\n').trimEnd();
  }

  static #leadLineOf(line: string, index: number): PostedReviewBodyLeadLine | undefined {
    const label = LeadSectionLabels.find(candidate => line.startsWith(`- ${candidate}: `));
    if (label === undefined) {
      return undefined;
    }
    const prefix = `- ${label}: `;
    return { ids: line.slice(prefix.length).split(LeadIdSeparator), index, prefix };
  }

  static #otherFeedbackRowsOf(
    { id }: PostedReviewBodyRow,
    detail: string,
  ): readonly OtherFeedbackRow[] {
    const cells = ReviewBodyDetailCellPattern.exec(detail)?.groups;
    if (cells === undefined) {
      return [];
    }
    const place = PostedReviewBody.#cellTextOf(cells.place);
    const text = PostedReviewBody.#cellTextOf(cells.summary);
    const located = PlaceLinePattern.exec(place)?.groups;
    return [
      located === undefined
        ? { id, line: null, path: place, text }
        : { id, line: Number(located.line), path: located.path, text },
    ];
  }

  static #rangeOf({ first, last }: PostedReviewBodyRange): readonly number[] {
    return Array.from({ length: last - first + 1 }, (_value, offset) => first + offset);
  }

  static #rowOf({ line, next, start }: PostedReviewBodyRowLines): PostedReviewBodyRow | undefined {
    const match = ReviewBodyIdCellPattern.exec(line);
    if (match === null) {
      return undefined;
    }
    const id = match.slice(3, 4).join('');
    if (!match.slice(2, 3).join('').includes(ReviewBodyRowspanAttribute)) {
      return { id, length: 1, start };
    }
    return {
      id,
      length: 2,
      signature: [line.slice(match[0].length), next].join(ReviewBodyLineBreak),
      start,
    };
  }

  static #rowsOf(
    lines: readonly string[],
    { end, first }: PostedReviewBodyRowsRange,
  ): readonly PostedReviewBodyRow[] {
    const rows: PostedReviewBodyRow[] = [];
    let covered = first;
    for (const [offset, line] of lines.slice(first, end).entries()) {
      const start = first + offset;
      const row =
        start < covered
          ? undefined
          : PostedReviewBody.#rowOf({ line, next: lines.at(start + 1), start });
      if (row !== undefined) {
        rows.push(row);
        covered = start + row.length;
      }
    }
    return rows;
  }

  static #structureOf(lines: readonly string[]): PostedReviewBodyStructure {
    return {
      leadRuns: lines.reduce<PostedReviewBodyStructure['leadRuns']>((runs, line, index) => {
        const lead = PostedReviewBody.#leadLineOf(line, index);
        const run = runs.at(-1);
        if (lead === undefined) {
          return runs;
        }
        return run?.some(member => member.index === index - 1)
          ? [...runs.slice(0, -1), [...run, lead]]
          : [...runs, [lead]];
      }, []),
      tables: PostedReviewBody.#tablesOf(lines),
    };
  }

  static #tablesOf(lines: readonly string[]): readonly PostedReviewBodyTable[] {
    const tables: PostedReviewBodyTable[] = [];
    for (let opening = 2; opening < lines.length; opening += 1) {
      const heading = opening - 2;
      if (
        lines[opening] !== ReviewBodyTableOpening ||
        lines[opening - 1] !== '' ||
        !ReviewBodyTableHeadings.has(lines[heading] as ReviewBodyTableHeading)
      ) {
        continue;
      }
      const closing = lines.indexOf(ReviewBodyTableClosing, opening);
      if (closing !== -1) {
        tables.push({
          closing,
          heading,
          rows: PostedReviewBody.#rowsOf(lines, { end: closing, first: opening + 2 }),
        });
        opening = closing;
      }
    }
    return tables;
  }

  public static of(text: string): PostedReviewBody {
    return new PostedReviewBody(text);
  }

  /**
   * Reports whether the body has the same text as another, ignoring line endings and trailing
   * whitespace.
   */
  public isSameTextAs(other: string): boolean {
    return PostedReviewBody.#comparableOf(this.#text) === PostedReviewBody.#comparableOf(other);
  }

  /**
   * Reports whether the body names an item id as a word of its own.
   */
  public mentions(itemId: string): boolean {
    return itemIdPatternOf(itemId).test(this.#lines.join(ReviewBodyLineBreak));
  }

  /**
   * Renders the body's text without the dropped items' rows in its tables and ids in its lead
   * section.
   *
   * A table left with no row is removed with its heading, and a run of lead lines left with no id
   * is removed whole.
   */
  public without(droppedIds: readonly string[]): string {
    const dropped = new Set(droppedIds);
    const removed = new Set<number>();
    const replacements = new Map<number, string>();
    for (const { closing, heading, rows } of this.#structure.value.tables) {
      const droppedRows = rows.filter(({ id }) => dropped.has(id));
      if (droppedRows.length > 0 && droppedRows.length === rows.length) {
        for (const index of PostedReviewBody.#blockOf(this.#lines, removed, {
          first: heading,
          last: closing,
        })) {
          removed.add(index);
        }
      } else {
        for (const { length, start } of droppedRows) {
          for (const index of PostedReviewBody.#rangeOf({
            first: start,
            last: start + length - 1,
          })) {
            removed.add(index);
          }
        }
      }
    }
    for (const run of this.#structure.value.leadRuns) {
      const survivors = run.map(line => ({
        ...line,
        keptIds: line.ids.filter(id => !dropped.has(id)),
      }));
      if (survivors.every(({ keptIds }) => keptIds.length === 0)) {
        for (const index of PostedReviewBody.#blockOf(this.#lines, removed, {
          first: run[0].index,
          last: run[run.length - 1].index,
        })) {
          removed.add(index);
        }
      } else {
        for (const { ids, index, keptIds, prefix } of survivors) {
          if (keptIds.length === 0) {
            removed.add(index);
          } else if (keptIds.length < ids.length) {
            replacements.set(index, `${prefix}${keptIds.join(LeadIdSeparator)}`);
          }
        }
      }
    }
    return this.#lines
      .flatMap((line, index) => (removed.has(index) ? [] : [replacements.get(index) ?? line]))
      .join(ReviewBodyLineBreak);
  }
}
