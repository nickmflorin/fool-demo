import type { StepInput } from './split.mts';

import { sourceFileOf } from '../../../../sweeps/index.mts';

import { runsOf } from './chains.mts';
import { overlongLinesOf } from './lines.mts';
import { settleRun } from './settle.mts';

/**
 * Defines the text the pack step produced and how many chains it repacked.
 */
export interface PackResult {
  /**
   * The reason the file is refused, or null; where it is set, `text` is the input unchanged.
   */
  readonly failed: null | string;
  readonly packed: number;
  readonly text: string;
}

/**
 * Repacks each multi-line string chain into as few pieces as fit the width, keeping a repack only
 * where the file gains no overlong line.
 */
export const packStep = async ({
  formatter,
  path,
  text,
  width,
}: StepInput): Promise<PackResult> => {
  let current = text;
  let file = sourceFileOf(current, path);
  let runs = runsOf(file);
  let packed = 0;
  for (let index = 0; index < runs.length; index++) {
    const run = runs[index];
    if (
      run.skip !== null ||
      run.literals.length < 2 ||
      !current.slice(run.start, run.end).includes('\n')
    ) {
      continue;
    }
    const result = await settleRun({
      formatter,
      index,
      minimumPieces: 1,
      path,
      text: current,
      width,
    });
    if (result.kind === 'failed') {
      return { failed: result.reason, packed: 0, text };
    }
    if (result.kind !== 'settled') {
      continue;
    }
    const settled = sourceFileOf(result.text, path);
    if (overlongLinesOf(settled, width).length > overlongLinesOf(file, width).length) {
      continue;
    }
    current = result.text;
    file = settled;
    runs = runsOf(file);
    packed++;
  }
  return { failed: null, packed, text: current };
};
