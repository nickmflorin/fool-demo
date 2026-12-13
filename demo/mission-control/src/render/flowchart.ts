import type { AgentRow } from '../state.ts';
import type { FrameContext } from './context.ts';
import type { Rect } from './effects.ts';
import type { Grid, Segment, Style } from './grid.ts';
import type { WorkStage } from '../stages.ts';
import type { ShownState, TreeNode, WorkTree } from '../tree.ts';

import { isHeld, nodeAt } from '../flow.ts';
import { lookup } from '../lookup.ts';
import { flowKindOf, pathAhead, stagesOf } from '../stages.ts';
import { shownState } from '../tree.ts';
import { plural } from '../words.ts';

import { fit, squeeze, width, wrap } from './grid.ts';
import { GuardMarks } from './marks.ts';
import { developerColor, Palette, SeverityColor, span } from './theme.ts';
import { ancestry, glyphOf, markOf, rulesLoaded, shownName } from './tree.ts';
import { Wires } from './wires.ts';

/**
 * Defines the columns between two stages of the chart, where the connectors run.
 */
const Gap = 5;

/**
 * Describes one box of the chart before it is placed: its title line, the lines under it and the
 * state its border and mark take.
 */
interface BoxSpec {
  color?: string;
  id: string;
  lines: Segment[][];
  state: ShownState;
  time: string;
  title: string;
}

const borderOf = (state: ShownState): Style => {
  switch (state) {
    case 'done':
    case 'idle':
    case 'queued':
      return { fg: Palette.rail };
    case 'failed':
      return { fg: Palette.red };
    case 'held':
    case 'retrying':
    case 'running':
      return { bold: true, fg: Palette.amber };
  }
};

const titleStyleOf = (state: ShownState, color: string | undefined): Style => {
  switch (state) {
    case 'done':
    case 'failed':
    case 'held':
    case 'retrying':
    case 'running':
      return { bold: true, fg: color ?? Palette.text };
    case 'idle':
    case 'queued':
      return { bold: false, fg: Palette.faint };
  }
};

/**
 * Draws one box of a chart: its mark, title and time, then its lines.
 */
export const drawBox = (grid: Grid, ctx: FrameContext, rect: Rect, box: BoxSpec): void => {
  grid.box(rect.x, rect.y, rect.w, rect.h, borderOf(box.state));
  const inside = rect.w - 4;
  // A box of one row says what came of it in place of how long it took.
  const brief = (box.lines.at(0) ?? [])
    .map(part => part.text)
    .join('')
    .split(' · ')
    .at(-1);
  const told = rect.h === 3 && brief !== undefined && brief.length <= 9 ? brief : box.time;
  // A title that needs the whole row sends the time to the end of the row under it.
  const timeBelow = 2 + width(box.title) + 1 + box.time.length > inside && rect.h >= 5;
  const time = timeBelow ? '' : told;
  grid.segments(
    rect.x + 2,
    rect.y + 1,
    [
      markOf(box.state, ctx.display),
      { text: ' ' },
      {
        ...titleStyleOf(box.state, box.color),
        text: fit(box.title, inside - 2 - (time === '' ? 0 : time.length + 1)),
      },
      { fg: Palette.faint, text: time === '' ? '' : ` ${time}` },
    ],
    inside,
  );
  box.lines.slice(0, rect.h - 3).forEach((line, index) => {
    // The time shares the first row only with the words that leave it a blank.
    const room = timeBelow && index === 0 ? inside - box.time.length - 1 : inside;
    grid.segments(rect.x + 2, rect.y + 2 + index, squeeze(line, room, line.length - 1), room);
  });
  if (timeBelow) {
    grid.put(rect.x + rect.w - 2 - box.time.length, rect.y + 2, box.time, { fg: Palette.faint });
  }
};

const RefuterType = 'pr-finding-refuter';

const agentsWhere = (nodes: readonly TreeNode[], refuters: boolean): TreeNode[] =>
  nodes.flatMap(node => {
    switch (node.kind) {
      case 'agent':
        return node.name.includes(RefuterType) === refuters ? [node] : [];
      case 'session':
      case 'skill':
      case 'step':
        return [];
    }
  });

