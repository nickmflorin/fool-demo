import { relative } from 'node:path';

import type { CheckTrigger } from '../../../config/checks.mts';
import type { CheckedFile } from '../types.mts';
import type {
  RuleDiffFileTask,
  RuleDiffPassOptions,
  RuleDiffReport,
  RuleDiffRequest,
} from './types.mts';

import { RuleDiffJoinWaits, RuleDiffListsDismissals } from '../../../config/checks.mts';

import { RuleDiffFileJudge } from './rule-diff-file-judge.mts';
import { readTextIfPresent } from './rule-diff-file-text.mts';
import { RuleDiffPreparation } from './rule-diff-preparation.mts';
import { RuleDiffRunResult } from './rule-diff-run-result.mts';
import { RuleDiffSettlements } from './rule-diff-settlements.mts';
import { RuleDiffRecordKind } from './types.mts';

/**
 * Runs the rule-diff pass over a request's files: it prepares one prompt per governed file, handing
 * the preparation the deprecated declarations the prompts list, settles each through the verdict
 * store, appends a record of the run and reports the findings, the notes and the files that passed.
 *
 * A file whose diff is over the size ceiling or cannot be read is skipped and reported, never
 * judged. A file whose judgment did not land is noted and never reported as passing.
 *
 * Where the trigger lists dismissals, the file holding the list of those in force is rewritten on
 * every pass, emptied where none remains. Those in force are reported as one note that counts them
 * and names the file, and no note is emitted where none is in force.
 */
export class RuleDiffPass {
  readonly #fileJudge: RuleDiffFileJudge;
  readonly #options: RuleDiffPassOptions;

  private constructor(options: RuleDiffPassOptions, fileJudge: RuleDiffFileJudge) {
    this.#options = options;
    this.#fileJudge = fileJudge;
  }

  #checkedFilesOf(files: readonly string[]): CheckedFile[] {
    return files.flatMap(file => {
      const text = readTextIfPresent(file);
      return text === null ? [] : [{ path: relative(this.#options.root, file), text }];
    });
  }

  #inForceNotes(trigger: CheckTrigger): string[] {
    if (!RuleDiffListsDismissals[trigger]) {
      return [];
    }
    const inForce = this.#options.dismissals.active(this.#options.checkout);
    const listed = this.#options.dismissals.listInForce(inForce);
    if (inForce.length === 0) {
      return [];
    }
    const counted = `${inForce.length} ${inForce.length === 1 ? 'dismissal' : 'dismissals'}`;
    return [
      listed === null
        ? `rule-diff: ${counted} in force`
        : `rule-diff: ${counted} in force, listed in ${listed}`,
    ];
  }

  #passedOf(files: readonly string[], withheld: ReadonlySet<string>): string[] {
    return files.filter(file => !withheld.has(relative(this.#options.root, file)));
  }

  #prepare({ blobsBeforeRewrite, files }: RuleDiffRequest): RuleDiffPreparation {
    const checked = this.#checkedFilesOf(files);
    return RuleDiffPreparation.of({
      blobsBeforeRewrite,
      checkout: this.#options.checkout,
      deprecations: this.#options.deprecations,
      files: checked,
      selections: this.#options.library.checkedAfterWriteFor(checked),
    });
  }

  #reportOf(result: RuleDiffRunResult, passed: string[]): RuleDiffReport {
    const recorded = this.#options.records.append(result.record);
    return {
      findings: result.findings,
      guidance: result.guidance,
      notes: [
        ...result.notes,
        ...(recorded.kind === RuleDiffRecordKind.Failed
          ? [`rule-diff record not written: ${recorded.reason}`]
          : []),
      ],
      passed,
    };
  }

  async #settle(
    tasks: readonly RuleDiffFileTask[],
    trigger: CheckTrigger,
  ): Promise<RuleDiffSettlements> {
    const startedAt = this.#options.clock();
    const waitMs = RuleDiffJoinWaits[trigger];
    const timed =
      waitMs === null
        ? await this.#fileJudge.settleAll(tasks, startedAt)
        : await this.#fileJudge.collectBy(tasks, { startedAt, waitMs });
    return RuleDiffSettlements.of({ timed, waitedMs: this.#options.clock() - startedAt });
  }

  public static of(options: RuleDiffPassOptions): RuleDiffPass {
    return new RuleDiffPass(options, RuleDiffFileJudge.of(options));
  }

  public async run(request: RuleDiffRequest): Promise<RuleDiffReport> {
    const preparation = this.#prepare(request);
    if (preparation.tasks.length === 0) {
      return {
        findings: [],
        guidance: '',
        notes: [...preparation.notes, ...this.#inForceNotes(request.trigger)],
        passed: this.#passedOf(
          request.files,
          new Set([...preparation.oversized, ...preparation.unreadable]),
        ),
      };
    }
    const result = RuleDiffRunResult.of({
      at: this.#options.now(),
      dismissals: this.#options.dismissals,
      inForceNotes: this.#inForceNotes(request.trigger),
      preparation,
      settlements: await this.#settle(preparation.tasks, request.trigger),
      trigger: request.trigger,
    });
    return this.#reportOf(
      result,
      this.#passedOf(request.files, new Set([...result.withheldPaths, ...preparation.unreadable])),
    );
  }
}
