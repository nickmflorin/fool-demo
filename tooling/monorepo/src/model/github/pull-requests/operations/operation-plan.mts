import { DateTime } from 'luxon';

import type { OperationUnit } from './operation-unit.mts';
import type {
  IOperationPlan,
  OperationCapUnit,
  OperationOwnershipEvent,
  OperationPlanInputs,
  OperationPullRequest,
  OperationQueueReason,
  OperationQueueReasonJson,
  OperationSchedule,
  OperationSections,
  RunningOperationJson,
  ScheduledOperation,
  ScheduledOperationJson,
  SlotOutcome,
} from './types/index.mts';
import type { PullRequestOperation } from '../../../../config/pull-requests/orchestration.mts';
import type { BranchCoordinationEventInput } from '../../../claude/sessions/index.mts';
import type { ParallelReviewModeSource } from '../../reviews/parallel/constants.mts';
import type { IParallelReviewPlan, ParallelReviewUnit } from '../../reviews/parallel/types.mts';
import type { PullRequestStateFacts } from '../state/types.mts';

import { Lazy } from '../../../base/lazy.mts';
import {
  BranchCoordinationEventKind,
  BranchSessions,
  SessionActivityKind,
} from '../../../claude/sessions/index.mts';
import { ReviewParallelMode } from '../../reviews/classifications/constants.mts';
import { ParallelReviewShape } from '../../reviews/parallel/constants.mts';
import { ParallelLimits } from '../../reviews/parallel/parallel-limits.mts';

import {
  OperationAbsentWord,
  OperationCapUnits,
  OperationKind,
  OperationQueueReasonKind,
  OperationStatus,
  OperationStatusOrder,
  OperationStatusTitles,
  SlotOutcomeKind,
} from './constants.mts';
import { OperationUnits } from './operation-units.mts';
import { SlotFill } from './slot-fill.mts';

/**
 * Schedules requested pull request operations under a slot cap, placing each unit to start now, to
 * queue, or as refused, and gives the ownership events a session records for the plan.
 *
 * An `owned` event is recorded only where a writing unit starts on a pull request the session does
 * not own, so a reading unit never takes ownership. A `released` event is recorded once a pull
 * request the session owns has no unit left to start or run.
 *
 * A writing unit on a pull request another session is writing still starts, annotated `beside`
 * with the names of those sessions, and a running writing unit silent for its stall limit is
 * marked stalled.
 */