const findStep = (nodes: readonly TreeNode[], start: string): TreeNode | undefined =>
  nodes.find(node => {
    switch (node.kind) {
      case 'agent':
      case 'session':
      case 'skill':
        return false;
      case 'step':
        return node.name.startsWith(start);
    }
  });

const agentRunning = (node: TreeNode): number => {
  switch (node.kind) {
    case 'agent':
      return node.ended === null && !isHeld(node) ? 1 : 0;
    case 'session':
    case 'skill':
    case 'step':
      return 0;
  }
};

interface NodeShape {
  agent: boolean;
  color: string | undefined;
  first: string;
  rules: number;
}

const shapeOf = (ctx: FrameContext, node: TreeNode): NodeShape => {
  switch (node.kind) {
    case 'agent':
      return {
        agent: true,
        color: undefined,
        first: node.model ?? 'agent',
        rules: rulesLoaded(node),
      };
    case 'session':
      return {
        agent: false,
        color: developerColor(ctx.state, node.developer),
        first: 'its own session',
        rules: 0,
      };
    case 'skill':
      return { agent: false, color: undefined, first: 'skill', rules: 0 };
    case 'step':
      return { agent: false, color: undefined, first: 'step', rules: 0 };
  }
};

const shownChildren = (tree: WorkTree, node: TreeNode, display: number): TreeNode[] =>
  node.children.flatMap(id => {
    const child = nodeAt(tree, id);
    return child !== undefined && child.started <= display ? [child] : [];
  });

const timeOf = (ctx: FrameContext, node: TreeNode): string =>
  span((node.endedLog ?? ctx.runClock) - node.startedLog);

const barOf = (done: number, total: number, size: number): Segment[] => {
  const filled = Math.round((done / total) * size);
  return [
    { fg: Palette.green, text: '━'.repeat(filled) },
    { fg: Palette.rail, text: '━'.repeat(size - filled) },
    { fg: Palette.muted, text: ` ${done}/${total}` },
  ];
};

/**
 * Builds a bar of an agent's own progress through its steps.
 */
const progressBar = ({ progress }: AgentRow, size: number): Segment[] => {
  if (progress === null || progress.steps === 0) {
    return [];
  }
  return barOf(progress.step, progress.steps, size);
};

/**
 * Lists the problems a reviewer has found so far, read from its steps.
 */
const problemsFound = (ctx: FrameContext, node: TreeNode): { severity: string; title: string }[] =>
  shownChildren(ctx.state.tree, node, ctx.display).flatMap(step => {
    const [, severity = '', title = ''] = /^found \((\w+)\): (.+)/.exec(shownName(step)) ?? [];
    return title === '' ? [] : [{ severity, title }];
  });

/**
 * Counts the agents running anywhere under a node.
 */
const runningBelow = (tree: WorkTree, node: TreeNode): number =>
  node.children.reduce((sum, id) => {
    const child = nodeAt(tree, id);
    return child === undefined ? sum : sum + agentRunning(child) + runningBelow(tree, child);
  }, 0);

/**
 * Counts the agents waiting for an answer anywhere under a node.
 */
const heldBelow = (tree: WorkTree, node: TreeNode): number =>
  node.children.reduce((sum, id) => {
    const child = nodeAt(tree, id);
    return child === undefined
      ? sum
      : sum + (child.ended === null && isHeld(child) ? 1 : 0) + heldBelow(tree, child);
  }, 0);

/**
 * Says what the agents under a node do: how many are at work, or wait, or nothing with none.
 */
const agentsBelow = (tree: WorkTree, node: TreeNode): string | undefined => {
  const working = runningBelow(tree, node);
  const waiting = heldBelow(tree, node);
  return working > 0
    ? `${plural(working, 'agent')} at work`
    : waiting > 0
      ? `${plural(waiting, 'agent')} waiting`
      : undefined;
};

