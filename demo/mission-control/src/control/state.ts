import type { Line, PlanLine, StatusLine, StepState } from './contract.ts';

export interface StepRow {
  /**
   * Seconds on the screen's own clock when the step last changed.
   */
  changedAt: number;
  detail: string;
  id: string;
  label: string;
  state: 'waiting' | StepState;
}

/**
 * A control command as the screen draws it: the checklist, the plan, the status and the way it ended.
 */
export interface ControlRun {
  done: null | string;
  failed: null | string;
  lines: number;
  plan: null | PlanLine;
  status: null | StatusLine;
  steps: StepRow[];
  /**
   * How many steps the command will take; null until it says, when only the steps seen so far are known.
   */
  total: null | number;
}

export const startRun = (expected: { id: string; label: string }[]): ControlRun => ({
  done: null,
  failed: null,
  lines: 0,
  plan: null,
  status: null,
  steps: expected.map(step => ({ ...step, changedAt: 0, detail: '', state: 'waiting' })),
  total: expected.length > 0 ? expected.length : null,
});

export const applyLine = (run: ControlRun, line: Line, at: number): ControlRun => {
  const next = { ...run, lines: run.lines + 1 };
  switch (line.kind) {
    case 'done':
      return { ...next, done: line.summary };
    case 'failed':
      return {
        ...next,
        failed: line.error,
        steps: next.steps.map(step =>
          step.state === 'started' ? { ...step, changedAt: at, state: 'failed' } : step,
        ),
      };
    case 'plan':
      return { ...next, plan: line };
    case 'status':
      return { ...next, status: line };
    case 'steps':
      return { ...next, total: line.total };
    case 'step': {
      const row: StepRow = {
        changedAt: at,
        detail: line.detail ?? '',
        id: line.id,
        label: line.label,
        state: line.state,
      };
      const known = next.steps.some(step => step.id === line.id);
      return {
        ...next,
        steps: known
          ? next.steps.map(step => (step.id === line.id ? row : step))
          : [...next.steps, row],
      };
    }
  }
};

export const finishedSteps = (run: ControlRun): number =>
  run.steps.filter(step => step.state === 'done' || step.state === 'skipped').length;
