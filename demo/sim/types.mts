import type { NodeState, SimEvent } from './events.mts';

export type DeveloperId = string;

export type Option =
  | 'addressFeedback'
  | 'fixCi'
  | 'mergeWhenReady'
  | 'refuteFindings'
  | 'selfReview';

/**
 * Defines how an agent goes about an issue: plan it and ask first, open a draft, or stack each
 * pull request on the one before it.
 */
/**
 * Defines the ways of working on an issue. A plan is put to its developer in the conversation, or
 * on a draft pull request that holds nothing else yet.
 */
export type WorkOption = 'draft' | 'planFirst' | 'planOnPr' | 'stack';

export type StandingOrder =
  | 'addressFeedback'
  | 'fixCi'
  | 'keepRebased'
  | 'mergeWhenReady'
  | 'selfReview';

export const Options: readonly Option[] = [
  'selfReview',
  'addressFeedback',
  'fixCi',
  'mergeWhenReady',
  'refuteFindings',
];

export const StandingOrders: readonly StandingOrder[] = [
  'fixCi',
  'addressFeedback',
  'keepRebased',
  'selfReview',
  'mergeWhenReady',
];

export type Action =
  | { count: number; developer: DeveloperId; do: 'workBacklog' }
  | {
      developer: DeveloperId;
      do: 'addressFeedback' | 'fixCi' | 'markReady' | 'merge' | 'rebase';
      pr: number;
    }
  | { developer: DeveloperId; do: 'restack' }
  | { developer: DeveloperId; do: 'reviewPrs'; options: Option[]; prs: number[] }
  | { developer: DeveloperId; do: 'standingOrder'; on: boolean; order: StandingOrder }
  | {
      developer: DeveloperId;
      do: 'workOnIssues';
      issues: number[];
      /**
       * The open pull request the first one is stacked on, where it is not based on `main`.
       */
      on?: number;
      options: (Option | WorkOption)[];
    };

/**
 * Defines the kinds of action the ACTION panel offers; marking a draft ready is only asked about.
 */
export type ActionKind = Exclude<Action['do'], 'markReady'>;

/**
 * Describes one thing a developer's prompt asks for, as a preset file holds it.
 */
export type SayAction =
  | {
      /**
       * The name of a developer, who may not have joined yet.
       */
      author: string;
      /**
       * The issues whose pull requests are meant, where the prompt says what they work on.
       */
      issues?: number[];
      kind: 'review-when-opened';
    }
  | {
      issues: number[];
      kind: 'work-on-issues';
      /**
       * The open pull request to stack the first one on.
       */
      on?: number;
      options?: Partial<Record<Exclude<Option, 'refuteFindings'> | WorkOption, boolean>>;
    }
  | {
      kind: 'address-feedback' | 'fix-ci' | 'mark-ready' | 'rebase' | 'review-pr';
      pr: number;
    }
  | {
      kind: 'merge';
      pr: number;
      /**
       * True where the merge waits until the pull request is approved and its checks pass.
       */
      whenReady?: true;
    };

/**
 * Describes one ⏸ item of the queue: something an unchecked option would have handled,
 * waiting on an answer.
 */
export interface Prompt {
  developer: DeveloperId;
  id: string;
  text: string;
  would: Action;
}

export interface QueueItem {
  at: number;
  by: 'autopilot' | 'presenter';
  developer: DeveloperId;
  id: string;
  state: NodeState;
  text: string;
}

export interface Developer {
  id: DeveloperId;
  name: string;
  /**
   * `agents` works through an orchestrator session and its fleet; `hand` works by hand.
   */
  works: 'agents' | 'hand';
}

export interface Issue {
  assignee: DeveloperId | null;
  author: DeveloperId;
  /**
   * The stable name a preset calls it by, or null where it has none.
   */
  key: null | string;
  labels: string[];
  number: number;
  /**
   * The developer working on it, or null where nobody has picked it up.
   */
  owner: DeveloperId | null;
  pr: null | number;
  /**
   * True where it is labelled `ready`: specified well enough to pick up.
   */
  ready: boolean;
  state: 'closed' | 'open';
  title: string;
}

export interface Pr {
  author: DeveloperId;
  /**
   * The branch it is based on: `main`, or the branch of the pull request it is stacked on.
   */
  base: string;
  branch: string;
  checks: 'failing' | 'none' | 'passing' | 'pending';
  /**
   * True where it conflicts with its base or has fallen behind it.
   */
  conflict: boolean;
  head: string;
  issue: null | number;
  number: number;
  review: 'approved' | 'changes-requested' | 'commented' | 'none';
  stackedOn: null | number;
  state: 'closed' | 'merged' | 'open';
  title: string;
  unresolvedThreads: number;
}

