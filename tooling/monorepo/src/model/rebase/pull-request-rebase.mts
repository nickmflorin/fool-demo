import { DateTime } from 'luxon';
import type { Result } from '@tooling/lib/errors';

import type {
  PullRequestRebaseReadOptions,
  RebaseVerdict,
  RemoteBranchRef,
  ReplayedBranch,
  ReplayVerdict,
} from './types.mts';

import { AfterPushPolicy } from '../../config/pr-workflow.mts';
import { RewriteGraceSeconds } from '../../config/sessions.mts';
import { SessionActivityKind } from '../claude/sessions/constants.mts';
import { BaseConflict } from '../github/pull-requests/constants.mts';
import { shortShaOf } from '../github/pull-requests/index.mts';

import {
  AsksFirstSuffixes,
  LocalBranchRefPrefix,
  NoRebaseReason,
  NoRebaseReasonWords,
  RebaseCause,
  RebaseRoute,
  RemoteBranchRefPrefix,
  WorktreeSyncCommand,
} from './constants.mts';
import { BranchReplayError, RebasePredictionError } from './errors.mts';

/**
 * Decides how a pull request is rebased, from its state, the cause it is rebased under and the
 * policy the pull request workflow config sets for that cause, and replays and pushes its branch
 * where a trial merge onto the base is clean.
 *
 * A branch that does not conflict but is behind its base takes the same route a conflicting branch
 * takes, a replay on a clean trial merge, and a branch that holds its base's head has no rebase,
 * for the reason `BaseClean`.
 *
 * Where a session writes beside the branch, the verdict is a bounded grace timed from the ledger,
 * and the rebase is decided again once it has run out.
 */
export class PullRequestRebase {
  readonly #options: PullRequestRebaseReadOptions;
  readonly #verdict: RebaseVerdict;

  private constructor(options: PullRequestRebaseReadOptions, verdict: RebaseVerdict) {
    this.#options = options;
    this.#verdict = verdict;
  }

  /**
   * Whether the rebase is put to the developer and waits for their yes before it runs.
   */
  public get asksFirst(): boolean {
    switch (this.#options.policy) {
      case AfterPushPolicy.Auto:
      case AfterPushPolicy.Never:
        return false;
      case AfterPushPolicy.Ask:
        switch (this.#verdict.route) {
          case RebaseRoute.Grace:
          case RebaseRoute.None:
            return false;
          case RebaseRoute.Replay:
          case RebaseRoute.Writer:
            return true;
        }
    }
  }

  /**
   * The verdict with the pull request's number and {@link asksFirst} beside it, as a JSON report
   * carries it.
   */
  public get json(): RebaseVerdict & { readonly asksFirst: boolean; readonly pullRequest: number } {
    return {
      ...this.#verdict,
      asksFirst: this.asksFirst,
      pullRequest: this.#options.state.number,
    };
  }

  /**
   * The one-line report of the route the verdict takes and its reason, which also tells the reader
   * to put the rebase to the developer first where {@link asksFirst} holds.
   */
  public get line(): string {
    return this.asksFirst
      ? `${this.#reported}${AsksFirstSuffixes[this.#options.cause]}`
      : this.#reported;
  }

  public get verdict(): RebaseVerdict {
    return this.#verdict;
  }

