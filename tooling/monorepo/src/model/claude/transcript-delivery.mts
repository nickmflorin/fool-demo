import { stdout } from '@larder/node-lib/output/stdout';
import { field, stringField } from '@tooling/lib/claude-hooks';

import type { TranscriptCardMarker, TranscriptLine } from './transcript-types.mts';

import { Lazy } from '../base/index.mts';

import { ContentBlockType, ToolResultMarker, TranscriptRecordType } from './constants.mts';
import { cardMarkersIn, contentOf, messageIdOf, preloadedSkillTextsOf } from './util.mts';

const AssistantMarker = '"assistant"';
const ToolUseMarker = '"tool_use"';

interface TranscriptDeliverySource {
  readonly path: string;
  readonly readLines: () => readonly TranscriptLine[];
}

interface AnswerScan {
  readonly firstMention: number;
  readonly lines: readonly TranscriptLine[];
  readonly needle: string;
  readonly toolUseId: string;
}

/**
 * Resolves what a session transcript shows reached the model: whether a tool call's result did, the
 * text that result held, and which cards the skills preloaded before the first assistant message
 * carried.
 *
 * Claude Code can cut or replace a hook's denial before the model reads it, so a line answering a
 * result does not show which text arrived, and the result's own text is read beside it.
 */
export class TranscriptDelivery {
  readonly #answerLines = new Map<string, null | number>();
  readonly #preloadedCards = new Lazy(() => this.#readPreloadedCards());
  readonly #resultTexts = new Map<string, string>();
  readonly #source: TranscriptDeliverySource;

  public constructor(source: TranscriptDeliverySource) {
    this.#source = source;
  }

  public get preloadedCards(): readonly TranscriptCardMarker[] {
    return this.#preloadedCards.value;
  }

  #answerLineIn(lines: readonly TranscriptLine[], toolUseId: string): null | number {
    const scan = this.#scanOf(lines, toolUseId);
    if (scan === null) {
      return null;
    }
    const found = [this.#requestLineAfterResultOf(scan), this.#laterMessageLineOf(scan)].filter(
      line => line !== null,
    );
    return found.length === 0 ? null : Math.min(...found);
  }

  #callLineOf({ firstMention, lines, needle, toolUseId }: AnswerScan): number {
    return lines.findIndex(
      (entry, line) =>
        line >= firstMention &&
        entry.text.includes(needle) &&
        entry.text.includes(ToolUseMarker) &&
        stringField(entry.value.value, 'type') === TranscriptRecordType.Assistant &&
        contentOf(entry.value.value).some(
          block =>
            stringField(block, 'type') === ContentBlockType.ToolUse &&
            (stringField(block, 'id') ?? '') === toolUseId,
        ),
    );
  }

  #laterMessageLineOf(scan: AnswerScan): null | number {
    const result = this.#resultLineOf(scan);
    if (result === -1) {
      return null;
    }
    const call = this.#callLineOf(scan);
    const messageId = call === -1 ? undefined : messageIdOf(scan.lines.at(call)?.value.value);
    if (messageId === undefined) {
      return null;
    }
    const answer = scan.lines.findIndex((entry, line) => {
      const laterId =
        line > result && entry.text.includes(AssistantMarker)
          ? messageIdOf(entry.value.value)
          : undefined;
      return laterId !== undefined && laterId !== messageId;
    });
    return answer === -1 ? null : answer;
  }

  #linesOrNull(): null | readonly TranscriptLine[] {
    try {
      return this.#source.readLines();
    } catch (error) {
      stdout.warn(`Cannot read the lines of the transcript at ${this.#source.path}`, {
        cause: error,
      });
      return null;
    }
  }

  #readPreloadedCards(): readonly TranscriptCardMarker[] {
    const lines = this.#linesOrNull() ?? [];
    const firstAssistant = lines.findIndex(
      entry => stringField(entry.value.value, 'type') === TranscriptRecordType.Assistant,
    );
    const preamble = firstAssistant === -1 ? lines : lines.slice(0, firstAssistant);
    return preamble.flatMap(entry =>
      preloadedSkillTextsOf(entry.value.value).flatMap(text => cardMarkersIn(text)),
    );
  }

  #requestLineAfterResultOf(scan: AnswerScan): null | number {
    const result = this.#resultLineOf(scan);
    const request =
      result === -1
        ? -1
        : scan.lines.findIndex(
            (entry, line) =>
              line > result &&
              stringField(entry.value.value, 'type') === TranscriptRecordType.ApiRequest,
          );
    return request === -1 ? null : request;
  }

  #resultBlockIn(value: unknown, toolUseId: string): unknown {
    return contentOf(value).find(
      block =>
        stringField(block, 'type') === ContentBlockType.ToolResult &&
        stringField(block, 'tool_use_id') === toolUseId,
    );
  }

  #resultLineOf({ firstMention, lines, needle, toolUseId }: AnswerScan): number {
    return lines.findIndex(
      (entry, line) =>
        line >= firstMention &&
        entry.text.includes(needle) &&
        entry.text.includes(ToolResultMarker) &&
        stringField(entry.value.value, 'type') === TranscriptRecordType.User &&
        this.#resultBlockIn(entry.value.value, toolUseId) !== undefined,
    );
  }

  #resultTextIn(lines: readonly TranscriptLine[], toolUseId: string): null | string {
    const scan = this.#scanOf(lines, toolUseId);
    const result = scan === null ? -1 : this.#resultLineOf(scan);
    if (result === -1) {
      return null;
    }
    const content = field(this.#resultBlockIn(lines.at(result)?.value.value, toolUseId), 'content');
    if (typeof content === 'string') {
      return content;
    }
    const parts: readonly unknown[] = Array.isArray(content) ? content : [];
    return parts
      .flatMap(part =>
        stringField(part, 'type') === ContentBlockType.Text
          ? (stringField(part, 'text') ?? [])
          : [],
      )
      .join('\n');
  }

  #scanOf(lines: readonly TranscriptLine[], toolUseId: string): AnswerScan | null {
    const needle = JSON.stringify(toolUseId);
    const firstMention = lines.findIndex(entry => entry.text.includes(needle));
    return firstMention === -1 ? null : { firstMention, lines, needle, toolUseId };
  }

  public answerLineOf(toolUseId: string): null | number {
    const cached = this.#answerLines.get(toolUseId);
    if (cached !== undefined) {
      return cached;
    }
    const lines = this.#linesOrNull();
    if (lines === null) {
      return null;
    }
    const answer = this.#answerLineIn(lines, toolUseId);
    this.#answerLines.set(toolUseId, answer);
    return answer;
  }

  public resultTextOf(toolUseId: string): null | string {
    const cached = this.#resultTexts.get(toolUseId);
    if (cached !== undefined) {
      return cached;
    }
    const lines = this.#linesOrNull();
    const text = lines === null ? null : this.#resultTextIn(lines, toolUseId);
    if (text !== null) {
      this.#resultTexts.set(toolUseId, text);
    }
    return text;
  }
}
