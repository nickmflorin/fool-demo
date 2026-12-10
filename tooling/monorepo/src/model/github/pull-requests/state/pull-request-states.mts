import { join } from 'node:path';

import type { Result } from '@tooling/lib/errors';

import type {
  BaseStanding,
  LocatedPullRequestStates,
  LocatedPullRequestStatesError,
  PullRequestStandingReadOptions,
  PullRequestStateFacts,
  PullRequestStateReadContext,
  PullRequestStatesError,
  PullRequestWorktreeReading,
  PullRequestWorktreeReadOptions,
  ReadPullRequestStatesAtOptions,
  ReadPullRequestStatesOptions,
} from './types.mts';
import type { OpenPullRequest } from '../types.mts';

import { BranchCoordination } from '../../../claude/index.mts';
import { BaseConflict, OriginRemotePrefix } from '../constants.mts';
import { OriginFetchError } from '../errors.mts';
import { OpenPullRequests } from '../open-pull-requests.mts';
import { PullRequestStatus } from '../status.mts';

import { OriginRemoteDefect, PullRequestStateRead } from './constants.mts';
import {
  OriginRemoteError,
  PullRequestsNotOpenError,
  PullRequestStateReadError,
} from './errors.mts';
import { PullRequestState } from './pull-request-state.mts';

/**
 * Owns the states of the open pull requests an orchestrator was asked about, in the order it named
 * them.
 *
 * Each state's owner is read from the coordination ledger in the primary checkout's store, the
 * first worktree git lists.
 */
export class PullRequestStates {
  public readonly members: readonly PullRequestState[];

  private constructor(members: readonly PullRequestState[]) {
    this.members = Object.freeze([...members]);
  }

  /**
   * The states' facts, as indented JSON.
   */
  public get documentJson(): string {
    return JSON.stringify(this.json, null, 2);
  }

  /**
   * The facts of each state, as plain objects.
   */
  public get json(): readonly PullRequestStateFacts[] {
    return this.members.map(member => member.json);
  }

  /**
   * The lines of every state's report, a blank line between two pull requests.
   */
  public get lines(): readonly string[] {
    return this.members.flatMap((member, index) =>
      index === 0 ? member.lines : ['', ...member.lines],
    );
  }

  /**
   * The states as text, one paragraph per pull request.
   */
  public get report(): string {
    return this.lines.join('\n');
  }

  private static readOne(
    listed: OpenPullRequest,
    {
      branchByWorktree,
      listing,
      options: { checkoutRoot, git, github, live, now, owner, repo, selfSessionId },
      sessions,
      worktreeByBranch,
    }: PullRequestStateReadContext,
  ): Result<PullRequestState, PullRequestStateReadError> {
    const coordinates = { owner, pullRequest: listed.number, repo };
    const status = github.getPullRequestStatus(coordinates);
    if (status.error !== undefined) {
      return {
        error: new PullRequestStateReadError({
          cause: status.error,
          number: listed.number,
          read: PullRequestStateRead.Status,
        }),
      };
    }
    const threads = github.getReviewThreads(coordinates);
    if (threads.error !== undefined) {
      return {
        error: new PullRequestStateReadError({
          cause: threads.error,
          number: listed.number,
          read: PullRequestStateRead.ReviewThreads,
        }),
      };
    }
    const pullRequestStatus = PullRequestStatus.of(status.data);
    const path = worktreeByBranch.get(pullRequestStatus.headRef);
    return {
      data: PullRequestState.of({
        children: listing
          .filter(
            child => child.baseRef === pullRequestStatus.headRef && child.number !== listed.number,
          )
          .map(child => {
            const { behind, conflict, conflictPaths } = PullRequestStates.standingOf({
              base: pullRequestStatus.headRef,
              fallback: BaseConflict.Unknown,
              git,
              head: child.headSha,
              headBranch: child.headRef,
            });
            return {
              behindParent: behind,
              conflict,
              conflictPaths,
              headBranch: child.headRef,
              number: child.number,
            };
          }),
        listed,
        owner: BranchCoordination.readingAt({
          branch: pullRequestStatus.headRef,
          primaryCheckoutRoot: branchByWorktree.keys().next().value ?? checkoutRoot,
        }).ownerOf(new Set(live.all.map(({ sessionId }) => sessionId))),
        sessions: sessions.activityOf({
          branches: [pullRequestStatus.headRef],
          git: {
            getBranchByWorktree: () => branchByWorktree,
            getOriginRepositoryAt: directory => git.getOriginRepositoryAt(directory),
          },
          live,
          now,
          selfSessionId,
        }),
        standing: PullRequestStates.standingOf({
          base: pullRequestStatus.baseRef,
          fallback: pullRequestStatus.baseConflict,
          git,
          head: pullRequestStatus.headSha,
          headBranch: pullRequestStatus.headRef,
        }),
        status: pullRequestStatus,
        threads: threads.data,
        worktree:
          path === undefined
            ? null
            : PullRequestStates.worktreeReadingOf({
                branch: pullRequestStatus.headRef,
                git,
                path,
              }),
      }),
    };
  }

