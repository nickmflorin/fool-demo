import type {
  Action,
  ActionKind,
  Available,
  Option,
  Prompt,
  QueueItem,
  StandingOrder,
  SubmitResult,
  World,
} from '../../../sim/index.mts';
import type { Rect } from './effects.ts';
import type { Grid, Segment } from './grid.ts';

import { panel } from './chrome.ts';
import { fit, width } from './grid.ts';
import { Palette, SpinnerFrames } from './theme.ts';

const KindLabel: Record<ActionKind, string> = {
  addressFeedback: 'Address feedback',
  fixCi: 'Fix CI',
  merge: 'Merge',
  rebase: 'Rebase',
  restack: 'Restack',
  reviewPrs: 'Review PRs',
  standingOrder: 'Standing orders',
  workBacklog: 'Work the backlog',
  workOnIssues: 'Work on issues',
};

const Kinds: readonly ActionKind[] = [
  'workOnIssues',
  'reviewPrs',
  'addressFeedback',
  'fixCi',
  'rebase',
  'merge',
  'restack',
  'workBacklog',
  'standingOrder',
];

const OptionLabel: Record<Option, string> = {
  addressFeedback: 'address feedback as it arrives',
  fixCi: 'fix CI failures as they come in',
  mergeWhenReady: 'merge once approved, green and conflict-free',
  refuteFindings: 'refute each finding before it posts',
  selfReview: 'self-review each PR it opens',
};

const OrderLabel: Record<StandingOrder, string> = {
  addressFeedback: 'address feedback as it arrives',
  fixCi: 'fix CI failures as they come in',
  keepRebased: 'keep my PRs rebased and free of conflicts',
  mergeWhenReady: 'merge when ready',
  selfReview: 'self-review every PR I open',
};

const Orders: readonly StandingOrder[] = ['fixCi', 'addressFeedback', 'keepRebased', 'selfReview', 'mergeWhenReady'];

const OptionsOf: Partial<Record<ActionKind, readonly Option[]>> = {
  reviewPrs: ['refuteFindings'],
  workOnIssues: ['selfReview', 'addressFeedback', 'fixCi', 'mergeWhenReady'],
};

/**
 * The ACTION panel's form: which developer, which action, what it is on and which follow-ups ride with it. Every
 * choice starts unchecked.
 */
export interface ActionForm {
  count: number;
  /**
   * The index into the developers.
   */
  developer: number;
  kind: ActionKind;
  /**
   * What the last submit said: the queued action, or why the engine refused it.
   */
  message: null | { ok: boolean; text: string };
  /**
   * The follow-ups checked, or the standing orders as the form would leave them.
   */
  options: string[];
  /**
   * The cursor within the "On" row.
   */
  pick: number;
  picks: number[];
  /**
   * The row the cursor is on: 0 developer, 1 action, 2 what it is on, then one row per follow-up or standing order.
   */
  row: number;
}

export const initialForm = (): ActionForm => ({
  count: 1,
  developer: 0,
  kind: 'workOnIssues',
  message: null,
  options: [],
  pick: 0,
  picks: [],
  row: 0,
});

/**
 * What the "On" row offers for an action: issues nobody has taken, or pull requests, each with its number and title.
 */
const targetsOf = (kind: ActionKind, available: Available): { label: string; number: number }[] => {
  switch (kind) {
    case 'workOnIssues':
      // Only an issue nobody has taken can be worked on: open, with no owner and no pull request yet.
      return available.issues
        .filter(issue => issue.state === 'open' && issue.owner === null && issue.pr === null)
        .map(issue => ({ label: issue.title, number: issue.number }));
    case 'addressFeedback':
    case 'fixCi':
    case 'merge':
    case 'rebase':
    case 'reviewPrs':
      return available.prs.map(pr => ({ label: pr.title, number: pr.number }));
    case 'restack':
    case 'standingOrder':
    case 'workBacklog':
      return [];
  }
};

/**
 * Whether the "On" row picks several targets or exactly one.
 */
const pickMany = (kind: ActionKind): boolean => kind === 'workOnIssues' || kind === 'reviewPrs';

/**
 * The rows under "On": the follow-ups an action takes, or the standing orders.
 */
const checkRows = (kind: ActionKind): readonly string[] =>
  kind === 'standingOrder' ? Orders : (OptionsOf[kind] ?? []);

const developerOf = (world: World, form: ActionForm): string | undefined =>
  world.developers[Math.min(form.developer, world.developers.length - 1)]?.id;

