import type {
  OperationRequest,
  OperationSessionName,
  OperationUnitJson,
  OperationUnitKey,
  OperationUnitOptions,
  SlotRequest,
} from './types/index.mts';

import {
  OperationStallMinutes,
  PullRequestOperation,
  PullRequestOperationKinds,
} from '../../../../config/pull-requests/orchestration.mts';
import { Lazy } from '../../../base/lazy.mts';

import {
  DefaultReaderSlots,
  OperationBaseHeadSessionLength,
  OperationKind,
  OperationUnitKeyPattern,
  WriterSlots,
} from './constants.mts';

/**
 * Owns what an operation plan knows of one operation on one pull request.
 *
 * A request that names a base head is a unit of its own, so that head follows the pull request
 * number and the operation in the unit's key and, shortened, in its session name.
 */
export class OperationUnit {
  readonly #options: OperationUnitOptions;
  readonly #waitsOn = new Lazy((): readonly OperationUnit[] => this.#options.prerequisitesOf(this));

  private constructor(options: OperationUnitOptions) {
    this.#options = options;
  }

  /**
   * The unit as the plan's JSON prints it.
   */
  public get json(): OperationUnitJson {
    return {
      key: this.key,
      kind: this.kind,
      operation: this.operation,
      pullRequest: this.pullRequest,
      sessionName: this.sessionName,
      slots: this.slots,
      waitsOn: this.waitsOn.map(unit => unit.key),
    };
  }

  /**
   * The key that names the unit on the command line and in the plan's JSON.
   */
  public get key(): OperationUnitKey {
    return OperationUnit.keyOf(this.#options);
  }

  public get kind(): OperationKind {
    return PullRequestOperationKinds[this.#options.operation];
  }

  /**
   * The short label of the unit in the plan's text, its pull request and its operation.
   */
  public get label(): string {
    return `#${this.#options.pullRequest} ${this.#options.operation}`;
  }

  /**
   * The line of the unit in the plan's text, its label with its kind and its slots.
   */
  public get line(): string {
    return `${this.label} (${this.kind}, ${this.slots} ${this.slots === 1 ? 'slot' : 'slots'})`;
  }

  public get operation(): PullRequestOperation {
    return this.#options.operation;
  }

  public get pullRequest(): number {
    return this.#options.pullRequest;
  }

  /**
   * The name of the background session the unit runs in.
   */
  public get sessionName(): OperationSessionName {
    return this.#options.baseHead === undefined
      ? `pr-${this.#options.pullRequest}-${this.#options.operation}`
      : `pr-${this.#options.pullRequest}-${this.#options.operation}-${this.#options.baseHead.slice(
          0,
          OperationBaseHeadSessionLength,
        )}`;
  }

  /**
   * The request the unit makes of a slot fill, which locks its pull request where the unit writes.
   */
  public get slotRequest(): SlotRequest<OperationUnit> {
    return { item: this, lock: this.#writerLock(), slots: this.slots };
  }

  public get slots(): number {
    switch (this.kind) {
      case OperationKind.Reading:
        return this.#options.readerSlots ?? DefaultReaderSlots;
      case OperationKind.Writing:
        return WriterSlots;
    }
  }

  public get stallMinutes(): null | number {
    return OperationStallMinutes[this.kind];
  }

  /**
   * The units this one waits on, on its own pull request and on the pull requests below it in its
   * stack.
   */
  public get waitsOn(): readonly OperationUnit[] {
    return this.#waitsOn.value;
  }

  #writerLock(): null | string {
    switch (this.kind) {
      case OperationKind.Reading:
        return null;
      case OperationKind.Writing:
        return `${this.#options.pullRequest}`;
    }
  }

  /**
   * Builds the key that names the unit of a request.
   */
  public static keyOf({ baseHead, operation, pullRequest }: OperationRequest): OperationUnitKey {
    return baseHead === undefined
      ? `${pullRequest}:${operation}`
      : `${pullRequest}:${operation}@${baseHead}`;
  }

  public static of(options: OperationUnitOptions): OperationUnit {
    return new OperationUnit(options);
  }

  /**
   * Parses a unit's key into its request, or returns `null` where the key is malformed or names no
   * {@link PullRequestOperation}.
   */
  public static requestOfKey(key: string): null | OperationRequest {
    const groups = OperationUnitKeyPattern.exec(key)?.groups;
    const operation = Object.values(PullRequestOperation).find(
      member => member === groups?.operation,
    );
    if (groups?.pullRequest === undefined || operation === undefined) {
      return null;
    }
    return typeof groups.baseHead === 'string'
      ? { baseHead: groups.baseHead, operation, pullRequest: Number(groups.pullRequest) }
      : { operation, pullRequest: Number(groups.pullRequest) };
  }
}