/**
 * Builds a node's box: its name, what it is, and how far it is or how it ended.
 */
const nodeBox = (ctx: FrameContext, node: TreeNode): BoxSpec => {
  const { tree } = ctx.state;
  const agent = ctx.state.agents.find(row => row.id === node.id);
  const steps = shownChildren(tree, node, ctx.display).filter(child => child.kind === 'step');
  const lastStep = steps.at(-1);
  const shape = shapeOf(ctx, node);
  const [about = ''] = (node.label ?? '').split(' · ');
  const isRoot = node.parent === null;
  const below = shape.agent || node.ended !== null ? undefined : agentsBelow(tree, node);
  const what = isRoot
    ? 'orchestrator'
    : [
        shape.first,
        ...(shape.agent || about === '' || about === 'background session' ? [] : [about]),
        ...(shape.rules > 0 ? [plural(shape.rules, 'rule')] : []),
      ].join(' · ');
  const found = steps.filter(step => step.name.startsWith('found')).length;
  const doing =
    below ??
    node.summary ??
    (found > 0
      ? `${found} found`
      : (node.detail ??
        lastStep?.name
          .replace(/^challenge: (\d+) .*/, '$1 to challenge')
          .replace(/^(?:fan out|compose|prepare): /, '') ??
        (node.hollow ? 'reading' : '')));
  // An agent that waits says what for in place of how far it is.
  const bar =
    node.ended === null && !isHeld(node) && agent !== undefined ? progressBar(agent, 12) : [];
  return {
    color: shape.color,
    id: node.id,
    lines: [
      [{ fg: Palette.muted, text: what }],
      ...(bar.length > 0 ? [bar] : []),
      [{ fg: node.ended === null ? Palette.text : Palette.muted, text: doing }],
    ],
    state: shownState(tree, node),
    time: timeOf(ctx, node),
    title: `${glyphOf(node)} ${isRoot ? (shownName(node).split(' · ')[0] ?? '') : shownName(node)}`,
  };
};

/**
 * Builds a reviewer's, a lens's or a refuter's box, which has two lines: what it is, and what it
 * found.
 */
const workerBox = (ctx: FrameContext, node: TreeNode): BoxSpec => {
  const box = nodeBox(ctx, node);
  return {
    ...box,
    lines: [
      [...(box.lines.at(0) ?? []), { fg: Palette.faint, text: ' · ' }, ...(box.lines.at(1) ?? [])],
      // What it found, where the box is high enough to say so.
      ...problemsFound(ctx, node).map(({ severity, title }): Segment[] => [
        {
          fg: lookup(SeverityColor, severity) ?? Palette.muted,
          text: `${GuardMarks.finding.icon} `,
        },
        { fg: Palette.text, text: title },
      ]),
    ],
  };
};

/**
 * Builds a refuter's box: its verdict, then the finding it challenged.
 */
const refuterBox = (ctx: FrameContext, node: TreeNode): BoxSpec => ({
  ...nodeBox(ctx, node),
  lines: [
    [{ fg: Palette.text, text: shownName(node).replace(/^challenge: /, '') }],
    [{ fg: Palette.muted, text: node.model ?? '' }],
    ...shownChildren(ctx.state.tree, node, ctx.display)
      .filter(child => /^(?:confirmed|refuted): /.test(child.name))
      .map((child): Segment[] => [{ fg: Palette.muted, text: shownName(child) }]),
  ],
  title: `${glyphOf(node)} ${node.summary ?? 'challenge it'}`,
});

const pendingBox = (id: string, title: string, text: string): BoxSpec => ({
  id,
  lines: [[{ fg: Palette.faint, text }]],
  state: 'queued',
  time: '',
  title,
});

/**
 * Returns the rows between two boxes of a column, more where the chart has the whole screen.
 */
const gapIn = (area: Rect): 1 | 3 => (area.h > 36 ? 3 : 1);

/**
 * Stacks boxes of one height down a column, spread over the rows there are, and returns their
 * places.
 */
