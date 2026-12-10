import type {
  AfterPushReaction,
  AfterPushStack,
  AfterPushStackedPullRequest,
  AttentionObligation,
  AttentionStep,
  PullRequestAttentionOptions,
  SingleAfterPushReaction,
  StackedAfterPushReaction,
} from './types.mts';
import type { SingleAfterPushTrigger } from '../../config/pr-workflow.mts';

import {
  AfterPushPolicy,
  AfterPushTrigger,
  StackedAfterPushSetting,
} from '../../config/pr-workflow.mts';
import { AttentionRecheckMinutes } from '../../config/pull-requests/attention.mts';
import { Lazy } from '../base/lazy.mts';
import { BaseConflict } from '../github/pull-requests/constants.mts';
import { NoticedFeedback } from '../github/reviews/feedback/index.mts';

import {
  AfterPushNoticeClosing,
  AfterPushNoticeLeads,
  AfterPushReactionRanks,
  AttentionCauseOpenings,
  AttentionOwnerNoticeBody,
  AttentionOwnerNoticeLead,
  AttentionOwnerNoticeOwnerLead,
  AttentionStepKind,
  AttentionStepObligationKinds,
  AttentionStepParallelism,
  AttentionStepRanks,
  AttentionStepRunWords,
  AttentionStepUngatedWord,
  AttentionUnknownConflictClosing,
  AttentionUnknownConflictLead,
  FeedbackAfterPushNoticeBody,
  SingleAfterPushNoticeBodies,
  StackedAfterPushNoticeBodies,
  StackedAfterPushRebaseTerms,
  StackedFeedbackAfterPushNoticeBody,
  StackedFeedbackAfterPushNoticeLead,
} from './constants.mts';

/**
 * Decides which triggers call for a reaction on a pull request for one cause, orders the steps and
 * obligations those reactions bring, and renders the one notice that names them and a line for each
 * step.
 *
 * A closed pull request calls for none, and each trigger applies to an open one as follows:
 *
 * 1. CI: a pull request that is not a draft and whose base is a branch CI runs on.
 * 2. Conflicts: a draft too, where the branch conflicts with its base or is behind it.
 * 3. Feedback: a draft too, where unanswered feedback stands.
 * 4. Stacked: wherever open pull requests are stacked on the pushed branch, whatever the pushed
 *    pull request's draft state.
 *
 * Ownership is compared by session id. Where another session owns the pull request, the calling
 * session gets a notice only, naming the owner by `ownerName` where one is given, and no
 * reactions, steps, obligations or recheck delay. Where the conflict with the base is unknown, the
 * conflicts trigger calls for nothing and a recheck delay is reported instead.
 */