  private static standingOf({
    base,
    fallback,
    git,
    head,
    headBranch,
  }: PullRequestStandingReadOptions): BaseStanding {
    const fetched = git.fetchOriginRefs([base, headBranch]);
    if (fetched.error !== undefined) {
      return { behind: null, conflict: fallback, conflictPaths: [] };
    }
    const span = { base: `${OriginRemotePrefix}${base}`, head };
    const behind = git.getBehindCount(span);
    const behindCount = behind.error === undefined ? behind.data : null;
    const merged = git.trialMerge(span);
    if (merged.error !== undefined) {
      return { behind: behindCount, conflict: fallback, conflictPaths: [] };
    }
    return {
      behind: behindCount,
      conflict: merged.data.clean ? BaseConflict.Clean : BaseConflict.Conflicting,
      conflictPaths: merged.data.paths,
    };
  }

  private static worktreeReadingOf({
    branch,
    git,
    path,
  }: PullRequestWorktreeReadOptions): PullRequestWorktreeReading {
    return {
      divergence: git.getRemoteDivergence(branch),
      path,
      uncommittedPaths: git.getUncommittedPathsAt(path),
    };
  }

  public static of(members: readonly PullRequestState[]): PullRequestStates {
    return new PullRequestStates(members);
  }

  /**
   * Reads the state of each named pull request, failing where any number names no open pull
   * request or any pull request's status or review threads cannot be read.
   */
  public static read(
    options: ReadPullRequestStatesOptions,
  ): Result<PullRequestStates, PullRequestStatesError> {
    const listing = OpenPullRequests.readAll({ client: options.github });
    if (listing.error !== undefined) {
      return listing;
    }
    const openNumbers = new Set(listing.data.members.map(member => member.number));
    const missing = options.numbers.filter(number => !openNumbers.has(number));
    if (missing.length > 0) {
      return { error: new PullRequestsNotOpenError({ numbers: missing }) };
    }
    const context = {
      branchByWorktree: options.git.getBranchByWorktree(),
      listing: listing.data.members,
      options,
      sessions: options.sessions.sessions({
        checkoutRoot: options.checkoutRoot,
        liveSessionIds: options.live.all.map(({ sessionId }) => sessionId),
        now: options.now,
        projectsDirectory: join(options.home, '.claude', 'projects'),
        selfSessionId: options.selfSessionId,
      }),
      worktreeByBranch: options.git.getWorktreesByBranch(),
    };
    const members: PullRequestState[] = [];
    const requested = options.numbers.flatMap(number =>
      listing.data.members.filter(member => member.number === number),
    );
    for (const listed of requested) {
      const state = PullRequestStates.readOne(listed, context);
      if (state.error !== undefined) {
        return state;
      }
      members.push(state.data);
    }
    return { data: PullRequestStates.of(members) };
  }

  /**
   * Reads the state of each named pull request in the checkout, against the GitHub repository its
   * origin remote names, failing where that remote is missing or names no GitHub repository, the
   * live sessions cannot be read, origin cannot be fetched, or {@link PullRequestStates.read}
   * fails.
   *
   * The read fetches from origin first because git moves a remote-tracking ref only on a fetch, so
   * without one a worktree's divergence from origin would describe origin as it last was.
   */
  public static readAt({
    git,
    readLiveSessions,
    warn,
    ...options
  }: ReadPullRequestStatesAtOptions): Result<
    LocatedPullRequestStates,
    LocatedPullRequestStatesError
  > {
    if (git.getOriginUrl() === null) {
      return { error: new OriginRemoteError({ defect: OriginRemoteDefect.Missing }) };
    }
    const repository = git.getOriginGitHubRepository();
    if (repository === null) {
      return { error: new OriginRemoteError({ defect: OriginRemoteDefect.NotGitHub }) };
    }
    const live = readLiveSessions(options.home);
    if (live.error !== undefined) {
      return live;
    }
    if (live.data.skippedEntriesNotice !== null) {
      warn(live.data.skippedEntriesNotice);
    }
    if (!git.fetchOrigin()) {
      return { error: new OriginFetchError({}) };
    }
    const states = PullRequestStates.read({
      ...options,
      git,
      live: live.data,
      owner: repository.owner,
      repo: repository.repository,
    });
    if (states.error !== undefined) {
      return states;
    }
    return {
      data: { owner: repository.owner, repo: repository.repository, states: states.data },
    };
  }
}
