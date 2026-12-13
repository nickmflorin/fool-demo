import type { ProfileBadge } from './context.ts';
import type { Rect } from './effects.ts';
import type { Segment } from './grid.ts';
import type { PlanLine } from '../control/contract.ts';
import type { ControlRun, StepRow } from '../control/state.ts';

import { finishedSteps } from '../control/state.ts';
import { plural } from '../words.ts';

import { centered, drawTooSmall, panel, profileSegments, segmentsWidth } from './chrome.ts';
import { MinColumns, MinRows } from './context.ts';
import { fit, Grid, width } from './grid.ts';
import { mix, Palette, SpinnerFrames } from './theme.ts';

export type ControlPhase = 'confirm' | 'done' | 'failed' | 'planning' | 'running';

export interface ControlModel {
  cols: number;
  /**
   * What the screen carries out; `open` puts the board back and opens the live conversations.
   */
  command: 'open' | 'reset' | 'seed';
  control: { name: string; standIn: boolean };
  /**
   * The second the command ended, for the end card's entrance.
   */
  endedAt: null | number;
  /**
   * The key just pressed that does nothing here, named beside the keys that do.
   */
  idleKey?: null | string;
  phase: ControlPhase;
  /**
   * The active run profile; a real one makes Seed ask first and Reset say what it closes on
   * github.com.
   */
  profile?: ProfileBadge;
  rows: number;
  run: ControlRun;
  /**
   * Set while the presenter is asked whether to stop the command partway.
   */
  stopping?: boolean;
  /**
   * Seconds since the screen opened.
   */
  time: number;
}

const standInBadge = (control: { name: string; standIn: boolean }): Segment[] =>
  control.standIn
    ? [
        {
          bg: Palette.amber,
          bold: true,
          fg: Palette.ink,
          text: ' STAND-IN · no repository is touched ',
        },
      ]
    : [{ bg: Palette.green, bold: true, fg: Palette.ink, text: ` LIVE · ${control.name} ` }];

const Titles = {
  open: {
    blurb: 'A conversation opens for each developer when every step is done',
    title: 'OPENING LIVE',
  },
  reset: { blurb: 'Taking away everything the demo made', title: 'RESET THE DEMO' },
  seed: {
    blurb: 'Putting the board in its starting state, one step at a time',
    title: 'SEED THE DEMO',
  },
};

/**
 * Defines what stopping a command partway leaves behind.
 */
const StopWarnings = {
  open: 'Stop now? The board may be left partly reset; opening again finishes it.',
  reset: 'Stop now? The reset is left unfinished; run Reset again to finish it.',
  seed: 'Stop now? The repository is left half-seeded, and Seed refuses until you Reset it.',
} as const satisfies Record<ControlModel['command'], string>;

/**
 * Returns the keys under a command that has ended.
 */
const endKeys = (command: ControlModel['command']): Segment[] => {
  switch (command) {
    case 'open':
      return [
        { bold: true, fg: Palette.title, text: ' ⏎' },
        { fg: Palette.muted, text: ' try again  ' },
        { bold: true, fg: Palette.title, text: 'm' },
        { fg: Palette.muted, text: ' menu  ' },
        { bold: true, fg: Palette.title, text: 'q' },
        { fg: Palette.muted, text: ' quit' },
      ];
    case 'reset':
    case 'seed':
      return [
        { bold: true, fg: Palette.title, text: ' ⏎ ← or esc' },
        { fg: Palette.muted, text: ' back' },
      ];
  }
};

const stepIcon = (step: StepRow, time: number): Segment => {
  switch (step.state) {
    case 'done':
      return { bold: true, fg: Palette.green, text: '✓' };
    case 'failed':
      return { bold: true, fg: Palette.fail, text: '✗' };
    case 'skipped':
      return { bold: true, fg: Palette.muted, text: '–' };
    case 'started':
      return {
        bold: true,
        fg: Palette.accent,
        text: SpinnerFrames[Math.floor(time * 12) % SpinnerFrames.length],
      };
    case 'waiting':
      return { fg: Palette.faint, text: '·' };
  }
};

