import type { BoardState } from '../state.ts';
import type { FrameContext, TreeView } from './context.ts';
import type { Rect } from './effects.ts';
import type { Grid, Segment } from './grid.ts';
import type { ShownState, TreeNode, WorkTree } from '../tree.ts';

import { numberOf } from '../agents-view/links.ts';
import { nodeAt, rootAt } from '../flow.ts';
import { isSettled } from '../outcome.ts';
import { agentCount, busy, lastTouched, runningAgents, shownState, waiting } from '../tree.ts';
import { plainStep, plural } from '../words.ts';

import { segmentsWidth } from './chrome.ts';
import { treeBodyHeight } from './desk.ts';
import { clip, fit, squeeze, width } from './grid.ts';
import { drawInspector } from './inspector.ts';
import { KindMarks, markedName } from './marks.ts';
import { developerColor, Palette, span, SpinnerFrames } from './theme.ts';

/**
 * Seconds a finished subtree stays open before it folds to one line.
 */
export const FoldSeconds = 5;

/**
 * Seconds a new node stays lit.
 */
const NewSeconds = 1;

/**
 * Defines the deepest level drawn with full guide lines; deeper nodes collapse their guides and
 * show their depth.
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

const Glyph = {
  agent: KindMarks.agent.icon,
  session: KindMarks.session.icon,
  skill: KindMarks.skill.icon,
  step: '▪',
} as const satisfies Record<TreeNode['kind'], string>;

const Superscript = '⁰¹²³⁴⁵⁶⁷⁸⁹';

const superscript = (value: number): string =>
  [...String(value)].map(digit => Superscript[Number(digit)] ?? digit).join('');

export const glyphOf = ({ kind }: TreeNode): string => Glyph[kind];

/**
 * Returns the hue of a node's mark: its kind's, or its developer's for a session.
 */
const markColor = (ctx: FrameContext, { developer, kind }: TreeNode): string =>
  ({
    agent: KindMarks.agent.style.fg,
    session: developerColor(ctx.state, developer),
    skill: KindMarks.skill.style.fg,
    step: Palette.text,
  })[kind];

/**
 * Defines the agent types whose work is reading, never writing, so the rules they load are a count
 * on their own line and the topics stay for the writers, whose writes the gate holds on them.
 */
const ReaderAgents: ReadonlySet<string> = new Set([
  'pr-finding-refuter',
  'pr-lens-reviewer',
  'pr-reviewer',
  'pr-rule-reviewer',
]);

/**
 * Defines the review agents whose label names their role in the fan-out (a lens, a rule slice,
 * the tests, a finding to refute), which tells them apart where their shared type would not.
 */
const RoleAgents: ReadonlySet<string> = new Set([
  'pr-finding-refuter',
  'pr-lens-reviewer',
  'pr-rule-reviewer',
]);

/**
 * Returns whether a node only reads, so its rules fold into its own line.
 */
export const readsOnly = (node: TreeNode): boolean => {
  switch (node.kind) {
    case 'agent':
      return ReaderAgents.has(node.name);
    case 'session':
    case 'skill':
    case 'step':
      return false;
  }
};

/**
 * Returns the name a node is drawn by: a review agent's role where the log names one, else its own
 * name.
 */
