import type {
  EventsSinceOptions,
  PullRequestStatusInput,
  WatchConflictOptions,
  WatchConflictReading,
  WatchEvent,
} from './types.mts';

import { FeedbackNoiseLogins } from '../../../config/pull-requests/feedback-collection.mts';
import { WatchEventKind } from '../../../config/pull-requests/landing.mts';
import { Lazy } from '../../base/lazy.mts';
import { FeedbackReviewState } from '../reviews/feedback/index.mts';

import { CheckRollup } from './check-rollup.mts';
import {
  ActivityState,
  BaseConflict,
  GitHubPullRequestState,
  MergeableState,
  OriginRemotePrefix,
  WatchEndCondition,
} from './constants.mts';
import { shortShaOf } from './short-sha.mts';

const LinePlacement = {
  [WatchEventKind.BaseMoved]: 'own',
  [WatchEventKind.Conflicts]: 'own',
  [WatchEventKind.FailingJob]: 'own',
  [WatchEventKind.Mergeable]: 'summary',
  [WatchEventKind.NewFeedback]: 'own',
  [WatchEventKind.NewHead]: 'summary',
  [WatchEventKind.RequiredCheck]: 'own',
  [WatchEventKind.State]: 'summary',
} as const satisfies Record<WatchEventKind, 'own' | 'summary'>;

const FirstReadSignificances = {
  [WatchEventKind.BaseMoved]: 'actionable',
  [WatchEventKind.Conflicts]: 'baseline',
  [WatchEventKind.FailingJob]: 'actionable',
  [WatchEventKind.Mergeable]: 'baseline',
  [WatchEventKind.NewFeedback]: 'actionable',
  [WatchEventKind.NewHead]: 'baseline',
  [WatchEventKind.RequiredCheck]: 'actionable',
  [WatchEventKind.State]: 'baseline',
} as const satisfies Record<WatchEventKind, 'actionable' | 'baseline'>;

export class PullRequestStatus {
  readonly #changesRequestedBy: Lazy<readonly string[]>;
  readonly #checks: Lazy<CheckRollup>;
  private readonly input: PullRequestStatusInput;

