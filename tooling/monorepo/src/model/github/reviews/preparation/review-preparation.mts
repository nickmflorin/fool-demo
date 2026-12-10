import type { Result } from '@tooling/lib/errors';

import type {
  ReviewModeChoice,
  ReviewPreparationContext,
  ReviewPreparationDecision,
  ReviewPreparationEvent,
  ReviewPreparationOutcome,
  ReviewPreparationParticipants,
  ReviewPreparationPinnedStep,
  ReviewPreparationReadOptions,
  ReviewPreparationRoundStep,
  ReviewPreparationState,
  ReviewPreparationStep,
  ReviewPreparationStop,
} from './types.mts';
import type { StreamOutcome } from '../../../claude/index.mts';

import { ReviewMode } from '../../../../config/pull-requests/review-invocation.mts';
import {
  ReviewClaimCommentBody,
  ReviewClaimSkipReason,
  ReviewProcedureEvent,
} from '../../../../config/pull-requests/review-procedure-events.mts';
import { Lazy } from '../../../base/index.mts';
import { StreamOutcomeKind } from '../../../claude/index.mts';
import {
  PullRequestAuthorKind,
  PullRequestStreamSurvey,
  shortShaOf,
} from '../../pull-requests/index.mts';

import {
  BotLoginSuffix,
  ReviewingChipPrefixes,
  ReviewMergeState,
  ReviewModeRequest,
  ReviewPinsReadKind,
  ReviewPreparationDecisionKind,
  ReviewPreparationOutcomeKind,
  ReviewPreparationStopKind,
  ReviewRoundKind,
  ReviewViewerReviewState,
} from './constants.mts';
import { ReviewPreparationError } from './errors.mts';
import { ReviewPins } from './review-pins.mts';
import { ReviewRound } from './review-round.mts';

/**
 * Resolves how a pull request's review is set up before its corpus is read: the mode, the claim,
 * the pinned head and base and the round, each recorded as a decision, or the stop that ends the
 * preparation first.
 */
