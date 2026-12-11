import type { Result } from '@tooling/lib/errors';

import type {
  IOperationUnits,
  OperationBaseHeadsOptions,
  OperationMovedPullRequestsOptions,
  OperationRequest,
  OperationRestackOptions,
  OperationUnitKey,
  OperationUnitPlacement,
  OperationUnitsOptions,
} from './types/index.mts';
import type { PullRequestStateFacts } from '../state/types.mts';

import {
  PullRequestOperation,
  PullRequestOperationKinds,
  PullRequestOperationPrerequisites,
  PullRequestStackWaitOperations,
} from '../../../../config/pull-requests/orchestration.mts';
import { Lazy } from '../../../base/lazy.mts';
import { BaseConflict } from '../constants.mts';

import { OperationKind, RebaseOrder } from './constants.mts';
import { RestackBaseUnresolvedError } from './errors.mts';
import { OperationUnit } from './operation-unit.mts';

/**
 * Resolves the units an operation plan schedules from the requests it is given, which of them are
 * refused, and what each unit waits on, all read from the state of the pull requests. It also
 * resolves the pull requests below the restacked ones, fills each restack request with the head of
 * the base it is for, and finds the pull requests another session has taken up since their units
 * started.
 *
 * A pull request whose conflict with its base is unknown is ordered as a conflicting one is, its
 * rebase first. A fix-ci, land, rebase, restack or verify unit on a stacked pull request waits only
 * on the rebase and restack units of the pull request below it.
 */
