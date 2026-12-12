import type { NodeState, SimEvent } from './events.mts';

export type DeveloperId = string;

export type Option =
  | 'addressFeedback'
  | 'fixCi'
  | 'mergeWhenReady'
  | 'refuteFindings'
  | 'selfReview';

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
  | { developer: DeveloperId; do: 'addressFeedback' | 'fixCi' | 'merge' | 'rebase'; pr: number }
  | { developer: DeveloperId; do: 'restack' }
  | { developer: DeveloperId; do: 'reviewPrs'; options: Option[]; prs: number[] }
  | { developer: DeveloperId; do: 'standingOrder'; on: boolean; order: StandingOrder }
  | { developer: DeveloperId; do: 'workOnIssues'; issues: number[]; options: Option[] };

export type ActionKind = Action['do'];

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
  author: DeveloperId;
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
   * A push, a commit, a merge or a rebase.
   */
  gitOp: number;
  /**
   * One step a developer working by hand takes.
   */
  handStep: number;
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

export interface WorldOptions {
  mode: 'autonomous' | 'manual';
  pace?: Partial<Pace>;
  scenario: 'single' | 'team';
  seed: number;
}

export interface Available {
  actions: ActionKind[];
  issues: Issue[];
  prs: Pr[];
}

export type SubmitResult = { id: string; ok: true } | { ok: false; reason: string };

export interface World {
  answer(promptId: string, choice: 'always' | 'no' | 'once'): void;
  available(developer: DeveloperId): Available;
  readonly developers: readonly Developer[];
  /**
   * True once the autopilot has nothing left to do and every node has ended.
   */
  readonly finished: boolean;
  prompts(): Prompt[];
  queue(): QueueItem[];
  /**
   * Switches who submits actions: the autopilot (`autonomous`) or the presenter (`manual`).
   */
  setMode(mode: 'autonomous' | 'manual'): void;
  standingOrders(developer: DeveloperId): StandingOrder[];
  submit(action: Action): SubmitResult;
  tick(seconds: number): SimEvent[];
  readonly time: number;
}