/**
 * The actions a form submits: one, or one per standing order it changes.
 */
const actionsOf = (world: World, form: ActionForm): Action[] | string => {
  const developer = developerOf(world, form);
  if (developer === undefined) {
    return 'There is no developer to act for.';
  }
  const options = form.options as Option[];
  switch (form.kind) {
    case 'workOnIssues':
      return form.picks.length === 0
        ? 'Check at least one issue.'
        : [{ developer, do: 'workOnIssues', issues: form.picks, options }];
    case 'reviewPrs':
      return form.picks.length === 0
        ? 'Check at least one pull request.'
        : [{ developer, do: 'reviewPrs', options, prs: form.picks }];
    case 'addressFeedback':
    case 'fixCi':
    case 'merge':
    case 'rebase':
      return form.picks[0] === undefined
        ? 'Pick a pull request.'
        : [{ developer, do: form.kind, pr: form.picks[0] }];
    case 'restack':
      return [{ developer, do: 'restack' }];
    case 'workBacklog':
      return [{ count: form.count, developer, do: 'workBacklog' }];
    case 'standingOrder': {
      const on = world.standingOrders(developer);
      const changed = Orders.filter(order => on.includes(order) !== form.options.includes(order));
      return changed.length === 0
        ? 'Nothing changed.'
        : changed.map(order => ({ developer, do: 'standingOrder', on: form.options.includes(order), order }));
    }
  }
};

/**
 * Resets what a form is on and its follow-ups, unchecked, for a new developer or action. The standing orders start as
 * the developer has them.
 */
const reset = (world: World, form: ActionForm): ActionForm => {
  const developer = developerOf(world, form);
  return {
    ...form,
    options: form.kind === 'standingOrder' && developer !== undefined ? [...world.standingOrders(developer)] : [],
    pick: 0,
    picks: [],
  };
};

export interface FormKey {
  close?: boolean;
  form: ActionForm;
}

/**
 * A key in the ACTION panel: ↑↓ move between rows, ←→ choose the developer or the action or move along the targets,
 * space checks what the cursor is on, ⏎ submits, esc closes.
 */
export const formKey = (
  world: World,
  form: ActionForm,
  input: string,
  key: { downArrow?: boolean; escape?: boolean; leftArrow?: boolean; return?: boolean; rightArrow?: boolean; upArrow?: boolean },
): FormKey => {
  const developer = developerOf(world, form);
  const available = developer === undefined ? { actions: [], issues: [], prs: [] } : world.available(developer);
  const targets = targetsOf(form.kind, available);
  const checks = checkRows(form.kind);
  const rows = 3 + checks.length;
  if (key.escape) {
    return { close: true, form };
  }
  if (key.upArrow || key.downArrow) {
    return { form: { ...form, row: (form.row + rows + (key.upArrow ? -1 : 1)) % rows } };
  }
  if (/^[1-4]$/.test(input)) {
    return { form: { ...form, row: Math.min(rows - 1, Number(input) - 1) } };
  }
  const step = key.leftArrow ? -1 : key.rightArrow ? 1 : 0;
  if (step !== 0) {
    if (form.row === 0) {
      const count = Math.max(1, world.developers.length);
      return { form: reset(world, { ...form, developer: (form.developer + count + step) % count }) };
    }
    if (form.row === 1) {
      const index = Kinds.indexOf(form.kind);
      return {
        form: reset(world, { ...form, kind: Kinds[(index + Kinds.length + step) % Kinds.length]!, row: 1 }),
      };
    }
    if (form.row === 2) {
      return form.kind === 'workBacklog'
        ? { form: { ...form, count: Math.max(1, Math.min(9, form.count + step)) } }
        : { form: { ...form, pick: Math.max(0, Math.min(targets.length - 1, form.pick + step)) } };
    }
    return { form };
  }
  if (input === ' ') {
    if (form.row === 2) {
      const target = targets[form.pick];
      if (target === undefined) {
        return { form };
      }
      const on = form.picks.includes(target.number);
      const picks = pickMany(form.kind)
        ? on
          ? form.picks.filter(number => number !== target.number)
          : [...form.picks, target.number]
        : on
          ? []
          : [target.number];
      return { form: { ...form, picks } };
    }
    if (form.row >= 3) {
      const option = checks[form.row - 3]!;
      const options = form.options.includes(option)
        ? form.options.filter(entry => entry !== option)
        : [...form.options, option];
      return { form: { ...form, options } };
    }
    return { form };
  }
  if (key.return) {
    const actions = actionsOf(world, form);
    if (typeof actions === 'string') {
      return { form: { ...form, message: { ok: false, text: actions } } };
    }
    const results: SubmitResult[] = actions.map(action => world.submit(action));
    const refused = results.find(result => !result.ok);
    return {
      form: {
        ...reset(world, form),
        message:
          refused === undefined || refused.ok
            ? { ok: true, text: `Queued: ${KindLabel[form.kind].toLowerCase()}.` }
            : { ok: false, text: refused.reason },
      },
    };
  }
  return { form };
};