const stack = (x: number, w: number, area: Rect, count: number, wanted: number): Rect[] => {
  const h = Math.max(3, Math.min(wanted, Math.floor(area.h / Math.max(1, count))));
  const room = Math.max(1, Math.floor(area.h / h));
  const shown = Math.min(count, room);
  const gap = shown > 1 ? Math.min(gapIn(area), Math.floor((area.h - shown * h) / (shown - 1))) : 0;
  const top = area.y + Math.max(0, Math.floor((area.h - (shown * h + (shown - 1) * gap)) / 2));
  return Array.from({ length: shown }, (_item, index) => ({ h, w, x, y: top + index * (h + gap) }));
};

const middle = (rect: Rect): number => rect.y + Math.floor(rect.h / 2);

const wireStyle = (live: boolean): Style => ({ fg: live ? Palette.amber : Palette.rail });

const stateWire = (state: ShownState): Style => {
  switch (state) {
    case 'done':
    case 'failed':
    case 'idle':
    case 'queued':
    case 'retrying':
      return wireStyle(false);
    case 'held':
    case 'running':
      return wireStyle(true);
  }
};

/**
 * Joins every box of one stage to every box of the next through one trunk between them.
 */
const joinStages = (
  wires: Wires,
  from: readonly Rect[],
  to: readonly Rect[],
  live: boolean,
): void => {
  for (const source of from) {
    for (const target of to) {
      wires.join(
        { x: source.x + source.w, y: middle(source) },
        { x: target.x - 1, y: middle(target) },
        source.x + source.w + 2,
        wireStyle(live),
      );
    }
  }
};

/**
 * Draws the path from the developer's session down to the node the chart branches from, and
 * returns that node's place.
 */
const drawChain = (
  grid: Grid,
  ctx: FrameContext,
  area: Rect,
  chain: readonly TreeNode[],
  wires: Wires,
): Rect => {
  const h = chain.length <= 3 ? 6 : 5;
  const gap = gapIn(area);
  const most = Math.max(1, Math.floor((area.h + gap) / (h + gap)));
  // A chain taller than the panel keeps its root and the nodes nearest the work.
  const shown =
    chain.length > most ? [...chain.slice(0, 1), ...chain.slice(chain.length - most + 1)] : chain;
  const top = area.y + Math.max(0, Math.floor((area.h - (shown.length * (h + gap) - gap)) / 2));
  const rects = shown.map(
    (_node, index): Rect => ({ h, w: area.w, x: area.x, y: top + index * (h + gap) }),
  );
  shown.forEach((node, index) => {
    const rect = rects.at(index);
    if (rect === undefined) {
      return;
    }
    drawBox(grid, ctx, rect, nodeBox(ctx, node));
    if (index > 0) {
      wires.down(
        rect.x + Math.floor(rect.w / 2),
        rect.y - gap,
        rect.y - 1,
        stateWire(shownState(ctx.state.tree, node)),
      );
    }
  });
  return rects[rects.length - 1] ?? area;
};

/**
 * Defines the fewest reviewers of a review whose findings are expected to be challenged.
 */
const FullReview = 4;

/**
 * Tells whether a review has a stage that challenges its findings. A small review has none unless a
 * refuter starts, so no stage is promised that never comes.
 */
const isChallenged = (
  children: readonly TreeNode[],
  readers: readonly TreeNode[],
  refuters: readonly TreeNode[],
): boolean => {
  const [, told = '0'] = /(\d+) reviewers/.exec(findStep(children, 'prepare')?.name ?? '') ?? [];
  return refuters.length > 0 || Math.max(readers.length, Number(told)) >= FullReview;
};

/**
 * Draws a review: the reviewers it fans out to, the refuters that challenge what they found where
 * it has any, and the one set of findings and one posted review they come back together in.
 */
