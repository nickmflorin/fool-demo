import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { messageOf } from '@larder/node-lib/errors';

import type {
  RuleDiffRecordOutcome,
  RuleDiffRunRecord,
  RuleDiffRunRecordsOptions,
} from './types.mts';

import { RuleDiffStoreFolder } from './constants.mts';
import { RuleDiffRecordKind } from './types.mts';

const LogFile = 'runs.jsonl';

/**
 * Appends each rule-diff run as one line of a log under the store folder.
 */
export class RuleDiffRunRecords {
  readonly #directory: string;

  private constructor(directory: string) {
    this.#directory = directory;
  }

  public static at({ root }: RuleDiffRunRecordsOptions): RuleDiffRunRecords {
    return new RuleDiffRunRecords(join(root, RuleDiffStoreFolder));
  }

  public append(record: RuleDiffRunRecord): RuleDiffRecordOutcome {
    try {
      mkdirSync(this.#directory, { recursive: true });
      appendFileSync(join(this.#directory, LogFile), `${JSON.stringify(record)}\n`);
      return { kind: RuleDiffRecordKind.Written };
    } catch (error: unknown) {
      return { kind: RuleDiffRecordKind.Failed, reason: messageOf(error) };
    }
  }
}
