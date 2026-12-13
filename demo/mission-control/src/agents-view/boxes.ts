import type { Trail } from './fill.ts';
import type { Measure } from './items.ts';
import type { Item, PlacedBox } from './layout.ts';
import type { CallRow } from '../activity.ts';
import type { HeldRule } from '../guardrails.ts';
import type { FrameContext } from '../render/context.ts';
import type { Rect } from '../render/effects.ts';
import type { Grid, Segment, Style } from '../render/grid.ts';
import type { MarkedKind } from '../render/marks.ts';
import type { TreeKind, TreeNode, WorkTree } from '../tree.ts';

import { nodeAt } from '../flow.ts';
import { lookup } from '../lookup.ts';
import { clip, fit, width, wrap } from '../render/grid.ts';
import { GuardMarks, KindMarks, markedName } from '../render/marks.ts';
import { developerColor, Palette, span } from '../render/theme.ts';
import { ancestry, readsOnly, rulesLoaded, spinner } from '../render/tree.ts';
import { ruleCard } from '../rule-cards.ts';
import { shownState } from '../tree.ts';
import { plainStep, plural } from '../words.ts';

import { isQuiet, startedBy } from './items.ts';
import { isReview, numberOf } from './links.ts';

/**
 * Defines what the boxes depend on: the run, the moment and the size of the screen.
 */
export type ChartContext = Pick<FrameContext, 'cols' | 'display' | 'rows' | 'runClock' | 'state'>;

/**
 * Defines the corners and the sides a box is drawn with: heavy for the one selected.
 */
const Frames = {
  heavy: { bottom: '━', corners: ['┏', '┓', '┗', '┛'], side: '┃' },
  light: { bottom: '─', corners: ['┌', '┐', '└', '┘'], side: '│' },
} as const;

/**
 * Returns the name a box is titled with: the agent's own, the skill's, or the session's.
 */
export const titleOf = (node: TreeNode): string => {
  switch (node.kind) {
    case 'agent':
    case 'skill':
    case 'step':
      return node.name;
    case 'session':
      return node.parent === null ? (node.name.split(' · ')[0] ?? node.name) : node.name;
  }
};

/**
 * Returns a label in plain words. A skill's can be the arguments it was typed with, of which only
 * the number says anything to a viewer.
 */
const labelOf = (node: TreeNode, label: string): string => {
  switch (node.kind) {
    case 'agent':
    case 'session':
    case 'step':
      return plainStep(label);
    case 'skill': {
      const number = label.includes('#') ? null : numberOf({ label, name: '' });
      return number === null
        ? /[0-9a-f]{7,}\.{2,3}[0-9a-f]{7,}/.test(label)
          ? ''
          : plainStep(label)
        : `#${number}`;
    }
  }
};

/**
 * Returns what a node works on, in plain words, or nothing where the log does not say.
 */
export const targetOf = (tree: WorkTree, node: TreeNode): string => {
  if (node.label !== null && !node.name.endsWith(node.label)) {
    const label = labelOf(node, node.label);
    if (label !== '') {
      return label;
    }
  }
  switch (node.kind) {
    case 'agent':
    case 'skill': {
      // An agent given no label works on what the session or the skill around it does.
      const around = ancestry(tree, node)
        .slice(0, -1)
        .map(numberOf)
        .findLast(number => number !== null);
      return around === undefined ? '' : `#${around}`;
    }
    case 'session':
    case 'step':
      return '';
  }
};

const timeOf = (ctx: ChartContext, node: TreeNode): string =>
  span((node.endedLog ?? ctx.runClock) - node.startedLog);

const ifHeld = (node: TreeNode, words: string): null | string => {
  switch (node.state) {
    case 'done':
    case 'failed':
    case 'queued':
    case 'retrying':
    case 'running':
      return null;
    case 'held':
      return words;
  }
};

/**
 * Returns what holds a node, where something does: its own words for it, or the held step's.
 */
export const heldBy = (ctx: ChartContext, node: TreeNode): null | string => {
  if (node.ended !== null) {
    return null;
  }
  const step = startedBy(ctx.state.tree, node, ctx.display).steps.at(-1);
  return (
    ifHeld(node, node.detail ?? 'waiting for an answer') ??
    (step?.ended === null ? ifHeld(step, plainStep(step.detail ?? step.name)) : null)
  );
};

