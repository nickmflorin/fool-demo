import type {
  RuleDiffJudgedViolation,
  RuleDiffRunRecord,
  RuleDiffRunResultParts,
} from './types.mts';

import { Lazy } from '../../base/index.mts';

import { RuleDiffDismissals } from './rule-diff-dismissals.mts';

const RuleDiffGuidance =
  'Change the diff so it meets the quoted requirement of the named rule, whose full text is ' +
  '.rule-library/<rule stem>.md. Where a finding is wrong, dismiss it with ' +
  "`yarn rules:diff:dismiss <file> <rule stem> '<requirement>'`, which holds until the file is " +
  'committed.';

/**
 * Turns the settlements of a rule-diff run into its result: the findings that no dismissal covers,
 * the guidance, the notes, the record of the run and the paths withheld from the passed files.
 */
export class RuleDiffRunResult {
  readonly #parts: RuleDiffRunResultParts;
  readonly #dismissed = new Lazy(() =>
    this.#parts.dismissals.dismissalsOf(this.#parts.settlements.violations),
  );
  readonly #raised = new Lazy((): RuleDiffJudgedViolation[] =>
    this.#parts.settlements.violations.filter(entry => !this.#dismissed.value.has(entry)),
  );
  readonly #record = new Lazy(
    (): RuleDiffRunRecord => ({
      ...this.#parts.settlements.usage,
      at: this.#parts.at,
      fileCount: this.#parts.preparation.tasks.length,
      files: this.#parts.settlements.fileRecords,
      stems: this.#parts.preparation.stems,
      trigger: this.#parts.trigger,
      violationCount: this.#parts.settlements.violations.length,
      waitedMs: this.#parts.settlements.waitedMs,
    }),
  );

  private constructor(parts: RuleDiffRunResultParts) {
    this.#parts = parts;
  }

  public get findings(): string[] {
    return this.#raised.value.map(
      ({ path, violation }) =>
        `${path}: ${violation.rule}: ${violation.reason} (requirement: ${violation.requirement})`,
    );
  }

  public get guidance(): string {
    return this.#raised.value.length > 0 ? RuleDiffGuidance : '';
  }

  public get notes(): string[] {
    return [
      ...this.#parts.preparation.notes,
      ...this.#parts.settlements.notes,
      ...Array.from(
        this.#dismissed.value.values(),
        dismissal => `rule-diff finding dismissed: ${RuleDiffDismissals.describe(dismissal)}`,
      ),
      ...this.#parts.inForceNotes,
      this.#summary,
    ];
  }

  public get record(): RuleDiffRunRecord {
    return this.#record.value;
  }

  public get withheldPaths(): Set<string> {
    return new Set([
      ...this.#parts.preparation.oversized,
      ...this.#parts.settlements.unsettledPaths,
      ...this.#raised.value.map(entry => entry.path),
    ]);
  }

  get #summary(): string {
    const counts = `${this.record.stems.length} rules over ${this.record.fileCount} files`;
    const judged = `${this.#parts.settlements.judgedCount} judged`;
    const seconds = (this.record.waitedMs / 1000).toFixed(1);
    const tokens = this.record.inputTokens + this.record.outputTokens;
    return `rule-diff: ${counts} (${judged}), ${seconds}s, ${tokens} tokens`;
  }

  public static of(parts: RuleDiffRunResultParts): RuleDiffRunResult {
    return new RuleDiffRunResult(parts);
  }
}