export class ReviewPreparation {
  readonly #state: ReviewPreparationState;
  readonly #events = new Lazy((): readonly ReviewPreparationEvent[] => [
    ...ReviewPreparation.outcomeEventsOf(this.#state.outcome),
    ...(this.#state.decisions.some(
      ({ kind }) => kind === ReviewPreparationDecisionKind.PendingReview,
    )
      ? [ReviewProcedureEvent.PendingReview]
      : []),
  ]);
  readonly #summaryLines = new Lazy((): readonly string[] =>
    this.#summaryLinesOf(this.#state.outcome),
  );

  private constructor(state: ReviewPreparationState) {
    this.#state = state;
  }

  /**
   * The decisions the preparation recorded, in the order it made them, each carrying its summary
   * line.
   */
  public get decisions(): readonly ReviewPreparationDecision[] {
    return this.#state.decisions;
  }

  /**
   * The review procedure events the preparation found: an earlier round of the viewer's, the
   * viewer's pending review, or a stop because the session runs in the branch's worktree while
   * another session writes to the pull request's branch.
   */
  public get events(): readonly ReviewPreparationEvent[] {
    return this.#events.value;
  }

  /**
   * The end the preparation reached: the review it readied, or the stop that ended it first.
   */
  public get outcome(): ReviewPreparationOutcome {
    return this.#state.outcome;
  }

  /**
   * The line of each decision, followed by the stop's line where the preparation stopped.
   */
  public get summaryLines(): readonly string[] {
    return this.#summaryLines.value;
  }

  private static claimOf({
    holder,
    mode,
    pullRequest,
    viewerState,
  }: ReviewPreparationRoundStep): ReviewPreparationDecision {
    if (
      ReviewingChipPrefixes.some(prefix =>
        pullRequest.labels.includes(`${prefix}${viewerState.viewer}`),
      )
    ) {
      return ReviewPreparation.claimSkipOf(ReviewClaimSkipReason.ChipPresent);
    }
    switch (mode) {
      case ReviewMode.Peer:
        return ReviewPreparation.peerClaimOf({ holder, pullRequest, viewerState });
      case ReviewMode.Self:
        return ReviewPreparation.claimSkipOf(ReviewClaimSkipReason.SelfMode);
    }
  }

  private static claimSkipOf(reason: ReviewClaimSkipReason): ReviewPreparationDecision {
    return {
      kind: ReviewPreparationDecisionKind.Claim,
      line: `claim: post no ${ReviewClaimCommentBody}, and record its skip as ${reason}`,
    };
  }

  private static draftLineOf({ pullRequest, viewerState }: ReviewPreparationParticipants): string {
    return pullRequest.author === viewerState.viewer
      ? 'draft: the viewer opened it, so a comment review still submits'
      : 'draft: the review stays pending until the pull request is marked ready for review';
  }

  private static holderLineOf(holder: StreamOutcome): string {
    switch (holder.kind) {
      case StreamOutcomeKind.Beside:
        return `session: ${holder.sessionNames.join(', ')} write to the pull request's branch`;
      case StreamOutcomeKind.None:
        return 'session: no session writes to the pull request';
    }
  }

  private static isInBranchWorktree({ options, pullRequest }: ReviewPreparationContext): boolean {
    const branchByWorktree = options.git.getBranchByWorktree();
    return (
      options.root !== branchByWorktree.keys().next().value &&
      branchByWorktree.get(options.root) === pullRequest.headRef
    );
  }

  private static modeOf({
    options,
    pullRequest,
    viewerState,
  }: ReviewPreparationContext): ReviewModeChoice {
    if (pullRequest.author === viewerState.viewer) {
      return ReviewPreparation.ownModeOf(options.mode, viewerState.viewer);
    }
    return ReviewPreparation.othersModeOf(options.mode, pullRequest.author);
  }

  private static othersModeOf(request: ReviewModeRequest, author: string): ReviewModeChoice {
    switch (request) {
      case ReviewModeRequest.Authorship:
      case ReviewModeRequest.Peer:
        return {
          line: `mode: peer, since ${author} opened the pull request`,
          mode: ReviewMode.Peer,
        };
      case ReviewModeRequest.Self:
        return {
          line: [
            `mode: peer, since ${author} opened the pull request and no takeover is named:`,
            'self mode would fix the findings and push to their branch, and the peer review',
            'submits the event its findings derive',
          ].join(' '),
          mode: ReviewMode.Peer,
        };
      case ReviewModeRequest.Takeover:
        return {
          line: `mode: self, since the takeover of ${author}'s pull request is named`,
          mode: ReviewMode.Self,
        };
    }
  }

  private static outcomeEventsOf(
    outcome: ReviewPreparationOutcome,
  ): readonly ReviewPreparationEvent[] {
    switch (outcome.kind) {
      case ReviewPreparationOutcomeKind.Ready:
        return ReviewPreparation.roundEventsOf(outcome.review.round.facts.kind);
      case ReviewPreparationOutcomeKind.Stopped:
        return ReviewPreparation.stopEventsOf(outcome.stop.kind);
    }
  }

  private static ownModeOf(request: ReviewModeRequest, viewer: string): ReviewModeChoice {
    switch (request) {
      case ReviewModeRequest.Authorship:
      case ReviewModeRequest.Self:
      case ReviewModeRequest.Takeover:
        return {
          line: `mode: self, since ${viewer} opened the pull request`,
          mode: ReviewMode.Self,
        };
      case ReviewModeRequest.Peer:
        return {
          line: `mode: peer, as named on ${viewer}'s own pull request`,
          mode: ReviewMode.Peer,
        };
    }
  }

  private static peerClaimOf({
    holder,
    pullRequest,
    viewerState,
  }: Pick<
    ReviewPreparationStep,
    'holder' | 'pullRequest' | 'viewerState'
  >): ReviewPreparationDecision {
    if (!pullRequest.isOpen) {
      return ReviewPreparation.claimSkipOf(ReviewClaimSkipReason.NotOpen);
    }
    if (viewerState.viewer.endsWith(BotLoginSuffix)) {
      return ReviewPreparation.claimSkipOf(ReviewClaimSkipReason.BotViewer);
    }
    switch (holder.kind) {
      case StreamOutcomeKind.Beside:
        return ReviewPreparation.claimSkipOf(ReviewClaimSkipReason.SessionHeld);
      case StreamOutcomeKind.None:
        return {
          kind: ReviewPreparationDecisionKind.Claim,
          line: `claim: post ${ReviewClaimCommentBody}`,
        };
    }
  }

  private static pullRequestDecisionsOf({
    pullRequest,
    viewerState,
  }: ReviewPreparationParticipants): readonly ReviewPreparationDecision[] {
    const pending = viewerState.reviews.find(
      review => review.state === ReviewViewerReviewState.Pending,
    );
    return [
      ...(pullRequest.isDraft
        ? [
            {
              kind: ReviewPreparationDecisionKind.Draft,
              line: ReviewPreparation.draftLineOf({ pullRequest, viewerState }),
            },
          ]
        : []),
      ...(pullRequest.headRepository === pullRequest.baseRepository
        ? []
        : [
            {
              kind: ReviewPreparationDecisionKind.Fork,
              line: `fork: the head comes from ${pullRequest.headRepository ?? 'a deleted fork'}`,
            },
          ]),
      ...(pending === undefined
        ? []
        : [
            {
              kind: ReviewPreparationDecisionKind.PendingReview,
              line: `pending review: ${viewerState.viewer}'s review ${pending.id} stands`,
            },
          ]),
    ];
  }

  private static readConflict(
    step: ReviewPreparationRoundStep,
  ): Result<ReviewPreparation, ReviewPreparationError> {
    if (step.pullRequest.mergeState !== ReviewMergeState.Dirty) {
      return { data: ReviewPreparation.readyAt(step, []) };
    }
    step.pullRequest.mergeState satisfies typeof ReviewMergeState.Dirty;
    const trial = step.options.git.trialMerge({ base: step.pins.originBase, head: step.pins.ref });
    if (trial.error !== undefined) {
      return {
        error: new ReviewPreparationError({
          cause: trial.error,
          detail: `git could not merge ${step.pins.ref} into ${step.pins.originBase} on trial`,
        }),
      };
    }
    return {
      data: ReviewPreparation.readyAt(step, [
        {
          kind: ReviewPreparationDecisionKind.Conflict,
          line: trial.data.clean
            ? `conflict: GitHub reports one with ${step.pins.baseRef}, and a trial merge is clean`
            : `conflict: with ${step.pins.baseRef}, in ${trial.data.paths.join(', ')}`,
        },
      ]),
    };
  }

  private static readPinned(
    step: ReviewPreparationStep,
  ): Result<ReviewPreparation, ReviewPreparationError> {
    const pinned = ReviewPins.read({
      base: step.pullRequest.baseRef,
      git: step.options.git,
      head: step.pullRequest.headSha,
      number: step.pullRequest.number,
    });
    if (pinned.error !== undefined) {
      return pinned;
    }
    switch (pinned.data.kind) {
      case ReviewPinsReadKind.Moved: {
        const read = shortShaOf(step.pullRequest.headSha);
        const fetched = shortShaOf(pinned.data.fetched);
        return {
          data: ReviewPreparation.stoppedAt(step.decisions, {
            kind: ReviewPreparationStopKind.HeadMoved,
            line: `stop: the head moved from ${read} to ${fetched}; prepare the review again`,
          }),
        };
      }
      case ReviewPinsReadKind.Pinned:
        return ReviewPreparation.readRound({
          ...step,
          decisions: [
            ...step.decisions,
            { kind: ReviewPreparationDecisionKind.Pins, line: pinned.data.pins.line },
          ],
          pins: pinned.data.pins,
        });
    }
  }

  private static readRound(
    step: ReviewPreparationPinnedStep,
  ): Result<ReviewPreparation, ReviewPreparationError> {
    const read = ReviewRound.read({
      coordinates: step.coordinates,
      git: step.options.git,
      github: step.options.github,
      pins: step.pins,
      reviews: step.viewerState.reviews,
    });
    if (read.error !== undefined) {
      return read;
    }
    if (read.data.round === undefined) {
      const since = shortShaOf(read.data.rebasedSince);
      return {
        data: ReviewPreparation.stoppedAt(step.decisions, {
          kind: ReviewPreparationStopKind.RebaseOnly,
          line: `stop: a rebase alone since ${since} changed no file's patch; nothing is reviewed`,
        }),
      };
    }
    return ReviewPreparation.readConflict({
      ...step,
      decisions: [
        ...step.decisions,
        { kind: ReviewPreparationDecisionKind.Round, line: read.data.round.line },
      ],
      round: read.data.round,
    });
  }

  private static readSessions(
    context: ReviewPreparationContext,
  ): Result<ReviewPreparation, ReviewPreparationError> {
    const notices: string[] = [];
    const surveyed = PullRequestStreamSurvey.of({
      checkoutRoot: context.options.root,
      client: context.options.github,
      git: context.options.git,
      home: context.options.environment.home,
      now: context.options.now,
      readLiveSessions: context.options.readLiveSessions,
      repository: context.options.repository,
      warn: line => {
        notices.push(line);
      },
    }).run({
      authors: { kind: PullRequestAuthorKind.Named, login: context.pullRequest.author },
      filters: { numbers: [context.pullRequest.number] },
      liveSessionIds: [],
      selfSessionId: context.options.environment.sessionId,
    });
    if (surveyed.error !== undefined) {
      return {
        error: new ReviewPreparationError({
          cause: surveyed.error,
          detail: `the session check of pull request #${context.pullRequest.number} failed`,
        }),
      };
    }
    const stream = surveyed.data.stacks.streamOf(context.pullRequest.number);
    const holder: StreamOutcome =
      stream === undefined
        ? { kind: StreamOutcomeKind.None, ownerName: null }
        : surveyed.data.holderOf(stream);
    const choice = ReviewPreparation.modeOf(context);
    const decisions: readonly ReviewPreparationDecision[] = [
      {
        kind: ReviewPreparationDecisionKind.Repository,
        line: `repository: ${context.coordinates.owner}/${context.coordinates.repo}`,
      },
      { kind: ReviewPreparationDecisionKind.Mode, line: choice.line },
      ...ReviewPreparation.pullRequestDecisionsOf(context),
      { kind: ReviewPreparationDecisionKind.Session, line: ReviewPreparation.holderLineOf(holder) },
      ...notices.map(line => ({ kind: ReviewPreparationDecisionKind.SessionNotice, line })),
    ];
    if (!ReviewPreparation.isInBranchWorktree(context)) {
      return ReviewPreparation.readPinned({ ...context, decisions, holder, mode: choice.mode });
    }
    switch (holder.kind) {
      case StreamOutcomeKind.Beside:
        return {
          data: ReviewPreparation.stoppedAt(decisions, {
            kind: ReviewPreparationStopKind.InBranchWorktree,
            line: `stop: this session runs in the worktree of ${context.pullRequest.headRef}`,
          }),
        };
      case StreamOutcomeKind.None:
        return ReviewPreparation.readPinned({
          ...context,
          decisions: [
            ...decisions,
            {
              kind: ReviewPreparationDecisionKind.Session,
              line: [
                `session: this session runs in the worktree of ${context.pullRequest.headRef},`,
                "so another session's push to the branch is refused while it stays open",
              ].join(' '),
            },
          ],
          holder,
          mode: choice.mode,
        });
    }
  }

  private static readyAt(
    step: ReviewPreparationRoundStep,
    conflicts: readonly ReviewPreparationDecision[],
  ): ReviewPreparation {
    return ReviewPreparation.of({
      decisions: [...step.decisions, ...conflicts, ReviewPreparation.claimOf(step)],
      outcome: {
        kind: ReviewPreparationOutcomeKind.Ready,
        review: {
          checkout: step.options.root,
          mode: step.mode,
          pins: step.pins,
          pullRequest: step.pullRequest,
          round: step.round,
        },
      },
    });
  }

  private static roundEventsOf(kind: ReviewRoundKind): readonly ReviewPreparationEvent[] {
    switch (kind) {
      case ReviewRoundKind.First:
        return [];
      case ReviewRoundKind.FollowUp:
      case ReviewRoundKind.Rewritten:
      case ReviewRoundKind.Unformed:
        return [ReviewProcedureEvent.EarlierRound];
    }
  }

  private static stopEventsOf(kind: ReviewPreparationStopKind): readonly ReviewPreparationEvent[] {
    switch (kind) {
      case ReviewPreparationStopKind.BundlerChanged:
      case ReviewPreparationStopKind.CorpusExcess:
      case ReviewPreparationStopKind.HeadMoved:
      case ReviewPreparationStopKind.NothingReviewable:
      case ReviewPreparationStopKind.UnresolvedRepository:
      case ReviewPreparationStopKind.UnresolvedSettings:
        return [];
      case ReviewPreparationStopKind.InBranchWorktree:
        return [ReviewProcedureEvent.CheckoutElsewhere];
      case ReviewPreparationStopKind.RebaseOnly:
        return [ReviewProcedureEvent.EarlierRound];
    }
  }

  private static stoppedAt(
    decisions: readonly ReviewPreparationDecision[],
    stop: ReviewPreparationStop,
  ): ReviewPreparation {
    return ReviewPreparation.of({
      decisions,
      outcome: { kind: ReviewPreparationOutcomeKind.Stopped, stop },
    });
  }

  #summaryLinesOf(outcome: ReviewPreparationOutcome): readonly string[] {
    switch (outcome.kind) {
      case ReviewPreparationOutcomeKind.Ready:
        return this.#state.decisions.map(decision => decision.line);
      case ReviewPreparationOutcomeKind.Stopped:
        return [...this.#state.decisions, outcome.stop].map(entry => entry.line);
    }
  }

  public static of(state: ReviewPreparationState): ReviewPreparation {
    return new ReviewPreparation(state);
  }

  /**
   * Reads the pull request the options name, with the viewer's reviews of it, from the GitHub
   * repository the origin remote names, and prepares its review. A preparation that stops is still
   * returned as data, and only a failed read by git or GitHub is an error.
   */
  public static read(
    options: ReviewPreparationReadOptions,
  ): Result<ReviewPreparation, ReviewPreparationError> {
    const origin = options.git.getOriginGitHubRepository();
    if (origin === null) {
      return {
        data: ReviewPreparation.stoppedAt([], {
          kind: ReviewPreparationStopKind.UnresolvedRepository,
          line: 'stop: the origin remote names no GitHub repository, so no pull request is read',
        }),
      };
    }
    const coordinates = {
      owner: origin.owner,
      pullRequest: options.number,
      repo: origin.repository,
    };
    const pullRequest = options.github.getPullRequestSummary(coordinates);
    if (pullRequest.error !== undefined) {
      return {
        error: new ReviewPreparationError({
          cause: pullRequest.error,
          detail: `GitHub could not read pull request #${options.number}`,
        }),
      };
    }
    const viewerState = options.github.getReviewState(coordinates);
    if (viewerState.error !== undefined) {
      return {
        error: new ReviewPreparationError({
          cause: viewerState.error,
          detail: `GitHub could not read the reviews of pull request #${options.number}`,
        }),
      };
    }
    return ReviewPreparation.readSessions({
      coordinates,
      options,
      pullRequest: pullRequest.data,
      viewerState: viewerState.data,
    });
  }
}