/**
 * Returns the mark a node's state is told by.
 */
export const stateMark = (ctx: ChartContext, node: TreeNode): Segment => {
  if (heldBy(ctx, node) !== null) {
    return { ...GuardMarks.held.style, text: GuardMarks.held.icon };
  }
  switch (shownState(ctx.state.tree, node)) {
    case 'done':
      return { fg: Palette.muted, text: '✓' };
    case 'failed':
      return { bold: true, fg: Palette.red, text: '✗' };
    case 'held':
      return { ...GuardMarks.held.style, text: GuardMarks.held.icon };
    case 'idle':
    case 'queued':
      return { fg: Palette.muted, text: '·' };
    case 'retrying':
    case 'running':
      return {
        bold: true,
        fg: developerColor(ctx.state, node.developer),
        text: spinner(ctx.display),
      };
  }
};

const borderOf = (ctx: ChartContext, node: TreeNode): Style => {
  if (heldBy(ctx, node) !== null) {
    return { bold: true, fg: Palette.amber };
  }
  switch (shownState(ctx.state.tree, node)) {
    case 'done':
    case 'idle':
    case 'queued':
      return node.parent === null
        ? { fg: developerColor(ctx.state, node.developer) }
        : { fg: Palette.faint };
    case 'failed':
      return { bold: true, fg: Palette.red };
    // A session with something held somewhere under it is not itself held.
    case 'held':
    case 'retrying':
    case 'running':
      return { bold: true, fg: developerColor(ctx.state, node.developer) };
  }
};

/**
 * Defines how many of its latest steps a box tells, newest first, and how many of the rules it
 * read.
 */
const MostTold = { rules: 6, steps: { agent: 8, session: 3, skill: 3, step: 0 } } as const;

/**
 * Defines how much of a rule a held box quotes: its first requirements, each cut to two lines.
 */
const Quoted = { bullets: 2, lines: 2 } as const;

/**
 * Returns the model an agent runs on and the effort it runs at, as its own events name them.
 */
export const tierOf = (ctx: ChartContext, node: TreeNode): string =>
  [node.model, lookup(ctx.state.activity.dossiers, node.id)?.effort].filter(Boolean).join(' · ');

const idleWords = (node: TreeNode): string =>
  node.parent === null ? 'talks to Claude' : 'at work';

/**
 * Lists the rules a node met, each once: those holding it now, and those it has read.
 */
const rulesOf = (ctx: ChartContext, node: TreeNode): { holding: HeldRule[]; read: string[] } => {
  const met = ctx.state.activity.guardrails.rules.filter(({ agentId }) => agentId === node.id);
  const findings = Object.values(ctx.state.activity.findings)
    .filter(({ agentId, fixed }) => agentId === node.id && fixed === null)
    .map(({ rule }) => ({ id: rule, title: ruleCard(rule)?.title ?? rule }));
  const waits = met.filter(({ file, released }) => file !== null && released === null);
  return {
    holding: waits.length > 0 ? waits : findings,
    read: [
      ...new Set(
        met
          .filter(({ read, released }) => read !== null || released !== null)
          .map(({ title }) => title),
      ),
    ],
  };
};

const holdLines = (ctx: ChartContext, node: TreeNode, held: string, w: number): Segment[][] => {
  const { holding } = rulesOf(ctx, node);
  const rule = holding.at(0);
  const others = holding.slice(1);
  return [
    [{ bold: true, fg: Palette.amber, text: held }],
    ...(rule === undefined
      ? []
      : [
          [
            ...markedName('rule', rule.title),
            {
              fg: Palette.muted,
              text: others.length === 0 ? '' : ` and ${plural(others.length, 'more rule')}`,
            },
          ],
          ...(ruleCard(rule.id)?.bullets ?? []).slice(0, Quoted.bullets).flatMap(bullet => {
            const lines = wrap(bullet, w - 2);
            return lines.slice(0, Quoted.lines).map((line, index): Segment[] => [
              { fg: Palette.muted, text: index === 0 ? '• ' : '  ' },
              {
                fg: Palette.text,
                text:
                  index === Quoted.lines - 1 && lines.length > Quoted.lines
                    ? `${clip(line, w - 4).trimEnd()}…`.replace('……', '…')
                    : line,
              },
            ]);
          }),
        ]),
  ];
};

