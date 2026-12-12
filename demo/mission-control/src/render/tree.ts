import type { BoardState } from '../state.ts';
import type { TreeNode, WorkTree } from '../tree.ts';
import type { FrameContext, TreeView } from './context.ts';
import type { Rect } from './effects.ts';
import type { Grid, Segment } from './grid.ts';

import { agentCount, busy, lastTouched, runningAgents, shownState, waiting } from '../tree.ts';
import type { ShownState } from '../tree.ts';

import { segmentsWidth } from './chrome.ts';
import { fit, squeeze } from './grid.ts';
import { drawInspector } from './inspector.ts';
import { Palette, SpinnerFrames } from './theme.ts';

/**
 * Seconds a finished subtree stays open before it folds to one line.
 */
export const FoldSeconds = 5;

/**
 * Seconds a new node stays lit.
 */
const NewSeconds = 1;

/**
 * Defines the deepest level drawn with full guide lines; deeper nodes collapse their guides and show their depth.
 */
const GuideDepth = 6;

/**
 * Describes one line of the drawn tree: a node, or the rules line of the node above it.
 */
export interface TreeLine {
  folded: boolean;
  node: TreeNode;
  prefix: string;
  rules: boolean;
}

const Glyph: Record<string, string> = { agent: '●', session: '◉', skill: '◆', step: '▪' };

const Superscript = '⁰¹²³⁴⁵⁶⁷⁸⁹';

const superscript = (value: number): string =>
  [...String(value)].map(digit => Superscript[Number(digit)] ?? digit).join('');

export const glyphOf = (node: TreeNode): string =>
  node.kind === 'agent' && node.hollow ? '○' : (Glyph[node.kind] ?? '·');

/**
 * The developer a tab of the tree shows, or null for the All tab, which comes last.
 */
export const treeDeveloper = (state: BoardState, tab: number): null | string =>
  state.tree.developers[tab]?.login ?? null;

export const treeTab = (ctx: Pick<FrameContext, 'desk' | 'state'>): number => {
  const { developers } = ctx.state.tree;
  const chosen = ctx.desk.tabs.tree;
  if (chosen !== undefined) {
    return Math.max(0, Math.min(developers.length, chosen));
  }
  const auto = ctx.desk.tree.auto?.login ?? busiest(ctx.state.tree);
  return Math.max(
    0,
    developers.findIndex(developer => developer.login === auto),
  );
};

/**
 * The developer with the most agents running, the earlier one on a tie.
 */
const busiest = (tree: WorkTree): null | string => {
  let best: null | string = null;
  let most = -1;
  for (const developer of tree.developers) {
    const running = runningAgents(tree, developer.login);
    if (running > most) {
      best = developer.login;
      most = running;
    }
  }
  return best;
};

/**
 * Seconds another developer has to stay busier before the followed tree moves to them.
 */
const SteerSeconds = 3;

/**
 * Moves the developer the tree follows, slowly: off one with nothing running at once, to a busier one only once they
 * have stayed busier for a few seconds, and never while the presenter has scrolled.
 */
export const steerTree = (view: TreeView, tree: WorkTree, display: number): TreeView => {
  if (!view.follow) {
    return view;
  }
  const best = busiest(tree);
  if (best === null) {
    return view;
  }
  const current = view.auto?.login;
  if (current === undefined || !tree.developers.some(developer => developer.login === current)) {
    return { ...view, auto: { challenger: null, login: best } };
  }
  const mine = runningAgents(tree, current);
  const theirs = runningAgents(tree, best);
  if (best === current || theirs <= mine) {
    return view.auto?.challenger === null ? view : { ...view, auto: { challenger: null, login: current } };
  }
  if (mine === 0) {
    return { ...view, auto: { challenger: null, login: best } };
  }
  const challenger = view.auto?.challenger;
  if (challenger?.login !== best) {
    return { ...view, auto: { challenger: { login: best, since: display }, login: current } };
  }
  return display - challenger.since >= SteerSeconds ? { ...view, auto: { challenger: null, login: best } } : view;
};

/**
 * The tree's tabs: one a developer, with how many of their agents run now, then All.
 */