const drawChecklist = (grid: Grid, model: ControlModel, rect: Rect): void => {
  const { run, time } = model;
  const finished = finishedSteps(run);
  const ended = run.done !== null || run.failed !== null;
  // A command that has not said how many steps it takes has an honest total only once it ends.
  const total = run.total ?? (ended ? run.steps.length : null);
  panel(grid, rect, [
    { bold: true, fg: Palette.title, text: 'STEPS' },
    {
      fg: Palette.muted,
      text: total === null ? `  ${finished} finished so far` : `  ${finished} of ${total} finished`,
    },
  ]);
  const x = rect.x + 3;
  const w = rect.w - 6;
  run.steps.forEach((step, index) => {
    const y = rect.y + 2 + index;
    if (y >= rect.y + rect.h - 4) {
      return;
    }
    const fresh = step.state === 'done' ? Math.max(0, 1 - (time - step.changedAt) / 0.6) : 0;
    if (step.state === 'started') {
      grid.paint(rect.x + 1, y, rect.w - 2, { bg: Palette.panel });
    }
    if (fresh > 0) {
      grid.paint(rect.x + 1, y, rect.w - 2, {
        bg: mix(Palette.background, Palette.green, fresh * 0.25),
      });
    }
    const labelColor =
      step.state === 'started'
        ? Palette.white
        : step.state === 'done'
          ? Palette.text
          : step.state === 'failed'
            ? Palette.fail
            : Palette.faint;
    const detail = step.state === 'started' ? 'working' : step.detail;
    const detailW = Math.min(width(detail), Math.max(0, w - 54));
    grid.segments(
      x,
      y,
      [
        stepIcon(step, time),
        { bold: step.state === 'started', fg: labelColor, text: `  ${step.label}` },
      ],
      w - detailW - 2,
    );
    grid.put(x + w - detailW, y, fit(detail, detailW), {
      fg:
        step.state === 'started'
          ? Palette.accent
          : step.state === 'done'
            ? Palette.green
            : Palette.muted,
    });
  });

  const barY = rect.y + rect.h - 3;
  const barW = w - 22;
  const active = run.steps.find(step => step.state === 'started');
  const partial = active === undefined ? 0 : Math.min(0.9, (time - active.changedAt) / 1.2);
  /* With no steps there is nothing to fill, so the bar stays empty rather than claiming everything
     done. */
  if (total === null) {
    /* No total to measure against: a block sweeps the rail instead of a fill that would claim a
       share. */
    const block = Math.max(4, Math.floor(barW / 6));
    const at = Math.floor(time * 20) % Math.max(1, barW - block + 1);
    grid.segments(
      x,
      barY,
      [
        { fg: Palette.rail, text: '░'.repeat(at) },
        { fg: Palette.accent, text: '█'.repeat(block) },
        { fg: Palette.rail, text: '░'.repeat(Math.max(0, barW - at - block)) },
        { bold: true, fg: Palette.text, text: `  ${plural(finished, 'step')} done` },
      ],
      w,
    );
    return;
  }
  const fraction = total === 0 ? 0 : Math.min(1, (finished + partial) / total);
  const filled = Math.round(fraction * barW);
  const color =
    run.failed === null ? (finished === total ? Palette.green : Palette.accent) : Palette.fail;
  grid.segments(
    x,
    barY,
    [
      { fg: color, text: '█'.repeat(filled) },
      { fg: Palette.rail, text: '░'.repeat(Math.max(0, barW - filled)) },
      {
        bold: true,
        fg: Palette.text,
        text:
          `  ${String(Math.round(fraction * 100)).padStart(3)}%  ` +
          `${finished} of ${plural(total, 'step')}`,
      },
    ],
    w,
  );
};

/**
 * Tells whether a reset would find nothing of the demo to remove.
 */
export const planIsEmpty = ({ closes, deletesBranches, discardsCommits }: PlanLine): boolean =>
  closes.issues.length +
    closes.pullRequests.length +
    deletesBranches.length +
    discardsCommits.length ===
  0;

/**
 * Returns what opening LIVE says an earlier run left on the board, or nothing where no pull request
 * of one is open.
 */