export const shownName = (node: TreeNode): string => {
  switch (node.kind) {
    case 'agent':
      /* The rules a slice holds are counted on the line itself, so the role keeps only its name
         ("rules A"), and a lens is named by what it reads for. The review it is under names the
         pull request. */
      return RoleAgents.has(node.name) && node.label !== null && node.label !== ''
        ? plainStep(node.label.split(' · ')[0] ?? node.label)
            .replace(/^lens: /, '')
            .replace(/^PR #?\d+: (.)/i, (_opening, first: string) => first.toUpperCase())
        : node.name;
    case 'session':
    case 'skill':
      return node.name;
    case 'step':
      return plainStep(node.name);
  }
};

/**
 * Counts how many rules a node loaded, across its topics.
 */
export const rulesLoaded = (node: TreeNode): number =>
  Object.values(node.topics).reduce((sum, count) => sum + count, 0);

/**
 * The developer a tab of the tree shows, or null for the All tab, which comes last.
 */
export const treeDeveloper = (state: BoardState, tab: number): null | string =>
  state.tree.developers[tab]?.login ?? null;

/**
 * Returns the tab the tree is on: every developer side by side until the presenter picks one.
 */
export const treeTab = ({ desk, state }: Pick<FrameContext, 'desk' | 'state'>): number => {
  const { length } = state.tree.developers;
  return Math.max(0, Math.min(length, desk.tabs.tree ?? (length === 1 ? 0 : length)));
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
      const root = nodeAt(tree, rootAt(tree, developer.login) ?? '');
      const first = developer.name.split(' ')[0] ?? developer.login;
      const finished =
        root !== undefined &&
        root.children.length > 0 &&
        root.children.every(child => nodeAt(tree, child)?.ended !== null);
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
  SpinnerFrames.at(Math.floor(display * 10) % SpinnerFrames.length) ?? SpinnerFrames[0];

/**
 * Returns whether a finished subtree may fold: it has children, it has not been opened again,
 * nothing in it runs or waits, and it finished a few seconds ago, so a subtree never folds the
 * moment it ends.
 */
const mayFold = (
  tree: WorkTree,
  node: TreeNode,
  display: number,
  unfolded: readonly string[],
): boolean =>
  node.parent !== null &&
  node.kind !== 'step' &&
  node.children.length > 0 &&
  !unfolded.includes(node.id) &&
  !busy(tree, node.id) &&
  !waiting(tree, node.id) &&
  (node.ended === null
    ? display - lastTouched(tree, node.id) >= FoldSeconds
    : display - node.ended >= FoldSeconds || (tree.finished !== null && display >= tree.finished));

/**
 * Defines how a tree's lines are laid out: how deep they go, whether each node's rules line shows,
 * and the rows they have.
 */
export interface TreeLayout {
  maxDepth?: number;
  /**
   * The rows the lines have. Finished subtrees fold, oldest first, only while the lines would
   * overflow them, so a sparse moment shows finished work in full and a busy one keeps to the live
   * work.
   */
  room: number;
  rules?: boolean;
  /**
   * True once the run is at rest, when folded work opens again for as long as the lines fit.
   */
  settled?: boolean;
  /**
   * Whether each node's steps have lines of their own. They do unless this says not.
   */
  steps?: boolean;
}

/**
 * Returns the lines of one developer's tree, with guide lines, no node not yet started, and as few
 * finished subtrees folded as fit the room.
 */
export const treeLines = (
  tree: WorkTree,
  root: string | undefined,
  display: number,
  unfolded: readonly string[],
  layout: TreeLayout,
): TreeLine[] => {
  const maxDepth = layout.maxDepth ?? Number.POSITIVE_INFINITY;
  const withRules = layout.rules ?? true;

  const draw = (folded: ReadonlySet<string>): { candidates: TreeNode[]; lines: TreeLine[] } => {
    const lines: TreeLine[] = [];
    const candidates: TreeNode[] = [];

    const visit = (id: string, guides: string, connector: string, depth: number): void => {
      const node = nodeAt(tree, id);
      if (node === undefined || node.started > display) {
        return;
      }
      const isFolded = folded.has(node.id);
      const prefix = depth > GuideDepth ? `┆┆ ${connector}` : `${guides}${connector}`;
      lines.push({ folded: isFolded, node, prefix, rules: false });
      if (isFolded || depth >= maxDepth) {
        return;
      }
      if (mayFold(tree, node, display, unfolded)) {
        candidates.push(node);
      }
      const children = node.children.filter(childId => {
        const child = nodeAt(tree, childId);
        if (child === undefined || child.started > display) {
          return false;
        }
        switch (child.kind) {
          case 'agent':
          case 'session':
          case 'skill':
            return true;
          case 'step':
            return layout.steps !== false;
        }
      });
      const nested =
        depth === 0
          ? ''
          : depth > GuideDepth
            ? guides
            : `${guides}${connector === '└─' ? '  ' : '│ '}`;
      if (withRules && !readsOnly(node) && Object.keys(node.topics).length > 0) {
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
    return { candidates, lines };
  };

  const folded = new Set<string>();
  let shown = draw(folded);
  /* Folds the subtree that finished longest ago until the lines fit; one that still overflows when
     all are folded scrolls, as before. */
  while (shown.lines.length > layout.room && shown.candidates.length > 0) {
    /* What is inside a finished subtree folds before the subtree itself, so finished work gives up
       its detail first and goes down to one line only where that is not enough. */
    const around = new Set(
      shown.candidates.flatMap(node => ancestry(tree, node).slice(0, -1)).map(node => node.id),
    );
    const innermost = shown.candidates.filter(node => !around.has(node.id));
    const oldest = innermost.reduce((best, node) =>
      (node.ended ?? lastTouched(tree, node.id)) < (best.ended ?? lastTouched(tree, best.id))
        ? node
        : best,
    );
    folded.add(oldest.id);
    shown = draw(folded);
  }
  if (layout.settled === true) {
    // Folding the last subtree can free more rows than were needed, so what fits opens again.
    for (const id of [...folded]) {
      folded.delete(id);
      const opened = draw(folded);
      if (opened.lines.length > layout.room) {
        folded.add(id);
      } else {
        shown = opened;
      }
    }
  }
  return shown.lines;
};

/**
 * Defines the display seconds a finished branch stays followed, so its result is read before the
 * next one.
 */
const HoldSeconds = 1.5;

/**
 * Defines the skills that do their work in the session itself, with no agent to follow.
 */
const WorkingSkills: ReadonlySet<string> = new Set([
  'pr-fixing-ci',
  'pr-merging',
  'pr-rebasing',
  'pr-watching-ci',
]);

const isFollowable = (node: TreeNode): boolean => {
  switch (node.kind) {
    case 'agent':
      return !node.hollow;
    case 'session':
    case 'skill':
    case 'step':
      return WorkingSkills.has(node.name);
  }
};

/**
 * Picks the agent the tree and the flowchart follow: of those a developer runs, one that fanned out
 * to agents of its own before one working alone, and the one that started first. It stays the one
 * followed until it ends, so the view never hops between branches running at once.
 */
export const followedAgent = (
  tree: WorkTree,
  developer: string,
  display: number,
): TreeNode | undefined => {
  const agents = Object.values(tree.nodes).filter(
    node => isFollowable(node) && node.developer === developer && node.started <= display,
  );

  const fansOut = (node: TreeNode): boolean =>
    node.children.some(child => {
      switch (nodeAt(tree, child)?.kind) {
        case 'agent':
          return true;
        case 'session':
        case 'skill':
        case 'step':
        case undefined:
          return false;
      }
    });
  return (
    agents
      .filter(
        node =>
          tree.finished === null && (node.ended === null || display - node.ended < HoldSeconds),
      )
      .sort((a, b) => Number(fansOut(b)) - Number(fansOut(a)) || a.started - b.started)
      .at(0) ??
    /* With nothing running, the last work stays up; a finished run closes on its last review, the
       fullest chart it has. */
    [...agents]
      .sort(
        (a, b) =>
          (tree.finished === null ? 0 : Number(fansOut(b)) - Number(fansOut(a))) ||
          (b.ended ?? 0) - (a.ended ?? 0),
      )
      .at(0)
  );
};

/**
 * Finds the agent the panels follow for the developer whose tree is shown.
 */
export const followedIn = (ctx: TreeContext): TreeNode | undefined => {
  const developer = treeDeveloper(ctx.state, treeTab(ctx));
  return developer === null ? undefined : followedAgent(ctx.state.tree, developer, ctx.display);
};

/**
 * Returns where the panel's window sits on the lines, and which line the cursor is on. Following,
 * the most recently active node sits in the lower third; scrolled, the window stays where it was
 * put and keeps the cursor in view.
 */
export const treeViewport = (
  lines: readonly TreeLine[],
  view: TreeView,
  h: number,
  followed?: TreeNode,
): { active: number; cursor: number; top: number } => {
  const candidates = lines
    .map((line, index) => ({ index, line }))
    .filter(({ line }) => !line.rules && line.node.kind !== 'step');
  // Following stays inside the branch the flowchart draws, so the two never show different work.
  const branch =
    followed === undefined
      ? []
      : candidates.filter(
          ({ line }) => line.node.id === followed.id || followed.children.includes(line.node.id),
        );
  const nodeLines = branch.length > 0 ? branch : candidates;
  const { index: active } = nodeLines.reduce<{ index: number; touched: number }>(
    (best, { index, line }) =>
      line.node.touched >= best.touched ? { index, touched: line.node.touched } : best,
    { index: 0, touched: -Infinity },
  );
  /* A tree taller than the panel gives its first row to the breadcrumb of the lines scrolled off
     above. */
  const rows = lines.length > h ? Math.max(1, h - 1) : h;
  const most = Math.max(0, lines.length - rows);
  if (view.follow) {
    return {
      active,
      cursor: active,
      top: Math.max(0, Math.min(most, active - Math.floor((rows * 2) / 3))),
    };
  }
  const found = lines.findIndex(line => !line.rules && line.node.id === view.cursor);
  const cursor = found < 0 ? active : found;
  let top = Math.max(0, Math.min(most, view.top));
  if (cursor < top) {
    top = cursor;
  } else if (cursor >= top + rows) {
    top = cursor - rows + 1;
  }
  return { active, cursor, top };
};

const MarkOf: Record<ShownState, { color: string; text: string }> = {
  done: { color: Palette.green, text: '✓' },
  failed: { color: Palette.red, text: '✗' },
  held: { color: Palette.amber, text: '⏸' },
  idle: { color: Palette.faint, text: '·' },
  queued: { color: Palette.faint, text: '·' },
  retrying: { color: Palette.amber, text: '↺' },
  running: { color: Palette.amber, text: '⠋' },
};

const FinishedWord = {
  done: 'done',
  failed: 'failed',
  held: 'done',
  idle: 'done',
  queued: 'done',
  retrying: 'done',
  running: 'done',
} as const satisfies Record<ShownState, string>;

export const markOf = (state: ShownState, display: number): Segment => {
  const mark = MarkOf[state];
  return { bold: true, fg: mark.color, text: state === 'running' ? spinner(display) : mark.text };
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
 * Returns what a line ends on: what a finished node came to, unless its folded line says it
 * already, and the time it took. A step has neither.
 */
const endOf = (
  ctx: FrameContext,
  { folded, node }: TreeLine,
): { summary: string; time: string } => {
  switch (node.kind) {
    case 'agent':
    case 'session':
    case 'skill':
      return {
        summary: node.ended === null || folded ? '' : (node.summary ?? ''),
        time: elapsed(node, ctx.runClock),
      };
    case 'step':
      return { summary: '', time: '' };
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
 * Returns a label without the number it opens on, where what is around its node gives the same one.
 */
const withoutNumber = (label: string, around: number | undefined): string =>
  label.replace(/^(?:PR|Issue) #?(\d+): (.)/i, (opening, number: string, first: string) =>
    Number(number) === around ? first.toUpperCase() : opening,
  );

/**
 * Returns what a node works on, in plain words, or nothing where the log does not say.
 */
export const targetOf = (tree: WorkTree, node: TreeNode): string => {
  const around = ancestry(tree, node)
    .slice(0, -1)
    .map(numberOf)
    .findLast(number => number !== null);
  if (node.label !== null && !node.name.endsWith(node.label)) {
    const label = withoutNumber(labelOf(node, node.label), around);
    if (label !== '') {
      return label;
    }
  }
  switch (node.kind) {
    case 'agent':
    case 'skill': {
      // An agent given no label works on what the session or the skill around it does.
      return around === undefined ? '' : `#${around}`;
    }
    case 'session':
    case 'step':
      return '';
  }
};

/**
 * Returns one line of the tree: its words as segments, what a finished node came to, and the time
 * it took, which is drawn flush right.
 */
const lineSegments = (
  ctx: FrameContext,
  line: TreeLine,
  cursor: boolean,
): { left: Segment[]; summary: string; time: string } => {
  const { node } = line;
  const tree = ctx.state.tree;
  const guide: Segment = { fg: Palette.faint, text: line.prefix };
  if (line.rules) {
    return {
      left: [
        guide,
        ...markedName('rule', 'rules  '),
        { fg: Palette.text, text: topicsText(node.topics) },
      ],
      summary: '',
      time: '',
    };
  }
  const state = shownState(tree, node);
  const fresh = ctx.display - node.started < NewSeconds && ctx.display >= node.started;
  const finished = node.ended !== null;
  const nameStyle: Segment = {
    bold: fresh || cursor || node.parent === null,
    fg: cursor ? Palette.title : finished && !fresh ? Palette.muted : Palette.text,
    text: shownName(node),
  };
  const deep = node.depth > GuideDepth ? superscript(node.depth) : '';
  const left: Segment[] = [
    guide,
    markOf(state, ctx.display),
    { text: ' ' },
    { fg: finished ? Palette.muted : markColor(ctx, node), text: `${glyphOf(node)}${deep} ` },
    nameStyle,
  ];
  if (node.model !== null) {
    left.push({ fg: Palette.muted, text: ` · ${node.model}` });
  }
  const loaded = readsOnly(node) ? rulesLoaded(node) : 0;
  if (loaded > 0) {
    left.push({ fg: Palette.muted, text: ` · ${plural(loaded, 'rule')}` });
  }
  if (line.folded) {
    // The agents under it, since an agent's own line already stands for itself.
    const agents = node.children.reduce((sum, child) => sum + agentCount(tree, child), 0);
    const outcome = node.ended === null && tree.finished === null ? 'idle' : FinishedWord[state];
    left.push({
      fg: Palette.muted,
      text: ` · ${node.summary ?? outcome}${agents > 0 ? ` · ${plural(agents, 'agent')}` : ''}`,
    });
  } else if (
    node.label !== null &&
    node.kind !== 'agent' &&
    !(finished && node.kind === 'skill') &&
    /* A label the name already says ("Nick · orchestrator", labelled orchestrator) is not said
       twice. */
    !node.name.endsWith(node.label)
  ) {
    const target = targetOf(tree, node);
    if (target !== '') {
      left.push({ fg: Palette.muted, text: ` · ${target}` });
    }
  }
  if (!finished && node.detail !== null && node.kind !== 'step') {
    left.push({ fg: Palette.muted, text: ` · ${node.detail}` });
  }
  return { left, ...endOf(ctx, line) };
};

/**
 * Defines which of a tree line's words is the name, after its guide, its mark and its shape.
 */
const NameAt = 4;

/**
 * Defines what a tree line says beside the name that can go before the name is cut, the least
 * needed first.
 */
const Asides = [
  /^ · \d+ rules?$/,
  /^ · background session$/,
  /^ · (?:haiku|opus|sonnet)$/,
] as const;

/**
 * Returns a line's words without the asides it has no room for, and with what is left after the
 * name held to half the row, since a real agent's words can be any length and the name has to stay.
 */
const withRoom = (parts: Segment[], room: number, half: number): Segment[] => {
  const kept = Asides.reduce(
    (rest, aside) =>
      segmentsWidth(rest) > room ? rest.filter(({ text }) => !aside.test(text)) : rest,
    parts,
  );
  return segmentsWidth(kept) > room
    ? kept.map((part, at) => (at > NameAt ? { ...part, text: clip(part.text, half) } : part))
    : kept;
};

/**
 * Returns what a finished node came to beside its time: whole where the row has room for it, else
 * cut to the room its name leaves, and never to less than half the row.
 */
const outcomeParts = (
  summary: string,
  time: string,
  { half, spare }: { half: number; spare: number },
): Segment[] => [
  ...(summary === ''
    ? []
    : [{ fg: Palette.muted, text: `${clip(summary, Math.max(half, spare))} ` }]),
  ...(time === '' ? [] : [{ fg: Palette.faint, text: time }]),
];

/**
 * Draws a list of tree lines into a rect, from line `top`, with the cursor's line marked.
 */
export const drawLines = (
  grid: Grid,
  ctx: FrameContext,
  rect: Rect,
  lines: readonly TreeLine[],
  top: number,
  cursor: null | number,
): void => {
  for (let row = 0; row < rect.h; row += 1) {
    const index = top + row;
    const line = lines.at(index);
    if (line === undefined) {
      break;
    }
    const y = rect.y + row;
    const here = index === cursor;
    const whole = lineSegments(ctx, line, here);
    /* A narrow column (the All tab's) keeps the name and drops the label and the time, so every
       line says what it is. */
    const narrow = rect.w < NarrowColumn && !line.rules;
    const named = narrow
      ? whole.left
          .slice(0, NameAt + 1)
          .map((part, at) =>
            at === NameAt ? { ...part, text: part.text.replace(/^issue #\d+ → /, '') } : part,
          )
      : whole.left;
    const half = Math.floor(rect.w / 2);
    const right = narrow
      ? []
      : outcomeParts(whole.summary, whole.time, {
          half,
          spare: rect.w - segmentsWidth(named) - width(whole.time) - 3,
        });
    const rightW = segmentsWidth(right);
    const room = rect.w - 1 - (rightW > 0 ? rightW + 1 : 0);
    const left = withRoom(named, room, half);
    grid.put(rect.x, y, here ? '▸' : ' ', { bold: true, fg: Palette.title });
    // The name carries the detail, so it gives way in the middle and the line keeps its outcome.
    grid.segments(rect.x + 1, y, squeeze(left, Math.max(0, room), NameAt), Math.max(0, room));
    if (rightW > 0 && rightW < rect.w - 12) {
      grid.segments(rect.x + rect.w - rightW, y, right, rightW);
    }
  }
};

/**
 * Draws the one-column minimap: the whole tree's height, the visible window as a bar, and a dot
 * where nodes run.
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
 * Draws the work tree panel's body: the selected developer's tree, or every developer's top
 * levels side by side.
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
  const lines = treeLines(tree, tree.roots[developer], ctx.display, ctx.desk.tree.unfolded, {
    room: treeRoom(ctx),
    settled: isSettled(ctx.state),
  });
  const body: Rect = { ...rect, w: rect.w - 2 };
  const { cursor, top } = treeViewport(lines, ctx.desk.tree, body.h, followedIn(ctx));
  const first = lines.at(top);
  if (top === 0 || first === undefined) {
    drawLines(grid, ctx, body, lines, top, selecting ? cursor : null);
  } else {
    drawBreadcrumb(grid, ctx, { ...body, h: 1 }, first.node);
    drawLines(
      grid,
      ctx,
      { ...body, h: body.h - 1, y: body.y + 1 },
      lines,
      top,
      selecting ? cursor : null,
    );
  }
  drawMinimap(grid, ctx, rect.x + rect.w - 1, body, lines, top);
};

const skillLabelOf = (node: TreeNode): Segment[] => {
  switch (node.kind) {
    case 'agent':
    case 'session':
    case 'step':
      return [];
    case 'skill':
      return node.label === null ? [] : [{ fg: Palette.muted, text: ` ${node.label}` }];
  }
};

/**
 * Draws the path from the developer's root down to the first line in view, pinned over a tree
 * scrolled past its top, so the work in view always says whose it is and what it sits under.
 */
const drawBreadcrumb = (grid: Grid, ctx: FrameContext, rect: Rect, first: TreeNode): void => {
  const chain = ancestry(ctx.state.tree, first).slice(0, -1);
  const path = chain.length === 0 ? [first] : chain;
  const separator: Segment = { fg: Palette.faint, text: ' › ' };
  const named = path.map((node, index): Segment[] => [
    { fg: Palette.muted, text: `${glyphOf(node)} ` },
    { bold: index === 0, fg: Palette.title, text: shownName(node) },
  ]);

  const joined = (names: readonly Segment[][]): Segment[] => [
    { fg: Palette.faint, text: '↑ ' },
    ...names.flatMap((name, index) => (index > 0 ? [separator, ...name] : name)),
  ];

  /* What does not fit gives way from the middle: first what each skill was asked, then the levels
     under the developer, so the line always ends on the one the work in view sits under. */
  const parts =
    [
      joined(path.map((node, index) => [...(named[index] ?? []), ...skillLabelOf(node)])),
      joined(named),
      ...named
        .slice(2)
        .map((_name, dropped) =>
          joined([
            ...named.slice(0, 1),
            [{ fg: Palette.faint, text: '…' }],
            ...named.slice(dropped + 2),
          ]),
        ),
    ].find(candidate => candidate.reduce((sum, part) => sum + width(part.text), 0) <= rect.w - 1) ??
    joined(named.slice(-1));
  grid.put(rect.x, rect.y, ' '.repeat(rect.w));
  grid.segments(rect.x + 1, rect.y, parts, rect.w - 1);
};

/**
 * Defines what the tree's lines depend on: the run, the desk, and the screen size that sets the
 * tree's rows.
 */
export type TreeContext = Pick<FrameContext, 'cols' | 'desk' | 'display' | 'rows' | 'state'>;

/**
 * Returns the rows a developer's tree has in the grid, which decide how much finished work folds.
 * The keys and the drawing use the same rows, so the cursor and the lines agree.
 */
const treeRoom = (ctx: Pick<FrameContext, 'cols' | 'rows'>): number =>
  treeBodyHeight(ctx.cols, ctx.rows);

/**
 * Defines the depths the All tab tries in turn, deepest first, down to the orchestrator and the
 * two levels under it.
 */
const AllDepths: readonly number[] = [Number.POSITIVE_INFINITY, 5, 4, 3, 2];

/**
 * Draws the All tab: each developer's tree in a column, as deep as the column has room for, two
 * levels at least.
 */
const drawAll = (grid: Grid, ctx: FrameContext, rect: Rect): void => {
  const { tree } = ctx.state;
  const count = tree.developers.length;
  const colW = Math.floor((rect.w - (count - 1)) / count);
  tree.developers.forEach((developer, index) => {
    const x = rect.x + index * (colW + 1);

    /* Each column goes as deep as its room allows, so a quiet moment shows agents and steps and a
       busy one keeps to the sessions and their skills. */
    const at = (maxDepth: number, rules = false): TreeLine[] =>
      treeLines(tree, tree.roots[developer.login], ctx.display, ctx.desk.tree.unfolded, {
        maxDepth,
        room: rect.h,
        rules,
        settled: isSettled(ctx.state),
      });

    const lines =
      [at(Number.POSITIVE_INFINITY, true), ...AllDepths.map(depth => at(depth))].find(
        candidate => candidate.length <= rect.h,
      ) ?? at(AllDepths.at(-1) ?? 0);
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
export const selectableLines = (ctx: TreeContext): TreeLine[] => {
  const { tree } = ctx.state;
  const developer = treeDeveloper(ctx.state, treeTab(ctx));
  return developer === null
    ? []
    : treeLines(tree, tree.roots[developer], ctx.display, ctx.desk.tree.unfolded, {
        room: treeRoom(ctx),
        settled: isSettled(ctx.state),
      });
};

/**
 * The node the cursor is on, followed or picked.
 */
export const cursorNode = (ctx: TreeContext, h: number): TreeNode | undefined => {
  const lines = selectableLines(ctx);
  const { cursor } = treeViewport(lines, ctx.desk.tree, h, followedIn(ctx));
  return lines[cursor]?.node;
};

export const ancestry = (tree: WorkTree, node: TreeNode): TreeNode[] => {
  const chain: TreeNode[] = [];
  let at: TreeNode | undefined = node;
  while (at !== undefined) {
    chain.unshift(at);
    at = at.parent === null ? undefined : tree.nodes[at.parent];
  }
  return chain;
};

/**
 * Draws a node's detail: where it sits, what it is, its rules, its steps and what it started, and
 * for an agent the agent's own record beside them.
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
        text: shownName(step),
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
    .flatMap(id => nodeAt(tree, id) ?? [])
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
        { fg: Palette.text, text: plainStep(child.name) },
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
        { fg: Palette.text, text: shownName(child) },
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
