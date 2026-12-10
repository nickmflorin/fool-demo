import { field, stringField } from '@tooling/lib/claude-hooks';

import type { TranscriptLine } from './transcript-types.mts';

import { Lazy } from '../base/index.mts';

import {
  ContentBlockType,
  InjectedBlockOpenings,
  RegExpSpecialCharacters,
  SlashCommandOpenings,
  TranscriptOriginKind,
  TranscriptRecordType,
} from './constants.mts';
import { contentOf } from './util.mts';

/**
 * Reads where the developer's latest turn sits in a transcript, whether their latest typed message
 * names a term, and whether the developer typed a prompt after another.
 *
 * Text the harness injects never counts as the developer naming a model, because it can name models
 * the developer never typed. A compaction summary is such text: the harness files it as a user
 * record not marked meta, though the developer never typed it.
 */
export class TranscriptDeveloperPrompt {
  readonly #lines: readonly TranscriptLine[];
  readonly #line = new Lazy((): null | number => {
    const line = this.#lines.findLastIndex(
      entry => this.#promptTextOf(entry) !== null || this.#isSlashCommand(entry),
    );
    return line === -1 ? null : line;
  });
  readonly #text = new Lazy((): null | string => {
    const entry = this.#lines.findLast(candidate => this.#promptTextOf(candidate) !== null);
    return entry === undefined ? null : this.#promptTextOf(entry);
  });

  private constructor(lines: readonly TranscriptLine[]) {
    this.#lines = lines;
  }

  /**
   * The index among the transcript's lines of the developer's latest typed message or typed slash
   * command, on the scale of {@link TranscriptToolUse.line}, or null where it holds neither.
   *
   * A slash command the developer typed is a turn of theirs, so it bounds the index although the
   * harness injects its text.
   */
  public get line(): null | number {
    return this.#line.value;
  }

  #isSlashCommand(entry: TranscriptLine): boolean {
    return this.#userTextsOf(entry).some(text =>
      SlashCommandOpenings.some(opening => text.trimStart().startsWith(opening)),
    );
  }

  #promptTextOf(entry: TranscriptLine): null | string {
    const texts = this.#userTextsOf(entry).filter(
      text =>
        text.trim() !== '' &&
        !InjectedBlockOpenings.some(opening => text.trimStart().startsWith(opening)),
    );
    return texts.length > 0 ? texts.join('\n') : null;
  }

  #userTextsOf(entry: TranscriptLine): string[] {
    const value = entry.value.value;
    if (
      stringField(value, 'type') !== TranscriptRecordType.User ||
      field(value, 'isMeta') === true ||
      field(value, 'isCompactSummary') === true
    ) {
      return [];
    }
    const content = field(field(value, 'message'), 'content');
    const blocks = contentOf(value);
    if (blocks.some(block => stringField(block, 'type') === ContentBlockType.ToolResult)) {
      return [];
    }
    return typeof content === 'string'
      ? [content]
      : blocks.flatMap(block =>
          stringField(block, 'type') === ContentBlockType.Text
            ? (stringField(block, 'text') ?? [])
            : [],
        );
  }

  public static of(lines: readonly TranscriptLine[]): TranscriptDeveloperPrompt {
    return new TranscriptDeveloperPrompt(lines);
  }

  /**
   * Reports whether the developer typed a prompt after the one with an id.
   *
   * Claude Code writes several user records under one prompt's id, so a record carrying the same id
   * is never a later prompt.
   */
  public isTypedAfter(promptId: string): boolean {
    const first = this.#lines.findIndex(
      entry =>
        entry.text.includes(promptId) && stringField(entry.value.value, 'promptId') === promptId,
    );
    return (
      first !== -1 &&
      this.#lines.slice(first + 1).some(entry => {
        if (!entry.text.includes('"origin"')) {
          return false;
        }
        const value = entry.value.value;
        return (
          stringField(value, 'type') === TranscriptRecordType.User &&
          stringField(field(value, 'origin'), 'kind') === TranscriptOriginKind.Human &&
          stringField(value, 'promptId') !== promptId
        );
      })
    );
  }

  public names(term: string): boolean {
    const text = this.#text.value;
    if (text === null) {
      return false;
    }
    const escaped = term
      .replaceAll(RegExpSpecialCharacters, String.raw`\$&`)
      .replaceAll(/\s+/g, String.raw`[\s-]+`);
    return new RegExp(String.raw`(?<![\p{L}\p{N}_])${escaped}(?![\p{L}\p{N}_])`, 'iu').test(text);
  }
}
