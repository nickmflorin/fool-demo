import type { Result } from '@tooling/lib/errors';
import { InvalidFileError } from '@tooling/lib/errors';
import { readJsonFile } from '@tooling/lib/json-file';

import type { ParallelReviewModeSource } from './constants.mts';
import type {
  IParallelReviewPlan,
  ParallelReviewChoice,
  ParallelReviewFallback,
  ParallelReviewPlacement,
  ParallelReviewPlanEntry,
  ParallelReviewPlanFiles,
  ParallelReviewPlanInputs,
  ParallelReviewPlanOperations,
  ParallelReviewPlanPullRequestReadOptions,
  ParallelReviewPlanReadError,
  ParallelReviewPlanRecord,
  ParallelReviewPlanSources,
  ParallelReviewPullRequest,
  ParallelReviewPullRequestPlanSources,
  ParallelReviewPullRequests,
  ParallelReviewReaderQueue,
  ParallelReviewReaderRemainder,
  ParallelReviewRunPlanSources,
  ParallelReviewRunServing,
  ParallelReviewSlotNeed,
  ParallelReviewUnit,
} from './types.mts';

import { PullRequestOperation } from '../../../../config/pull-requests/orchestration.mts';
import { ReviewCorpusLeadReader } from '../../../../config/rules.mts';
import { Lazy } from '../../../base/lazy.mts';
import { Model } from '../../../base/model.mts';
import { ReviewCorpusPlanRecordSchema } from '../../../rules/schemas.mts';
import { ReviewCorpusRunLayout } from '../../../rules/selection/reviewing/run/layout.mts';
import { ReviewParallelMode } from '../classifications/constants.mts';

import {
  ParallelReviewCapUnits,
  ParallelReviewCorpus,
  ParallelReviewReaderKeyPattern,
  ParallelReviewShape,
} from './constants.mts';
import { ParallelLimits } from './parallel-limits.mts';
import { ParallelReviewRunPlanSchema } from './schemas.mts';

/**
 * Chooses the shape reviews of several pull requests run in at once, sizes each review in that
 * shape, and queues the readers that launch against the cap, holding those whose every review is
 * barred from starting.
 */