  get #reported(): string {
    const prefix = `#${this.#options.state.number}`;
    switch (this.#verdict.route) {
      case RebaseRoute.Grace:
        return this.#verdict.requestsCheckpoint
          ? `${prefix} rebase waits: record a checkpoint request, then run again`
          : `${prefix} rebase waits ${this.#verdict.secondsLeft}s for the writer, then run again`;
      case RebaseRoute.None:
        return `${prefix} no rebase: ${NoRebaseReasonWords[this.#verdict.reason]}`;
      case RebaseRoute.Replay:
        return `${prefix} rebase by replay: the trial merge onto ${this.#verdict.onto} is clean`;
      case RebaseRoute.Writer:
        return (
          `${prefix} rebase in a writer: the trial merge onto ${this.#verdict.onto} conflicts in ` +
          `${this.#verdict.paths.join(', ')}`
        );
    }
  }

  private static conflictCauseVerdictOf(
    options: PullRequestRebaseReadOptions,
  ): Result<RebaseVerdict, RebasePredictionError> {
    switch (options.policy) {
      case AfterPushPolicy.Ask:
      case AfterPushPolicy.Auto:
        return PullRequestRebase.conflictVerdictOf(options);
      case AfterPushPolicy.Never:
        return { data: { reason: NoRebaseReason.SettingOff, route: RebaseRoute.None } };
    }
  }

  private static conflictVerdictOf(
    options: PullRequestRebaseReadOptions,
  ): Result<RebaseVerdict, RebasePredictionError> {
    switch (options.state.conflict) {
      case BaseConflict.Clean: {
        const holdsBase = PullRequestRebase.holdsBaseHeadOf(options);
        if (holdsBase.error !== undefined) {
          return { error: holdsBase.error };
        }
        return holdsBase.data
          ? { data: { reason: NoRebaseReason.BaseClean, route: RebaseRoute.None } }
          : PullRequestRebase.ownVerdictOf(options);
      }
      case BaseConflict.Conflicting:
      case BaseConflict.Unknown:
        return PullRequestRebase.ownVerdictOf(options);
    }
  }

  private static gracedVerdictOf(
    options: PullRequestRebaseReadOptions,
  ): Result<RebaseVerdict, RebasePredictionError> {
    const predicted = PullRequestRebase.predictedVerdictOf(options);
    if (
      predicted.error !== undefined ||
      !options.state.sessions.some(session => session.activity === SessionActivityKind.Writing)
    ) {
      return predicted;
    }
    if (options.checkpointRequestedAt === null) {
      return {
        data: {
          requestsCheckpoint: true,
          route: RebaseRoute.Grace,
          secondsLeft: RewriteGraceSeconds,
        },
      };
    }
    const secondsLeft = Math.ceil(
      RewriteGraceSeconds -
        options.now.diff(DateTime.fromISO(options.checkpointRequestedAt)).as('seconds'),
    );
    return secondsLeft > 0
      ? { data: { requestsCheckpoint: false, route: RebaseRoute.Grace, secondsLeft } }
      : predicted;
  }

  private static holdsBaseHeadOf(
    options: PullRequestRebaseReadOptions,
  ): Result<boolean, RebasePredictionError> {
    const onto = PullRequestRebase.remoteRefOf(options.state.base);
    const mergeBase = options.git.getMergeBase({ base: onto, head: options.state.head });
    if (mergeBase.error !== undefined) {
      return { error: PullRequestRebase.predictionErrorOf(options, mergeBase.error) };
    }
    const baseHead = options.git.getCommitId(onto);
    if (baseHead.error !== undefined) {
      return { error: PullRequestRebase.predictionErrorOf(options, baseHead.error) };
    }
    return { data: mergeBase.data === baseHead.data };
  }

  private static ownVerdictOf(
    options: PullRequestRebaseReadOptions,
  ): Result<RebaseVerdict, RebasePredictionError> {
    return options.state.isOwn
      ? PullRequestRebase.gracedVerdictOf(options)
      : { data: { reason: NoRebaseReason.NotOwn, route: RebaseRoute.None } };
  }

  private static predictedVerdictOf({
    git,
    oldBase,
    state,
  }: PullRequestRebaseReadOptions): Result<RebaseVerdict, RebasePredictionError> {
    const onto = PullRequestRebase.remoteRefOf(state.base);
    const { data, error } = git.trialMerge({ base: onto, head: state.head, mergeBase: oldBase });
    if (error !== undefined) {
      return {
        error: new RebasePredictionError({ cause: error, onto, pullRequest: state.number }),
      };
    }
    return {
      data: data.clean
        ? {
            branch: state.headBranch,
            head: state.head,
            onto,
            route: RebaseRoute.Replay,
            upstream: oldBase ?? onto,
          }
        : { onto, paths: data.paths, route: RebaseRoute.Writer },
    };
  }

  private static predictionErrorOf(
    { state }: PullRequestRebaseReadOptions,
    cause: Error,
  ): RebasePredictionError {
    return new RebasePredictionError({
      cause,
      onto: PullRequestRebase.remoteRefOf(state.base),
      pullRequest: state.number,
    });
  }

  private static remoteRefOf(branch: string): RemoteBranchRef {
    return `${RemoteBranchRefPrefix}${branch}`;
  }

  private static stackedBehindVerdictOf(
    options: PullRequestRebaseReadOptions,
  ): Result<RebaseVerdict, RebasePredictionError> {
    if (!options.state.isOwn) {
      return { data: { reason: NoRebaseReason.NotOwn, route: RebaseRoute.None } };
    }
    const holdsBase = PullRequestRebase.holdsBaseHeadOf(options);
    if (holdsBase.error !== undefined) {
      return { error: holdsBase.error };
    }
    return holdsBase.data
      ? { data: { reason: NoRebaseReason.BaseIncluded, route: RebaseRoute.None } }
      : PullRequestRebase.gracedVerdictOf(options);
  }

  private static stackedVerdictOf(
    options: PullRequestRebaseReadOptions,
  ): Result<RebaseVerdict, RebasePredictionError> {
    switch (options.policy) {
      case AfterPushPolicy.Ask:
      case AfterPushPolicy.Auto:
        return PullRequestRebase.stackedBehindVerdictOf(options);
      case AfterPushPolicy.Never:
        return { data: { reason: NoRebaseReason.StackedSettingOff, route: RebaseRoute.None } };
    }
  }

  private static verdictOf(
    options: PullRequestRebaseReadOptions,
  ): Result<RebaseVerdict, RebasePredictionError> {
    switch (options.cause) {
      case RebaseCause.Conflict:
        return PullRequestRebase.conflictCauseVerdictOf(options);
      case RebaseCause.Stacked:
        return PullRequestRebase.stackedVerdictOf(options);
    }
  }

  #pushed(verdict: ReplayVerdict, commit: string): Result<ReplayedBranch, BranchReplayError> {
    const { error } = this.#options.git.pushWithLease({
      branch: verdict.branch,
      commit,
      expected: verdict.head,
    });
    if (error !== undefined) {
      return {
        error: new BranchReplayError({
          cause: error,
          detail:
            `The leased push of ${verdict.branch} was refused, because origin's copy moved off ` +
            `${shortShaOf(verdict.head)} or the push failed.`,
        }),
      };
    }
    return { data: { branch: verdict.branch, head: commit, previousHead: verdict.head } };
  }

  #replayed(verdict: ReplayVerdict): Result<ReplayedBranch, BranchReplayError> {
    const { data, error } = this.#options.git.replayOnto({
      onto: verdict.onto,
      range: { from: verdict.upstream, to: verdict.head },
      ref: `${LocalBranchRefPrefix}${verdict.branch}`,
    });
    if (error !== undefined) {
      return {
        error: new BranchReplayError({
          cause: error,
          detail:
            `git replay could not replay ${verdict.branch} onto ${verdict.onto} cleanly, so the ` +
            'rebase goes to a writer.',
        }),
      };
    }
    return this.#pushed(verdict, data);
  }

  /**
   * Decides how a pull request is rebased, or reports that the trial merge deciding it failed.
   */
  public static read(
    options: PullRequestRebaseReadOptions,
  ): Result<PullRequestRebase, RebasePredictionError> {
    const { data, error } = PullRequestRebase.verdictOf(options);
    if (error !== undefined) {
      return { error };
    }
    return { data: new PullRequestRebase(options, data) };
  }

  /**
   * Renders the verdict as JSON, with the replayed branch, or null where nothing was replayed.
   */
  public jsonOf(replayed: null | ReplayedBranch): string {
    return JSON.stringify({ ...this.json, replayed }, null, 2);
  }

  /**
   * Replays a pull request's branch onto its base and pushes it, or reports why the branch was not
   * replayed.
   *
   * The replay goes ahead only while origin's copy of the branch is still at the head the verdict
   * was decided at, and the push is leased on that head, so a push never overwrites commits that
   * landed on the branch after the pull request's state was read.
   */
  public replay(verdict: ReplayVerdict): Result<ReplayedBranch, BranchReplayError> {
    const tip = PullRequestRebase.remoteRefOf(verdict.branch);
    const { data, error } = this.#options.git.getCommitId(tip);
    if (error !== undefined) {
      return {
        error: new BranchReplayError({
          cause: error,
          detail: `${tip} could not be read, so ${verdict.branch} was not replayed.`,
        }),
      };
    }
    if (data !== verdict.head) {
      return {
        error: new BranchReplayError({
          detail:
            `${tip} is at ${shortShaOf(data)} where the pull request's head is ` +
            `${shortShaOf(verdict.head)}, so fetch origin and decide again.`,
        }),
      };
    }
    return this.#replayed(verdict);
  }

  /**
   * Renders the lines that report a replayed branch, with the command that levels the worktree
   * holding the branch where one does.
   */
  public replayedLines(replayed: ReplayedBranch): readonly string[] {
    return [
      `#${this.#options.state.number} ${replayed.branch} replayed and pushed: ` +
        `${shortShaOf(replayed.previousHead)} -> ${shortShaOf(replayed.head)}`,
      ...(this.#options.state.worktree === null
        ? []
        : [
            `  level the worktree at ${this.#options.state.worktree.path}: ` +
              `${WorktreeSyncCommand} ${replayed.branch} --session ${this.#options.sessionId} ` +
              `--previous-head ${replayed.previousHead}`,
          ]),
    ];
  }
}
