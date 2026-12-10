import { withoutFencedLines } from '@tooling/lib/markdown';

import { DescriptivePhrases, HindsightPhrases } from '../../config/inefficiency-remarks.mts';
import { Lazy } from '../base/index.mts';

const wholePhraseSource = (phrases: readonly string[]): string =>
  String.raw`(?<![\p{L}\p{N}_])(?:${phrases
    .map(phrase => phrase.replaceAll(' ', String.raw`\s+`))
    .join('|')})(?![\p{L}\p{N}_])`;

const HindsightPattern = new RegExp(wholePhraseSource(HindsightPhrases), 'iu');
const DescriptivePhrasePattern = new RegExp(wholePhraseSource(DescriptivePhrases), 'giu');
const CodeSpanPattern = /(?<!`)(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)/g;
const ParagraphBreakPattern = /(\n[\t\r ]*\n)/;
const RemovedTextPlaceholder = '|';

/**
 * Owns the text of one assistant reply, and finds where its prose outside code remarks on the
 * session's own inefficiency.
 */
export class AssistantReply {
  readonly #text: string;
  readonly #prose = new Lazy((): string =>
    withoutFencedLines(this.#text, { fill: 'empty' })
      .split(ParagraphBreakPattern)
      .map(paragraph => paragraph.replaceAll(CodeSpanPattern, RemovedTextPlaceholder))
      .join('')
      .replaceAll(DescriptivePhrasePattern, RemovedTextPlaceholder),
  );
  readonly #hindsightPhrase = new Lazy(
    (): null | string => HindsightPattern.exec(this.#prose.value)?.at(0) ?? null,
  );

  private constructor(text: string) {
    this.#text = text;
  }

  public get hindsightPhrase(): null | string {
    return this.#hindsightPhrase.value;
  }

  public static of(text: string): AssistantReply {
    return new AssistantReply(text);
  }
}