export class ParallelReviewPlan
  extends Model<ParallelReviewPlanInputs>
  implements IParallelReviewPlan
{
  readonly #choice = new Lazy((): ParallelReviewChoice => this.#choose());
  readonly #json = new Lazy((): string => JSON.stringify(this.record, null, 2));
  readonly #launched = new Lazy(
    (): ReadonlySet<string> =>
      this.raw.progress === undefined
        ? new Set()
        : new Set([...this.raw.progress.running, ...this.raw.progress.done]),
  );
  readonly #limits = new Lazy((): ParallelLimits => ParallelLimits.of(this.raw));
  readonly #pullRequests = new Lazy((): readonly ParallelReviewPullRequest[] =>
    this.raw.pullRequests.map(({ readers, ...pullRequest }) => ({
      ...pullRequest,
      readers: Array.from(new Set(readers)),
    })),
  );
  readonly #record = new Lazy(
    (): ParallelReviewPlanRecord => ({
      cap: this.cap,
      fallback: this.fallback,
      mode: this.mode,
      modeSource: this.modeSource,
      reason: this.reason,
      shape: this.shape,
      sharedReaders: Object.keys(this.sharedReaders).length === 0 ? undefined : this.sharedReaders,
      subagentCap: this.subagentCap,
      subagentCaps: { config: this.configSubagentCap, harness: this.harnessSubagentCap },
      units: this.units,
    }),
  );
  readonly #servedBy = new Lazy(
    (): Map<string, number[]> =>
      new Map(
        Array.from(
          Map.groupBy(
            this.#pullRequests.value.flatMap(({ number, readers }) =>
              readers.map(name => ({ name, number })),
            ),
            ({ name }) => name,
          ),
          ([name, served]): [string, number[]] => [name, served.map(({ number }) => number)],
        ),
      ),
  );
  readonly #runReaders = new Lazy((): readonly string[] => Array.from(this.#servedBy.value.keys()));
  readonly #runPasses = new Lazy((): readonly (readonly string[])[] =>
    this.#chunksOf(this.#runReaders.value),
  );
  readonly #sharedReaders = new Lazy(
    (): Record<string, number[]> =>
      Object.fromEntries(
        Array.from(this.#servedBy.value).filter(([, numbers]) => numbers.length > 1),
      ),
  );
  readonly #slotsByPullRequest = new Lazy(
    (): ReadonlyMap<number, number> =>
      new Map(this.units.map(({ number, slots }) => [number, slots])),
  );
  readonly #text = new Lazy((): string =>
    [
      `shape: ${this.shape}`,
      `mode: ${this.mode} (${this.modeSource})`,
      `cap: ${this.cap} ${ParallelReviewCapUnits[this.shape]}`,
      [
        `subagent cap: ${this.subagentCap}`,
        `(config ${this.configSubagentCap},`,
        `harness ${this.harnessSubagentCap ?? 'unset'})`,
      ].join(' '),
      `slots: ${this.units.map(unit => `${unit.number}=${unit.slots}`).join(' ')}`,
      `readers: ${this.units.map(unit => `${unit.number}=${unit.readers.length}`).join(' ')}`,
      `passes: ${this.units.map(unit => this.#passesLineOf(unit)).join(' ')}`,
      `reason: ${this.reason}`,
      ...(this.fallback === null
        ? []
        : [`fallback: ${this.fallback.requested} refused, ${this.fallback.reason}`]),
    ].join('\n'),
  );
  readonly #units = new Lazy((): readonly ParallelReviewUnit[] => {
    switch (this.shape) {
      case ParallelReviewShape.Agents:
        return this.#wholeReviews(readers => 1 + readers.length);
      case ParallelReviewShape.Pool:
        return this.#pooledReviews();
      case ParallelReviewShape.Sessions:
      case ParallelReviewShape.Single:
        return this.#wholeReviews(() => 1);
    }
  });

  private constructor(inputs: ParallelReviewPlanInputs) {
    super(inputs);
  }

  public get cap(): number {
    switch (this.shape) {
      case ParallelReviewShape.Agents:
      case ParallelReviewShape.Pool:
        return this.subagentCap;
      case ParallelReviewShape.Sessions:
        return this.#limits.value.maxSessions;
      case ParallelReviewShape.Single:
        return 1;
    }
  }

  public get configSubagentCap(): number {
    return this.#limits.value.configSubagentCap;
  }

  public get fallback(): null | ParallelReviewFallback {
    return this.#choice.value.fallback;
  }

  public get harnessSubagentCap(): null | number {
    return this.#limits.value.harnessSubagentCap;
  }

  public get json(): string {
    return this.#json.value;
  }

  public get mode(): ReviewParallelMode {
    return this.#limits.value.mode;
  }

  public get modeSource(): ParallelReviewModeSource {
    return this.#limits.value.modeSource;
  }

  public get reason(): string {
    return this.#choice.value.reason;
  }

  public get record(): ParallelReviewPlanRecord {
    return this.#record.value;
  }

  public get shape(): ParallelReviewShape {
    return this.#choice.value.shape;
  }

  public get sharedReaders(): Partial<Record<string, readonly number[]>> {
    return this.#sharedReaders.value;
  }

  public get slotsByPullRequest(): ReadonlyMap<number, number> {
    return this.#slotsByPullRequest.value;
  }

  public get subagentCap(): number {
    return this.#limits.value.subagentCap;
  }

  public get text(): string {
    return this.#text.value;
  }

  public get units(): readonly ParallelReviewUnit[] {
    return this.#units.value;
  }

  static #filesOf(
    number: number,
    entriesByNumber: ReadonlyMap<number, readonly ParallelReviewPlanEntry[]>,
  ): ParallelReviewPlanFiles {
    return {
      number,
      paths: (entriesByNumber.get(number) ?? []).map(entry => entry.path),
    };
  }

  static #pullRequestOf(
    { number, paths }: ParallelReviewPlanFiles,
    mode: ReviewParallelMode,
  ): Result<ParallelReviewPullRequest, ParallelReviewPlanReadError> {
    if (paths.length === 0) {
      return { data: { number, readers: ParallelReviewPlan.#unplannedReadersOf(number, mode) } };
    }
    const readers = paths.reduce<Result<readonly string[], ParallelReviewPlanReadError>>(
      (read, path) => {
        if (read.error !== undefined) {
          return read;
        }
        const record = readJsonFile(path, {
          requireExistence: true,
          schema: ReviewCorpusPlanRecordSchema,
        });
        return record.error === undefined
          ? { data: [...read.data, ...record.data.readers.map(({ name }) => `${number}:${name}`)] }
          : record;
      },
      { data: [] },
    );
    if (readers.error !== undefined) {
      return readers;
    }
    return { data: { number, readers: readers.data } };
  }

  static #pullRequestPlanOf({
    entries,
    pullRequests,
    settings,
  }: ParallelReviewPlanPullRequestReadOptions): Result<
    ParallelReviewPlan,
    ParallelReviewPlanReadError
  > {
    const entriesByNumber = Map.groupBy(entries, entry => entry.number);
    return ParallelReviewPlan.read({
      ...settings,
      corpus: ParallelReviewCorpus.PullRequest,
      pullRequests: [
        ParallelReviewPlan.#filesOf(pullRequests[0], entriesByNumber),
        ...pullRequests
          .slice(1)
          .map(number => ParallelReviewPlan.#filesOf(number, entriesByNumber)),
      ],
    });
  }

  static #queueOf<T>(
    [first, ...rest]: readonly [T, ...T[]],
    pullRequestOf: (item: T) => Result<ParallelReviewPullRequest, ParallelReviewPlanReadError>,
  ): Result<ParallelReviewPullRequests, ParallelReviewPlanReadError> {
    const head = pullRequestOf(first);
    if (head.error !== undefined) {
      return head;
    }
    return rest.reduce<Result<ParallelReviewPullRequests, ParallelReviewPlanReadError>>(
      (read, item) => {
        if (read.error !== undefined) {
          return read;
        }
        const next = pullRequestOf(item);
        return next.error === undefined ? { data: [...read.data, next.data] } : next;
      },
      { data: [head.data] },
    );
  }

  static #readPullRequestPlans({
    corpus,
    pullRequests,
    ...settings
  }: ParallelReviewPullRequestPlanSources): Result<
    ParallelReviewPlan,
    ParallelReviewPlanReadError
  > {
    const { mode } = ParallelLimits.of(settings);
    const queue = ParallelReviewPlan.#queueOf(pullRequests, files =>
      ParallelReviewPlan.#pullRequestOf(files, mode),
    );
    if (queue.error !== undefined) {
      return queue;
    }
    return { data: ParallelReviewPlan.of({ ...settings, corpus, pullRequests: queue.data }) };
  }

  static #readRunPlan({
    corpus,
    path,
    pullRequests,
    ...settings
  }: ParallelReviewRunPlanSources): Result<ParallelReviewPlan, ParallelReviewPlanReadError> {
    const record = readJsonFile(path, {
      requireExistence: true,
      schema: ParallelReviewRunPlanSchema,
    });
    if (record.error !== undefined) {
      return record;
    }
    const serving = new Map(
      Array.from(
        Map.groupBy(
          record.data.readers.flatMap(({ name, pullRequests: served }) =>
            served.map(number => ({ name, number })),
          ),
          ({ number }) => number,
        ),
        ([number, readers]): [number, string[]] => [number, readers.map(({ name }) => name)],
      ),
    );
    const queue = ParallelReviewPlan.#queueOf(pullRequests, number =>
      ParallelReviewPlan.#runPullRequestOf(number, { path, serving }),
    );
    if (queue.error !== undefined) {
      return queue;
    }
    return { data: ParallelReviewPlan.of({ ...settings, corpus, pullRequests: queue.data }) };
  }

  static #runPullRequestOf(
    number: number,
    { path, serving }: ParallelReviewRunServing,
  ): Result<ParallelReviewPullRequest, InvalidFileError> {
    const readers = serving.get(number);
    if (readers === undefined) {
      return {
        error: new InvalidFileError({
          expected: 'a run plan',
          issues: [`no reader serves pull request ${number}`],
          path,
        }),
      };
    }
    const lead = ReviewCorpusRunLayout.leadNameOf(number);
    return {
      data: {
        number,
        readers: readers.toSorted((left, right) => Number(right === lead) - Number(left === lead)),
      },
    };
  }

  static #unplannedReadersOf(number: number, mode: ReviewParallelMode): readonly string[] {
    switch (mode) {
      case ReviewParallelMode.Agents:
      case ReviewParallelMode.Auto:
      case ReviewParallelMode.Pool:
        return [`${number}:${ReviewCorpusLeadReader}`];
      case ReviewParallelMode.Sessions:
        return [];
    }
  }

  #agentsAsked(): ParallelReviewChoice {
    const count = this.raw.pullRequests.length;
    const slots = Math.max(...this.#pullRequests.value.map(({ readers }) => 1 + readers.length));
    const subject = "the largest review's orchestrator and readers";
    if (slots > this.subagentCap) {
      const reason = this.#pastCap({ need: slots, subject });
      return this.#pool(reason, { reason, requested: ReviewParallelMode.Agents });
    }
    const need = `${subject} need ${slots} slots`;
    const within = `within the cap of ${this.subagentCap} subagents`;
    const outcome = `each of the ${count} reviews gets an orchestrating agent`;
    return {
      fallback: null,
      reason: `${this.mode}: ${need}, ${within}, so ${outcome}`,
      shape: ParallelReviewShape.Agents,
    };
  }

  #automatic(): ParallelReviewChoice {
    const count = this.raw.pullRequests.length;
    const slots = this.#pullRequests.value.reduce(
      (total, { readers }) => total + 1 + readers.length,
      0,
    );
    const subject = `${count} reviews as agents`;
    if (slots > this.subagentCap) {
      return this.#pool(this.#pastCap({ need: slots, subject }), null);
    }
    const need = `${subject} need ${slots} slots`;
    const within = `within the cap of ${this.subagentCap} subagents`;
    const outcome = 'every review runs at once with an orchestrating agent';
    return {
      fallback: null,
      reason: `${this.mode}: ${need}, ${within}, so ${outcome}`,
      shape: ParallelReviewShape.Agents,
    };
  }

  #choose(): ParallelReviewChoice {
    if (this.raw.pullRequests.length === 1) {
      return {
        fallback: null,
        reason: 'one pull request, so the calling session reviews it itself',
        shape: ParallelReviewShape.Single,
      };
    }
    switch (this.raw.corpus) {
      case ParallelReviewCorpus.PullRequest:
        return this.#modeChoice();
      case ParallelReviewCorpus.Run:
        return this.#runChoice();
    }
  }

  #chunksOf(readers: readonly string[]): readonly (readonly string[])[] {
    return Array.from({ length: Math.ceil(readers.length / this.subagentCap) }, (_chunk, pass) =>
      readers.slice(pass * this.subagentCap, (pass + 1) * this.subagentCap),
    );
  }

  #modeChoice(): ParallelReviewChoice {
    switch (this.mode) {
      case ReviewParallelMode.Agents:
        return this.#agentsAsked();
      case ReviewParallelMode.Auto:
        return this.#automatic();
      case ReviewParallelMode.Pool:
        return this.#pool('the mode names a pool', null);
      case ReviewParallelMode.Sessions:
        return this.#sessions();
    }
  }

  #passesLineOf({ number, passes }: ParallelReviewUnit): string {
    return `${number}=${passes
      .map(pass => `[${pass.map(name => this.readerLabelOf(name)).join(', ')}]`)
      .join(' ')}`;
  }

  #pastCap({ need, subject }: ParallelReviewSlotNeed): string {
    const cap = `the cap of ${this.subagentCap} subagents in one session`;
    return `${subject} need ${need} slots, past ${cap}`;
  }

  #pool(cause: string, fallback: null | ParallelReviewFallback): ParallelReviewChoice {
    const outcome = 'the calling session launches every reader itself';
    return {
      fallback,
      reason: `${this.mode}: ${cause}, so ${outcome}`,
      shape: ParallelReviewShape.Pool,
    };
  }

  #pooledQueueOf({ barred, occupiedSlots }: ParallelReviewPlacement): ParallelReviewReaderQueue {
    const { held, queued } = this.#remainderOf(this.#launched.value, barred);
    const free = Math.max(this.cap - new Set(this.raw.progress?.running).size - occupiedSlots, 0);
    return { held, now: queued.slice(0, free), waiting: queued.slice(free) };
  }

  #pooledReviews(): readonly ParallelReviewUnit[] {
    return this.#pullRequests.value.map(({ number, readers }) => {
      const own = new Set(readers);
      return {
        number,
        passes: this.#runPasses.value.map(pass => pass.filter(name => own.has(name))),
        readers,
        slots: readers.length,
      };
    });
  }

  #remainderOf(
    skipped: ReadonlySet<string>,
    barred: ReadonlySet<number>,
  ): ParallelReviewReaderRemainder {
    return Array.from(this.#servedBy.value).reduce<ParallelReviewReaderRemainder>(
      ({ held, queued }, [name, numbers]) => {
        if (skipped.has(name)) {
          return { held, queued };
        }
        return numbers.every(number => barred.has(number))
          ? { held: [...held, name], queued }
          : { held, queued: [...queued, name] };
      },
      { held: [], queued: [] },
    );
  }

  #runChoice(): ParallelReviewChoice {
    const cause = [
      `one corpus serves the ${this.raw.pullRequests.length} pull requests`,
      `each of its ${this.#runReaders.value.length} readers launched once`,
    ].join(', ');
    switch (this.mode) {
      case ReviewParallelMode.Agents:
      case ReviewParallelMode.Sessions:
        return this.#pool(cause, { reason: cause, requested: this.mode });
      case ReviewParallelMode.Auto:
      case ReviewParallelMode.Pool:
        return this.#pool(cause, null);
    }
  }

  #sessions(): ParallelReviewChoice {
    const outcome = `each of the ${this.raw.pullRequests.length} reviews gets a session`;
    const cap = `cap ${this.#limits.value.maxSessions}`;
    return {
      fallback: null,
      reason: `${this.mode}: the mode names sessions, so ${outcome} (${cap})`,
      shape: ParallelReviewShape.Sessions,
    };
  }

  #startedQueueOf({ barred, started }: ParallelReviewPlacement): ParallelReviewReaderQueue {
    const now = new Set(
      this.units.flatMap(({ number, passes }) => (started.has(number) ? (passes.at(0) ?? []) : [])),
    );
    const { held, queued } = this.#remainderOf(now, barred);
    return { held, now: Array.from(now), waiting: queued };
  }

  #wholeReviews(slotsOf: (readers: readonly string[]) => number): readonly ParallelReviewUnit[] {
    return this.#pullRequests.value.map(({ number, readers }) => ({
      number,
      passes: this.#chunksOf(readers),
      readers,
      slots: slotsOf(readers),
    }));
  }

  /**
   * Reads the review plan for an operation plan's review units from the corpus plans the run names.
   *
   * The plan is `null` where no unit is a review or re-review, or where the mode reads corpus plans
   * and the run names none.
   */
  public static forOperations({
    pullRequests,
    selection,
    ...settings
  }: ParallelReviewPlanOperations): Result<null | ParallelReviewPlan, ParallelReviewPlanReadError> {
    if (pullRequests === null) {
      return { data: null };
    }
    if (selection === null) {
      switch (ParallelLimits.of(settings).mode) {
        case ReviewParallelMode.Agents:
        case ReviewParallelMode.Auto:
        case ReviewParallelMode.Pool:
          return { data: null };
        case ReviewParallelMode.Sessions:
          return ParallelReviewPlan.#pullRequestPlanOf({ entries: [], pullRequests, settings });
      }
    }
    switch (selection.corpus) {
      case ParallelReviewCorpus.PullRequest:
        return ParallelReviewPlan.#pullRequestPlanOf({
          entries: selection.entries,
          pullRequests,
          settings,
        });
      case ParallelReviewCorpus.Run:
        return ParallelReviewPlan.read({
          ...settings,
          corpus: ParallelReviewCorpus.Run,
          path: selection.path,
          pullRequests,
        });
    }
  }

  public static of(inputs: ParallelReviewPlanInputs): ParallelReviewPlan {
    return new ParallelReviewPlan(inputs);
  }

  public static read(
    sources: ParallelReviewPlanSources,
  ): Result<ParallelReviewPlan, ParallelReviewPlanReadError> {
    switch (sources.corpus) {
      case ParallelReviewCorpus.PullRequest:
        return ParallelReviewPlan.#readPullRequestPlans(sources);
      case ParallelReviewCorpus.Run:
        return ParallelReviewPlan.#readRunPlan(sources);
    }
  }

  public static readerOfKey(key: string): `${number}:${string}` | null {
    const groups = ParallelReviewReaderKeyPattern.exec(key)?.groups;
    if (groups === undefined) {
      return null;
    }
    if (Object.values(PullRequestOperation).some(operation => operation === groups.reader)) {
      return null;
    }
    return `${Number(groups.pullRequest)}:${groups.reader}`;
  }

  public readerLabelOf(name: string): string {
    const numbers = this.sharedReaders[name];
    if (numbers === undefined) {
      return name;
    }
    return `${name} (${numbers.map(number => `#${number}`).join(', ')})`;
  }

  public readerQueueOf(placement: ParallelReviewPlacement): ParallelReviewReaderQueue {
    switch (this.shape) {
      case ParallelReviewShape.Agents:
      case ParallelReviewShape.Sessions:
      case ParallelReviewShape.Single:
        return this.#startedQueueOf(placement);
      case ParallelReviewShape.Pool:
        return this.#pooledQueueOf(placement);
    }
  }
}
