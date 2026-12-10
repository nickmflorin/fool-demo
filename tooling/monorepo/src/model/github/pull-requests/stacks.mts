import type { Result } from '@tooling/lib/errors';

import type { OpenPullRequests } from './open-pull-requests.mts';
import type {
  IPullRequestStream,
  PullRequestStacksAfterMergeOptions,
  PullRequestStacksOptions,
  PullRequestStatusesOptions,
  PullRequestStreamMembersOptions,
  PullRequestStreamOptions,
  StackedPullRequest,
  StackedPullRequestEntry,
  StreamMember,
} from './types.mts';
import type { PullRequestOperation } from '../../../config/pull-requests/orchestration.mts';

import { PullRequestOperationStreamScopes } from '../../../config/pull-requests/orchestration.mts';

import { PullRequestStreamState, StreamMemberRole, StreamScope } from './constants.mts';
import { StackCycleError } from './errors.mts';

const streamScopeOf = (operation: PullRequestOperation | undefined): StreamScope =>
  operation === undefined ? StreamScope.Named : PullRequestOperationStreamScopes[operation];

const StreamMemberRoleOf: Record<
  StreamScope,
  (number: number, named: ReadonlySet<number>) => StreamMemberRole
> = {
  [StreamScope.Named]: (number, named) =>
    named.has(number) ? StreamMemberRole.Work : StreamMemberRole.Context,
  [StreamScope.Whole]: () => StreamMemberRole.Work,
};

/**
 * Holds a stream of pull requests, each based on the one beneath it, from a bottom pull request
 * upward.
 */
export class PullRequestStream implements IPullRequestStream {
  /**
   * The branch the bottom pull request merges into.
   */
  public readonly base: string;
  /**
   * The stream's pull requests, level by level from the bottom, and by number within a level.
   */
  public readonly pullRequests: readonly StackedPullRequest[];
  private readonly bottomNumber: number;

  private constructor({ base, bottom, descendants }: PullRequestStreamOptions) {
    this.base = base;
    this.bottomNumber = bottom.number;
    this.pullRequests = Object.freeze([bottom, ...descendants]);
  }

  public get bottom(): number {
    return this.bottomNumber;
  }

  public get branches(): readonly string[] {
    return this.pullRequests.map(pullRequest => pullRequest.headRef);
  }

  public get numbers(): readonly number[] {
    return this.pullRequests.map(pullRequest => pullRequest.number);
  }

  public static of(options: PullRequestStreamOptions): PullRequestStream {
    return new PullRequestStream(options);
  }

  /**
   * Pairs each of the stream's pull requests with the role it plays in an operation: work where the
   * operation acts on it, and context where the operation only reads it for the stream's order.
   */
  public membersFor({
    named,
    operation,
  }: PullRequestStreamMembersOptions): readonly StreamMember[] {
    const roleOf = StreamMemberRoleOf[streamScopeOf(operation)];
    return this.pullRequests.map(pullRequest => ({
      pullRequest,
      role: roleOf(pullRequest.number, named),
    }));
  }

  /**
   * Builds the entry of each of the stream's pull requests, pairing the commits it is behind with
   * the outcome of its own head branch, which a stream whose every pull request is level with its
   * base carries as the claim of a current outcome.
   */
  public statusesOf<Outcome>({
    behindOf,
    outcomeOf,
    worktreeByBranch,
  }: PullRequestStatusesOptions<Outcome>): readonly StackedPullRequestEntry<Outcome>[] {
    const counts = this.pullRequests.map(pullRequest => ({
      behind: behindOf(pullRequest),
      outcome: outcomeOf({ branches: [pullRequest.headRef] }),
      pullRequest,
    }));
    if (counts.every(({ behind }) => behind === 0)) {
      return counts.map(({ behind, outcome, pullRequest }) => ({
        behind,
        bottom: null,
        branch: pullRequest.headRef,
        number: pullRequest.number,
        outcome: { claim: outcome, kind: PullRequestStreamState.Current },
        worktree: worktreeByBranch.get(pullRequest.headRef) ?? null,
      }));
    }
    return counts.map(({ behind, outcome, pullRequest }) => ({
      behind,
      bottom: this.bottom,
      branch: pullRequest.headRef,
      number: pullRequest.number,
      outcome,
      worktree: worktreeByBranch.get(pullRequest.headRef) ?? null,
    }));
  }
}

