import type { Result } from '@tooling/lib/errors';

import type { RuleViolationCount, RuleViolationCounterOptions } from './types.mts';
import type { RecordedWrite } from '../recorded-write.mts';
import type { RuleDiffModelCaller } from '../rule-diff/index.mts';
import type { GateTable } from '../selection/gates/index.mts';
import type { ILibraryRule } from '../types.mts';

import { RuleId } from '../../../config/generated/rule-ids.mts';
import {
  buildRuleDiffPrompt,
  RuleDiffJudgementKind,
  RuleDiffPromptKind,
} from '../rule-diff/index.mts';

import { RuleViolationCountError, RuleViolationCountFailure } from './types.mts';

type RuleViolationCountResult = Result<RuleViolationCount, RuleViolationCountError>;

interface TouchedWrite {
  readonly path: string;
  readonly rule: ILibraryRule;
  readonly touchedDiff: null | string;
}

const UnsampledReason = 'the write touched too little text to judge';

const OversizedReason = 'the write is too large to judge';

const UnmeasurableReason =
  "the rule's deprecated names are those of today's checkout and say nothing about an old write";

const NotJudgedReason = 'the transcript recorded no original file for the edit';

/**
 * Counts how many times a recorded write violates one rule, as a judge model reads the write.
 *
 * A write that cannot be counted reports a typed failure instead of a count.
 */
export class RuleViolationCounter {
  readonly #gates: GateTable;
  readonly #judge: RuleDiffModelCaller;

  private constructor({ gates, judge }: RuleViolationCounterOptions) {
    this.#gates = gates;
    this.#judge = judge;
  }

  async #countTouched({
    path,
    rule,
    touchedDiff,
  }: TouchedWrite): Promise<RuleViolationCountResult> {
    if (touchedDiff === null) {
      return {
        error: new RuleViolationCountError({
          code: RuleViolationCountFailure.Unsampled,
          path,
          reason: UnsampledReason,
          stem: rule.stem,
        }),
      };
    }
    const built = buildRuleDiffPrompt(
      [{ card: rule.card.text, paths: [path], stem: rule.stem }],
      [{ diff: touchedDiff, path }],
      { deprecatedNames: [] },
    );
    if (built.kind === RuleDiffPromptKind.Skipped) {
      return {
        error: new RuleViolationCountError({
          code: RuleViolationCountFailure.Oversized,
          path,
          reason: OversizedReason,
          stem: rule.stem,
        }),
      };
    }
    const judgement = await this.#judge.judge(built.prompt, {
      path,
      rules: [{ requirements: rule.card.requirements, stem: rule.stem }],
    });
    if (judgement.kind === RuleDiffJudgementKind.Unavailable) {
      return {
        error: new RuleViolationCountError({
          code: RuleViolationCountFailure.Unavailable,
          path,
          reason: judgement.reason,
          stem: rule.stem,
        }),
      };
    }
    return { data: { applies: true, violations: judgement.violations.length } };
  }

  public static of(options: RuleViolationCounterOptions): RuleViolationCounter {
    return new RuleViolationCounter(options);
  }

  /**
   * Counts the violations of a rule in a recorded write, or reports that the rule does not bind
   * the write.
   *
   * Returns a typed error instead where the write is an edit whose transcript recorded no original
   * file and whose path the rule matches, the write touched too little or too much text to judge,
   * the judge is unavailable, or the rule is `deprecated-apis`, which cannot be judged from a
   * recording. For an edit with no recorded original, whether the rule binds is decided from the
   * path alone.
   */
  public async countIn(
    write: RecordedWrite,
    rule: ILibraryRule,
  ): Promise<RuleViolationCountResult> {
    if (!rule.matches(write.repoPath)) {
      return { data: { applies: false } };
    }
    if (!write.isJudgeable) {
      return {
        error: new RuleViolationCountError({
          code: RuleViolationCountFailure.Unmeasurable,
          path: write.repoPath,
          reason: NotJudgedReason,
          stem: rule.stem,
        }),
      };
    }
    if (!this.heldStemsOf(write, rule).has(rule.stem)) {
      return { data: { applies: false } };
    }
    if (rule.stem === RuleId.DeprecatedApis) {
      return {
        error: new RuleViolationCountError({
          code: RuleViolationCountFailure.Unmeasurable,
          path: write.repoPath,
          reason: UnmeasurableReason,
          stem: rule.stem,
        }),
      };
    }
    return this.#countTouched({
      path: write.repoPath,
      rule,
      touchedDiff: write.touchedDiff,
    });
  }

  /**
   * Lists the stems of the rules the write is held on for the given rule, under the counter's gate
   * table.
   */
  public heldStemsOf(write: RecordedWrite, rule: ILibraryRule): ReadonlySet<string> {
    return write.heldStemsIn({ gates: this.#gates, library: [rule] });
  }
}