export class OperationPlan implements IOperationPlan {
  readonly #runningFill = new Lazy(
    (): SlotFill<OperationUnit> =>
      SlotFill.over({
        cap: this.cap,
        held: this.units.running.map(({ slotRequest }) => slotRequest),
      }),
  );
  readonly #schedule = new Lazy(
    (): OperationSchedule =>
      this.units.requested.reduce<OperationSchedule>(
        (schedule, unit) => this.#scheduled(schedule, unit),
        { entries: [], fill: this.#runningFill.value },
      ),
  );
  readonly #entries = new Lazy((): readonly ScheduledOperation[] => [
    ...this.#schedule.value.entries,
    ...this.units.refused.map(
      (unit): ScheduledOperation => ({
        author: this.units.stateOf(unit.pullRequest).authorLogin,
        status: OperationStatus.Refused,
        unit,
      }),
    ),
  ]);
  readonly #inputs: OperationPlanInputs;
  readonly #limits = new Lazy((): ParallelLimits => ParallelLimits.of(this.#inputs));
  readonly #json = new Lazy((): string =>
    JSON.stringify(
      {
        cap: this.cap,
        capUnit: this.capUnit,
        done: this.units.done.map(({ json }) => json),
        entries: this.entries.map(OperationPlan.#entryJsonOf),
        free: this.#schedule.value.fill.free,
        maxSessions: this.maxSessions,
        mode: this.mode,
        modeSource: this.modeSource,
        pullRequests: this.pullRequests,
        running: this.units.running.map(
          (unit, index): RunningOperationJson => ({
            ...unit.json,
            stalled: this.#isStalled(unit, index),
          }),
        ),
        subagentCap: this.subagentCap,
        subagentCaps: {
          config: this.#limits.value.configSubagentCap,
          harness: this.harnessSubagentCap,
        },
      },
      null,
      2,
    ),
  );
  readonly #pullRequests = new Lazy((): readonly OperationPullRequest[] =>
    Array.from(
      new Set(
        [...this.units.requested, ...this.units.refused, ...this.units.running].map(
          ({ pullRequest }) => pullRequest,
        ),
      ),
      (number): OperationPullRequest => ({ number, owner: this.units.stateOf(number).owner }),
    ),
  );
  readonly #sections = new Lazy(
    (): OperationSections =>
      this.entries.reduce<OperationSections>(
        (sections, entry) => ({
          ...sections,
          [entry.status]: [...sections[entry.status], OperationPlan.#entryLineOf(entry)],
        }),
        {
          [OperationStatus.Queued]: [],
          [OperationStatus.Refused]: [],
          [OperationStatus.Start]: [],
        },
      ),
  );
  readonly #stalled = new Lazy((): readonly OperationUnit[] =>
    this.units.running.filter((unit, index) => this.#isStalled(unit, index)),
  );
  readonly #text = new Lazy((): string =>
    [
      `mode: ${this.mode} (${this.modeSource})`,
      `cap: ${this.cap} ${this.capUnit}`,
      [
        `subagent cap: ${this.subagentCap}`,
        `(max ${this.maxSubagents},`,
        `harness ${this.harnessSubagentCap ?? 'unset'})`,
      ].join(' '),
      `session cap: ${this.maxSessions}`,
      [
        `slots: ${this.units.running.reduce((held, { slots }) => held + slots, 0)} held by ` +
          'running units,',
        `${this.#schedule.value.fill.free} free once the units below start`,
      ].join(' '),
      ...OperationStatusOrder.flatMap(status =>
        OperationPlan.#sectionOf(OperationStatusTitles[status], this.#sections.value[status]),
      ),
      ...OperationPlan.#sectionOf(
        'pull requests',
        this.pullRequests.map(
          ({ number, owner }) => `  #${number}: owner ${owner ?? OperationAbsentWord}`,
        ),
      ),
      ...OperationPlan.#sectionOf(
        'running',
        this.units.running.map(
          (unit, index) => `  ${unit.line}${this.#isStalled(unit, index) ? ' (stalled)' : ''}`,
        ),
      ),
      ...OperationPlan.#sectionOf(
        'done',
        this.units.done.map(({ label }) => `  ${label}`),
      ),
    ].join('\n'),
  );
  readonly #units = new Lazy(
    (): OperationUnits =>
      OperationUnits.of({
        done: this.#inputs.done,
        readerSlots: this.#readerSlots(),
        requested: this.#inputs.requested,
        running: this.#inputs.running,
        stacks: this.#inputs.stacks,
        states: this.#inputs.states,
        takeovers: this.#inputs.takeovers,
      }),
  );

  private constructor(inputs: OperationPlanInputs) {
    this.#inputs = inputs;
  }

  public get cap(): number {
    switch (this.mode) {
      case ReviewParallelMode.Agents:
      case ReviewParallelMode.Auto:
      case ReviewParallelMode.Pool:
        return this.subagentCap;
      case ReviewParallelMode.Sessions:
        return this.maxSessions;
    }
  }

  public get capUnit(): OperationCapUnit {
    return OperationCapUnits[this.mode];
  }

  public get entries(): readonly ScheduledOperation[] {
    return this.#entries.value;
  }

  /**
   * The subagent cap the harness imposes, or `null` where it imposes none.
   */
  public get harnessSubagentCap(): null | number {
    return this.#limits.value.harnessSubagentCap;
  }

  public get json(): string {
    return this.#json.value;
  }

  public get maxSessions(): number {
    return this.#limits.value.maxSessions;
  }

  /**
   * The subagent cap the run sets, or the configured one where the run sets none.
   */
  public get maxSubagents(): number {
    return this.#limits.value.maxSubagents;
  }

  public get mode(): ReviewParallelMode {
    return this.#limits.value.mode;
  }

  public get modeSource(): ParallelReviewModeSource {
    return this.#limits.value.modeSource;
  }

  public get pullRequests(): readonly OperationPullRequest[] {
    return this.#pullRequests.value;
  }

  public get stalled(): readonly OperationUnit[] {
    return this.#stalled.value;
  }

  public get subagentCap(): number {
    return this.#limits.value.subagentCap;
  }

  public get text(): string {
    return this.#text.value;
  }

  public get units(): OperationUnits {
    return this.#units.value;
  }

  static #besideTextOf(beside: readonly string[]): string {
    return beside.length === 0 ? '' : ` (beside ${beside.join(', ')})`;
  }

  static #entryJsonOf(entry: ScheduledOperation): ScheduledOperationJson {
    switch (entry.status) {
      case OperationStatus.Queued:
        return {
          ...entry.unit.json,
          beside: entry.beside,
          reason: OperationPlan.#reasonJsonOf(entry.reason),
          status: entry.status,
        };
      case OperationStatus.Refused:
        return { ...entry.unit.json, author: entry.author, status: entry.status };
      case OperationStatus.Start:
        return { ...entry.unit.json, beside: entry.beside, status: entry.status };
    }
  }

  static #entryLineOf(entry: ScheduledOperation): string {
    switch (entry.status) {
      case OperationStatus.Queued:
        return (
          `  ${entry.unit.line}: ${OperationPlan.#reasonTextOf(entry.reason)}` +
          OperationPlan.#besideTextOf(entry.beside)
        );
      case OperationStatus.Refused:
        return (
          `  ${entry.unit.line}: ` +
          `another author's pull request (${entry.author}), never written`
        );
      case OperationStatus.Start:
        return `  ${entry.unit.line}${OperationPlan.#besideTextOf(entry.beside)}`;
    }
  }

  static #entryOf(
    outcome: SlotOutcome<OperationUnit>,
    beside: readonly string[],
  ): ScheduledOperation {
    switch (outcome.kind) {
      case SlotOutcomeKind.Behind:
        return {
          beside,
          reason: { kind: OperationQueueReasonKind.Behind },
          status: OperationStatus.Queued,
          unit: outcome.request.item,
        };
      case SlotOutcomeKind.Cap:
        return {
          beside,
          reason: { free: outcome.free, kind: OperationQueueReasonKind.Cap },
          status: OperationStatus.Queued,
          unit: outcome.request.item,
        };
      case SlotOutcomeKind.Lock:
        return {
          beside,
          reason: { kind: OperationQueueReasonKind.Writer, writer: outcome.holder },
          status: OperationStatus.Queued,
          unit: outcome.request.item,
        };
      case SlotOutcomeKind.Started:
        return { beside, status: OperationStatus.Start, unit: outcome.request.item };
    }
  }

  static #pooledSlotsOf(units: readonly ParallelReviewUnit[]): ReadonlyMap<number, number> {
    return units.reduce<{
      readonly charged: ReadonlySet<string>;
      readonly slots: ReadonlyMap<number, number>;
    }>(
      ({ charged, slots }, { number, passes }) => {
        const starting = (passes.at(0) ?? []).filter(name => !charged.has(name));
        return {
          charged: new Set([...charged, ...starting]),
          slots: new Map([...slots, [number, starting.length]]),
        };
      },
      { charged: new Set(), slots: new Map() },
    ).slots;
  }

  static #reasonJsonOf(reason: OperationQueueReason): OperationQueueReasonJson {
    switch (reason.kind) {
      case OperationQueueReasonKind.Behind:
        return { kind: reason.kind };
      case OperationQueueReasonKind.Cap:
        return { free: reason.free, kind: reason.kind };
      case OperationQueueReasonKind.WaitsOn:
        return { kind: reason.kind, units: reason.units.map(({ key }) => key) };
      case OperationQueueReasonKind.Writer:
        return { kind: reason.kind, writer: reason.writer.key };
    }
  }

  static #reasonTextOf(reason: OperationQueueReason): string {
    switch (reason.kind) {
      case OperationQueueReasonKind.Behind:
        return 'waits behind the cap';
      case OperationQueueReasonKind.Cap:
        return `waits for slots, ${reason.free} free`;
      case OperationQueueReasonKind.WaitsOn:
        return `waits on ${reason.units.map(({ label }) => label).join(', ')}`;
      case OperationQueueReasonKind.Writer:
        return `waits for the writer ${reason.writer.label} holds`;
    }
  }

  static #sectionOf(title: string, lines: readonly string[]): readonly string[] {
    return lines.length === 0 ? [`${title}: ${OperationAbsentWord}`] : [`${title}:`, ...lines];
  }

  static #writingOperationsOf(unit: OperationUnit): readonly PullRequestOperation[] {
    switch (unit.kind) {
      case OperationKind.Reading:
        return [];
      case OperationKind.Writing:
        return [unit.operation];
    }
  }

  #besideOf(unit: OperationUnit): readonly string[] {
    switch (unit.kind) {
      case OperationKind.Reading:
        return [];
      case OperationKind.Writing: {
        const { owner, sessions } = this.units.stateOf(unit.pullRequest);
        const { sessionNames } = BranchSessions.classify({
          changedSessionNames: sessions.flatMap(({ activity, name }) => {
            switch (activity) {
              case SessionActivityKind.Present:
                return [];
              case SessionActivityKind.Writing:
                return this.units.running.some(({ sessionName }) => sessionName === name)
                  ? []
                  : [name];
            }
          }),
          ownerName: owner,
        });
        return sessionNames ?? [];
      }
    }
  }

  #isStalled(unit: OperationUnit, index: number): boolean {
    const startedAt = this.#inputs.running.at(index)?.startedAt;
    if (startedAt === undefined || unit.stallMinutes === null) {
      return false;
    }
    const activity = this.units
      .stateOf(unit.pullRequest)
      .sessions.find(({ name }) => name === unit.sessionName)?.lastActivityAt;
    const activityAt =
      activity === null || activity === undefined ? null : DateTime.fromISO(activity);
    const silentSince = activityAt !== null && activityAt > startedAt ? activityAt : startedAt;
    return this.#inputs.now.diff(silentSince, 'minutes').minutes >= unit.stallMinutes;
  }

  #ownershipEventOf(
    { number, owner }: PullRequestStateFacts,
    session: string,
  ): BranchCoordinationEventInput | null {
    const event = { pullRequest: number, sessionId: session };
    if (owner !== session) {
      const operations = this.#startingOperationsOf(number);
      return operations.length === 0
        ? null
        : { ...event, kind: BranchCoordinationEventKind.Owned, operations };
    }
    if (
      !OperationUnits.pullRequestsRead(this.#inputs).includes(number) ||
      this.entries.some(({ unit }) => unit.pullRequest === number) ||
      this.#inputs.running.some(({ pullRequest }) => pullRequest === number)
    ) {
      return null;
    }
    return {
      ...event,
      kind: BranchCoordinationEventKind.Released,
      operations: Array.from(
        new Set(
          [...this.#inputs.requested, ...this.#inputs.done].flatMap(request =>
            request.pullRequest === number ? [request.operation] : [],
          ),
        ),
      ),
    };
  }

  #readerSlots(): ReadonlyMap<number, number> {
    switch (this.mode) {
      case ReviewParallelMode.Agents:
      case ReviewParallelMode.Auto:
      case ReviewParallelMode.Pool:
        return this.#inputs.reviews === null
          ? new Map()
          : this.#reviewSlotsOf(this.#inputs.reviews);
      case ReviewParallelMode.Sessions:
        return new Map();
    }
  }

  #reviewSlotsOf(reviews: IParallelReviewPlan): ReadonlyMap<number, number> {
    switch (reviews.shape) {
      case ParallelReviewShape.Agents:
      case ParallelReviewShape.Sessions:
      case ParallelReviewShape.Single:
        return new Map(
          Array.from(reviews.slotsByPullRequest, ([pullRequest, slots]) => [
            pullRequest,
            Math.min(slots, this.subagentCap),
          ]),
        );
      case ParallelReviewShape.Pool:
        return OperationPlan.#pooledSlotsOf(reviews.units);
    }
  }

  #scheduled({ entries, fill }: OperationSchedule, unit: OperationUnit): OperationSchedule {
    const beside = this.#besideOf(unit);
    const unfinished = this.units.unfinishedPrerequisitesOf(unit);
    if (unfinished.length > 0) {
      const reason = { kind: OperationQueueReasonKind.WaitsOn, units: unfinished } as const;
      return {
        entries: [...entries, { beside, reason, status: OperationStatus.Queued, unit }],
        fill,
      };
    }
    const admission = fill.admit(unit.slotRequest);
    return {
      entries: [...entries, OperationPlan.#entryOf(admission.outcome, beside)],
      fill: admission.fill,
    };
  }

  #startingOperationsOf(pullRequest: number): readonly PullRequestOperation[] {
    return Array.from(
      new Set(
        this.entries.flatMap(entry => {
          switch (entry.status) {
            case OperationStatus.Queued:
            case OperationStatus.Refused:
              return [];
            case OperationStatus.Start:
              return entry.unit.pullRequest === pullRequest
                ? OperationPlan.#writingOperationsOf(entry.unit)
                : [];
          }
        }),
      ),
    );
  }

  public static of(inputs: OperationPlanInputs): OperationPlan {
    return new OperationPlan(inputs);
  }

  public ownershipEventsOf(session: string): readonly OperationOwnershipEvent[] {
    return this.#inputs.states.flatMap(state => {
      const event = this.#ownershipEventOf(state, session);
      return event === null ? [] : [{ branch: state.headBranch, event }];
    });
  }
}
