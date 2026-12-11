import type { DerivedRunEvent, RunEventBody, RunGitHubSnapshot, RunStep } from './types.mts';
import type { BranchCoordinationEvent } from '../claude/sessions/coordination/types.mts';
import type { LiveSession } from '../claude/sessions/types.mts';
import type { PullRequestStatusEntry } from '../github/pull-requests/status-board/pull-request-status-entry.mts';
import type { DateTime } from 'luxon';

import { PullRequestOperationSteps } from '../../config/pull-requests/orchestration.mts';
import { OperationRunStages } from '../../config/run-recording-sources.mts';
import { RunCheckName } from '../../config/run-recording.mts';

import {
  PullRequestChecksState,
  PullRequestReviewState,
  RecordedCheckState,
  RunEventKind,
  RunEventSource,
  RunStageStatus,
} from './constants.mts';

type PullRequestNode = RunGitHubSnapshot['pullRequests'][number];
type PullRequestStateBody = Extract<RunEventBody, { kind: typeof RunEventKind.PullRequestState }>;

interface RunSurroundingsState {
  /**
   * Whether the live sessions have been read once, which is when a session not seen before is new
   * to the run and no longer one that was already live when the recording began.
   */
  readonly hasReadSessions: boolean;
  /**
   * The last event written for each thing compared, keyed by its kind and its number or name.
   */
  readonly seen: ReadonlyMap<string, string>;
  /**
   * The time the recording began, as epoch milliseconds.
   */
  readonly since: number;
}

interface ChangeCandidate {
  readonly at: string;
  readonly body: RunEventBody;
  /**
   * Whether the thing was already settled when it was first read, so its first state is kept for
   * comparison and written as no event.
   */
  readonly isSettled?: boolean;
  readonly key: string;
}

const IssueStates = { CLOSED: 'closed', OPEN: 'open' } as const satisfies Record<
  RunGitHubSnapshot['issues'][number]['state'],
  'closed' | 'open'
>;

const ChecksStates: Readonly<Partial<Record<string, PullRequestChecksState>>> = {
  ERROR: PullRequestChecksState.Failing,
  EXPECTED: PullRequestChecksState.Pending,
  FAILURE: PullRequestChecksState.Failing,
  PENDING: PullRequestChecksState.Pending,
  SUCCESS: PullRequestChecksState.Passing,
};

const RecordedCheckStates: Readonly<Partial<Record<PullRequestChecksState, RecordedCheckState>>> = {
  [PullRequestChecksState.Failing]: RecordedCheckState.Failed,
  [PullRequestChecksState.Passing]: RecordedCheckState.Passed,
  [PullRequestChecksState.Pending]: RecordedCheckState.Started,
};

const ReviewStates: Readonly<Partial<Record<string, PullRequestReviewState>>> = {
  APPROVED: PullRequestReviewState.Approved,
  CHANGES_REQUESTED: PullRequestReviewState.ChangesRequested,
};

const Conflicting = 'CONFLICTING';
const Open = 'OPEN';
const Merged = 'MERGED';

/**
 * Follows what surrounds a run's agents (the status board, the coordination ledgers, the live
 * sessions and GitHub) and derives an event for each thing that changed since it was last read.
 */
export class RunSurroundings {
  readonly #state: RunSurroundingsState;

  private constructor(state: RunSurroundingsState) {
    this.#state = state;
  }

  private static pullRequestStateOf(
    node: PullRequestNode,
    { pullRequests, viewer }: RunGitHubSnapshot,
  ): PullRequestStateBody {
    const author = node.author?.login ?? '';
    return {
      author,
      base: node.baseRefName,
      behindBase: null,
      checks: ChecksStates[node.checks ?? ''] ?? PullRequestChecksState.None,
      children: pullRequests
        .filter(other => other.state === Open)
        .filter(other => other.baseRefName === node.headRefName)
        .map(other => other.number),
      conflict: node.mergeable === Conflicting ? node.baseRefName : '',
      head: node.headRefName,
      isDraft: node.isDraft,
      isOwn: author === viewer,
      issue: node.closingIssuesReferences.nodes.at(0)?.number ?? null,
      kind: RunEventKind.PullRequestState,
      leftOpen: false,
      merged: node.state === Merged,
      pullRequest: node.number,
      review:
        ReviewStates[node.reviewDecision ?? ''] ??
        (node.reviews.totalCount > 0
          ? PullRequestReviewState.Commented
          : PullRequestReviewState.None),
      title: node.title,
      unresolvedThreads: node.reviewThreads.nodes.filter(thread => !thread.isResolved).length,
    };
  }

