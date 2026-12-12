/**
 * Describes how far a step is in the lines a control command prints under `--json`, one object per
 * line, as control-contract.md types them.
 */
export type StepState = 'done' | 'failed' | 'skipped' | 'started';

export interface StatusLine {
  base: string;
  branches: number;
  ci: { lastConclusion: null | string; workflowRegistered: boolean };
  issues: { closed: number; open: number };
  kind: 'status';
  mainAheadOfBase: number;
  peer: { collaborator: boolean; login: string; tokenPresent: boolean };
  pullRequests: { closed: number; merged: number; open: number };
  seeded: boolean;
}

export interface PlanLine {
  closes: { issues: readonly number[]; pullRequests: readonly number[] };
  deletesBranches: readonly string[];
  discardsCommits: readonly { sha: string; subject: string }[];
  kind: 'plan';
  /**
   * What the command found beside the demo's own content and does not touch.
   */
  leavesAlone?: { branches: readonly string[]; pullRequests: readonly number[] };
  /**
   * Where main goes back to, or null where it stays.
   */
  movesMain?: null | { from: string; to: string };
}

export type Line =
  | PlanLine
  | StatusLine
  | { detail?: string; id: string; kind: 'step'; label: string; state: StepState }
  | { error: string; fix?: string; kind: 'failed' }
  | { kind: 'done'; summary: string }
  | { kind: 'steps'; total: number };

export type Command = 'reset' | 'seed' | 'status';

/**
 * Defines everything the menu and the Seed and Reset screens know about the outside world. The
 * built-in stand-in implements it on a timer; a real command or a simulator replaces it here and
 * no screen changes.
 */
export interface ScenarioControl {
  /**
   * The labels a command is expected to step through, in order, so the checklist can draw
   * before the first line.
   */
  expectedSteps: (command: Command) => { id: string; label: string }[];
  /**
   * Shown on the screens, so nobody mistakes a stand-in for the real thing.
   */
  name: string;
  /**
   * Starts the command and hands each line to `onLine` as it arrives. `reset` without
   * `yes` stops after its plan.
   */
  run: (
    command: Command,
    options: { yes: boolean },
    onLine: (line: Line) => void,
  ) => { cancel: () => void };
  standIn: boolean;
}