/**
 * Defines the seconds of run time each kind of work takes. Writing code is fast, reviews are
 * slow enough to watch the fan-out, and a posted review holds the screen for a few seconds.
 */
export interface Pace {
  /**
   * One local check (Prettier, ESLint, CSpell, TypeScript, tests).
   */
  check: number;
  /**
   * One CI step.
   */
  ciStep: number;
  /**
   * Writing one file.
   */
  codeWrite: number;
  /**
   * An agent fixing one problem a check found.
   */
  fix: number;
  /**
   * A push, a commit, a merge or a rebase.
   */
  gitOp: number;
  /**
   * One step a developer working by hand takes.
   */
  handStep: number;
  /**
   * How long a pull request ready for another developer's review waits before they start it.
   */
  pickup: number;
  /**
   * The pause after a review posts, before anything else on that pull request moves.
   */
  postHold: number;
  /**
   * Reading the issue or the diff before work starts.
   */
  read: number;
  /**
   * One review stage (prepare, merge, compose, post).
   */
  reviewStage: number;
  /**
   * One review worker (a lens, a rule slice, the test reviewer, a refuter).
   */
  reviewWorker: number;
  /**
   * Reading one rule.
   */
  ruleRead: number;
}

/**
 * Defines the moments a run can pause on, so the video cuts to GitHub: the first self-review
 * posted, the planted CI failure, and the first merge that waits for the presenter once they have
 * answered a failed CI run.
 */
export type PauseTrigger = 'mergePrompt' | 'plantedCiFailure' | 'selfReviewPosted';

export interface WorldOptions {
  /**
   * Whether every change the run makes to GitHub is also made on the repository the profile
   * names, with the world waiting on each write.
   */
  mirror?: boolean;
  mode: 'autonomous' | 'manual';
  pace?: Partial<Pace>;
  /**
   * The pause points, in the order they fire. A named profile's own list takes their place.
   */
  pausePoints?: readonly PauseTrigger[];
  /**
   * The run profile in demo/profiles the world takes its pause points and GitHub target from.
   */
  profile?: string;
  /**
   * `conversation` starts with Larder's board and its two developers, and nothing runs until one
   * of them says something.
   */
  scenario: 'conversation' | 'single' | 'team';
  seed: number;
}

export interface Available {
  actions: ActionKind[];
  issues: Issue[];
  prs: Pr[];
}

export type SubmitResult = { id: string; ok: true } | { ok: false; reason: string };

export type LeaveResult = { ok: false; reason: string } | { ok: true };

export interface World {
  /**
   * Adds a developer to a conversation, or brings back one who left. Throws where one of that name
   * is already there.
   */
  addDeveloper(name: string): Developer;
  /**
   * Answers a question. `no` with `text` is a typed reply, read as a yes, a no or a request.
   */
  answer(promptId: string, choice: 'always' | 'no' | 'once', text?: string): void;
  available(developer: DeveloperId): Available;
  readonly developers: readonly Developer[];
  /**
   * True once the autopilot has nothing left to do and every node has ended.
   */
  readonly finished: boolean;
  prompts(): Prompt[];
  queue(): QueueItem[];
  /**
   * Takes a developer out of a conversation, refused while any work of theirs is under way.
   */
  removeDeveloper(id: DeveloperId): LeaveResult;
  /**
   * The GitHub repository the run's pull requests live on, as owner/name, or null where GitHub is
   * simulated.
   */
  readonly repo: null | string;
  /**
   * Types a prompt into a developer's conversation. With no `actions`, the text is read for the
   * requests the engine can simulate.
   */
  say(developer: DeveloperId, text: string, actions?: readonly SayAction[]): void;
  /**
   * Switches who submits actions: the autopilot (`autonomous`) or the presenter (`manual`).
   */
  setMode(mode: 'autonomous' | 'manual'): void;
  standingOrders(developer: DeveloperId): StandingOrder[];
  submit(action: Action): SubmitResult;
  /**
   * True while a mirrored GitHub write is in flight; the caller holds the clock until it clears.
   */
  readonly syncing: boolean;
  tick(seconds: number): SimEvent[];
  readonly time: number;
}
