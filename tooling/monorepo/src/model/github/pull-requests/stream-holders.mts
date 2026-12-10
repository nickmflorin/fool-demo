import type { StreamMemberHolder } from './types.mts';
import type { StreamOutcome } from '../../claude/index.mts';

import { Lazy } from '../../base/lazy.mts';
import { BranchSessions } from '../../claude/index.mts';

/**
 * Holds the sessions found on the head branches of a stream's pull requests, and classifies them as
 * one outcome for the stream.
 */
export class PullRequestStreamHolders {
  public readonly members: readonly StreamMemberHolder[];
  readonly #outcome = new Lazy(
    (): StreamOutcome =>
      BranchSessions.classify({
        changedSessionNames: this.members.flatMap(({ outcome }) => outcome.sessionNames ?? []),
        ownerName:
          this.members.find(({ outcome }) => outcome.ownerName !== null)?.outcome.ownerName ?? null,
      }),
  );

  private constructor(members: readonly StreamMemberHolder[]) {
    this.members = members;
  }

  public get outcome(): StreamOutcome {
    return this.#outcome.value;
  }

  public static of(members: readonly StreamMemberHolder[]): PullRequestStreamHolders {
    return new PullRequestStreamHolders(members);
  }
}