export const earlierRunWords = (plan: null | PlanLine, w: number): Segment[] => {
  const numbers = plan?.closes.pullRequests ?? [];
  return numbers.length === 0
    ? []
    : [
        {
          bold: true,
          fg: Palette.amber,
          text: `An earlier run left ${plural(numbers.length, 'pull request')} open. `,
        },
        {
          fg: Palette.text,
          text: numbers.length === 1 ? 'It is closed first: ' : 'They are closed first: ',
        },
        { fg: Palette.muted, text: fit(numbers.map(number => `#${number}`).join(' '), w - 70) },
      ];
};

const drawPlan = (grid: Grid, model: ControlModel, rect: Rect): void => {
  const plan = model.run.plan;
  panel(grid, rect, [{ bold: true, fg: Palette.amber, text: 'THIS WILL REMOVE' }], {
    fg: Palette.amber,
  });
  const x = rect.x + 3;
  const w = rect.w - 6;
  if (plan === null) {
    grid.segments(
      x,
      rect.y + 2,
      [
        {
          bold: true,
          fg: Palette.accent,
          text: `${SpinnerFrames[Math.floor(model.time * 12) % SpinnerFrames.length]} `,
        },
        { fg: Palette.text, text: 'Working out what a reset would remove' },
      ],
      w,
    );
    return;
  }

  const numbers = (list: readonly number[]): string =>
    list.length === 0 ? 'none' : list.map(n => `#${n}`).join(' ');
  let y = rect.y + 2;
  const line = (count: number, what: string, detail: string): void => {
    grid.segments(
      x,
      y,
      [
        {
          bold: true,
          fg: count === 0 ? Palette.faint : Palette.white,
          text: String(count).padStart(3),
        },
        { bold: true, fg: count === 0 ? Palette.faint : Palette.text, text: `  ${fit(what, 30)}` },
        { fg: Palette.muted, text: detail },
      ],
      w,
    );
    y += 1;
  };
  line(plan.closes.pullRequests.length, 'pull requests closed', numbers(plan.closes.pullRequests));
  line(plan.closes.issues.length, 'issues closed', numbers(plan.closes.issues));
  line(plan.deletesBranches.length, 'branches deleted', '');
  for (const branch of plan.deletesBranches.slice(0, 6)) {
    grid.put(x + 7, y, fit(branch, w - 7), { fg: Palette.muted });
    y += 1;
  }
  line(plan.discardsCommits.length, 'commits discarded from main', '');
  for (const commit of plan.discardsCommits.slice(0, 5)) {
    grid.segments(
      x + 7,
      y,
      [
        { fg: Palette.accent, text: `${commit.sha}  ` },
        { fg: Palette.muted, text: commit.subject },
      ],
      w - 7,
    );
    y += 1;
  }
  const empty = planIsEmpty(plan);
  const askY = rect.y + rect.h - 4;
  if (model.phase !== 'confirm') {
    return;
  }
  for (let row = askY; row < askY + 3; row += 1) {
    grid.paint(rect.x + 1, row, rect.w - 2, { bg: mix(Palette.background, Palette.amber, 0.16) });
  }
  if (model.profile?.github === 'real' && !empty) {
    centered(
      grid,
      askY - 1,
      [
        { bg: Palette.fail, bold: true, fg: Palette.white, text: ' REAL GITHUB ' },
        {
          bold: true,
          fg: Palette.white,
          text:
            '  This closes real issues and pull requests on github.com, ' +
            'and deletes real branches.',
        },
      ],
      rect.x,
      rect.w,
    );
  }
  const ask: Segment[] = empty
    ? [
        { fg: Palette.text, text: 'Nothing of the demo is there to remove.  ' },
        { fg: Palette.muted, text: 'Any key goes back' },
      ]
    : [
        { fg: Palette.text, text: 'Press ' },
        {
          bg: Palette.amber,
          bold: true,
          fg: Palette.ink,
          text: ' Y ',
        },
        { bold: true, fg: Palette.white, text: ' to reset the demo' },
        { fg: Palette.muted, text: '   ·   any other key goes back, and nothing changes' },
      ];
  centered(grid, askY + 1, ask, rect.x, rect.w);
};

/**
 * Seed's question before it creates anything on github.com, asked only under a real-GitHub profile.
 */