  private changed(
    source: RunEventSource,
    candidates: readonly ChangeCandidate[],
  ): RunStep<RunSurroundings> {
    const seen = new Map(this.#state.seen);
    const events: DerivedRunEvent[] = [];
    for (const { at, body, isSettled, key } of candidates) {
      const text = JSON.stringify(body);
      const earlier = seen.get(key);
      if (earlier !== text) {
        seen.set(key, text);
        if (earlier !== undefined || isSettled !== true) {
          events.push({ at, body, source });
        }
      }
    }
    return { events, next: new RunSurroundings({ ...this.#state, seen }) };
  }

  private isWithin(at: string): boolean {
    return Date.parse(at) >= this.#state.since;
  }

  /**
   * Constructs the surroundings of a run nothing has been read for yet.
   *
   * What predates the recording is written as no event until it changes: a board entry or a ledger
   * event older than it, an issue or a pull request already closed when first read, and a session
   * already live at the first read.
   */
  public static starting(since: DateTime<true>): RunSurroundings {
    return new RunSurroundings({
      hasReadSessions: false,
      seen: new Map(),
      since: since.toMillis(),
    });
  }

  /**
   * Derives a stage event for each pull request whose entry on the status board changed, leaving
   * out an entry kept under an issue's number, which no pull request has yet.
   */
  public seeingBoard(entries: readonly PullRequestStatusEntry[]): RunStep<RunSurroundings> {
    return this.changed(
      RunEventSource.Board,
      entries
        .filter(entry => entry.issue !== entry.number && this.isWithin(entry.lastEvent.at))
        .map(entry => {
          const steps: readonly string[] = PullRequestOperationSteps[entry.operation];
          const index = steps.indexOf(entry.step);
          return {
            at: entry.lastEvent.at,
            body: {
              actor: 'agent',
              kind: RunEventKind.PullRequestStage,
              operation: OperationRunStages[entry.operation],
              progress: steps.length > 1 ? Math.max(0, index) / (steps.length - 1) : 1,
              pullRequest: entry.number,
              queuePosition: entry.queuePosition,
              status: index === steps.length - 1 ? RunStageStatus.Done : RunStageStatus.Active,
              step: entry.step,
              text: entry.lastEvent.text,
              writer: entry.writer,
            },
            key: `stage:${String(entry.number)}`,
          };
        }),
    );
  }

  /**
   * Derives a state event for each pull request and each issue that changed on GitHub, and a check
   * event for each pull request whose CI started, passed or failed.
   */
  public seeingGitHub(snapshot: RunGitHubSnapshot, at: string): RunStep<RunSurroundings> {
    const closers = new Map<number, number>();
    for (const pullRequest of snapshot.pullRequests) {
      for (const { number } of pullRequest.closingIssuesReferences.nodes) {
        closers.set(number, pullRequest.number);
      }
    }
    const open = new Set(
      snapshot.pullRequests.filter(node => node.state === Open).map(node => node.number),
    );
    const states = snapshot.pullRequests.map(node =>
      RunSurroundings.pullRequestStateOf(node, snapshot),
    );
    return this.changed(RunEventSource.GitHub, [
      ...snapshot.issues.map(issue => ({
        at,
        body: {
          author: issue.author?.login ?? '',
          issue: issue.number,
          kind: RunEventKind.IssueState,
          labels: issue.labels.nodes.map(label => label.name),
          pullRequest: closers.get(issue.number) ?? null,
          state: IssueStates[issue.state],
          title: issue.title,
        },
        isSettled: issue.state !== Open,
        key: `issue:${String(issue.number)}`,
      })),
      ...states.map((body, index) => ({
        at,
        body,
        isSettled: snapshot.pullRequests[index]?.state !== Open,
        key: `pull-request:${String(body.pullRequest)}`,
      })),
      ...states.flatMap(({ checks, pullRequest }) => {
        const state = RecordedCheckStates[checks];
        return state === undefined
          ? []
          : [
              {
                at,
                body: {
                  agentId: null,
                  check: RunCheckName.Ci,
                  kind: RunEventKind.CheckRun,
                  pullRequest,
                  state,
                },
                isSettled: !open.has(pullRequest),
                key: `ci:${String(pullRequest)}`,
              },
            ];
      }),
    ]);
  }

  /**
   * Derives a ledger event for each coordination event of a branch not seen before.
   */
  public seeingLedger(
    branch: string,
    events: readonly BranchCoordinationEvent[],
  ): RunStep<RunSurroundings> {
    return this.changed(
      RunEventSource.Ledger,
      events
        .map(({ at, kind, sessionId, ...detail }, index) => ({
          at,
          body: {
            branch,
            detail,
            event: kind,
            kind: RunEventKind.Ledger,
            session: sessionId,
          } as const,
          key: `ledger:${branch}:${String(index)}`,
        }))
        .filter(({ at }) => this.isWithin(at)),
    );
  }

  /**
   * Derives a state event for each live session whose state changed.
   */
  public seeingSessions(sessions: readonly LiveSession[], at: string): RunStep<RunSurroundings> {
    const { events, next } = this.changed(
      RunEventSource.Sessions,
      sessions.flatMap(({ name, sessionId, state }) =>
        state === undefined
          ? []
          : [
              {
                at,
                body: { kind: RunEventKind.SessionState, name, session: sessionId, state },
                isSettled: !this.#state.hasReadSessions,
                key: `session:${sessionId}`,
              },
            ],
      ),
    );
    return { events, next: new RunSurroundings({ ...next.#state, hasReadSessions: true }) };
  }
}
