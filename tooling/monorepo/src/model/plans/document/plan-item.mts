import { createHash } from 'node:crypto';

import { collapsed, MarkdownDocument } from '@tooling/lib/markdown';

import type { PlanItemOptions, PlanSubItem } from './types.mts';

import { PlanItemState } from '../../../config/plans.mts';
import { Lazy } from '../../base/index.mts';

import {
  CodeSpan,
  IssueReference,
  LandingNoteOpening,
  NoLongerHoldsSubItem,
  PartlyLandedSubItem,
  PlanItemKeyHashLength,
  SupersededSubItem,
} from './constants.mts';
import { PlanPath } from './plan-path.mts';

/**
 * Reads one task-list item of a plan page: its lines, its state, the list items nested under it,
 * and the paths, symbols, issues and landing notes it names.
 *
 * Only a direct child marks the item landed in part, superseded or no longer holding, while the
 * issues it names include those of its text and of every list item nested under it at any depth,
 * outside a nested checkbox.
 */
export class PlanItem {
  readonly #codeSpans = new Lazy((): readonly string[] =>
    [...this.text.matchAll(CodeSpan)].flatMap(match => match.slice(1, 2)),
  );
  readonly #key = new Lazy((): string => PlanItem.keyOf(this.text));
  readonly #landingNotes = new Lazy((): readonly string[] => PlanItem.#landingNotesOf(this.text));
  readonly #options: PlanItemOptions;

  private constructor(options: PlanItemOptions) {
    this.#options = options;
  }

  public get blockEndLine(): number {
    return this.#options.blockEndLine;
  }

  public get childIndent(): number {
    return this.#options.childIndent;
  }

  public get endLine(): number {
    return this.#options.endLine;
  }

  public get id(): string {
    const hash = createHash('sha1').update(this.key).digest('hex').slice(0, PlanItemKeyHashLength);
    const suffix = this.#options.occurrence > 1 ? `-${this.#options.occurrence}` : '';
    return `${this.pagePath}:${hash}${suffix}`;
  }

  public get indent(): number {
    return this.#options.indent;
  }

  public get isChecked(): boolean {
    return this.#options.isChecked;
  }

  public get isNoLongerHolding(): boolean {
    return this.nestedItems.some(({ text }) => NoLongerHoldsSubItem.test(text));
  }

  public get isPartlyLanded(): boolean {
    return this.nestedItems.some(({ text }) => PartlyLandedSubItem.test(text));
  }

  public get issueNumbers(): readonly number[] {
    return PlanItem.#numbersIn([this.text, ...this.subItems]);
  }

  public get isSuperseded(): boolean {
    return this.nestedItems.some(({ text }) => SupersededSubItem.test(text));
  }

  public get key(): string {
    return this.#key.value;
  }

  public get landedPullRequests(): readonly number[] {
    return PlanItem.#numbersIn(this.landingNotes);
  }

  public get landingNotes(): readonly string[] {
    return this.#landingNotes.value;
  }

  public get line(): number {
    return this.#options.line;
  }

  public get namedPaths(): readonly string[] {
    return this.#codeSpans.value.filter(span => PlanPath.isPathLike(span));
  }

  public get namedSymbols(): readonly string[] {
    return this.#codeSpans.value.filter(span => !PlanPath.isPathLike(span));
  }

  public get nestedItems(): readonly PlanSubItem[] {
    return this.#options.nestedItems;
  }

  public get page(): string {
    return this.#options.page;
  }

  public get pagePath(): string {
    return this.#options.pagePath;
  }

  public get section(): null | string {
    return this.#options.section;
  }

  public get sentenceCount(): number {
    return PlanItem.sentenceCountOf(this.key);
  }

  public get state(): PlanItemState {
    return this.isChecked ? PlanItemState.Ticked : PlanItemState.Unticked;
  }

  public get subItems(): readonly string[] {
    return this.#options.subItems;
  }

  public get text(): string {
    return this.#options.text;
  }

  static #landingNotesOf(text: string): readonly string[] {
    return [...text.matchAll(LandingNoteOpening)].map(match =>
      text.slice(match.index, PlanItem.#noteEndOf(text, match.index)),
    );
  }

  static #noteEndOf(text: string, start: number): number {
    let depth = 0;
    for (let position = start; position < text.length; position += 1) {
      const character = text.charAt(position);
      if (character === '(') {
        depth += 1;
      } else if (character === ')') {
        depth -= 1;
        if (depth === 0) {
          return position + 1;
        }
      }
    }
    return text.length;
  }

  static #numbersIn(texts: readonly string[]): readonly number[] {
    return [
      ...new Set(
        texts.flatMap(text =>
          [...text.matchAll(IssueReference)].flatMap(match => match.slice(1, 2).map(Number)),
        ),
      ),
    ].toSorted((left, right) => left - right);
  }

  public static keyOf(text: string): string {
    return collapsed(
      PlanItem.#landingNotesOf(text).reduce((rest, note) => {
        const start = rest.indexOf(note);
        return `${rest.slice(0, start).trimEnd()}${rest.slice(start + note.length)}`;
      }, text),
    );
  }

  public static of(options: PlanItemOptions): PlanItem {
    return new PlanItem(options);
  }

  public static sentenceCountOf(text: string): number {
    const document = MarkdownDocument.read(`- ${text}`);
    /* istanbul ignore next -- A line of item text behind a list marker can open neither a comment
       nor a setext heading, the only two constructs the reader refuses. */
    if (document.error !== undefined) {
      return 0;
    }
    return (
      document.data.sectionMeasures.flatMap(section => section.items).at(0)?.sentenceCount ?? 0
    );
  }
}
