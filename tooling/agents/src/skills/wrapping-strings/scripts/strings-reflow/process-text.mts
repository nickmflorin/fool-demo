import type { StringsStep } from './arguments.mts';
import type { Formatter } from './settle.mts';
import type { QueueEntry } from './split.mts';

import { packStep } from './pack.mts';
import { rewriteProofOf } from './proof.mts';
import { splitStep } from './split.mts';

/**
 * Defines one file's text and the steps to run over it.
 */
export interface TextInput {
  readonly formatter: Formatter;
  readonly path: string;
  readonly steps: readonly StringsStep[];
  readonly text: string;
  /**
   * The column no line may end past.
   */
  readonly width: number;
}

/**
 * Defines one file's reflowed text and what each step did to it.
 */
export interface StringsResult {
  /**
   * The reason the file is refused, or null; where it is set, `out` is the input unchanged.
   */
  readonly failed: null | string;
  readonly out: string;
  /**
   * The number of chains the pack step repacked.
   */
  readonly packed: number;
  /**
   * The overlong lines the split step could not shorten.
   */
  readonly queue: readonly QueueEntry[];
  /**
   * The number of string runs the split step split.
   */
  readonly split: number;
}

/**
 * Runs the requested steps over one file's text and proves the result, refusing the file where a
 * step fails or the proof does not hold.
 */
export const processText = async ({
  formatter,
  path,
  steps,
  text,
  width,
}: TextInput): Promise<StringsResult> => {
  const refused = (reason: string): StringsResult => ({
    failed: reason,
    out: text,
    packed: 0,
    queue: [],
    split: 0,
  });

  let out = text;
  let split = 0;
  let packed = 0;
  let queue: readonly QueueEntry[] = [];
  if (steps.includes('split')) {
    const result = await splitStep({ formatter, path, text: out, width });
    if (result.failed !== null) {
      return refused(result.failed);
    }
    ({ queue, split, text: out } = result);
  }
  if (steps.includes('pack')) {
    const result = await packStep({ formatter, path, text: out, width });
    if (result.failed !== null) {
      return refused(result.failed);
    }
    ({ packed, text: out } = result);
  }
  if (out !== text) {
    const proof = rewriteProofOf({ after: out, before: text, path });
    if (proof !== null) {
      return refused(proof);
    }
  }
  return { failed: null, out, packed, queue, split };
};
