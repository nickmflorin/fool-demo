import { createHash } from 'node:crypto';

import { mapConcurrently } from '@tooling/lib/concurrency';

import type {
  RuleDiffDeadline,
  RuleDiffExpectation,
  RuleDiffFileJudgeOptions,
  RuleDiffFileKeyParts,
  RuleDiffFileSettlement,
  RuleDiffFileTask,
  RuleDiffJoinedSettlement,
  RuleDiffJudgement,
  RuleDiffModelCaller,
  RuleDiffRun,
  RuleDiffScreening,
  RuleDiffTimedSettlement,
  RuleDiffVerdict,
  RuleDiffVerdictStore,
  RuleDiffViolation,
} from './types.mts';

import {
  RuleDiffBackgroundStarts,
  RuleDiffClaimSlackMs,
  RuleDiffJoinPollMs,
  RuleDiffMaxParallelJudgments,
} from '../../../config/checks.mts';
import { RequirementsCard } from '../requirements-card.mts';

import { RuleDiffVerdicts } from './rule-diff-verdicts.mts';
import { RuleDiffJudgementKind, RuleDiffVerdictKind, RuleDiffVia } from './types.mts';

type RuleDiffFileTaskKeys = Pick<RuleDiffFileTask, 'key' | 'rewrittenFrom'>;

const digestOf = (text: string): string => createHash('sha256').update(text).digest('hex');

const pause = (milliseconds: number): Promise<void> =>
  new Promise(resolve => {
    setTimeout(resolve, milliseconds);
  });

const leftToCommitReasonOf = (waitMs: number): string =>
  `not judged within ${waitMs / 1000} s; left to the commit`;

const verdictOf = (violations: readonly RuleDiffViolation[]): RuleDiffVerdict =>
  violations.length === 0
    ? { kind: RuleDiffVerdictKind.Passed }
    : { kind: RuleDiffVerdictKind.Violations, violations };

/**
 * Settles each file of a rule-diff run against the verdict store.
 *
 * A key digests the prompt version, the rules' cards and the deprecated names the prompt lists.
 * Past the deadline, on a file the checkers rewrote, the judge records a deferred alias intent from
 * the rewritten key to the earlier one, so a verdict that lands late is carried to the rewritten
 * key.
 */
export class RuleDiffFileJudge {
  /**
   * Defines the version of the prompt that every verdict key folds in, so that bumping it leaves
   * each stored verdict unreachable.
   */
  public static readonly PromptVersion = 3;
  readonly #clock: () => number;
  readonly #handOff: RuleDiffFileJudgeOptions['handOff'];
  readonly #judge: RuleDiffModelCaller;
  readonly #now: () => string;
  readonly #ownsGroup: boolean;
  readonly #pid: number;
  readonly #verdicts: RuleDiffVerdictStore;

  private constructor({
    clock,
    handOff,
    judge,
    now,
    ownsGroup,
    pid,
    verdicts,
  }: RuleDiffFileJudgeOptions) {
    this.#clock = clock;
    this.#handOff = handOff;
    this.#judge = judge;
    this.#now = now;
    this.#ownsGroup = ownsGroup;
    this.#pid = pid;
    this.#verdicts = verdicts;
  }

  /**
   * Offers the tasks that no stored verdict or live run settles to the hand-off, and answers with
   * exactly those whose paths it reports as handed off, leaving the rest to be judged here.
   */
  #handedOffOf(tasks: readonly RuleDiffFileTask[]): Set<RuleDiffFileTask> {
    if (this.#handOff === undefined) {
      return new Set();
    }
    const unstarted = tasks.filter(
      task => this.#storedVerdictOf(task) === null && this.#runFor(task) === null,
    );
    if (unstarted.length === 0) {
      return new Set();
    }
    const handedOffPaths = new Set(this.#handOff(unstarted.map(task => task.path)));
    return new Set(unstarted.filter(task => handedOffPaths.has(task.path)));
  }

