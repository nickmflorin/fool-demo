import type { OpenPullRequests } from './open-pull-requests.mts';
import type { PullRequestStacks } from './stacks.mts';
import type {
  IPullRequestStream,
  StreamMember,
  SurveyedPullRequestStreamsOptions,
} from './types.mts';
import type { StreamOutcome } from '../../claude/index.mts';

import { Lazy } from '../../base/lazy.mts';

import { PullRequestStreamHolders } from './stream-holders.mts';

/**
 * Owns the result of a survey of pull request streams, and resolves the session that holds each
 * stream and each of its pull requests.
 */
export class SurveyedPullRequestStreams {
  readonly #options: SurveyedPullRequestStreamsOptions;
  readonly #branchByWorktree = new Lazy(() => this.#options.git.getBranchByWorktree());
  readonly #sessions = new Lazy(() =>
    this.#options.repository.sessions({
      checkoutRoot: this.#options.checkoutRoot,
      liveSessionIds: this.#options.live.all.map(({ sessionId }) => sessionId),
      now: this.#options.now,
      projectsDirectory: this.#options.projectsDirectory,
      selfSessionId: this.#options.selfSessionId,
    }),
  );
  readonly #worktreeByBranch = new Lazy(() => this.#options.git.getWorktreesByBranch());

  private constructor(options: SurveyedPullRequestStreamsOptions) {
    this.#options = options;
  }

  public get listing(): OpenPullRequests {
    return this.#options.listing;
  }

  public get stacks(): PullRequestStacks {
    return this.#options.stacks;
  }

  public get worktreeByBranch(): ReadonlyMap<string, string> {
    return this.#worktreeByBranch.value;
  }

  public static of(options: SurveyedPullRequestStreamsOptions): SurveyedPullRequestStreams {
    return new SurveyedPullRequestStreams(options);
  }

  public holderOf({ branches }: IPullRequestStream): StreamOutcome {
    return this.#sessions.value.holderOf({
      branches,
      git: {
        getBranchByWorktree: () => this.#branchByWorktree.value,
        getOriginRepositoryAt: directory => this.#options.git.getOriginRepositoryAt(directory),
      },
      live: this.#options.live,
      now: this.#options.now,
      selfSessionId: this.#options.selfSessionId,
    });
  }

  public holdersOf(members: readonly StreamMember[]): PullRequestStreamHolders {
    return PullRequestStreamHolders.of(
      members.map(member => ({
        member,
        outcome: this.holderOf({ branches: [member.pullRequest.headRef] }),
      })),
    );
  }
}
