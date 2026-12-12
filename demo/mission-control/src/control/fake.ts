import type { Command, Line, PlanLine, ScenarioControl, StatusLine } from './contract.ts';

interface Timed {
  /**
   * Seconds after the command starts.
   */
  at: number;
  line: Line;
}

interface StepScript {
  detail: string;
  id: string;
  label: string;
  seconds: number;
}

const SeedSteps: StepScript[] = [
  {
    detail: 'ready · bug · feature · needs-design',
    id: 'labels',
    label: 'Create the labels the board sorts work by',
    seconds: 0.5,
  },
  {
    detail: '10 issues filed',
    id: 'issues',
    label: 'File ten issues, the way a week of work piles up',
    seconds: 0.9,
  },
  {
    detail: '#11 #12 #13',
    id: 'teammate',
    label: 'Open three pull requests as the teammate',
    seconds: 0.9,
  },
  {
    detail: '#14 with #15 on top',
    id: 'stack',
    label: 'Open two pull requests of your own, one stacked on the other',
    seconds: 0.8,
  },
  {
    detail: '1 failing spec, 1 lint error',
    id: 'break',
    label: 'Break the tests on one of them, on purpose',
    seconds: 0.6,
  },
  {
    detail: '3 comments',
    id: 'threads',
    label: 'Leave review comments waiting for an answer',
    seconds: 0.6,
  },
  {
    detail: '4 green, 1 red',
    id: 'ci',
    label: 'Wait for the first test run to report',
    seconds: 1.1,
  },
  {
    detail: 'everything in place',
    id: 'verify',
    label: 'Check the board matches the script',
    seconds: 0.5,
  },
];

const ResetSteps: StepScript[] = [
  {
    detail: '5 closed',
    id: 'close-prs',
    label: 'Close every pull request the demo opened',
    seconds: 0.8,
  },
  {
    detail: '10 closed',
    id: 'close-issues',
    label: 'Close every issue the demo filed',
    seconds: 0.7,
  },
  { detail: '5 deleted', id: 'branches', label: "Delete the demo's branches", seconds: 0.7 },
  {
    detail: '3 commits discarded',
    id: 'main',
    label: 'Put main back to where it was before the demo',
    seconds: 0.8,
  },
  {
    detail: 'clean',
    id: 'verify',
    label: 'Check nothing of the demo is left behind',
    seconds: 0.5,
  },
];

const Peer = { collaborator: true, login: 'nicksfriend-ai', tokenPresent: true };

export const fakeStatus = (seeded: boolean): StatusLine => ({
  base: 'main',
  branches: seeded ? 5 : 0,
  ci: { lastConclusion: seeded ? 'failure' : null, workflowRegistered: true },
  issues: { closed: 0, open: seeded ? 10 : 0 },
  kind: 'status',
  mainAheadOfBase: seeded ? 3 : 0,
  peer: Peer,
  pullRequests: { closed: 0, merged: 0, open: seeded ? 5 : 0 },
  seeded,
});

export const fakePlan = (seeded: boolean): PlanLine => ({
  closes: seeded
    ? { issues: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], pullRequests: [11, 12, 13, 14, 15] }
    : { issues: [], pullRequests: [] },
  deletesBranches: seeded
    ? [
        'nicksfriend-ai/money-minor-units',
        'nicksfriend-ai/expiry-window',
        'nicksfriend-ai/money-formatting-v2',
        'nickmflorin/extract-stock-level',
        'nickmflorin/use-stock-level-api',
      ]
    : [],
  discardsCommits: seeded
    ? [
        { sha: 'e41b7a2', subject: 'seed: reorder quantity helper' },
        { sha: '90c2d1f', subject: 'seed: stock level threshold' },
        { sha: '5fa3c08', subject: 'seed: money formatting' },
      ]
    : [],
  kind: 'plan',
});

const expected: Record<Command, StepScript[]> = { reset: ResetSteps, seed: SeedSteps, status: [] };

/**
 * The lines the stand-in prints for a command, with the second each one arrives. Pure, so a snapshot can replay it.
 */
export const fakeLines = (command: Command, seeded: boolean, yes: boolean): Timed[] => {
  const out: Timed[] = [];
  let at = 0.25;
  if (command === 'status') {
    out.push(
      { at, line: fakeStatus(seeded) },
      { at: at + 0.05, line: { kind: 'done', summary: 'Status read.' } },
    );
    return out;
  }
  if (command === 'reset') {
    out.push({ at, line: fakePlan(seeded) });
    if (!yes) {
      // The real command prints its plan and ends; only `reset --yes` carries it out.
      out.push({
        at: at + 0.05,
        line: { kind: 'done', summary: 'Nothing was changed. Run reset --yes to carry out this plan.' },
      });
      return out;
    }
    at += 0.3;
  }
  const idle = command === 'seed' ? seeded : !seeded;
  for (const step of expected[command]) {
    if (idle) {
      out.push({
        at,
        line: {
          detail: 'nothing to do',
          id: step.id,
          kind: 'step',
          label: step.label,
          state: 'skipped',
        },
      });
      at += 0.12;
      continue;
    }
    out.push({ at, line: { id: step.id, kind: 'step', label: step.label, state: 'started' } });
    at += step.seconds;
    out.push({
      at,
      line: { detail: step.detail, id: step.id, kind: 'step', label: step.label, state: 'done' },
    });
    at += 0.1;
  }
  const after = command === 'seed';
  out.push({ at: at + 0.1, line: fakeStatus(after) });
  out.push({
    at: at + 0.2,
    line: {
      kind: 'done',
      summary: idle
        ? command === 'seed'
          ? 'The demo was already seeded, so nothing changed.'
          : 'There was nothing of the demo to remove.'
        : command === 'seed'
          ? 'The demo is ready: 10 issues and 5 pull requests are waiting.'
          : 'Everything the demo made is gone. The repository is back where it started.',
    },
  });
  return out;
};

export const fakeExpectedSteps = (command: Command): { id: string; label: string }[] =>
  expected[command].map(({ id, label }) => ({ id, label }));

/**
 * The built-in stand-in: it prints the contract's lines on a timer and remembers only whether it has "seeded". It
 * touches no repository, no network and no file.
 */
export const createFakeControl = (initial: { seeded?: boolean } = {}): ScenarioControl => {
  let seeded = initial.seeded ?? false;
  return {
    expectedSteps: fakeExpectedSteps,
    name: 'built-in stand-in',
    run: (command, options, onLine) => {
      const timers = fakeLines(command, seeded, options.yes).map(({ at, line }) =>
        setTimeout(() => {
          if (line.kind === 'done' && command === 'seed') {
            seeded = true;
          }
          if (line.kind === 'done' && command === 'reset') {
            seeded = false;
          }
          onLine(line);
        }, at * 1000),
      );
      return { cancel: () => timers.forEach(timer => clearTimeout(timer)) };
    },
    standIn: true,
  };
};
