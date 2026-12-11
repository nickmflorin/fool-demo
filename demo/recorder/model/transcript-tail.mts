import { readLinesFrom } from '../read-lines-from.mts';
import { parseJson } from '@tooling/lib/parse-json';

import type { TranscriptGain } from './types.mts';

import { SaidTextLimit } from '../config/run-recording.mts';

import { TranscriptAssistantLineSchema } from './schemas.mts';

const Ellipsis = '…';

/**
 * Reads what a session's or an agent's transcript gained since an offset, without reading the part
 * before it again.
 */
export class TranscriptTail {
  readonly #path: string;

  private constructor(path: string) {
    this.#path = path;
  }

  public static at(path: string): TranscriptTail {
    return new TranscriptTail(path);
  }

  /**
   * Cuts a text to its first line that holds anything, shortened to the limit an event carries.
   */
  public static saidOf(text: string): null | string {
    const line = text
      .split('\n')
      .map(candidate => candidate.replaceAll(/\s+/g, ' ').trim())
      .find(candidate => candidate !== '');
    if (line === undefined) {
      return null;
    }
    return line.length > SaidTextLimit
      ? `${line.slice(0, SaidTextLimit - Ellipsis.length).trimEnd()}${Ellipsis}`
      : line;
  }

  public gainFrom(offset: number): TranscriptGain {
    const read = readLinesFrom(this.#path, offset);
    const usage = new Map<string, number>();
    let said: null | string = null;
    for (const line of read.lines) {
      const parsed = TranscriptAssistantLineSchema.safeParse(parseJson(line).data);
      if (parsed.success) {
        const { content, id, usage: spent } = parsed.data.message;
        usage.set(
          id,
          spent.input_tokens +
            spent.output_tokens +
            spent.cache_creation_input_tokens +
            spent.cache_read_input_tokens,
        );
        const text = content.flatMap(block => ('text' in block ? [block.text] : [])).at(-1);
        said = (text === undefined ? null : TranscriptTail.saidOf(text)) ?? said;
      }
    }
    return { offset: read.offset, said, usage };
  }
}