export const treeTabs = (
  ctx: Pick<FrameContext, 'display' | 'state'>,
): { bad?: boolean; label: string }[] => {
  const { tree } = ctx.state;
  const spin = spinner(ctx.display);
  return [
    ...tree.developers.map(developer => {
      const running = runningAgents(tree, developer.login);
      const root = tree.nodes[tree.roots[developer.login] ?? ''];
      const first = developer.name.split(' ')[0] ?? developer.login;
      const finished =
        root !== undefined &&
        root.children.length > 0 &&
        root.children.every(child => tree.nodes[child]?.ended !== null);
      const mark =
        running > 0
          ? ` ${spin}${running}`
          : root !== undefined && waiting(tree, root.id)
            ? ' ⏸'
            : root !== undefined && busy(tree, root.id)
              ? ` ${spin}`
              : finished
                ? ' ✓'
                : root !== undefined && root.children.length > 0
                  ? ' ·'
                  : '';
      return { label: `${first}${mark}` };
    }),
    { label: 'All' },
  ];
};

export const spinner = (display: number): string =>
  SpinnerFrames[Math.floor(display * 10) % SpinnerFrames.length]!;

/**
 * Whether a node is drawn as one folded line: a finished subtree, a few seconds after it finished, unless opened again.
 */
const isFolded = (
  tree: WorkTree,
  node: TreeNode,
  display: number,
  unfolded: readonly string[],
): boolean =>
  node.parent !== null &&
  node.kind !== 'step' &&
  node.children.length > 0 &&
  !unfolded.includes(node.id) &&
  (node.ended === null
    ? !busy(tree, node.id) && !waiting(tree, node.id) && display - lastTouched(tree, node.id) >= FoldSeconds
    : display - node.ended >= FoldSeconds || (tree.finished !== null && display >= tree.finished));

/**
 * The lines of one developer's tree, with guide lines, finished subtrees folded, and no node not yet started.
 */
export const treeLines = (
  tree: WorkTree,
  root: string | undefined,
  display: number,
  unfolded: readonly string[],
  maxDepth = Number.POSITIVE_INFINITY,
): TreeLine[] => {
  const lines: TreeLine[] = [];
  const visit = (id: string, guides: string, connector: string, depth: number): void => {
    const node = tree.nodes[id];
    if (node === undefined || node.started > display) {
      return;
    }
    const folded = isFolded(tree, node, display, unfolded);
    const prefix = depth > GuideDepth ? `┆┆ ${connector}` : `${guides}${connector}`;
    lines.push({ folded, node, prefix, rules: false });
    if (folded || depth >= maxDepth) {
      return;
    }
    const children = node.children.filter(
      child => (tree.nodes[child]?.started ?? Infinity) <= display,
    );
    const hasRules = Object.keys(node.topics).length > 0;
    const nested =
      depth === 0
        ? ''
        : depth > GuideDepth
          ? guides
          : `${guides}${connector === '└─' ? '  ' : '│ '}`;
    if (hasRules) {
      lines.push({
        folded: false,
        node,
        prefix: `${nested}${children.length === 0 ? '└─' : '├─'}`,
        rules: true,
      });
    }
    children.forEach((child, index) =>
      visit(child, nested, index === children.length - 1 ? '└─' : '├─', depth + 1),
    );
  };
  if (root !== undefined) {
    visit(root, '', '', 0);
  }
  return lines;
};

/**
 * Where the panel's window sits on the lines, and which line the cursor is on. Following, the most recently active
 * node sits in the lower third; scrolled, the window stays where it was put and keeps the cursor in view.
 */
export const treeViewport = (
  lines: readonly TreeLine[],
  view: TreeView,
  h: number,
): { active: number; cursor: number; top: number } => {
  const nodeLines = lines
    .map((line, index) => ({ index, line }))
    .filter(({ line }) => !line.rules && line.node.kind !== 'step');
  const active = nodeLines.reduce<{ index: number; touched: number }>(
    (best, { index, line }) =>
      line.node.touched >= best.touched ? { index, touched: line.node.touched } : best,
    { index: 0, touched: -Infinity },
  ).index;
  const most = Math.max(0, lines.length - h);
  if (view.follow) {
    const top = Math.max(0, Math.min(most, active - Math.floor((h * 2) / 3)));
    return { active, cursor: active, top };
  }
  const found = lines.findIndex(line => !line.rules && line.node.id === view.cursor);
  const cursor = found < 0 ? active : found;
  let top = Math.max(0, Math.min(most, view.top));
  if (cursor < top) {
    top = cursor;
  } else if (cursor >= top + h) {
    top = cursor - h + 1;
  }
  return { active, cursor, top };
};

const MarkOf: Record<ShownState, { color: string; text: string }> = {
  idle: { color: Palette.faint, text: '·' },
  done: { color: Palette.green, text: '✓' },
  failed: { color: Palette.red, text: '✗' },
  held: { color: Palette.amber, text: '⏸' },
  queued: { color: Palette.faint, text: '·' },
  retrying: { color: Palette.amber, text: '↺' },
  running: { color: Palette.amber, text: '⠋' },
};