const drawReview = (
  grid: Grid,
  ctx: FrameContext,
  area: Rect,
  chain: readonly TreeNode[],
  hub: TreeNode,
): void => {
  const children = shownChildren(ctx.state.tree, hub, ctx.display);
  const readers = agentsWhere(children, false);
  const refuters = agentsWhere(children, true);
  const merged = findStep(children, 'merged');
  const posted = findStep(children, 'posted');
  const wires = new Wires();
  const challenged = isChallenged(children, readers, refuters);
  const free = area.w - (challenged ? 3 : 2) * Gap;
  const chainW = Math.floor((area.w - 3 * Gap) * 0.24);
  const endW = Math.floor(free * (challenged ? 0.21 : 0.34));
  const readerW = challenged ? Math.floor(free * 0.27) : free - chainW - endW;
  const refuterW = challenged ? free - chainW - readerW - endW : 0;
  const from = drawChain(grid, ctx, { ...area, w: chainW }, chain, wires);
  const readerX = area.x + chainW + Gap;
  const refuterX = readerX + readerW + Gap;
  const endX = area.x + area.w - endW;

  const readerBoxes: readonly BoxSpec[] =
    readers.length > 0
      ? readers.map(node => workerBox(ctx, node))
      : [
          {
            ...pendingBox('readers', 'read the change', 'the diff and the rules it touches'),
            state: hub.ended === null && merged === undefined ? 'running' : 'done',
          },
        ];
  const pendingRefuters = challenged
    ? [
        pendingBox(
          'refuters',
          'challenge the findings',
          merged === undefined ? 'waits for reviewers' : 'nothing to challenge',
        ),
      ]
    : [];
  const refuterBoxes =
    refuters.length > 0 ? refuters.map(node => refuterBox(ctx, node)) : pendingRefuters;

  const place = (x: number, w: number, boxes: readonly BoxSpec[], rows: number): Rect[] => {
    const rects = stack(x, w, area, boxes.length, rows);
    rects.forEach((rect, index) => {
      const box = boxes.at(index);
      if (box !== undefined) {
        drawBox(grid, ctx, rect, box);
      }
    });
    if (rects.length < boxes.length) {
      grid.put(x, area.y + area.h - 1, `+${boxes.length - rects.length} more`, {
        fg: Palette.muted,
      });
    }
    return rects;
  };

  /* Opened full screen, every box grows to the rows its stage has, up to the fullest one. */
  const rowsFor = (boxes: readonly BoxSpec[], least: number): number =>
    Math.max(
      least,
      Math.min(
        Math.floor(area.h / boxes.length) - 1,
        Math.max(...boxes.map(box => box.lines.length)) + 3,
      ),
    );

  const readerRects = place(readerX, readerW, readerBoxes, rowsFor(readerBoxes, 4));
  const refuterRects = place(refuterX, refuterW, refuterBoxes, rowsFor(refuterBoxes, 5));

  const [, total = '?', kept = '?', dropped = ''] =
    /merged (\d+) findings? → (\d+) kept(?: \((.*)\))?/.exec(merged?.name ?? '') ?? [];
  // Two reviewers can report one problem, which is told once with how many found it.
  const found = new Map<string, { count: number; severity: string }>();
  for (const { severity, title } of [hub, ...readers].flatMap(node => problemsFound(ctx, node))) {
    found.set(title, { count: (found.get(title)?.count ?? 0) + 1, severity });
  }

  const findings = [...found].flatMap(([title, { count, severity }]): Segment[][] => {
    const refuted = refuters.some(
      node =>
        node.summary?.startsWith('refuted') === true && shownName(node).endsWith(`: ${title}`),
    );
    const color = lookup(SeverityColor, severity) ?? Palette.muted;
    return wrap(count > 1 ? `${title} ×${count}` : title, endW - 6).map(
      (text, index): Segment[] => [
        {
          fg: refuted ? Palette.faint : color,
          text: index === 0 ? `${GuardMarks.finding.icon} ` : '  ',
        },
        { fg: refuted ? Palette.faint : Palette.text, strike: refuted, text },
      ],
    );
  });
  const mergeBox: BoxSpec =
    merged === undefined
      ? {
          ...pendingBox('merge', 'merge findings', 'waits for reviewers'),
          ...(findings.length > 0 ? { lines: findings } : {}),
        }
      : {
          id: merged.id,
          lines: [
            [{ bold: true, fg: Palette.text, text: `${total} found → ${kept} kept` }],
            [{ fg: Palette.muted, text: dropped }],
            ...findings,
          ],
          state: 'done',
          time: '',
          title: 'merge findings',
        };
  const verdict = posted?.name.split(': ')[1] ?? '';
  const postedBox: BoxSpec =
    posted === undefined
      ? pendingBox('posted', 'post the review', 'one review on GitHub')
      : {
          id: posted.id,
          lines: [
            [
              {
                bold: true,
                fg: verdict.startsWith('changes')
                  ? Palette.red
                  : verdict.startsWith('approved')
                    ? Palette.green
                    : Palette.text,
                text: fit(verdict, endW - 4),
              },
            ],
            [{ fg: Palette.muted, text: 'one review on GitHub' }],
          ],
          state: 'done',
          time: '',
          title: posted.name.split(': ')[0] ?? posted.name,
        };
  // The findings gather where they are merged, so the box grows with them and the post stays below.
  const mergeH = Math.max(5, Math.min(area.h - 7, mergeBox.lines.length + 3));
  const mergeRect: Rect = {
    h: mergeH,
    w: endW,
    x: endX,
    y: area.y + Math.floor((area.h - mergeH - 7) / 2),
  };
  const postedRect: Rect = { ...mergeRect, h: 5, y: mergeRect.y + mergeH + 2 };
  drawBox(grid, ctx, mergeRect, mergeBox);
  drawBox(grid, ctx, postedRect, postedBox);
  joinStages(
    wires,
    [from],
    readerRects,
    readers.some(node => node.ended === null),
  );
  joinStages(
    wires,
    readerRects,
    refuterRects,
    refuters.some(node => node.ended === null),
  );
  joinStages(
    wires,
    challenged ? refuterRects : readerRects,
    [mergeRect],
    merged !== undefined && posted === undefined,
  );
  wires.down(
    mergeRect.x + Math.floor(mergeRect.w / 2),
    mergeRect.y + mergeRect.h,
    postedRect.y - 1,
    wireStyle(merged !== undefined && posted === undefined),
  );
  wires.draw(grid);
};

