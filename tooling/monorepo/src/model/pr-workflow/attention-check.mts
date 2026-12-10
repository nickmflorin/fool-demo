import type { Result } from '@tooling/lib/errors';

import type {
  AttentionCheckAtOptions,
  AttentionCheckError,
  AttentionCheckReading,
  AttentionCheckRunOptions,
} from './types.mts';
import type {
  BranchCoordinationEvent,
  BranchCoordinationFailedError,
  LiveSessions,
  LiveSessionsUnreadableError,
} from '../claude/index.mts';
import type { NoticedFeedbackGroup } from '../github/reviews/feedback/index.mts';
import type { DateTime } from 'luxon';

import { Lazy } from '../base/lazy.mts';
import { BranchCoordination, BranchCoordinationEventKind } from '../claude/index.mts';
import { OriginRemotePrefix } from '../github/pull-requests/constants.mts';
import { OpenPullRequests } from '../github/pull-requests/index.mts';
import {
  PullRequestsNotOpenError,
  PullRequestStates,
} from '../github/pull-requests/state/index.mts';
import { NoticedFeedback } from '../github/reviews/feedback/index.mts';
import { ReviewLedger } from '../github/reviews/ledger/index.mts';

import { AttentionObligations } from './attention-obligations.mts';
import {
  AttentionIntegrateCommand,
  AttentionIntegrateSessionArgument,
  AttentionLedgerNoticeLead,
  PullRequestMergeStatesByConflict,
} from './constants.mts';
import { PullRequestAttention } from './pull-request-attention.mts';

/**
 * Coordinates one session's attention to the pull request on one branch: who owns it, the state
 * check that records the session as owner and stores the obligations the attention leaves, the
 * release of a pull request, and the notice of ledger events the session has not read.
 *
 * A restack obligation is discharged once its stacked pull request is no longer open or is no
 * longer behind its base. The rescue command the attention names carries the session argument.
 */