const byNumber = (
  first: Pick<StackedPullRequest, 'number'>,
  second: Pick<StackedPullRequest, 'number'>,
): number => first.number - second.number;

const streamsOf = (
  members: readonly StackedPullRequest[],
  targets: readonly string[],
): readonly PullRequestStream[] => {
  const targetSet = new Set(targets);
  const membersByHeadRef = new Map(members.map(member => [member.headRef, member]));
  const childrenByParent = Map.groupBy(members, member =>
    member.rebaseQueued || targetSet.has(member.baseRef)
      ? undefined
      : membersByHeadRef.get(member.baseRef)?.number,
  );
  const bottoms = (childrenByParent.get(undefined) ?? []).toSorted(byNumber);
  return bottoms.map(bottom => {
    const descendants: StackedPullRequest[] = [];
    let level = (childrenByParent.get(bottom.number) ?? []).toSorted(byNumber);
    while (level.length > 0) {
      descendants.push(...level);
      level = level.flatMap(member => childrenByParent.get(member.number) ?? []).toSorted(byNumber);
    }
    return PullRequestStream.of({ base: bottom.baseRef, bottom, descendants });
  });
};

const cycleNumbersOf = (unplaced: readonly StackedPullRequest[]): readonly number[] => {
  const baseRefs = new Set(unplaced.map(member => member.baseRef));
  const based = unplaced.filter(member => baseRefs.has(member.headRef));
  return based.length === unplaced.length
    ? based.map(member => member.number)
    : cycleNumbersOf(based);
};

/**
 * Arranges open pull requests into streams, each a stack of pull requests based one on another.
 */
export class PullRequestStacks {
  /**
   * The streams, ordered by the number of each one's bottom pull request.
   */
  public readonly streams: readonly PullRequestStream[];
  private readonly members: readonly StackedPullRequest[];
  private readonly targets: readonly string[];

  private constructor(members: readonly StackedPullRequest[], targets: readonly string[]) {
    this.members = members;
    this.targets = targets;
    this.streams = streamsOf(members, targets);
  }

  public get pullRequests(): readonly StackedPullRequest[] {
    return this.members;
  }

  /**
   * Arranges the open pull requests toward the target branches, leaving out any whose head is a
   * target, and fails with a {@link StackCycleError} where their base links form a cycle.
   */
  public static of(
    pullRequests: OpenPullRequests,
    { targets }: PullRequestStacksOptions,
  ): Result<PullRequestStacks, StackCycleError> {
    const targetSet = new Set(targets);
    const members = pullRequests.members.flatMap(member =>
      targetSet.has(member.headRef) ? [] : [{ ...member, rebaseQueued: false }],
    );
    const stacks = new PullRequestStacks(members, targets);
    const placed = new Set(stacks.streams.flatMap(stream => stream.numbers));
    const unplaced = members.filter(member => !placed.has(member.number));
    if (unplaced.length > 0) {
      return {
        error: new StackCycleError({ numbers: cycleNumbersOf(unplaced) }),
      };
    }
    return { data: stacks };
  }

  /**
   * Applies a merge to the stacks. The merged pull request leaves them, and each pull request based
   * on it moves to the new base, queued for a rebase and at the bottom of a stream of its own.
   */
  public afterMerge({
    mergedHeadRef,
    newBase,
  }: PullRequestStacksAfterMergeOptions): PullRequestStacks {
    return new PullRequestStacks(
      this.members.flatMap(member => {
        if (member.headRef === mergedHeadRef) {
          return [];
        }
        return member.baseRef === mergedHeadRef
          ? [{ ...member, baseRef: newBase, rebaseQueued: true }]
          : [member];
      }),
      this.targets,
    );
  }

  /**
   * Collects the entry of every pull request in every stream, ordered by number.
   */
  public statusesOf<Outcome>(
    options: PullRequestStatusesOptions<Outcome>,
  ): readonly StackedPullRequestEntry<Outcome>[] {
    return this.streams.flatMap(stream => stream.statusesOf(options)).toSorted(byNumber);
  }

  /**
   * Finds the stream that holds the pull request with the given number.
   */
  public streamOf(number: number): PullRequestStream | undefined {
    return this.streams.find(stream => stream.numbers.includes(number));
  }
}