export const markOf = (state: ShownState, display: number): Segment => {
  const mark = MarkOf[state];
  return { bold: true, fg: mark.color, text: state === 'running' ? spinner(display) : mark.text };
};

/**
 * A run-clock span as the tree prints it: 45s, 2m10, 1h04.
 */
export const span = (seconds: number): string => {
  const whole = Math.max(0, Math.round(seconds));
  if (whole < 60) {
    return `${whole}s`;
  }
  if (whole < 3600) {
    return `${Math.floor(whole / 60)}m${String(whole % 60).padStart(2, '0')}`;
  }
  return `${Math.floor(whole / 3600)}h${String(Math.floor((whole % 3600) / 60)).padStart(2, '0')}`;
};

const elapsed = (node: TreeNode, runClock: number): string =>
  span((node.endedLog ?? runClock) - node.startedLog);

const NarrowColumn = 40;

const topicsText = (topics: Record<string, number>): string =>
  Object.entries(topics)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([topic, count]) => `${topic} ×${count}`)
    .join(' · ');

/**
 * One line of the tree as segments, and the right-hand part (summary and time) drawn flush right.
 */
const lineSegments = (
  ctx: FrameContext,
  line: TreeLine,
  cursor: boolean,
): { left: Segment[]; right: Segment[] } => {
  const { node } = line;
  const tree = ctx.state.tree;
  const guide: Segment = { fg: Palette.faint, text: line.prefix };
  if (line.rules) {
    return {
      left: [
        guide,
        { fg: Palette.muted, text: '≡ ' },
        { bold: true, fg: Palette.title, text: 'rules  ' },
        { fg: Palette.text, text: topicsText(node.topics) },
      ],
      right: [],
    };
  }
  const state = shownState(tree, node);
  const fresh = ctx.display - node.started < NewSeconds && ctx.display >= node.started;
  const finished = node.ended !== null;
  const nameStyle: Segment = {
    bold: fresh || cursor || node.parent === null,
    fg: cursor ? Palette.title : finished && !fresh ? Palette.muted : Palette.text,
    text: node.name,
  };
  const deep = node.depth > GuideDepth ? superscript(node.depth) : '';
  const left: Segment[] = [
    guide,
    markOf(state, ctx.display),
    { text: ' ' },
    { fg: finished ? Palette.muted : Palette.text, text: `${glyphOf(node)}${deep} ` },
    nameStyle,
  ];
  if (node.model !== null) {
    left.push({ fg: Palette.muted, text: ` · ${node.model}` });
  }
  if (line.folded) {
    const agents = agentCount(tree, node.id);
    left.push({
      fg: Palette.muted,
      text: ` · ${node.summary ?? (node.ended === null ? 'idle' : state === 'failed' ? 'failed' : 'done')}${agents > 0 ? ` · ${agents} agent${agents === 1 ? '' : 's'}` : ''}`,
    });
  } else if (node.label !== null && node.kind !== 'agent' && !(finished && node.kind === 'skill')) {
    left.push({ fg: Palette.muted, text: ` · ${node.label}` });
  }
  if (!finished && node.detail !== null && node.kind !== 'step') {
    left.push({ fg: Palette.muted, text: ` · ${node.detail}` });
  }
  const right: Segment[] =
    node.kind === 'step'
      ? []
      : [
          ...(finished && node.summary !== null && !line.folded
            ? [{ fg: Palette.muted, text: `${node.summary} ` }]
            : []),
          { fg: Palette.faint, text: elapsed(node, ctx.runClock) },
        ];
  return { left, right };
};

/**
 * Draws a list of tree lines into a rect, from line `top`, with the cursor's line marked.
 */