  private constructor(input: PullRequestStatusInput) {
    this.input = input;
    this.#checks = new Lazy(() => CheckRollup.of(input.checks));
    this.#changesRequestedBy = new Lazy(() =>
      input.latestReviews
        .filter(review => review.state === FeedbackReviewState.ChangesRequested)
        .map(review => review.author),
    );
  }

  public get baseConflict(): BaseConflict {
    switch (this.input.mergeable) {
      case MergeableState.Conflicting:
        return BaseConflict.Conflicting;
      case MergeableState.Mergeable:
        return BaseConflict.Clean;
      case MergeableState.Unknown:
        return BaseConflict.Unknown;
    }
  }

  public get baseRef(): string {
    return this.input.baseRef;
  }

  public get baseSha(): string {
    return this.input.baseSha;
  }

  public get changesRequestedBy(): readonly string[] {
    return this.#changesRequestedBy.value;
  }

  public get checks(): CheckRollup {
    return this.#checks.value;
  }

  public get headRef(): string {
    return this.input.headRef;
  }

  public get headSha(): string {
    return this.input.headSha;
  }

  public get isDraft(): boolean {
    return this.input.isDraft;
  }

  public get isOpen(): boolean {
    return this.input.state === GitHubPullRequestState.Open;
  }

  public get isSettled(): boolean {
    return !this.isOpen || this.checks.isTerminal;
  }

  public get mergeable(): MergeableState {
    return this.input.mergeable;
  }

  public get number(): number {
    return this.input.number;
  }

  public get reviewDecision(): null | string {
    return this.input.reviewDecision;
  }

  public get shortHeadSha(): string {
    return shortShaOf(this.input.headSha);
  }

  public get state(): string {
    return this.input.state;
  }

  public get verdict(): string {
    return this.isOpen ? this.checks.required.toUpperCase() : this.state;
  }

  public get viewer(): string {
    return this.input.viewer;
  }

  private baseEvents(previous: null | PullRequestStatus): readonly WatchEvent[] {
    return previous !== null && previous.baseSha !== this.baseSha
      ? [
          {
            kind: WatchEventKind.BaseMoved,
            line: `base-moved=${this.baseRef}@${shortShaOf(this.baseSha)}`,
          },
        ]
      : [];
  }

  private failingJobEvents(previous: null | PullRequestStatus): readonly WatchEvent[] {
    const earlier =
      previous !== null && previous.headSha === this.headSha ? previous.checks : CheckRollup.of([]);
    return this.checks
      .newlyFailingSince(earlier)
      .map(name => ({ kind: WatchEventKind.FailingJob, line: `FAILING JOB ${name}` }));
  }

  private feedbackEvents(
    previous: null | PullRequestStatus,
    options: EventsSinceOptions,
  ): readonly WatchEvent[] {
    const since = Date.parse(options.since);
    const known = new Set(previous === null ? [] : previous.input.activity.map(({ url }) => url));
    return this.input.activity
      .filter(
        activity =>
          Date.parse(activity.at) > since &&
          !known.has(activity.url) &&
          activity.author !== this.input.viewer &&
          !FeedbackNoiseLogins.includes(activity.author as (typeof FeedbackNoiseLogins)[number]),
      )
      .map(activity => {
        const state = activity.state ?? ActivityState.Comment;
        return {
          kind: WatchEventKind.NewFeedback,
          line: `NEW FEEDBACK from ${activity.author} (${state}): ${activity.url}`,
        };
      });
  }

  private headEvents(previous: null | PullRequestStatus): readonly WatchEvent[] {
    return previous !== null && previous.headSha !== this.headSha
      ? [
          {
            kind: WatchEventKind.NewHead,
            line: `new head ${this.shortHeadSha}`,
          },
        ]
      : [];
  }

  private mergeableEvents(previous: null | PullRequestStatus): readonly WatchEvent[] {
    return previous?.mergeable === this.mergeable
      ? []
      : [{ kind: WatchEventKind.Mergeable, line: `mergeable=${this.mergeable}` }];
  }

  private requiredCheckEvents(previous: null | PullRequestStatus): readonly WatchEvent[] {
    if (!this.checks.isTerminal) {
      return [];
    }
    if (
      previous !== null &&
      previous.headSha === this.headSha &&
      previous.checks.required === this.checks.required
    ) {
      return [];
    }
    const verdict = `ci-success=${this.checks.required.toUpperCase()}`;
    return [
      {
        kind: WatchEventKind.RequiredCheck,
        line:
          this.checks.failing.length === 0
            ? verdict
            : `${verdict} failing=[${this.checks.failing.join(', ')}]`,
      },
    ];
  }

  private stateEvents(previous: null | PullRequestStatus): readonly WatchEvent[] {
    return previous?.state === this.state
      ? []
      : [{ kind: WatchEventKind.State, line: `state=${this.state}` }];
  }

  public static of(input: PullRequestStatusInput): PullRequestStatus {
    return new PullRequestStatus(input);
  }

  public eventsSince(
    previous: null | PullRequestStatus,
    options: EventsSinceOptions,
  ): readonly WatchEvent[] {
    return [
      ...this.stateEvents(previous),
      ...this.headEvents(previous),
      ...this.baseEvents(previous),
      ...this.mergeableEvents(previous),
      ...this.requiredCheckEvents(previous),
      ...this.failingJobEvents(previous),
      ...this.feedbackEvents(previous, options),
    ];
  }

  public hasActionableEvents(
    previous: null | PullRequestStatus,
    options: EventsSinceOptions,
  ): boolean {
    const events = this.eventsSince(previous, options);
    return previous === null
      ? events
          .map(event => FirstReadSignificances[event.kind])
          .some(significance => significance === 'actionable')
      : events.length > 0;
  }

  public hasReached(condition: WatchEndCondition): boolean {
    switch (condition) {
      case WatchEndCondition.ChecksConcluded:
        return !this.isOpen || (this.checks.isTerminal && this.checks.pending.length === 0);
      case WatchEndCondition.Closed:
        return !this.isOpen;
      case WatchEndCondition.Settled:
        return this.isSettled;
    }
  }

  public linesSince(
    previous: null | PullRequestStatus,
    options: EventsSinceOptions,
  ): readonly string[] {
    const { own = [], summary = [] } = Object.groupBy(
      this.eventsSince(previous, options),
      event => LinePlacement[event.kind],
    );
    return [
      ...(summary.length === 0 ? [] : [summary.map(event => event.line).join('; ')]),
      ...own.map(event => event.line),
    ];
  }

  public needsConflictRead(previous: null | PullRequestStatus): boolean {
    return previous?.baseSha !== this.baseSha || previous.headSha !== this.headSha;
  }

  public readConflicts({ git, previous }: WatchConflictOptions): WatchConflictReading {
    if (git.fetchOriginRefs([this.baseRef, this.headRef]).error !== undefined) {
      return { conflict: previous, events: [] };
    }
    const merged = git.trialMerge({
      base: `${OriginRemotePrefix}${this.baseRef}`,
      head: this.headSha,
    });
    if (merged.error !== undefined) {
      return { conflict: previous, events: [] };
    }
    const conflict = merged.data.clean ? BaseConflict.Clean : BaseConflict.Conflicting;
    return {
      conflict,
      events:
        conflict === previous
          ? []
          : [{ kind: WatchEventKind.Conflicts, line: `conflicts=${conflict}` }],
    };
  }
}