export class PullRequestAttention {
  readonly #state: PullRequestAttentionOptions;
  readonly #candidates = new Lazy((): readonly AfterPushReaction[] =>
    this.#state.pullRequest.isOpen
      ? Object.values(AfterPushTrigger)
          .toSorted(
            (first, second) => AfterPushReactionRanks[first] - AfterPushReactionRanks[second],
          )
          .flatMap(trigger => this.#reactionsOf(trigger))
      : [],
  );
  readonly #notice = new Lazy((): null | string => this.#noticeOf());
  readonly #obligations = new Lazy((): readonly AttentionObligation[] =>
    this.steps.flatMap(step => PullRequestAttention.#obligationsOf(step)),
  );
  readonly #reactions = new Lazy((): readonly AfterPushReaction[] =>
    this.#blockingOwner === null ? this.#candidates.value : [],
  );
  readonly #recheckMinutes = new Lazy((): null | number =>
    this.#blockingOwner === null && this.#state.pullRequest.isOpen
      ? this.#recheckMinutesOf()
      : null,
  );
  readonly #steps = new Lazy((): readonly AttentionStep[] =>
    this.reactions
      .flatMap(reaction => this.#stepsOf(reaction))
      .toSorted(
        (first, second) => AttentionStepRanks[first.kind] - AttentionStepRanks[second.kind],
      ),
  );

  private constructor(state: PullRequestAttentionOptions) {
    this.#state = state;
  }

  public get notice(): null | string {
    return this.#notice.value;
  }

  public get obligations(): readonly AttentionObligation[] {
    return this.#obligations.value;
  }

  public get reactions(): readonly AfterPushReaction[] {
    return this.#reactions.value;
  }

  public get recheckMinutes(): null | number {
    return this.#recheckMinutes.value;
  }

  public get stepLines(): readonly string[] {
    return this.steps.map(
      ({ kind, parallel, policy }) =>
        `${kind}: runs ${AttentionStepRunWords[`${parallel}`]}, policy ` +
        `${policy ?? AttentionStepUngatedWord}`,
    );
  }

  public get steps(): readonly AttentionStep[] {
    return this.#steps.value;
  }

  get #blockingOwner(): null | string {
    return this.#state.owner === this.#state.session
      ? null
      : (this.#state.ownerName ?? this.#state.owner);
  }

  /**
   * Renders the sentence naming the `--old-base` the lowest stacked pull request's rebase takes.
   *
   * Once the pushed branch is rewritten, a rebase of the pull request based on it needs the
   * branch's old head as its fork point, and with no recorded head there is none to pass.
   */
  static #lowestOldBaseOf(previousHead: AfterPushStack['previousHead']): string {
    return previousHead === null
      ? 'The head before this push is unknown, so the lowest takes no `--old-base`.'
      : `The lowest takes \`--old-base ${previousHead}\`, the head before this push.`;
  }

  static #obligationOf(
    kind: AttentionStepKind,
    pullRequest: number,
  ): readonly AttentionObligation[] {
    const obligationKind = AttentionStepObligationKinds[kind];
    return obligationKind === null
      ? []
      : [{ id: `${obligationKind}-${pullRequest}`, kind: obligationKind, pullRequest }];
  }

  static #obligationsOf({
    kind,
    policy,
    pullRequest,
  }: AttentionStep): readonly AttentionObligation[] {
    switch (policy) {
      case AfterPushPolicy.Ask:
      case null:
        return [];
      case AfterPushPolicy.Auto:
        return PullRequestAttention.#obligationOf(kind, pullRequest);
    }
  }

  static #stackedLinesOf({
    feedback,
    isDraft,
    number,
  }: AfterPushStackedPullRequest): readonly string[] {
    const line = isDraft ? `${number} (draft)` : `${number}`;
    if (feedback.length === 0) {
      return [line];
    }
    return [
      line,
      `${StackedFeedbackAfterPushNoticeLead} ${number}${StackedFeedbackAfterPushNoticeBody}`,
      ...NoticedFeedback.linesOf(feedback),
    ];
  }

  static #stackedParagraphOf({
    policy,
    stack: { branch, previousHead, pullRequests },
    trigger,
  }: StackedAfterPushReaction): string {
    return [
      [
        `${AfterPushNoticeLeads[trigger]} \`${branch}\`${StackedAfterPushNoticeBodies[policy]}`,
        PullRequestAttention.#lowestOldBaseOf(previousHead),
        StackedAfterPushRebaseTerms,
      ].join(' '),
      ...pullRequests.flatMap(pullRequest => PullRequestAttention.#stackedLinesOf(pullRequest)),
    ].join('\n');
  }

  static #stepOf({ kind, policy, pullRequest }: Omit<AttentionStep, 'parallel'>): AttentionStep {
    return { kind, parallel: AttentionStepParallelism[kind], policy, pullRequest };
  }

  #actingReactionsOf(trigger: SingleAfterPushTrigger): readonly SingleAfterPushReaction[] {
    const policy = this.#state.settings.policyOf(trigger);
    switch (policy) {
      case AfterPushPolicy.Ask:
      case AfterPushPolicy.Auto:
        return [{ policy, trigger }];
      case AfterPushPolicy.Never:
        return [];
    }
  }

  #ciReactions(): readonly SingleAfterPushReaction[] {
    if (this.#state.pullRequest.isDraft) {
      return [];
    }
    if (!this.#state.ciTriggers.runsOn(this.#state.pullRequest.baseRef)) {
      return [];
    }
    return this.#actingReactionsOf(AfterPushTrigger.Ci);
  }

  #conflictReactions(): readonly SingleAfterPushReaction[] {
    switch (this.#state.standing.conflict) {
      case BaseConflict.Clean:
        return this.#state.standing.behind !== null && this.#state.standing.behind > 0
          ? this.#actingReactionsOf(AfterPushTrigger.Conflicts)
          : [];
      case BaseConflict.Conflicting:
        return this.#actingReactionsOf(AfterPushTrigger.Conflicts);
      case BaseConflict.Unknown:
        return [];
    }
  }

  #noticeOf(): null | string {
    const blockingOwner = this.#blockingOwner;
    if (blockingOwner !== null) {
      return this.#candidates.value.length === 0
        ? null
        : [
            `${AttentionOwnerNoticeLead} ${this.#state.pullRequest.number}`,
            `${AttentionOwnerNoticeOwnerLead}${blockingOwner}${AttentionOwnerNoticeBody}`,
            `\`${this.#state.integrateCommand}\`.`,
          ].join('');
    }
    const recheckMinutes = this.recheckMinutes;
    const paragraphs = [
      ...this.reactions.map(reaction => this.#paragraphOf(reaction)),
      ...(recheckMinutes === null
        ? []
        : [`${AttentionUnknownConflictLead}${recheckMinutes}${AttentionUnknownConflictClosing}`]),
    ];
    return paragraphs.length === 0
      ? null
      : [AttentionCauseOpenings[this.#state.cause], ...paragraphs, AfterPushNoticeClosing].join(
          '\n\n',
        );
  }

  #paragraphOf(reaction: AfterPushReaction): string {
    switch (reaction.trigger) {
      case AfterPushTrigger.Ci:
        return this.#sentenceOf(
          reaction.trigger,
          SingleAfterPushNoticeBodies[reaction.trigger][reaction.policy],
        );
      case AfterPushTrigger.Conflicts:
        return this.#sentenceOf(
          reaction.trigger,
          SingleAfterPushNoticeBodies[reaction.trigger][reaction.policy],
        );
      case AfterPushTrigger.Feedback:
        return [
          this.#sentenceOf(reaction.trigger, FeedbackAfterPushNoticeBody),
          ...NoticedFeedback.linesOf(reaction.groups),
        ].join('\n');
      case AfterPushTrigger.Stacked:
        return PullRequestAttention.#stackedParagraphOf(reaction);
    }
  }

  #reactionsOf(trigger: AfterPushTrigger): readonly AfterPushReaction[] {
    switch (trigger) {
      case AfterPushTrigger.Ci:
        return this.#ciReactions();
      case AfterPushTrigger.Conflicts:
        return this.#conflictReactions();
      case AfterPushTrigger.Feedback:
        return this.#state.feedback.length === 0 ? [] : [{ groups: this.#state.feedback, trigger }];
      case AfterPushTrigger.Stacked:
        return this.#stackedReactions();
    }
  }

  #recheckMinutesOf(): null | number {
    switch (this.#state.standing.conflict) {
      case BaseConflict.Clean:
      case BaseConflict.Conflicting:
        return null;
      case BaseConflict.Unknown:
        return AttentionRecheckMinutes;
    }
  }

  #sentenceOf(trigger: AfterPushTrigger, body: string): string {
    return `${AfterPushNoticeLeads[trigger]} ${this.#state.pullRequest.number}${body}`;
  }

  #stackedReactions(): readonly StackedAfterPushReaction[] {
    if (this.#state.stack === null || this.#state.stack.pullRequests.length === 0) {
      return [];
    }
    const policy = this.#state.settings.stackedPolicyOf(StackedAfterPushSetting.Rebase);
    switch (policy) {
      case AfterPushPolicy.Ask:
      case AfterPushPolicy.Auto:
        return [{ policy, stack: this.#state.stack, trigger: AfterPushTrigger.Stacked }];
      case AfterPushPolicy.Never:
        return [];
    }
  }

  #stepsOf(reaction: AfterPushReaction): readonly AttentionStep[] {
    const { number } = this.#state.pullRequest;
    switch (reaction.trigger) {
      case AfterPushTrigger.Ci:
        return [
          PullRequestAttention.#stepOf({
            kind: AttentionStepKind.CiFix,
            policy: reaction.policy,
            pullRequest: number,
          }),
        ];
      case AfterPushTrigger.Conflicts:
        return [
          PullRequestAttention.#stepOf({
            kind: AttentionStepKind.Rebase,
            policy: reaction.policy,
            pullRequest: number,
          }),
        ];
      case AfterPushTrigger.Feedback:
        return [AttentionStepKind.Triage, AttentionStepKind.Address].map(kind =>
          PullRequestAttention.#stepOf({ kind, policy: null, pullRequest: number }),
        );
      case AfterPushTrigger.Stacked:
        return [
          PullRequestAttention.#stepOf({
            kind: AttentionStepKind.Restack,
            policy: reaction.policy,
            pullRequest: number,
          }),
        ];
    }
  }

  public static of(options: PullRequestAttentionOptions): PullRequestAttention {
    return new PullRequestAttention(options);
  }
}