/**
 * Lays segments out as chips across rows of a width, for a row whose choices wrap.
 */
const flow = (chips: Segment[][], w: number): Segment[][] => {
  const lines: Segment[][] = [[]];
  let used = 0;
  for (const chip of chips) {
    const size = chip.reduce((sum, part) => sum + width(part.text), 0) + 2;
    if (used > 0 && used + size > w) {
      lines.push([]);
      used = 0;
    }
    lines[lines.length - 1]!.push(...chip, { text: '  ' });
    used += size;
  }
  return lines;
};

const QueueMark: Record<QueueItem['state'], { color: string; text: string }> = {
  done: { color: Palette.green, text: '✓' },
  failed: { color: Palette.red, text: '✗' },
  held: { color: Palette.amber, text: '⏸' },
  queued: { color: Palette.faint, text: '·' },
  retrying: { color: Palette.amber, text: '↺' },
  running: { color: Palette.amber, text: '⠋' },
};

/**
 * The size and place of the ACTION panel: bottom right, over the band of small panels.
 */
export const actionRect = (cols: number, rows: number): Rect => {
  const w = Math.min(76, cols - 2);
  const h = Math.min(rows - 4, 22);
  return { h, w, x: cols - w - 1, y: rows - 1 - h };
};

/**
 * One ⏸ prompt as the queue and the footer say it, with the three answers.
 */
export const promptSegments = (world: World, prompt: Prompt, first: boolean): Segment[] => [
  { bold: true, fg: Palette.amber, text: '⏸ ' },
  { bold: true, fg: Palette.title, text: `${nameOf(world, prompt.developer)}  ` },
  { fg: Palette.text, text: `${prompt.text}  ` },
  ...(first
    ? [
        { bold: true, fg: Palette.title, text: 'y' },
        { fg: Palette.muted, text: ' once  ' },
        { bold: true, fg: Palette.title, text: 'a' },
        { fg: Palette.muted, text: ' always  ' },
        { bold: true, fg: Palette.title, text: 'n' },
        { fg: Palette.muted, text: ' not now' },
      ]
    : []),
];

const nameOf = (world: World, id: string): string =>
  (world.developers.find(developer => developer.id === id)?.name ?? id).split(' ')[0]!;

/**
 * Renders the ACTION panel and the QUEUE under it.
 */