/**
 * Defines the colors of a line the last write added and one it removed.
 */
const DiffColor: Partial<Record<string, string>> = { '+': Palette.green, '-': Palette.red };

/**
 * Defines how many of the lines an agent last wrote its box shows.
 */
const MostCode = 5;

/**
 * Returns the lines of code an agent last wrote, while the file is still its own.
 */
const codeOf = (ctx: ChartContext, node: TreeNode): string[] =>
  Object.values(ctx.state.activity.guardrails.trails)
    .flatMap(({ files }) => files)
    .filter(({ by, excerpt }) => by === node.id && excerpt.length > 0)
    .sort((a, b) => (b.written?.display ?? 0) - (a.written?.display ?? 0))
    .at(0)
    ?.excerpt.slice(0, MostCode) ?? [];

const callMark = (ctx: ChartContext, node: TreeNode, state: CallRow['state']): Segment => {
  switch (state) {
    case 'done':
      return { fg: Palette.muted, text: '✓' };
    case 'failed':
      return { bold: true, fg: Palette.red, text: '✗' };
    case 'running':
      return {
        bold: true,
        fg: developerColor(ctx.state, node.developer),
        text: spinner(ctx.display),
      };
  }
};

/**
 * Describes one thing a node did: the mark of how it stands, and the words for it.
 */
export interface Deed {
  /**
   * The display instant it began.
   */
  at: number;
  mark: Segment;
  text: string;
}

/**
 * Lists what a node did itself, newest first: its steps, and the calls it made that no step tells.
 */
export const workOf = (ctx: ChartContext, node: TreeNode): Deed[] => {
  const { steps } = startedBy(ctx.state.tree, node, ctx.display);
  // A developer's own session is not named by the calls it makes.
  const { calls } = lookup(
    ctx.state.activity.dossiers,
    node.parent === null ? node.developer : node.id,
  ) ?? { calls: [] };
  return [
    ...steps.map(step => ({
      at: step.started,
      mark: stateMark(ctx, step),
      text: plainStep(step.name),
    })),
    ...calls
      .filter(({ file }) => file === null || !steps.some(({ name }) => name.includes(file)))
      .map(({ display, state, text }) => ({
        at: display,
        mark: callMark(ctx, node, state),
        text,
      })),
  ].sort((a, b) => b.at - a.at);
};

/**
 * Lists what a node's box says in `w` columns, the most needed first.
 */