export class AttentionCheck {
  readonly #branch: string;
  readonly #coordination: Lazy<BranchCoordination>;
  readonly #live: Lazy<Result<LiveSessions, LiveSessionsUnreadableError>>;
  readonly #now: () => DateTime<true>;
  readonly #obligations: Lazy<AttentionObligations>;
  readonly #owner = new Lazy((): Result<null | string, LiveSessionsUnreadableError> => {
    const live = this.#live.value;
    return live.error === undefined
      ? {
          data: this.#coordination.value.ownerOf(
            new Set(live.data.all.map(({ sessionId }) => sessionId)),
          ),
        }
      : live;
  });
  readonly #session: string;

  private constructor({
    branch,
    now,
    primaryCheckoutRoot,
    readLiveSessions,
    session,
  }: AttentionCheckAtOptions) {
    this.#branch = branch;
    this.#now = now;
    this.#session = session;
    this.#coordination = new Lazy(() =>
      BranchCoordination.at({ branch, now, primaryCheckoutRoot }),
    );
    this.#live = new Lazy(readLiveSessions);
    this.#obligations = new Lazy(() =>
      AttentionObligations.at({ branch, primaryCheckoutRoot, sessionId: session }),
    );
  }

  public get isOwner(): boolean {
    const owner = this.#owner.value;
    if (owner.error !== undefined) {
      return false;
    }
    return owner.data === null || owner.data === this.#session;
  }

  public get obligations(): AttentionObligations {
    return this.#obligations.value;
  }

  static #isRestackedOf({
    git,
    github,
  }: AttentionCheckRunOptions): (pullRequest: number) => boolean {
    const openByNumber = new Lazy(() => {
      const { data, error } = OpenPullRequests.readAll({ client: github });
      return error === undefined
        ? new Map(data.members.map(member => [member.number, member]))
        : null;
    });
    return pullRequest => {
      if (openByNumber.value === null) {
        return false;
      }
      const stacked = openByNumber.value.get(pullRequest);
      if (stacked === undefined) {
        return true;
      }
      const behind = git.getBehindCount({
        base: `${OriginRemotePrefix}${stacked.baseRef}`,
        head: stacked.headSha,
      });
      return behind.error === undefined && behind.data === 0;
    };
  }

  static #lineOf(event: BranchCoordinationEvent): string {
    switch (event.kind) {
      case BranchCoordinationEventKind.CheckpointRequested:
        return (
          `- ${event.at}: session ${event.sessionId} asked the session writing ` +
          `${event.targetBranch} to commit and push.`
        );
      case BranchCoordinationEventKind.Owned:
        return (
          `- ${event.at}: session ${event.sessionId} took ownership of pull request ` +
          `${event.pullRequest} for ${event.operations.join(', ')}.`
        );
      case BranchCoordinationEventKind.Pushed:
        return (
          `- ${event.at}: session ${event.sessionId} pushed the branch from ${event.oldHead} to ` +
          `${event.newHead}${event.forced ? ' by force' : ''}.`
        );
      case BranchCoordinationEventKind.Released:
        return (
          `- ${event.at}: session ${event.sessionId} released pull request ${event.pullRequest} ` +
          `for ${event.operations.join(', ')}.`
        );
      case BranchCoordinationEventKind.Rescued:
        return (
          `- ${event.at}: session ${event.sessionId} rescued the branch's work to ` +
          `${event.ref}.`
        );
    }
  }

  #attentionOf(reading: AttentionCheckReading): PullRequestAttention {
    return PullRequestAttention.of({
      cause: reading.options.cause,
      ciTriggers: reading.options.ciTriggers,
      feedback: this.#feedbackOf(reading),
      integrateCommand: [
        AttentionIntegrateCommand,
        this.#branch,
        AttentionIntegrateSessionArgument,
      ].join(' '),
      owner: reading.owner,
      pullRequest: {
        baseRef: reading.state.base,
        isDraft: reading.state.isDraft,
        isOpen: true,
        mergeState: PullRequestMergeStatesByConflict[reading.state.conflict],
        number: reading.state.number,
      },
      session: this.#session,
      settings: reading.options.settings,
      stack: null,
      standing: {
        behind: reading.state.behindBase,
        conflict: reading.state.conflict,
        conflictPaths: reading.state.conflictPaths,
      },
    });
  }

  #feedbackOf({
    located: { owner, repo },
    options: { checkoutRoot, github, pullRequest, settings, toldFeedback },
  }: AttentionCheckReading): readonly NoticedFeedbackGroup[] {
    if (!settings.noticesFeedback) {
      return [];
    }
    const { noticed } = NoticedFeedback.read({
      coordinates: { owner, pullRequest, repo },
      policies: settings.feedbackPolicies,
      readLedger: key => ReviewLedger.readForOrUnreadable({ checkoutRoot, key }),
      source: github,
    });
    if (noticed.error !== undefined) {
      return [];
    }
    const untold = noticed.data.without(toldFeedback.told(noticed.data.ids));
    toldFeedback.tell(untold.actionableIds);
    return untold.actionableGroups;
  }

  #ownedOperationsOf(pullRequest: number): readonly string[] {
    return (
      this.#coordination.value
        .events()
        .flatMap(event => {
          switch (event.kind) {
            case BranchCoordinationEventKind.CheckpointRequested:
            case BranchCoordinationEventKind.Pushed:
            case BranchCoordinationEventKind.Released:
            case BranchCoordinationEventKind.Rescued:
              return [];
            case BranchCoordinationEventKind.Owned:
              return event.sessionId === this.#session && event.pullRequest === pullRequest
                ? [event.operations]
                : [];
          }
        })
        .at(-1) ?? []
    );
  }

  #settled(reading: AttentionCheckReading): Result<PullRequestAttention, AttentionCheckError> {
    const attention = this.#attentionOf(reading);
    if (reading.owner === null) {
      const owned = this.#coordination.value.record({
        kind: BranchCoordinationEventKind.Owned,
        operations: [...new Set(attention.steps.map(({ kind }) => kind))],
        pullRequest: reading.options.pullRequest,
        sessionId: this.#session,
      });
      if (owned.error !== undefined) {
        return owned;
      }
    }
    const recorded = this.obligations.record(attention.obligations);
    if (recorded.error !== undefined) {
      return recorded;
    }
    if (attention.recheckMinutes === null) {
      const discharged = this.obligations.dischargeRebasesOutside(attention.obligations);
      if (discharged.error !== undefined) {
        return discharged;
      }
    }
    const restacked = this.obligations.dischargeRestacksWhere(
      AttentionCheck.#isRestackedOf(reading.options),
    );
    return restacked.error === undefined ? { data: attention } : restacked;
  }

  public static at(options: AttentionCheckAtOptions): AttentionCheck {
    return new AttentionCheck(options);
  }

  public check(
    options: AttentionCheckRunOptions,
  ): Result<null | PullRequestAttention, AttentionCheckError> {
    if (!options.settings.reactsAfterPush) {
      return { data: null };
    }
    const owner = this.#owner.value;
    if (owner.error !== undefined) {
      return owner;
    }
    const read = PullRequestStates.readAt({
      checkoutRoot: options.checkoutRoot,
      git: options.git,
      github: options.github,
      home: options.home,
      now: this.#now(),
      numbers: [options.pullRequest],
      readLiveSessions: () => this.#live.value,
      selfSessionId: this.#session,
      sessions: options.sessions,
      warn: options.warn,
    });
    if (read.error !== undefined) {
      return read;
    }
    const state = read.data.states.members.find(({ number }) => number === options.pullRequest);
    if (state === undefined) {
      return { error: new PullRequestsNotOpenError({ numbers: [options.pullRequest] }) };
    }
    return this.#settled({ located: read.data, options, owner: owner.data, state });
  }

  public release(
    pullRequest: number,
  ): Result<BranchCoordinationEvent, BranchCoordinationFailedError> {
    return this.#coordination.value.record({
      kind: BranchCoordinationEventKind.Released,
      operations: this.#ownedOperationsOf(pullRequest),
      pullRequest,
      sessionId: this.#session,
    });
  }

  public takeLedgerNotice(): null | string {
    const { data, error } = this.#coordination.value.unreadFor(this.#session);
    if (error !== undefined || data.events.length === 0) {
      return null;
    }
    this.#coordination.value.markRead(this.#session, data.position);
    const lines = data.events.flatMap(event =>
      event.sessionId === this.#session ? [] : [AttentionCheck.#lineOf(event)],
    );
    return lines.length === 0
      ? null
      : [`${AttentionLedgerNoticeLead} ${this.#branch}:`, ...lines].join('\n');
  }
}
