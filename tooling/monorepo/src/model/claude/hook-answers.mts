import type { HookAnswer } from './hook-answer.mts';
import type { HookAnswerMerge, HookPermission } from './types.mts';

import {
  HookAnswerJoiner,
  HookPermissionRanks,
  HookRefusedStatus,
} from '../../config/hook-dispatch.mts';
import { Lazy } from '../base/lazy.mts';
import { Model } from '../base/model.mts';

const withValue = (values: readonly string[], value: null | string): readonly string[] =>
  value === null ? values : [...values, value];

const joined = (values: readonly string[]): string | undefined =>
  values.length === 0 ? undefined : values.join(HookAnswerJoiner);

const permissionAfter = (
  current: HookPermission | null,
  next: HookPermission | null,
): HookPermission | null => {
  if (next === null) {
    return current;
  }
  if (current === null) {
    return next;
  }
  const rankGap = HookPermissionRanks[next.decision] - HookPermissionRanks[current.decision];
  if (rankGap > 0) {
    return next;
  }
  return rankGap === 0
    ? { decision: current.decision, reasons: [...current.reasons, ...next.reasons] }
    : current;
};

const mergeOf = (answers: readonly HookAnswer[]): HookAnswerMerge =>
  answers.reduce<HookAnswerMerge>(
    (merge, answer) => ({
      blockReasons: withValue(merge.blockReasons, answer.blockReason),
      contexts: withValue(merge.contexts, answer.additionalContext),
      event: merge.event ?? answer.event,
      failureStatus: merge.failureStatus ?? answer.failureStatus,
      isAnswered: merge.isAnswered || answer.hasAnswer,
      isRefused: merge.isRefused || answer.isRefused,
      permission: permissionAfter(merge.permission, answer.permission),
      systemMessages: withValue(merge.systemMessages, answer.systemMessage),
      // <--- DEMO ONLY ---> autopilot: the tool input an allowing hook answer replaces
      updatedInput: merge.updatedInput ?? answer.updatedInput,
    }),
    {
      blockReasons: [],
      contexts: [],
      event: null,
      failureStatus: null,
      isAnswered: false,
      isRefused: false,
      permission: null,
      systemMessages: [],
      // <--- DEMO ONLY ---> autopilot: the tool input an allowing hook answer replaces
      updatedInput: null,
    },
  );

// <--- DEMO ONLY ---> autopilot: the tool input an allowing hook answer replaces
const specificOutputOf = ({ contexts, event, permission, updatedInput }: HookAnswerMerge) => {
  if (event === null) {
    return undefined;
  }
  if (permission === null) {
    return { additionalContext: joined(contexts), hookEventName: event };
  }
  switch (permission.decision) {
    case 'allow':
      return {
        additionalContext: joined(contexts),
        hookEventName: event,
        permissionDecision: permission.decision,
        permissionDecisionReason: joined(permission.reasons),
        // <--- DEMO ONLY ---> autopilot: the tool input an allowing hook answer replaces
        updatedInput: updatedInput ?? undefined,
      };
    case 'ask':
    case 'deny':
      return {
        hookEventName: event,
        permissionDecision: permission.decision,
        permissionDecisionReason: joined([...permission.reasons, ...contexts]),
      };
  }
};

/**
 * Merges the answers of several hooks run for one event into the one answer Claude Code reads.
 */
export class HookAnswers extends Model<readonly HookAnswer[]> {
  readonly #merge = new Lazy(() => mergeOf(this.raw));

  private constructor(answers: readonly HookAnswer[]) {
    super(answers);
  }

  /**
   * The JSON of the merged answer, empty where no hook answered.
   */
  public get output(): string {
    const merge = this.#merge.value;
    if (!merge.isAnswered) {
      return '';
    }
    return JSON.stringify({
      decision: merge.blockReasons.length === 0 ? undefined : 'block',
      hookSpecificOutput: specificOutputOf(merge),
      reason: joined(merge.blockReasons),
      systemMessage: joined(merge.systemMessages),
    });
  }

  /**
   * The exit status of the merged answer: {@link HookRefusedStatus} where any hook refused, 0 where
   * any hook answered, and otherwise the first failed hook's status.
   *
   * Claude Code reads a hook's JSON only on exit 0, so one hook's failure status would otherwise
   * discard the denial another hook answered with.
   */
  public get status(): number {
    const merge = this.#merge.value;
    if (merge.isRefused) {
      return HookRefusedStatus;
    }
    if (merge.isAnswered) {
      return 0;
    }
    return merge.failureStatus ?? 0;
  }

  /**
   * Builds the merge of several hooks' answers, given in the order the hooks ran.
   */
  public static of(answers: readonly HookAnswer[]): HookAnswers {
    return new HookAnswers(answers);
  }
}