const drawSeedConfirm = (grid: Grid, model: ControlModel, rect: Rect): void => {
  panel(grid, rect, [{ bold: true, fg: Palette.fail, text: 'SEED ON REAL GITHUB?' }], {
    fg: Palette.fail,
  });
  for (let row = rect.y + 1; row < rect.y + rect.h - 1; row += 1) {
    grid.paint(rect.x + 1, row, rect.w - 2, { bg: mix(Palette.background, Palette.fail, 0.1) });
  }
  centered(
    grid,
    rect.y + 2,
    [
      { bg: Palette.fail, bold: true, fg: Palette.white, text: ' REAL GITHUB ' },
      {
        bold: true,
        fg: Palette.white,
        text: `  The ${model.profile?.name ?? ''} profile seeds the real repository on github.com.`,
      },
    ],
    rect.x,
    rect.w,
  );
  centered(
    grid,
    rect.y + 3,
    [
      {
        fg: Palette.text,
        text: 'It opens real issues, as the presenter and the teammate.',
      },
    ],
    rect.x,
    rect.w,
  );
  centered(
    grid,
    rect.y + 5,
    [
      { fg: Palette.text, text: 'Press ' },
      {
        bg: Palette.amber,
        bold: true,
        fg: Palette.ink,
        text: ' Y ',
      },
      { bold: true, fg: Palette.white, text: ' to seed it' },
      { fg: Palette.muted, text: '   ·   any other key goes back, and nothing changes' },
    ],
    rect.x,
    rect.w,
  );
};

/**
 * Words wrapped into lines no wider than `room`, a word longer than that cut to fit.
 */
const wrapWords = (text: string, room: number): string[] =>
  text
    .split(/\s+/)
    .filter(word => word !== '')
    .reduce<string[]>((lines, word) => {
      const last = lines.at(-1);
      return last !== undefined && last.length + 1 + word.length <= room
        ? [...lines.slice(0, -1), `${last} ${word}`]
        : [...lines, word.slice(0, room)];
    }, []);

/**
 * The end card's message, wrapped inside the card, at most four lines.
 */
const endLines = (model: ControlModel, cardW: number): string[] => {
  const text = model.run.failed ?? model.run.done ?? '';
  const lines = wrapWords(text, Math.max(10, cardW - 10));
  return lines.length <= 4
    ? lines.length === 0
      ? ['']
      : lines
    : [...lines.slice(0, 3), `${lines[3]}…`];
};

const drawEnd = (grid: Grid, model: ControlModel, rect: Rect): void => {
  const { run } = model;
  const failed = run.failed !== null;
  const color = failed ? Palette.fail : Palette.green;
  // The result is lines under the checklist, in its color, never a window of its own.
  const message = endLines(model, rect.w);
  message.forEach((text, index) =>
    centered(
      grid,
      rect.y + 1 + index,
      [
        { bold: true, fg: color, text: index === 0 ? (failed ? '✗  ' : '✓  ') : '   ' },
        { bold: true, fg: Palette.white, text },
      ],
      rect.x,
      rect.w,
    ),
  );
  const below = rect.y + message.length;
  const status = run.status;
  const detail: Segment[] =
    status === null
      ? []
      : [
          { fg: Palette.text, text: `${plural(status.issues.open, 'issue')} open` },
          { fg: Palette.faint, text: '   ·   ' },
          { fg: Palette.text, text: `${status.pullRequests.open} pull requests open` },
          { fg: Palette.faint, text: '   ·   ' },
          { fg: Palette.text, text: plural(status.branches, 'branch', 'branches') },
          { fg: Palette.faint, text: '   ·   ' },
          {
            bold: true,
            fg: status.seeded ? Palette.green : Palette.muted,
            text: status.seeded ? 'seeded' : 'not seeded',
          },
        ];
  centered(grid, below + 1, detail, rect.x, rect.w);
  centered(grid, below + 2, endKeys(model.command), rect.x, rect.w);
  switch (model.command) {
    case 'open':
      // There is no screen behind the one LIVE opens on.
      return;
    case 'reset':
    case 'seed':
      grid.hit(rect.x + 1, below + 2, rect.w - 2, 1, { kind: 'back' }, 'back');
  }
};

/**
 * Seed and Reset: a checklist that fills in, a progress bar, the reset's plan and its confirmation,
 * and a clear end.
 */