/**
 * Returns the newest of a stage's entries that fit its box, each whole unless the last one alone is
 * too long.
 */
const latestOf = (items: readonly Segment[][][], room: number): Segment[][] => {
  const fits = items.findIndex(
    (_item, index) => items.slice(index).reduce((rows, item) => rows + item.length, 0) <= room,
  );
  return fits === -1 ? (items.at(-1) ?? []).slice(0, room) : items.slice(fits).flat();
};

/**
 * Draws work that goes through stages: the path to it on the left, then each stage as a box
 * holding what it did, three to a row, the second row running back under the first.
 */
const drawStages = (
  grid: Grid,
  ctx: FrameContext,
  area: Rect,
  chain: readonly TreeNode[],
  stages: readonly WorkStage[],
): void => {
  const wires = new Wires();
  const chainW = Math.floor((area.w - 3 * Gap) * 0.24);
  const from = drawChain(grid, ctx, { ...area, w: chainW }, chain, wires);
  const x = area.x + chainW + Gap;
  const perRow = Math.min(3, stages.length);
  const rows = Math.ceil(stages.length / perRow);
  const w = Math.floor((area.x + area.w - x - (perRow - 1) * Gap) / perRow);
  const between = 2;
  /* Each box says what its stage is for, then what it did, wrapped, and all are as high as the
     fullest one, so none is drawn mostly empty. */
  const most = Math.floor((area.h - (rows - 1) * between) / rows);
  const contents = stages.map(stage => ({
    entries: stage.lines.map(line =>
      wrap(line.text, w - 6).map((text, index): Segment[] => [
        index === 0 ? markOf(line.state, ctx.display) : { text: ' ' },
        { fg: Palette.text, text: ` ${text}` },
      ]),
    ),
    purpose: wrap(stage.purpose, w - 4).map((text): Segment[] => [{ fg: Palette.muted, text }]),
  }));
  const h = Math.min(
    most,
    Math.max(
      7,
      ...contents.map(({ entries, purpose }) => purpose.length + entries.flat().length + 3),
    ),
  );
  const top = area.y + Math.floor((area.h - rows * h - (rows - 1) * between) / 2);
  const rects = stages.map((_stage, index): Rect => {
    const row = Math.floor(index / perRow);
    const column = row % 2 === 0 ? index % perRow : perRow - 1 - (index % perRow);
    return { h, w, x: x + column * (w + Gap), y: top + row * (h + between) };
  });
  stages.forEach((stage, index) => {
    const rect = rects.at(index);
    if (rect === undefined) {
      return;
    }
    const { entries = [], purpose = [] } = contents[index] ?? {};
    drawBox(grid, ctx, rect, {
      id: stage.id,
      lines: [...purpose, ...latestOf(entries, h - 3 - purpose.length)],
      state: stage.state,
      time: '',
      title: stage.title,
    });
    const wire = stateWire(stage.state);
    const before = index > 0 ? rects.at(index - 1) : undefined;
    if (before === undefined) {
      wires.join(
        { x: from.x + from.w, y: middle(from) },
        { x: rect.x - 1, y: middle(rect) },
        from.x + from.w + 2,
        wire,
      );
    } else if (before.x === rect.x) {
      wires.down(rect.x + Math.floor(w / 2), before.y + before.h, rect.y - 1, wire);
    } else if (before.x < rect.x) {
      wires.join(
        { x: before.x + w, y: middle(before) },
        { x: rect.x - 1, y: middle(rect) },
        before.x + w + 2,
        wire,
      );
    } else {
      wires.back({ x: before.x - 1, y: middle(before) }, rect.x + w, wire);
    }
  });
  wires.draw(grid);
};

