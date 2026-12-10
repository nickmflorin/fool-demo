import type {
  ReviewWriteClass,
  ReviewWriteGap,
} from '../../../config/pull-requests/review-write-classes.mts';
import type { LedgerKey } from '../reviews/ledger/types/key.mts';
import type { CapturedCall, WritePayloadInputs, WriteTarget } from '../reviews/types.mts';
import type { GitHubRepository } from '../types.mts';

import { Lazy } from '../../base/lazy.mts';

/**
 * Defines one write on a pull request, as read from a tool call.
 */
export interface ReviewWriteCallData {
  readonly body: null | string;
  /**
   * The event a review is submitted with, spelled as GitHub's review API spells it, or null where
   * the call names none.
   */
  readonly event: null | string;
  /**
   * The parts of the write that the call fails to name.
   */
  readonly gaps: readonly ReviewWriteGap[];
  /**
   * The verdict that the call's number may name an issue rather than a pull request, as it may on
   * an issue route, which GitHub accepts either number on, because it numbers issues and pull
   * requests in one sequence.
   */
  readonly numberMayBeIssue: boolean;
  readonly owner: null | string;
  /**
   * The number of the pull request written to, or null where the call does not name it.
   *
   * An issue comment carries the issue number its call names, because GitHub numbers issues and
   * pull requests in one sequence and the call does not say which of the two it names.
   */
  readonly pullRequest: null | number;
  /**
   * The global node id of the pull request written to, or null where the call does not give it.
   *
   * A GraphQL mutation names its pull request only by that id.
   */
  readonly pullRequestNodeId: null | string;
  readonly repo: null | string;
  readonly target: WriteTarget;
  readonly writeClass: ReviewWriteClass;
}

/**
 * Defines the characters a GitHub owner or repository name may hold.
 *
 * Both names build a path under the ledger store, and `.` or `..` would climb out of it.
 */
export const GitHubRepositorySegment = /^(?!\.{1,2}$)[A-Za-z0-9._-]+$/;

const repositorySegmentOf = (value: null | string): null | string =>
  value !== null && GitHubRepositorySegment.test(value) ? value : null;

/**
 * Resolves what one write on a pull request, read from a tool call, is aimed at and carries.
 */
export class ReviewWriteCall {
  readonly #data: ReviewWriteCallData;
  readonly #capturedCall = new Lazy((): CapturedCall | null =>
    this.#data.body === null
      ? null
      : {
          body: this.#data.body,
          pullRequest: this.#data.pullRequest,
          target: this.#data.target,
          writeClass: this.#data.writeClass,
        },
  );
  readonly #ownerSegment = new Lazy((): null | string => repositorySegmentOf(this.#data.owner));
  readonly #repoSegment = new Lazy((): null | string => repositorySegmentOf(this.#data.repo));
  readonly #gitHubRepository = new Lazy((): GitHubRepository | null =>
    this.#ownerSegment.value === null || this.#repoSegment.value === null
      ? null
      : { owner: this.#ownerSegment.value, repository: this.#repoSegment.value },
  );
  readonly #ledgerKey = new Lazy((): LedgerKey | null =>
    this.#gitHubRepository.value === null || this.#data.pullRequest === null
      ? null
      : { ...this.#gitHubRepository.value, pullRequest: this.#data.pullRequest },
  );
  readonly #payloadInputs = new Lazy(
    (): WritePayloadInputs => ({
      body: this.#data.body ?? '',
      event: this.#data.event,
      gaps: this.#data.gaps,
      owner: this.#data.owner,
      pullRequest: this.#data.pullRequest,
      pullRequestNodeId: this.#data.pullRequestNodeId,
      repo: this.#data.repo,
      target: this.#data.target,
      writeClass: this.#data.writeClass,
    }),
  );

  private constructor(data: ReviewWriteCallData) {
    this.#data = data;
  }

  public get body(): null | string {
    return this.#data.body;
  }

  public get capturedCall(): CapturedCall | null {
    return this.#capturedCall.value;
  }

  public get data(): ReviewWriteCallData {
    return this.#data;
  }

  public get event(): null | string {
    return this.#data.event;
  }

  public get gitHubRepository(): GitHubRepository | null {
    return this.#gitHubRepository.value;
  }

  public get ledgerKey(): LedgerKey | null {
    return this.#ledgerKey.value;
  }

  public get numberMayBeIssue(): boolean {
    return this.#data.numberMayBeIssue;
  }

  public get owner(): null | string {
    return this.#data.owner;
  }

  /**
   * The write as its payload is identified, with a missing body read as empty.
   */
  public get payloadInputs(): WritePayloadInputs {
    return this.#payloadInputs.value;
  }

  public get pullRequest(): null | number {
    return this.#data.pullRequest;
  }

  public get repo(): null | string {
    return this.#data.repo;
  }

  public get target(): WriteTarget {
    return this.#data.target;
  }

  public get writeClass(): ReviewWriteClass {
    return this.#data.writeClass;
  }

  public static of(data: ReviewWriteCallData): ReviewWriteCall {
    return new ReviewWriteCall(data);
  }

  /**
   * Fills the owner and the repository the call leaves out from a default repository, each on its
   * own, as `gh` fills `{owner}` and `{repo}` from the checkout's remote.
   */
  public locatedIn(defaultRepository: GitHubRepository | null): ReviewWriteCall {
    if (defaultRepository === null) {
      return this;
    }
    return ReviewWriteCall.of({
      ...this.#data,
      owner: this.#data.owner ?? defaultRepository.owner,
      repo: this.#data.repo ?? defaultRepository.repository,
    });
  }
}