export const renderControl = (model: ControlModel): Grid => {
  const { cols, rows } = model;
  if (cols < MinColumns || rows < MinRows) {
    return drawTooSmall(cols, rows, MinColumns, MinRows);
  }
  const grid = new Grid(cols, rows);
  const { blurb, title } = Titles[model.command];
  const badge = [...profileSegments(model.profile), ...standInBadge(model.control)];
  const head: Segment[] = [
    { bold: true, text: ' MOTLEY FOOL DEMO ' },
    { bg: Palette.accent, bold: true, fg: Palette.ink, text: ` ${title} ` },
  ];
  // The blurb shows only where it fits whole beside the badges.
  const words = `   ${blurb}`;
  grid.segments(0, 0, [
    ...head,
    ...(segmentsWidth(head) + width(words) + segmentsWidth(badge) + 2 <= cols
      ? [{ fg: Palette.muted, text: words }]
      : []),
  ]);
  grid.segments(cols - segmentsWidth(badge) - 1, 0, badge, segmentsWidth(badge));

  const w = Math.min(112, cols - 8);
  const x = Math.floor((cols - w) / 2);
  const planning = model.phase === 'planning' || model.phase === 'confirm';
  const stepsH = model.run.steps.length + 6;
  const planH = model.command === 'reset' ? (planning ? Math.min(22, rows - 6) : 0) : 0;
  const endH =
    model.phase === 'done' || model.phase === 'failed' ? 4 + endLines(model, w).length : 0;
  const total = (planning ? planH : stepsH) + (endH > 0 ? endH + 1 : 0);
  const top = Math.max(4, Math.floor((rows - 1 - total) / 2));
  if (model.command === 'seed' && model.phase === 'confirm') {
    drawSeedConfirm(grid, model, { h: 8, w, x, y: top });
  } else if (planning) {
    drawPlan(grid, model, { h: planH, w, x, y: top });
  } else {
    drawChecklist(grid, model, { h: stepsH, w, x, y: top });
    switch (model.command) {
      case 'open':
        centered(grid, top - 2, earlierRunWords(model.run.plan, w), x, w);
        break;
      case 'reset':
      case 'seed':
    }
    if (endH > 0) {
      drawEnd(grid, model, { h: endH, w, x, y: top + stepsH + 1 });
    }
  }

  const isNothingThere = model.run.plan !== null && planIsEmpty(model.run.plan);
  const keys: Segment[] =
    model.phase === 'confirm'
      ? [
          ...(isNothingThere
            ? []
            : [
                { bold: true, fg: Palette.title, text: ' y' },
                { fg: Palette.muted, text: ` ${model.command}  ` },
              ]),
          { bold: true, fg: Palette.title, text: isNothingThere ? ' any key' : 'any other key' },
          { fg: Palette.muted, text: ' back' },
        ]
      : model.stopping === true
        ? [
            { bold: true, fg: Palette.title, text: ' y' },
            { fg: Palette.muted, text: ' stop it now  ' },
            { bold: true, fg: Palette.title, text: 'any other key' },
            { fg: Palette.muted, text: ' keep going' },
          ]
        : model.phase === 'running' || model.phase === 'planning'
          ? [
              { bold: true, fg: Palette.title, text: ' ← esc or q' },
              { fg: Palette.muted, text: model.phase === 'planning' ? ' back' : ' stop partway' },
            ]
          : endKeys(model.command);
  const said = grid.segments(0, rows - 1, keys, cols);
  if (model.idleKey !== undefined && model.idleKey !== null) {
    grid.segments(
      said + 2,
      rows - 1,
      [{ fg: Palette.amber, text: `${model.idleKey} does nothing here` }],
      cols - said - 2,
    );
  }
  // A click on the footer's back key does what the key does.
  grid.hit(0, rows - 1, segmentsWidth(keys), 1, { kind: 'back' }, 'back');
  if (model.stopping === true) {
    grid.paint(0, rows - 3, cols, { bg: mix(Palette.background, Palette.amber, 0.3) });
    centered(grid, rows - 3, [
      { bold: true, fg: Palette.amber, text: '⚠  ' },
      { bold: true, fg: Palette.white, text: StopWarnings[model.command] },
      { fg: Palette.muted, text: '   y stops it · any other key keeps going' },
    ]);
  }
  return grid;
};