/**
 * Names the work a node belongs to: the session that carries it, or the pull request its skill is
 * on.
 */
const workLabel = (path: readonly TreeNode[]): string => {
  const holder = [...path].reverse().find(node => /#\d+/.test(`${node.name} ${node.label ?? ''}`));
  return holder === undefined
    ? ''
    : (/#\d+/.exec(`${holder.label ?? ''} ${holder.name}`)?.[0] ?? '');
};

/**
 * Defines what each kind of work is called where a box has room for a word.
 */
const ShortName = {
  'code-fixer': 'fixes',
  'planned-code-writer': 'writes code',
  'pr-fixing-ci': 'fixes CI',
  'pr-merging': 'merges',
  'pr-rebasing': 'rebases',
  'pr-reviewer': 'reviews',
  'pr-watching-ci': 'watches CI',
  'prose-writer': 'writes docs',
  'test-writer': 'writes specs',
} as const satisfies Record<string, string>;

/**
 * Draws the developer's other work under way as one row of small boxes, so the chart never hides
 * that more than one thing runs.
 */
const drawOthers = (
  grid: Grid,
  ctx: FrameContext,
  area: Rect,
  hub: TreeNode | undefined,
  developer: string,
): void => {
  const { tree } = ctx.state;
  const drawn = new Set(hub === undefined ? [] : ancestry(tree, hub).map(node => node.id));
  const others = Object.values(tree.nodes)
    .filter(
      node =>
        node.developer === developer &&
        !drawn.has(node.id) &&
        node.started <= ctx.display &&
        node.ended === null &&
        flowKindOf(node) !== null &&
        // Work inside a flow already shown is part of that flow.
        !ancestry(tree, node).some(above => above.id !== node.id && flowKindOf(above) !== null),
    )
    .sort((a, b) => a.started - b.started);
  const lead = 13;
  grid.put(area.x, area.y + 1, 'ALSO RUNNING', { bold: true, fg: Palette.muted });
  if (others.length === 0) {
    grid.put(
      area.x + lead,
      area.y + 1,
      ctx.state.finished
        ? 'nothing, the run is finished'
        : hub === undefined
          ? 'nothing yet; every change takes this path'
          : 'nothing else right now',
      { fg: Palette.faint },
    );
    return;
  }
  const gap = 2;
  // Three to a row where four would cut what each one is.
  const most = area.w - lead < 124 ? 3 : 4;
  const shown = others.length > most ? others.slice(0, most - 1) : others;
  const w = Math.floor((area.w - lead - (most - 1) * gap) / most);
  shown.forEach((node, index) => {
    const x = area.x + lead + index * (w + gap);
    const state = shownState(tree, node);
    // A skill has no steps of its own, so it shows how far the agent it launched is.
    const agent = ctx.state.agents.find(
      row =>
        row.progress !== null &&
        nodeAt(tree, row.id)?.ended === null &&
        ancestry(tree, nodeAt(tree, row.id) ?? node).some(above => above.id === node.id),
    );
    const bar = agent === undefined ? [] : progressBar(agent, 4);
    const barW = bar.reduce((sum, part) => sum + width(part.text), 0);
    grid.box(x, area.y, w, 3, borderOf(state));
    const label = [
      workLabel(ancestry(tree, node)),
      lookup<string, string>(ShortName, node.name) ?? shownName(node),
    ].filter(text => text !== '');
    grid.segments(
      x + 2,
      area.y + 1,
      [
        markOf(state, ctx.display),
        { fg: Palette.text, text: ` ${fit(label.join(' '), w - 6 - barW - (barW > 0 ? 1 : 0))}` },
        ...(barW > 0 ? [{ text: ' ' }, ...bar] : []),
      ],
      w - 4,
    );
  });
  if (shown.length < others.length) {
    grid.put(
      area.x + lead + shown.length * (w + gap),
      area.y + 1,
      `+${others.length - shown.length} more`,
      { fg: Palette.muted },
    );
  }
};

/**
 * Finds the work to chart for a node: the flow the node is part of, else the newest one under it.
 */
const hubFor = (tree: WorkTree, focus: TreeNode, display: number): TreeNode | undefined => {
  const above = ancestry(tree, focus).filter(node => flowKindOf(node) !== null);
  const own = above.at(-1);
  if (own !== undefined) {
    // Watching CI is the last stage of fixing it.
    return own.name === 'pr-watching-ci' ? (above.at(-2) ?? own) : own;
  }

  const below = (node: TreeNode): TreeNode[] =>
    shownChildren(tree, node, display).flatMap(child => [child, ...below(child)]);
  return below(focus)
    .filter(node => flowKindOf(node) !== null)
    .sort(
      (a, b) => Number(a.ended !== null) - Number(b.ended !== null) || b.started - a.started,
    )[0];
};

/**
 * Draws the agents at work as a flowchart: the path to the work the tree follows, boxes joined by
 * arrows, then a review's fan-out or the stages the work goes through, under a row of what else
 * runs.
 */
export const drawFlowchart = (
  grid: Grid,
  ctx: FrameContext,
  rect: Rect,
  focus: TreeNode | undefined,
): void => {
  if (focus === undefined) {
    grid.put(rect.x, rect.y, fit('The chart grows here as agents start.', rect.w), {
      fg: Palette.muted,
    });
    return;
  }
  const { tree } = ctx.state;
  const hub = hubFor(tree, focus, ctx.display);
  drawOthers(grid, ctx, { ...rect, h: 3 }, hub, focus.developer);
  const area: Rect = { ...rect, h: rect.h - 4, y: rect.y + 4 };
  if (hub === undefined) {
    drawStages(grid, ctx, area, ancestry(tree, focus), pathAhead(ctx.isRealTime === true));
    return;
  }
  const chain = ancestry(tree, hub);
  switch (flowKindOf(hub)) {
    case 'review':
      drawReview(grid, ctx, area, chain, hub);
      return;
    case 'ci':
    case 'merge':
    case null:
    case 'rebase':
    case 'write':
      drawStages(
        grid,
        ctx,
        area,
        chain,
        stagesOf(
          tree,
          hub,
          ctx.state.agents.find(row => row.id === hub.id),
          ctx.display,
        ),
      );
  }
};