  async #joinBy(
    task: RuleDiffFileTask,
    deadline: number,
  ): Promise<null | RuleDiffJoinedSettlement> {
    const verdict = this.#storedVerdictOf(task);
    if (verdict !== null) {
      return { task, verdict, via: RuleDiffVia.Stored };
    }
    const run = this.#runFor(task);
    if (run === null) {
      return null;
    }
    const remainingMs = deadline - this.#clock();
    if (remainingMs <= 0) {
      return this.#stillRunning(task, run);
    }
    await pause(Math.min(RuleDiffJoinPollMs, remainingMs));
    return this.#joinBy(task, deadline);
  }

  async #joinHandedOff(
    task: RuleDiffFileTask,
    deadline: RuleDiffDeadline,
  ): Promise<RuleDiffFileSettlement> {
    const verdict = this.#storedVerdictOf(task);
    if (verdict !== null) {
      return { task, verdict, via: RuleDiffVia.Stored };
    }
    const remainingMs = deadline.startedAt + deadline.waitMs - this.#clock();
    if (remainingMs > 0) {
      await pause(Math.min(RuleDiffJoinPollMs, remainingMs));
      return this.#joinHandedOff(task, deadline);
    }
    const run = this.#runFor(task);
    return run === null ? this.#settleBy(task, deadline) : this.#stillRunning(task, run);
  }

  async #judgeClaimed(
    task: RuleDiffFileTask,
    judge: (prompt: string) => Promise<RuleDiffJudgement>,
  ): Promise<RuleDiffFileSettlement> {
    const raced = this.#storedVerdictOf(task);
    if (raced !== null) {
      return { task, verdict: raced, via: RuleDiffVia.Stored };
    }
    const cancelled = this.#verdicts.supersede({ key: task.key, path: task.path });
    const judgement = await judge(task.prompt);
    if (judgement.kind === RuleDiffJudgementKind.Unavailable) {
      return { cancelled, reason: judgement.reason, task, via: RuleDiffVia.Unavailable };
    }
    const verdict = verdictOf(judgement.violations);
    this.#verdicts.write({
      at: this.#now(),
      key: task.key,
      rules: RuleDiffFileJudge.stemsOf(task),
      usage: judgement.usage,
      verdict,
    });
    return {
      cancelled,
      dropped: judgement.dropped,
      task,
      usage: judgement.usage,
      verdict,
      via: RuleDiffVia.Judged,
    };
  }

  #runFor({ key, rewrittenFrom }: RuleDiffFileTaskKeys): null | RuleDiffRun {
    return (
      this.#verdicts.runningFor(key) ??
      (rewrittenFrom === null ? null : this.#verdicts.runningFor(rewrittenFrom))
    );
  }

  async #settleBy(
    task: RuleDiffFileTask,
    { startedAt, waitMs }: RuleDiffDeadline,
  ): Promise<RuleDiffFileSettlement> {
    const remainingMs = startedAt + waitMs - this.#clock();
    if (remainingMs <= 0) {
      return {
        cancelled: null,
        reason: leftToCommitReasonOf(waitMs),
        task,
        via: RuleDiffVia.Unavailable,
      };
    }
    const settlement = await this.#settleWith(task, prompt =>
      this.#judge.judge(prompt, task, remainingMs),
    );
    return settlement.via === RuleDiffVia.Unavailable && this.#clock() >= startedAt + waitMs
      ? { ...settlement, reason: leftToCommitReasonOf(waitMs) }
      : settlement;
  }

  async #settleUnlessStored(
    task: RuleDiffFileTask,
    joined: null | RuleDiffJoinedSettlement,
  ): Promise<RuleDiffFileSettlement> {
    if (joined === null) {
      return this.settle(task);
    }
    switch (joined.via) {
      case RuleDiffVia.Running:
        return this.settle(task);
      case RuleDiffVia.Stored:
        return joined;
    }
  }

  async #settleWith(
    task: RuleDiffFileTask,
    judge: (prompt: string) => Promise<RuleDiffJudgement>,
  ): Promise<RuleDiffFileSettlement> {
    const verdict = this.#storedVerdictOf(task);
    if (verdict !== null) {
      return { task, verdict, via: RuleDiffVia.Stored };
    }
    const claimed = this.#verdicts.claim({
      key: task.key,
      ownsGroup: this.#ownsGroup,
      pid: this.#pid,
      startedAt: this.#now(),
    });
    if (claimed.error !== undefined) {
      return { pid: claimed.error.pid, task, via: RuleDiffVia.Running };
    }
    try {
      return await this.#judgeClaimed(task, judge);
    } finally {
      this.#verdicts.release(task.key);
    }
  }

  #stillRunning(task: RuleDiffFileTask, { pid }: RuleDiffRun): RuleDiffJoinedSettlement {
    if (task.rewrittenFrom !== null) {
      this.#verdicts.deferAlias({ from: task.rewrittenFrom, to: task.key });
    }
    return { pid, task, via: RuleDiffVia.Running };
  }

  #storedVerdictOf({ key, rewrittenFrom }: RuleDiffFileTaskKeys): null | RuleDiffVerdict {
    const stored = this.#verdicts.read(key);
    if (stored !== null) {
      return stored.verdict;
    }
    if (rewrittenFrom === null || !this.#verdicts.alias({ from: rewrittenFrom, to: key })) {
      return null;
    }
    const { verdict } = this.#verdicts.read(key) ?? { verdict: null };
    return verdict;
  }

  #timed(settlement: RuleDiffFileSettlement, startedAt: number): RuleDiffTimedSettlement {
    return { settlement, waitedMs: this.#clock() - startedAt };
  }

  public static keyOf({
    blob,
    deprecatedNames,
    headBlob,
    path,
    rules,
  }: RuleDiffFileKeyParts): string {
    return RuleDiffVerdicts.keyOf({
      blob,
      configDigest: digestOf(
        JSON.stringify([
          RuleDiffFileJudge.PromptVersion,
          rules.map(rule => `${rule.stem}\u0000${rule.card}`).toSorted(),
          deprecatedNames,
        ]),
      ),
      headBlob,
      path,
    });
  }

  public static of(options: RuleDiffFileJudgeOptions): RuleDiffFileJudge {
    return new RuleDiffFileJudge(options);
  }

  /**
   * Screens the violations a model reported for a file, keeping those on the judged file that cite
   * a listed rule and a requirement of that rule's card.
   */
  public static screen(
    violations: readonly RuleDiffViolation[],
    { path, rules }: RuleDiffExpectation,
  ): RuleDiffScreening {
    const requirementsByStem = new Map(rules.map(rule => [rule.stem, rule.requirements]));
    const kept = violations.flatMap((violation): RuleDiffViolation[] => {
      if (violation.file !== path) {
        return [];
      }
      const requirements = requirementsByStem.get(violation.rule);
      if (requirements === undefined) {
        return [];
      }
      const requirement = RequirementsCard.matching(violation.requirement, requirements);
      return requirement === null ? [] : [{ ...violation, requirement }];
    });
    return { dropped: violations.length - kept.length, violations: kept };
  }

  public static stemsOf({ rules }: Pick<RuleDiffFileTask, 'rules'>): string[] {
    return rules.map(rule => rule.stem);
  }

  /**
   * Collects the settlement of each task before a deadline, waiting on and settling the files
   * concurrently.
   *
   * A file handed to a background worker is waited on rather than judged here, and is reported as
   * running or left to the commit where the deadline passes before its verdict lands.
   */
  public async collectBy(
    tasks: readonly RuleDiffFileTask[],
    deadline: RuleDiffDeadline,
  ): Promise<RuleDiffTimedSettlement[]> {
    const handedOff = this.#handedOffOf(tasks);
    const entries = [...tasks.entries()];
    const groups = await Promise.all([
      Promise.all(
        entries.flatMap(([position, task]) =>
          handedOff.has(task)
            ? [
                this.#joinHandedOff(task, deadline).then(settlement => ({
                  position,
                  timed: this.#timed(settlement, deadline.startedAt),
                })),
              ]
            : [],
        ),
      ),
      mapConcurrently(
        entries.filter(([, task]) => !handedOff.has(task)),
        async ([position, task]) => ({
          position,
          timed: this.#timed(
            (await this.#joinBy(task, deadline.startedAt + deadline.waitMs)) ??
              (await this.#settleBy(task, deadline)),
            deadline.startedAt,
          ),
        }),
        { limit: RuleDiffMaxParallelJudgments },
      ),
    ]);
    return groups
      .flat()
      .toSorted((left, right) => left.position - right.position)
      .map(({ timed }) => timed);
  }

  public settle(task: RuleDiffFileTask): Promise<RuleDiffFileSettlement> {
    return this.#settleWith(task, prompt => this.#judge.judge(prompt, task));
  }

  /**
   * Settles each task of a run that no deadline bounds, as a commit does.
   *
   * A file a live background judgment holds is waited on, and is reported as running where that
   * judgment still holds it afterwards; every other unsettled file is judged under the full
   * timeout.
   */
  public settleAll(
    tasks: readonly RuleDiffFileTask[],
    startedAt: number,
  ): Promise<RuleDiffTimedSettlement[]> {
    if (this.#ownsGroup) {
      this.#verdicts.queue({
        keys: tasks.map(task => task.key),
        pid: this.#pid,
        startedAt: this.#now(),
      });
    }
    return mapConcurrently(
      tasks,
      async task => {
        const joined = await this.#joinBy(
          task,
          this.#clock() + RuleDiffBackgroundStarts.workerLifetimeMs + RuleDiffClaimSlackMs,
        );
        const settlement = await this.#settleUnlessStored(task, joined);
        this.#verdicts.dequeue({ key: task.key, pid: this.#pid });
        return this.#timed(settlement, startedAt);
      },
      { limit: RuleDiffMaxParallelJudgments },
    );
  }
}