export const linesOf = (
  ctx: ChartContext,
  node: TreeNode,
  isClosed: boolean,
  w: number,
): Segment[][] => {
  const target = targetOf(ctx.state.tree, node);
  const mark = stateMark(ctx, node);
  const time = timeOf(ctx, node);
  if (isClosed || node.ended !== null) {
    const number =
      node.parent === null || /#\d/.test(titleOf(node))
        ? null
        : numberOf({ label: target, name: '' });
    const said = (
      isClosed
        ? number === null
          ? [node.summary, node.summary !== null && /#\d/.test(titleOf(node)) ? '' : target]
          : (node.summary ?? node.detail) === null
            ? [target]
            : [
                node.summary?.includes(`#${number}`) ? '' : `#${number}`,
                node.summary ?? node.detail,
              ]
        : [target, node.summary ?? node.detail]
    )
      .filter(Boolean)
      .join(' · ');
    return [
      [mark, { fg: Palette.muted, text: ` ${said === '' ? time : said}` }],
      ...(isClosed || said === ''
        ? []
        : [[{ fg: Palette.muted, text: [time, tierOf(ctx, node)].filter(Boolean).join(' · ') }]]),
    ];
  }
  const held = heldBy(ctx, node);
  const { read } = rulesOf(ctx, node);
  // The rules are counted only where they are not named below.
  const loaded = read.length > 0 ? 0 : rulesLoaded(node);
  return [
    [
      mark,
      { bold: true, fg: Palette.text, text: ` ${target || (node.detail ?? idleWords(node))}` },
    ],
    ...(held === null ? [] : holdLines(ctx, node, held, w)),
    [
      {
        fg: Palette.muted,
        text: [time, tierOf(ctx, node), loaded > 0 ? plural(loaded, 'rule') : null]
          .filter(Boolean)
          .join(' · '),
      },
    ],
    ...workOf(ctx, node)
      .slice(0, MostTold.steps[node.kind])
      .map(({ mark: done, text }, index): Segment[] => [
        done,
        { fg: index === 0 ? Palette.text : Palette.muted, text: ` ${text}` },
      ]),
    ...codeOf(ctx, node).map((line): Segment[] => [
      { fg: DiffColor[line.slice(0, 1)] ?? Palette.muted, text: line },
    ]),
    ...read
      .slice(-MostTold.rules)
      .map(title => markedName('rule', title, { bold: false, fg: Palette.muted })),
  ];
};

/**
 * Counts the lines a node's box keeps room for. The count depends on what the node is and never on
 * what it has said so far, so boxes move only when something starts or ends.
 */
const roomFor = (node: TreeNode): Pick<Item, 'keepsForks' | 'lines'> => {
  switch (node.kind) {
    case 'agent':
      return {
        keepsForks: true,
        lines: node.name === 'pr-reviewer' ? 4 : readsOnly(node) ? 3 : 6,
      };
    case 'session':
    case 'step':
      return { keepsForks: false, lines: 2 };
    case 'skill':
      return { keepsForks: isReview(node), lines: 2 };
  }
};

/**
 * Measures what a node's box needs.
 */
export const measure: Measure = (node, isClosed) => ({
  ...roomFor(node),
  least: Math.max(18, width(titleOf(node)) + 7),
  ...(isClosed ? { lines: 1 } : {}),
});

/**
 * Defines the mark each kind of node is titled with. A step is something an agent did.
 */
export const MarkedKinds = {
  agent: 'agent',
  session: 'session',
  skill: 'skill',
  step: 'agent',
} as const satisfies Record<TreeKind, MarkedKind>;

const titleStyle = (ctx: ChartContext, node: TreeNode): Style => {
  switch (node.kind) {
    case 'agent':
    case 'skill':
    case 'step':
      return KindMarks[MarkedKinds[node.kind]].style;
    case 'session':
      return { bold: true, fg: developerColor(ctx.state, node.developer) };
  }
};

const tidy = (parts: readonly Segment[], room: number): Segment[] => {
  let left = room;
  return parts.flatMap(part => {
    const text = clip(part.text, Math.max(0, left));
    left -= width(text);
    return text === '' ? [] : [{ ...part, text }];
  });
};

/**
 * Returns the name of a box that stands for one node, or for several as one.
 */
const groupTitle = (nodes: readonly TreeNode[]): string => {
  const [title = '', ...others] = new Set(nodes.map(titleOf));
  return others.length > 0
    ? `${nodes.length} earlier`
    : nodes.length > 1
      ? `${title} ×${nodes.length}`
      : title;
};

/**
 * Returns what a finished box says: what its node came to, or what each of several worked on.
 */
const groupWords = (ctx: ChartContext, nodes: readonly TreeNode[]): string =>
  nodes
    .map(node =>
      nodes.length === 1
        ? (node.summary ?? node.detail ?? (targetOf(ctx.state.tree, node) || timeOf(ctx, node)))
        : targetOf(ctx.state.tree, node).replace(/^lens: /, ''),
    )
    .filter(Boolean)
    .join(' · ');

/**
 * Draws one node's box: its name in the top edge, then what it is on, how long it has run and what
 * it came to. A box that stands for several names them together.
 */
export const drawNodeBox = (
  grid: Grid,
  ctx: ChartContext,
  { also, h, w, x, y }: PlacedBox,
  node: TreeNode,
  isSelected: boolean,
): void => {
  const nodes = [node, ...(also ?? []).flatMap(id => nodeAt(ctx.state.tree, id) ?? [])];
  const isClosed = node.parent !== null && isQuiet(ctx.state.tree, node, ctx.display);
  const style = isSelected ? { ...borderOf(ctx, node), bold: true } : borderOf(ctx, node);
  const {
    bottom,
    corners: [topLeft, topRight, lowLeft, lowRight],
    side,
  } = isSelected ? Frames.heavy : Frames.light;
  grid.put(x, y, `${topLeft}${bottom.repeat(w - 2)}${topRight}`, style);
  for (let row = y + 1; row < y + h - 1; row += 1) {
    grid.put(x, row, side, style);
    grid.put(x + 1, row, fit('', w - 2));
    grid.put(x + w - 1, row, side, style);
  }
  grid.put(x, y + h - 1, `${lowLeft}${bottom.repeat(w - 2)}${lowRight}`, style);

  grid.segments(
    x + 1,
    y,
    tidy(
      [
        {
          ...(isClosed ? { fg: Palette.muted } : titleStyle(ctx, node)),
          text: ` ${KindMarks[MarkedKinds[node.kind]].icon} ${groupTitle(nodes)} `,
        },
      ],
      w - 3,
    ),
    w - 3,
  );
  const lines =
    also === undefined
      ? linesOf(ctx, node, isClosed, w - 4)
      : [[stateMark(ctx, node), { fg: Palette.muted, text: ` ${groupWords(ctx, nodes)}` }]];
  lines.slice(0, h - 2).forEach((line, index) => {
    grid.segments(x + 2, y + 1 + index, tidy(line, w - 4), w - 4);
  });
  grid.hit(x, y, w, h, { id: node.id, kind: 'agent' }, `select ${titleOf(node)}`);
};

/**
 * Draws where a connector leaves a box's edge, in the box's own color.
 */
export const drawJoint = (
  grid: Grid,
  ctx: ChartContext,
  box: Rect,
  at: { x: number; y: number },
  node: TreeNode,
  isSelected: boolean,
): void => {
  const glyphs = isSelected
    ? { above: '┻', below: '┳', right: '┣' }
    : { above: '┴', below: '┬', right: '├' };
  const side =
    at.y === box.y + box.h - 1
      ? 'below'
      : at.y === box.y
        ? 'above'
        : at.x === box.x + box.w - 1
          ? 'right'
          : null;
  if (side !== null) {
    grid.put(at.x, at.y, glyphs[side], borderOf(ctx, node));
  }
};

/**
 * Defines how much of what a node started a trail leaves out to take less room: nothing, the
 * skills whose agents are there, then the agents another agent launched too.
 */
const TrailDetail = ['all', 'agents', 'outermost'] as const;

/**
 * Lists the finished work under a node that has no box, in the order it started. Agents of one kind
 * launched together are one entry.
 */
const trailNodes = (
  ctx: ChartContext,
  node: TreeNode,
  hasBox: ReadonlySet<string>,
  detail: (typeof TrailDetail)[number],
): TreeNode[][] =>
  startedBy(ctx.state.tree, node, ctx.display)
    .forks.filter(({ id }) => !hasBox.has(id))
    .reduce<TreeNode[][]>((groups, fork) => {
      const last = groups.at(-1);
      if (last?.at(0)?.name === fork.name && last.at(0)?.parent === fork.parent) {
        last.push(fork);
      } else {
        groups.push([fork]);
      }
      return groups;
    }, [])
    .flatMap(group => {
      const inner = group.flatMap(fork => trailNodes(ctx, fork, hasBox, detail));
      const [{ kind }] = group;
      const everyOne = [group, ...inner];
      switch (kind) {
        case 'agent':
        case 'session':
        case 'step':
          return { agents: everyOne, all: everyOne, outermost: [group] }[detail];
        case 'skill': {
          const agents = inner.length > 0 ? inner : [group];
          return { agents, all: everyOne, outermost: agents }[detail];
        }
      }
    });

/**
 * Defines the columns a chip takes around its name and around its words.
 */
const ChipEdges = { name: 7, words: 6 } as const;

const WidestChip = 30;

/**
 * Lists the ways to string out the finished work a node started, from the fullest to the shortest.
 */
export const trailOf = (ctx: ChartContext, node: TreeNode, hasBox: ReadonlySet<string>): Trail => ({
  from: node.id,
  options: TrailDetail.flatMap(detail => {
    const groups = trailNodes(ctx, node, hasBox, detail);
    return [WidestChip, 0].map(wide =>
      groups.map(([first, ...others]) => ({
        also: others.map(({ id }) => id),
        id: first.id,
        w: Math.max(
          ChipEdges.name + width(groupTitle([first, ...others])),
          Math.min(wide, ChipEdges.words + width(groupWords(ctx, [first, ...others]))),
        ),
      })),
    );
  }),
});