export const drawActionPanel = (grid: Grid, world: World, form: ActionForm, rect: Rect, display: number): void => {
  for (let row = rect.y; row < rect.y + rect.h; row += 1) {
    grid.put(rect.x, row, ' '.repeat(rect.w), { bg: Palette.background });
  }
  panel(grid, rect, [{ bold: true, fg: Palette.title, text: 'ACTION' }], { fg: Palette.accent });
  const x = rect.x + 2;
  const w = rect.w - 4;
  const labelW = 14;
  let y = rect.y + 1;
  const last = rect.y + rect.h - 2;
  const developer = developerOf(world, form);
  const available = developer === undefined ? { actions: [], issues: [], prs: [] } : world.available(developer);
  const label = (row: number, text: string): Segment => ({
    bold: form.row === row,
    fg: form.row === row ? Palette.accent : Palette.muted,
    text: `${row <= 3 ? `${row + 1} ` : '  '}${text}`.padEnd(labelW),
  });
  const choice = (text: string, on: boolean, focused: boolean): Segment[] => [
    { bold: on, fg: on ? (focused ? Palette.accent : Palette.title) : Palette.muted, text: `${on ? '▸' : ' '}${text}` },
  ];
  const putRow = (row: number, title: string, chips: Segment[][]): void => {
    flow(chips, w - labelW).forEach((line, index) => {
      if (y <= last) {
        grid.segments(x, y, [index === 0 ? label(row, title) : { text: ' '.repeat(labelW) }, ...line], w);
        y += 1;
      }
    });
  };
  putRow(
    0,
    'Developer',
    world.developers.map((entry, index) => choice(entry.name.split(' ')[0]!, index === form.developer, form.row === 0)),
  );
  putRow(
    1,
    'Do',
    Kinds.map(kind => {
      const offered = available.actions.length === 0 || available.actions.includes(kind);
      const on = kind === form.kind;
      return on || offered ? choice(KindLabel[kind], on, form.row === 1) : [{ fg: Palette.faint, text: ` ${KindLabel[kind]}` }];
    }),
  );
  const targets = targetsOf(form.kind, available);
  if (form.kind === 'workBacklog') {
    putRow(2, 'How many', [[{ bold: true, fg: Palette.title, text: `‹ ${form.count} ›` }, { fg: Palette.muted, text: ' issues' }]]);
  } else if (form.kind === 'restack' || form.kind === 'standingOrder') {
    putRow(2, 'On', [[{ fg: Palette.faint, text: form.kind === 'restack' ? 'every PR in the stack' : 'this developer' }]]);
  } else if (targets.length === 0) {
    putRow(2, 'On', [[{ fg: Palette.faint, text: 'nothing to choose yet' }]]);
  } else {
    putRow(
      2,
      'On',
      targets.map((target, index) => {
        const on = form.picks.includes(target.number);
        const cursor = form.row === 2 && index === form.pick;
        return [
          { fg: cursor ? Palette.accent : Palette.muted, text: on ? '[x] ' : '[ ] ' },
          { bold: cursor, fg: cursor ? Palette.accent : Palette.text, text: `#${target.number} ${fit(target.label, 18)}` },
        ];
      }),
    );
  }
  checkRows(form.kind).forEach((option, index) => {
    if (y > last) {
      return;
    }
    const row = 3 + index;
    const on = form.options.includes(option);
    const text =
      form.kind === 'standingOrder' ? OrderLabel[option as StandingOrder] : OptionLabel[option as Option];
    grid.segments(
      x,
      y,
      [
        label(row, index === 0 ? (form.kind === 'standingOrder' ? 'Orders' : 'Also') : ''),
        { fg: form.row === row ? Palette.accent : Palette.muted, text: on ? '[x] ' : '[ ] ' },
        { fg: form.row === row ? Palette.accent : Palette.text, text },
      ],
      w,
    );
    y += 1;
  });
  if (y <= last) {
    const hint = '⏎ submit · space check · esc close';
    if (form.message !== null) {
      grid.put(x, y, fit(form.message.text, w - width(hint) - 2), { fg: form.message.ok ? Palette.green : Palette.red });
    }
    grid.put(x + w - width(hint), y, hint, { fg: Palette.faint });
    y += 1;
  }
  if (y > last) {
    return;
  }
  grid.put(rect.x, y, `├${'─'.repeat(rect.w - 2)}┤`, { fg: Palette.accent });
  grid.put(rect.x + 2, y, ' QUEUE ', { bold: true, fg: Palette.title });
  y += 1;
  const prompts = world.prompts();
  prompts.forEach((prompt, index) => {
    if (y <= last) {
      grid.segments(x, y, promptSegments(world, prompt, index === 0), w);
      y += 1;
    }
  });
  const items = world.queue().slice().reverse();
  for (const item of items) {
    if (y > last) {
      break;
    }
    const mark = QueueMark[item.state];
    const age = Math.max(0, Math.round(world.time - item.at));
    const clock = `${Math.floor(age / 60)}:${String(age % 60).padStart(2, '0')}`;
    const by = item.by === 'autopilot' ? 'autopilot' : '';
    grid.segments(
      x,
      y,
      [
        {
          bold: true,
          fg: mark.color,
          text: `${item.state === 'running' ? SpinnerFrames[Math.floor(display * 10) % SpinnerFrames.length]! : mark.text} `,
        },
        { bold: true, fg: Palette.title, text: `${nameOf(world, item.developer).padEnd(9)}` },
        { fg: Palette.text, text: item.text },
      ],
      w - 18,
    );
    grid.put(x + w - 16, y, `${by.padStart(10)} ${clock.padStart(5)}`, { fg: Palette.faint });
    y += 1;
  }
  if (prompts.length === 0 && items.length === 0 && y <= last) {
    grid.put(x, y, fit('Nothing queued yet. Choose an action above.', w), { fg: Palette.faint });
  }
};