const drawLines = (
  grid: Grid,
  ctx: FrameContext,
  rect: Rect,
  lines: readonly TreeLine[],
  top: number,
  cursor: null | number,
): void => {
  for (let row = 0; row < rect.h; row += 1) {
    const index = top + row;
    const line = lines[index];
    if (line === undefined) {
      break;
    }
    const y = rect.y + row;
    const here = index === cursor;
    const whole = lineSegments(ctx, line, here);
    // A narrow column (the All tab's) keeps the name and drops the label and the time, so every line says what it is.
    const narrow = rect.w < NarrowColumn && !line.rules;
    const left = narrow
      ? whole.left
          .slice(0, 5)
          .map((part, at) => (at === 4 ? { ...part, text: part.text.replace(/^issue #\d+ → /, '') } : part))
      : whole.left;
    const right = narrow ? [] : whole.right;
    const rightW = segmentsWidth(right);
    const room = rect.w - 1 - (rightW > 0 ? rightW + 1 : 0);
    grid.put(rect.x, y, here ? '▸' : ' ', { bold: true, fg: Palette.title });
    // The name carries the detail, so it gives way in the middle and the line keeps its outcome.
    grid.segments(rect.x + 1, y, squeeze(left, Math.max(0, room), 4), Math.max(0, room));
    if (rightW > 0 && rightW < rect.w - 12) {
      grid.segments(rect.x + rect.w - rightW, y, right, rightW);
    }
  }
};

/**
 * Draws the one-column minimap: the whole tree's height, the visible window as a bar, and a dot where nodes run.
 */
const drawMinimap = (
  grid: Grid,
  ctx: FrameContext,
  x: number,
  rect: Rect,
  lines: readonly TreeLine[],
  top: number,
): void => {
  const total = lines.length;
  if (total <= rect.h) {
    return;
  }
  for (let row = 0; row < rect.h; row += 1) {
    const from = Math.floor((row * total) / rect.h);
    const to = Math.max(from + 1, Math.floor(((row + 1) * total) / rect.h));
    const inWindow = from < top + rect.h && to > top;
    const running = lines
      .slice(from, to)
      .some(
        line =>
          !line.rules &&
          line.node.ended === null &&
          shownState(ctx.state.tree, line.node) === 'running' &&
          line.node.kind === 'agent',
      );
    grid.put(x, rect.y + row, running ? '●' : inWindow ? '┃' : '┆', {
      bold: running || inWindow,
      fg: running ? Palette.amber : inWindow ? Palette.text : Palette.faint,
    });
  }
};

/**
 * Draws the work tree panel's body: the selected developer's tree, or every developer's top levels side by side.
 */
export const drawTree = (grid: Grid, ctx: FrameContext, rect: Rect, selecting: boolean): void => {
  const { tree } = ctx.state;
  if (tree.developers.length === 0) {
    grid.put(rect.x, rect.y, fit('The tree grows here as the run starts its sessions.', rect.w), {
      fg: Palette.muted,
    });
    return;
  }
  const developer = treeDeveloper(ctx.state, treeTab(ctx));
  if (developer === null) {
    drawAll(grid, ctx, rect);
    return;
  }
  const lines = treeLines(tree, tree.roots[developer], ctx.display, ctx.desk.tree.unfolded);
  const body: Rect = { ...rect, w: rect.w - 2 };
  const { cursor, top } = treeViewport(lines, ctx.desk.tree, body.h);
  drawLines(grid, ctx, body, lines, top, selecting ? cursor : null);
  drawMinimap(grid, ctx, rect.x + rect.w - 1, body, lines, top);
};

/**
 * Draws the All tab: each developer's orchestrator and the two levels under it, in columns.
 */
const drawAll = (grid: Grid, ctx: FrameContext, rect: Rect): void => {
  const { tree } = ctx.state;
  const count = tree.developers.length;
  const colW = Math.floor((rect.w - (count - 1)) / count);
  tree.developers.forEach((developer, index) => {
    const x = rect.x + index * (colW + 1);
    const lines = treeLines(
      tree,
      tree.roots[developer.login],
      ctx.display,
      ctx.desk.tree.unfolded,
      2,
    ).filter(line => !line.rules);
    const column: Rect = { h: rect.h, w: colW, x, y: rect.y };
    const top = Math.max(0, lines.length - rect.h);
    drawLines(grid, ctx, column, lines, top, null);
    if (index > 0) {
      for (let row = 0; row < rect.h; row += 1) {
        grid.put(x - 1, rect.y + row, '│', { fg: Palette.faint });
      }
    }
  });
};

/**
 * The node lines a developer's tab offers the cursor, for the keys.
 */
export const selectableLines = (
  ctx: Pick<FrameContext, 'desk' | 'display' | 'state'>,
): TreeLine[] => {
  const { tree } = ctx.state;
  const developer = treeDeveloper(ctx.state, treeTab(ctx));
  return developer === null
    ? []
    : treeLines(tree, tree.roots[developer], ctx.display, ctx.desk.tree.unfolded);
};

/**
 * The node the cursor is on, followed or picked.
 */
export const cursorNode = (
  ctx: Pick<FrameContext, 'desk' | 'display' | 'state'>,
  h: number,
): TreeNode | undefined => {
  const lines = selectableLines(ctx);
  const { cursor } = treeViewport(lines, ctx.desk.tree, h);
  return lines[cursor]?.node;
};

const ancestry = (tree: WorkTree, node: TreeNode): TreeNode[] => {
  const chain: TreeNode[] = [];
  let at: TreeNode | undefined = node;
  while (at !== undefined) {
    chain.unshift(at);
    at = at.parent === null ? undefined : tree.nodes[at.parent];
  }
  return chain;
};

/**
 * Draws a node's detail: where it sits, what it is, its rules, its steps and what it started, and for an agent the
 * agent's own record beside them.
 */
export const drawNodeDetail = (
  grid: Grid,
  ctx: FrameContext,
  rect: Rect,
  picked: TreeNode | undefined,
): void => {
  // A step is read in the node it belongs to, where the steps around it show too.
  const node =
    picked?.kind === 'step' && picked.parent !== null
      ? ctx.state.tree.nodes[picked.parent]
      : picked;
  if (node === undefined) {
    grid.put(rect.x, rect.y, fit('Nothing is selected yet.', rect.w), { fg: Palette.muted });
    return;
  }
  const { tree } = ctx.state;
  const agent =
    node.kind === 'agent' ? ctx.state.agents.find(row => row.id === node.id) : undefined;
  const leftW = agent === undefined ? rect.w : Math.max(40, Math.floor(rect.w * 0.5));
  let y = rect.y;
  const last = rect.y + rect.h - 1;
  const line = (parts: Segment[]): void => {
    if (y <= last) {
      grid.segments(rect.x, y, parts, leftW - 2);
      y += 1;
    }
  };
  const chain = ancestry(tree, node);
  line(
    chain.flatMap((step, index): Segment[] => [
      ...(index > 0 ? [{ fg: Palette.faint, text: ' › ' }] : []),
      {
        bold: index === chain.length - 1,
        fg: index === chain.length - 1 ? Palette.title : Palette.muted,
        text: step.name,
      },
    ]),
  );
  line([]);
  const state = shownState(tree, node);
  const fact = (label: string, value: Segment[]): void =>
    line([{ fg: Palette.title, text: label.padEnd(10) }, ...value]);
  fact('is', [
    { text: `${glyphOf(node)} ` },
    { fg: Palette.text, text: KindName[node.kind] ?? node.kind },
  ]);
  fact('state', [
    markOf(state, ctx.display),
    { fg: Palette.text, text: ` ${state}` },
    { fg: Palette.muted, text: ` · ${elapsed(node, ctx.runClock)}` },
  ]);
  if (node.model !== null) {
    fact('model', [{ fg: Palette.text, text: node.model }]);
  }
  if (node.label !== null) {
    fact('on', [{ fg: Palette.text, text: node.label }]);
  }
  if (node.summary !== null) {
    fact('result', [{ fg: Palette.text, text: node.summary }]);
  }
  if (Object.keys(node.topics).length > 0) {
    fact('rules', [{ fg: Palette.text, text: topicsText(node.topics) }]);
  }
  const children = node.children
    .map(id => tree.nodes[id]!)
    .filter(child => child.started <= ctx.display);
  const steps = children.filter(child => child.kind === 'step');
  const started = children.filter(child => child.kind !== 'step');
  if (steps.length > 0) {
    line([]);
    line([{ bold: true, fg: Palette.title, text: 'STEPS' }]);
    for (const child of steps) {
      line([
        markOf(child.state, ctx.display),
        { text: ' ' },
        { fg: Palette.text, text: child.name },
      ]);
    }
  }
  if (started.length > 0) {
    line([]);
    line([{ bold: true, fg: Palette.title, text: 'STARTED' }]);
    for (const child of started) {
      line([
        markOf(shownState(tree, child), ctx.display),
        { text: ` ${glyphOf(child)} ` },
        { fg: Palette.text, text: child.name },
        ...(child.model === null ? [] : [{ fg: Palette.muted, text: ` · ${child.model}` }]),
        { fg: Palette.muted, text: ` · ${elapsed(child, ctx.runClock)}` },
      ]);
    }
  }
  if (agent !== undefined) {
    for (let row = rect.y; row <= last; row += 1) {
      grid.put(rect.x + leftW - 1, row, '│', { fg: Palette.faint });
    }
    drawInspector(
      grid,
      ctx,
      { h: rect.h, w: rect.w - leftW - 1, x: rect.x + leftW + 1, y: rect.y },
      agent,
    );
  }
};

const KindName: Record<string, string> = {
  agent: 'an agent',
  session: 'a session',
  skill: 'a skill',
  step: 'a step',
};