export class OperationUnits implements IOperationUnits {
  readonly #options: OperationUnitsOptions;
  readonly #done = new Lazy((): readonly OperationUnit[] =>
    this.#options.done.map(request => this.#unitOf(request)),
  );
  readonly #settledKeys = new Lazy(
    (): ReadonlySet<OperationUnitKey> =>
      new Set(
        [...this.#options.running, ...this.#options.done].map(request =>
          OperationUnit.keyOf(request),
        ),
      ),
  );
  readonly #placement = new Lazy(
    (): OperationUnitPlacement =>
      this.#options.requested
        .flatMap(request => this.#expanded(request))
        .reduce<OperationUnitPlacement & { readonly keys: ReadonlySet<OperationUnitKey> }>(
          (placement, request) => {
            const key = OperationUnit.keyOf(request);
            if (placement.keys.has(key)) {
              return placement;
            }
            return {
              ...this.#placedWith(placement, request),
              keys: new Set([...placement.keys, key]),
            };
          },
          { keys: this.#settledKeys.value, refused: [], requested: [] },
        ),
  );
  readonly #running = new Lazy((): readonly OperationUnit[] =>
    this.#options.running.map(request => this.#unitOf(request)),
  );
  readonly #byKey = new Lazy(
    (): ReadonlyMap<OperationUnitKey, OperationUnit> =>
      new Map(
        [...this.#done.value, ...this.#running.value, ...this.#placement.value.requested].map(
          unit => [unit.key, unit] as const,
        ),
      ),
  );
  readonly #doneKeys = new Lazy(
    (): ReadonlySet<OperationUnitKey> =>
      new Set(this.#options.done.map(request => OperationUnit.keyOf(request))),
  );
  readonly #namedKeys = new Lazy(
    (): ReadonlySet<OperationUnitKey> =>
      new Set([
        ...this.#settledKeys.value,
        ...this.#options.requested.map(request => OperationUnit.keyOf(request)),
      ]),
  );
  readonly #stackWaitsByPullRequest = new Lazy(
    (): ReadonlyMap<number, readonly OperationUnit[]> =>
      Array.from(this.#byKey.value.values()).reduce<ReadonlyMap<number, readonly OperationUnit[]>>(
        (waits, unit) =>
          PullRequestStackWaitOperations.some(operation => operation === unit.operation)
            ? new Map([
                ...waits,
                [unit.pullRequest, [...(waits.get(unit.pullRequest) ?? []), unit]],
              ])
            : waits,
        new Map(),
      ),
  );
  readonly #states = new Lazy(
    (): ReadonlyMap<number, PullRequestStateFacts> =>
      new Map(this.#options.states.map(state => [state.number, state] as const)),
  );
  readonly #takeovers = new Lazy((): Set<number> => new Set(this.#options.takeovers));

  private constructor(options: OperationUnitsOptions) {
    this.#options = options;
  }

  public get done(): readonly OperationUnit[] {
    return this.#done.value;
  }

  public get refused(): readonly OperationUnit[] {
    return this.#placement.value.refused;
  }

  public get requested(): readonly OperationUnit[] {
    return this.#placement.value.requested;
  }

  public get running(): readonly OperationUnit[] {
    return this.#running.value;
  }

  static #baseHeadedOf(
    request: OperationRequest,
    { stacks, states }: Pick<OperationBaseHeadsOptions, 'stacks' | 'states'>,
  ): Result<OperationRequest, RestackBaseUnresolvedError> {
    switch (request.operation) {
      case PullRequestOperation.Address:
      case PullRequestOperation.FixCi:
      // <--- DEMO ONLY ---> implement: an issue-implementing unit on the status board, for unattended runs
      case PullRequestOperation.Implement:
      case PullRequestOperation.Land:
      case PullRequestOperation.Rebase:
      case PullRequestOperation.ReReview:
      case PullRequestOperation.Review:
      case PullRequestOperation.Verify:
        return { data: request };
      case PullRequestOperation.Restack: {
        const lower = stacks.find(({ upper }) => upper === request.pullRequest)?.lower;
        const below = states.find(({ number }) => number === lower);
        if (below !== undefined) {
          return { data: { ...request, baseHead: below.head } };
        }
        return request.baseHead === undefined
          ? { error: new RestackBaseUnresolvedError({ pullRequest: request.pullRequest }) }
          : { data: request };
      }
    }
  }

  #addressPrerequisiteOperationsOf(pullRequest: number): readonly PullRequestOperation[] {
    switch (this.#rebaseOrderOf(pullRequest)) {
      case RebaseOrder.After:
        return PullRequestOperationPrerequisites[PullRequestOperation.Address].filter(
          operation => operation !== PullRequestOperation.Rebase,
        );
      case RebaseOrder.Before:
      case RebaseOrder.None:
        return PullRequestOperationPrerequisites[PullRequestOperation.Address];
    }
  }

  #expanded(request: OperationRequest): readonly OperationRequest[] {
    switch (request.operation) {
      case PullRequestOperation.Address:
        return this.#withRebase(request);
      case PullRequestOperation.FixCi:
      // <--- DEMO ONLY ---> implement: an issue-implementing unit on the status board, for unattended runs
      case PullRequestOperation.Implement:
      case PullRequestOperation.Land:
      case PullRequestOperation.Rebase:
      case PullRequestOperation.ReReview:
      case PullRequestOperation.Restack:
      case PullRequestOperation.Review:
      case PullRequestOperation.Verify:
        return [request];
    }
  }

  #isWritable(pullRequest: number): boolean {
    return this.stateOf(pullRequest).isOwn || this.#takeovers.value.has(pullRequest);
  }

  #parentStackWaitsOf(pullRequest: number): readonly OperationUnit[] {
    const parent = this.#options.stacks.parentOf(pullRequest);
    return parent === null ? [] : (this.#stackWaitsByPullRequest.value.get(parent) ?? []);
  }

  #placedWith(
    { refused, requested }: OperationUnitPlacement,
    request: OperationRequest,
  ): OperationUnitPlacement {
    const unit = this.#unitOf(request);
    switch (unit.kind) {
      case OperationKind.Reading:
        return { refused, requested: [...requested, unit] };
      case OperationKind.Writing:
        return this.#isWritable(request.pullRequest)
          ? { refused, requested: [...requested, unit] }
          : { refused: [...refused, unit], requested };
    }
  }

  #prerequisitesOf(unit: OperationUnit): readonly OperationUnit[] {
    return [...this.#samePullRequestPrerequisitesOf(unit), ...this.#stackPrerequisitesOf(unit)];
  }

  #rebaseOrderOf(pullRequest: number): RebaseOrder {
    const state = this.#states.value.get(pullRequest);
    if (state === undefined) {
      return this.#options.stacks.rebaseOrderOf(pullRequest);
    }
    switch (state.conflict) {
      case BaseConflict.Clean:
        return this.#options.stacks.rebaseOrderOf(pullRequest);
      case BaseConflict.Conflicting:
      case BaseConflict.Unknown:
        return RebaseOrder.Before;
    }
  }

  #rebasePrerequisiteOperationsOf(pullRequest: number): readonly PullRequestOperation[] {
    switch (this.#rebaseOrderOf(pullRequest)) {
      case RebaseOrder.After:
        return [
          ...PullRequestOperationPrerequisites[PullRequestOperation.Rebase],
          PullRequestOperation.Address,
        ];
      case RebaseOrder.Before:
      case RebaseOrder.None:
        return PullRequestOperationPrerequisites[PullRequestOperation.Rebase];
    }
  }

  #samePullRequestOperationsOf(unit: OperationUnit): readonly PullRequestOperation[] {
    switch (unit.operation) {
      case PullRequestOperation.Address:
        return this.#addressPrerequisiteOperationsOf(unit.pullRequest);
      case PullRequestOperation.FixCi:
      // <--- DEMO ONLY ---> implement: an issue-implementing unit on the status board, for unattended runs
      case PullRequestOperation.Implement:
      case PullRequestOperation.Land:
      case PullRequestOperation.ReReview:
      case PullRequestOperation.Restack:
      case PullRequestOperation.Review:
      case PullRequestOperation.Verify:
        return PullRequestOperationPrerequisites[unit.operation];
      case PullRequestOperation.Rebase:
        return this.#rebasePrerequisiteOperationsOf(unit.pullRequest);
    }
  }

  #samePullRequestPrerequisitesOf(unit: OperationUnit): readonly OperationUnit[] {
    return this.#samePullRequestOperationsOf(unit).flatMap(
      operation =>
        this.#byKey.value.get(OperationUnit.keyOf({ operation, pullRequest: unit.pullRequest })) ??
        [],
    );
  }

  #stackPrerequisitesOf(unit: OperationUnit): readonly OperationUnit[] {
    switch (unit.operation) {
      case PullRequestOperation.Address:
        return this.#options.stacks.lowersSharingFilesWith(unit.pullRequest).flatMap(
          lower =>
            this.#byKey.value.get(
              OperationUnit.keyOf({
                operation: PullRequestOperation.Address,
                pullRequest: lower,
              }),
            ) ?? [],
        );
      case PullRequestOperation.FixCi:
      // <--- DEMO ONLY ---> implement: an issue-implementing unit on the status board, for unattended runs
      case PullRequestOperation.Implement:
      case PullRequestOperation.Land:
      case PullRequestOperation.Rebase:
      case PullRequestOperation.Restack:
      case PullRequestOperation.Verify:
        return this.#parentStackWaitsOf(unit.pullRequest);
      case PullRequestOperation.ReReview:
      case PullRequestOperation.Review:
        return [];
    }
  }

  #unitOf(request: OperationRequest): OperationUnit {
    return OperationUnit.of({
      ...request,
      prerequisitesOf: unit => this.#prerequisitesOf(unit),
      readerSlots: this.#options.readerSlots.get(request.pullRequest),
    });
  }

  #withRebase(request: OperationRequest): readonly OperationRequest[] {
    const rebase = { operation: PullRequestOperation.Rebase, pullRequest: request.pullRequest };
    if (this.#namedKeys.value.has(OperationUnit.keyOf(rebase))) {
      return [request];
    }
    switch (this.#rebaseOrderOf(request.pullRequest)) {
      case RebaseOrder.After:
        return [request, rebase];
      case RebaseOrder.Before:
        return [rebase, request];
      case RebaseOrder.None:
        return [request];
    }
  }

  public static baseHeadedRequestsOf({
    requested,
    stacks,
    states,
  }: OperationBaseHeadsOptions): Result<readonly OperationRequest[], RestackBaseUnresolvedError> {
    return requested.reduce<Result<readonly OperationRequest[], RestackBaseUnresolvedError>>(
      (resolved, request) => {
        if (resolved.error !== undefined) {
          return resolved;
        }
        const baseHeaded = OperationUnits.#baseHeadedOf(request, { stacks, states });
        if (baseHeaded.error !== undefined) {
          return { error: baseHeaded.error };
        }
        return { data: [...resolved.data, baseHeaded.data] };
      },
      { data: [] },
    );
  }

  public static movedPullRequestsOf({
    done,
    running,
    session,
    states,
  }: OperationMovedPullRequestsOptions): ReadonlySet<number> {
    const started = new Set([...running, ...done].map(({ pullRequest }) => pullRequest));
    return new Set(
      states.flatMap(({ number, owner }) =>
        started.has(number) && owner !== null && owner !== session ? [number] : [],
      ),
    );
  }

  public static of(options: OperationUnitsOptions): OperationUnits {
    return new OperationUnits(options);
  }

  /**
   * Resolves the pull requests whose state a plan over the requests reads: those of the requested
   * and the running units.
   */
  public static pullRequestsRead({
    requested,
    running,
  }: Pick<OperationUnitsOptions, 'requested' | 'running'>): readonly number[] {
    return Array.from(new Set([...requested, ...running].map(({ pullRequest }) => pullRequest)));
  }

  /**
   * Resolves the pull requests of the reading units among the requested and the running units,
   * requested first and each once, or `null` where no unit reads.
   */
  public static readingPullRequestsOf({
    requested,
    running,
  }: Pick<OperationUnitsOptions, 'requested' | 'running'>): null | readonly [number, ...number[]] {
    const numbers = Array.from(
      new Set(
        [...requested, ...running].flatMap(({ operation, pullRequest }) => {
          switch (PullRequestOperationKinds[operation]) {
            case OperationKind.Reading:
              return [pullRequest];
            case OperationKind.Writing:
              return [];
          }
        }),
      ),
    );
    return numbers.length === 0 ? null : [numbers[0], ...numbers.slice(1)];
  }

  public static restackLowersOf({ requested, stacks }: OperationRestackOptions): readonly number[] {
    const restacked = new Set(
      requested.flatMap(({ operation, pullRequest }) => {
        switch (operation) {
          case PullRequestOperation.Address:
          case PullRequestOperation.FixCi:
          // <--- DEMO ONLY ---> implement: an issue-implementing unit on the status board, for unattended runs
          case PullRequestOperation.Implement:
          case PullRequestOperation.Land:
          case PullRequestOperation.Rebase:
          case PullRequestOperation.ReReview:
          case PullRequestOperation.Review:
          case PullRequestOperation.Verify:
            return [];
          case PullRequestOperation.Restack:
            return [pullRequest];
        }
      }),
    );
    return stacks.flatMap(({ lower, upper }) => (restacked.has(upper) ? [lower] : []));
  }

  public stateOf(pullRequest: number): PullRequestStateFacts {
    const state = this.#states.value.get(pullRequest);
    if (state === undefined) {
      throw new Error(`The operation plan was given no state for pull request #${pullRequest}.`);
    }
    return state;
  }

  public unfinishedPrerequisitesOf(unit: OperationUnit): readonly OperationUnit[] {
    return unit.waitsOn.filter(prerequisite => !this.#doneKeys.value.has(prerequisite.key));
  }
}
