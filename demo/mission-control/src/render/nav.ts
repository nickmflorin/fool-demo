import type { BoardState } from '../state.ts';
import type { Desk, DeskLevel, FrameContext, PanelId } from './context.ts';
import type { Segment } from './grid.ts';
import type { Key } from 'ink';

import { nodeAt } from '../flow.ts';

import { nextPanel, PanelIds, PanelNames } from './context.ts';
import { panelTabs, tabIndex, treeBodyHeight } from './desk.ts';
import { Palette } from './theme.ts';
import { followedIn, selectableLines, treeDeveloper, treeTab, treeViewport } from './tree.ts';
import { writersOf } from './writers.ts';

/**
 * Describes what the navigation reads from a frame: the board, its clock and the desk.
 */
export type NavContext = Pick<FrameContext, 'cols' | 'desk' | 'display' | 'rows' | 'state'> & {
  selected?: null | string;
};

/**
 * The row the cursor is on.
 */
const cursorIndex = (ctx: NavContext, items: readonly NavItem[]): number => {
  switch (ctx.desk.focus) {
    case 'chart':
    case 'code':
    case 'flow':
    case 'pulls':
    case 'reviews':
    case 'rules':
    case 'story':
    case 'tree':
      return Math.min(ctx.desk.item, Math.max(0, items.length - 1));
    case 'ci':
      // CI draws its rows beside the picked run, so the cursor is on the run being shown.
      return tabIndex(ctx.desk.focus, ctx as FrameContext);
  }
};

/**
 * Describes one selectable row of an open panel: the agent it selects, or the tab that is its
 * detail.
 */
export interface NavItem {
  agent?: string;
  label: string;
  tab?: number;
}

/**
 * The rows of a panel, in the order ↑↓ moves through them.
 */
export const panelItems = (panel: PanelId, ctx: NavContext): NavItem[] => {
  const tabs = panelTabs(panel, ctx as FrameContext);
  switch (panel) {
    case 'chart':
    case 'flow':
    case 'rules':
    case 'story':
    case 'tree':
      return [];
    case 'ci':
    case 'reviews':
      return tabs.map((tab, index) => ({ label: tab.label, tab: index }));
    case 'code':
      // The first tab of code checks and of pull requests is their overview, which is no row.
      return tabs.slice(1).map((tab, index) => ({
        agent: writersOf(ctx.state).at(index)?.id,
        label: tab.label,
        tab: index + 1,
      }));
    case 'pulls':
      return tabs.slice(1).map((tab, index) => ({ label: tab.label, tab: index + 1 }));
  }
};

/**
 * Defines what each panel offers once open: rows to pick from, a row's own view, and tabs. A panel
 * that is only read offers none of them.
 */
const PanelSteps = {
  chart: { detail: false, rows: false, tabs: false },
  ci: { detail: false, rows: true, tabs: false },
  code: { detail: true, rows: true, tabs: true },
  flow: { detail: false, rows: false, tabs: false },
  pulls: { detail: true, rows: true, tabs: true },
  reviews: { detail: true, rows: true, tabs: true },
  rules: { detail: false, rows: false, tabs: false },
  story: { detail: false, rows: false, tabs: false },
  tree: { detail: true, rows: true, tabs: true },
} as const satisfies Record<PanelId, { detail: boolean; rows: boolean; tabs: boolean }>;

/**
 * Defines how far in each level is.
 */
const LevelDepth = { detail: 2, grid: 0, panel: 1 } as const satisfies Record<DeskLevel, number>;

/**
 * Returns the depth at which a panel shows its picked row: at once where nothing opens further.
 */
const pickDepth = (panel: PanelId): (typeof LevelDepth)['detail' | 'panel'] =>
  hasDetail(panel) ? LevelDepth.detail : LevelDepth.panel;

/**
 * Whether a panel's rows open onto a detail of their own.
 */
export const hasDetail = (panel: PanelId): boolean => PanelSteps[panel].detail;

/**
 * Whether Tab switches the open panel's tabs.
 */
export const hasTabs = (panel: PanelId): boolean => PanelSteps[panel].tabs;

/**
 * Returns what the open panel offers now: nothing to pick or open while it has no row yet.
 */
const stepsOf = (ctx: NavContext): { detail: boolean; rows: boolean; tabs: boolean } =>
  panelItems(ctx.desk.focus, ctx).length > 0
    ? PanelSteps[ctx.desk.focus]
    : { detail: false, rows: false, tabs: false };

const itemAt = <Item>(items: readonly Item[], index: number): Item | undefined => items[index];

/**
 * Returns the trail from the top of the run to where the desk is open, and the row the cursor is on
 * at the panel level.
 */
export const deskTrail = (
  ctx: NavContext,
  root: string,
): { crumbs: string[]; cursor: null | string } => {
  const { desk } = ctx;
  switch (desk.view) {
    case 'agents':
      return {
        crumbs: ['Agents'],
        cursor: desk.tree.follow
          ? null
          : (nodeAt(ctx.state.tree, desk.tree.cursor ?? '')?.name ?? null),
      };
    case 'panels':
      break;
  }
  if (desk.level === 'grid') {
    return { crumbs: [root], cursor: PanelNames[desk.focus].name };
  }
  if (desk.focus === 'tree') {
    const developer = treeDeveloper(ctx.state, treeTab(ctx));
    const name = ctx.state.tree.developers.find(row => row.login === developer)?.name ?? 'All';
    const lines = selectableLines(ctx);
    const node = itemAt(lines, treeViewport(lines, desk.tree, 999, followedIn(ctx)).cursor)?.node;
    const base = [root, PanelNames.tree.name, name];
    return desk.level === 'detail' && node !== undefined
      ? { crumbs: [...base, node.name], cursor: null }
      : { crumbs: base, cursor: desk.tree.follow ? null : (node?.name ?? null) };
  }
  const items = panelItems(desk.focus, ctx);
  const item = itemAt(items, cursorIndex(ctx, items));
  const base = [root, PanelNames[desk.focus].name];
  if (desk.level === 'detail' && item !== undefined) {
    return { crumbs: [...base, item.label], cursor: null };
  }
  return { crumbs: base, cursor: item?.label ?? null };
};

/**
 * Defines one key and what it does, as the footer and the `?` overlay show it.
 */
export type KeyHint = readonly [key: string, does: string];

/**
 * The few keys that work where the desk is open, short, for the footer.
 */
export const deskKeys = (ctx: NavContext, conversation = false): KeyHint[] => {
  switch (ctx.desk.view) {
    case 'agents':
      return [
        ['←↑↓→', 'select'],
        ctx.desk.tree.follow ? ['▼', 'following'] : ['f', 'follow'],
        ['tab esc', 'conversations'],
        ['⇧tab', 'diagnostics'],
        ['?', 'keys'],
      ];
    case 'panels':
      break;
  }
  const offered = stepsOf(ctx);
  switch (ctx.desk.level) {
    case 'detail':
      return [
        ['↑↓', 'next'],
        ['←', 'back'],
        ['?', 'keys'],
      ];
    case 'grid':
      return [
        ['↑↓', 'panel'],
        ['→', 'open'],
        ...(conversation ? [['tab', 'agents'] as const, ['←', 'conversations'] as const] : []),
        ['?', 'keys'],
      ];
    case 'panel':
      switch (ctx.desk.focus) {
        case 'chart':
        case 'ci':
        case 'code':
        case 'flow':
        case 'pulls':
        case 'reviews':
        case 'rules':
        case 'story':
          // A panel with no rows to pick from offers only the way back.
          return [
            ...(offered.rows ? [['↑↓', 'select'] as const] : []),
            ...(offered.detail ? [['→', 'open'] as const] : []),
            ...(offered.tabs ? [[conversation ? '1–9' : '⇥', 'tab'] as const] : []),
            ['←', 'back'],
            ['?', 'keys'],
          ];
        case 'tree':
          return [
            ['↑↓', 'move'],
            ['→', 'open'],
            [conversation ? '1–3' : '⇥', 'developer'],
            ctx.desk.tree.follow ? ['▼', 'following'] : ['⏸', 'f to follow'],
            ['←', 'back'],
            ['?', 'keys'],
          ];
      }
  }
};

/**
 * Defines the keys that work everywhere in a run, whatever is open.
 */
export const PlaybackKeys: readonly KeyHint[] = [
  ['space', 'pause and play'],
  [', .  or  [ ]', 'seek back or forward 5 seconds'],
  ['+ -', 'speed'],
  ['r', 'replay from the start'],
  ['f', 'the work tree follows the most active node again'],
  ['m', 'the menu: the mouse, and quit'],
  ['q', 'quit'],
];

/**
 * Defines the keys of a run the engine plays in process.
 */
export const EngineKeys: readonly KeyHint[] = [
  ['space', 'pause and play'],
  ['+ -', 'speed: ×1, ×6, ×20, ×60'],
  ['p', 'switch between the autopilot and choosing each action'],
  ['a  x', 'open or close the ACTION panel and its QUEUE'],
  ['y a n', 'answer the ⏸ prompt: once, always, not now'],
  ['f', 'the work tree follows the most active node again'],
  ['m', 'the menu: the mouse, and quit'],
  ['q', 'quit'],
];

/**
 * Defines the keys of a run the developers' conversations drive.
 */
const ConversationKeys: readonly KeyHint[] = [
  ['space', 'pause and play'],
  ['+ -', 'speed: ×1, ×6, ×20, ×60'],
  ['f', 'the work tree follows the most active node again'],
  ['m', 'the menu: start over, seed, reset, mode, mouse and quit'],
  ['q', 'back to the conversations'],
];

/**
 * Defines the keys of a run real agents play, which the screen can hold still but never slow down.
 */
const LiveConversationKeys: readonly KeyHint[] = [
  ['space', 'hold the picture while the agents carry on, or follow again'],
  ...ConversationKeys.filter(([name]) => name !== 'space' && name !== '+ -'),
];

/**
 * Returns the keys that work where the desk is, with a title naming the place.
 */
export const deskHelp = (
  ctx: NavContext,
  source: 'engine' | 'live' | 'log',
  conversation = false,
  isRealTime = false,
): { keys: KeyHint[]; title: string } => {
  const offered = stepsOf(ctx);
  const playback =
    source === 'live'
      ? [
          ['space', 'hold the picture, or follow again'] as const,
          ...PlaybackKeys.filter(([name]) => name === 'm' || name === 'q'),
        ]
      : source === 'engine'
        ? conversation
          ? isRealTime
            ? LiveConversationKeys
            : ConversationKeys
          : EngineKeys
        : PlaybackKeys;
  switch (ctx.desk.view) {
    case 'agents':
      return {
        keys: [
          ['← ↑ ↓ →', 'the box in that direction'],
          ['f', 'follow the run again'],
          ['tab  esc', 'back to the conversations'],
          ['⇧tab', 'the diagnostics'],
          ...playback,
        ],
        title: 'Agents',
      };
    case 'panels':
      break;
  }
  switch (ctx.desk.level) {
    case 'detail':
      return {
        keys: [
          ['↑↓', 'the next or previous row, still open'],
          ...(hasTabs(ctx.desk.focus)
            ? [
                [
                  conversation ? '1–9' : '⇥ ⇧⇥  1–9',
                  conversation ? 'a tab' : 'next or previous tab, or one by its place',
                ] as const,
              ]
            : []),
          ['←  esc', `back to ${PanelNames[ctx.desk.focus].name.toLowerCase()}`],
          ...playback,
        ],
        title: `${PanelNames[ctx.desk.focus].name}, one row`,
      };
    case 'grid':
      return {
        keys: [
          [conversation ? '↑↓' : '↑↓  ⇥ ⇧⇥', 'move between panels, in reading order'],
          ['PgUp PgDn  Home End', 'first or last panel'],
          ['→  ⏎', 'open the panel'],
          ...(conversation
            ? [
                ['tab', 'the agents, as a flowchart'] as const,
                ['←  esc  ⇧tab', 'back to the conversations'] as const,
              ]
            : []),
          ...playback,
        ],
        title: conversation ? 'Diagnostics' : 'The run',
      };
    case 'panel':
      switch (ctx.desk.focus) {
        case 'chart':
        case 'ci':
        case 'code':
        case 'flow':
        case 'pulls':
        case 'reviews':
        case 'rules':
        case 'story':
          return {
            keys: [
              ...(offered.rows
                ? [
                    ['↑↓', 'select a row'] as const,
                    ['PgUp PgDn  Home End', 'first or last row'] as const,
                  ]
                : []),
              ...(offered.detail ? [['→  ⏎', 'open the row'] as const] : []),
              ...(offered.tabs
                ? [
                    [
                      conversation ? '1–9' : '⇥ ⇧⇥  1–9',
                      conversation ? 'a tab' : 'next or previous tab, or one by its place',
                    ] as const,
                  ]
                : []),
              ['←  esc', 'back to the grid'],
              ...playback,
            ],
            title: PanelNames[ctx.desk.focus].name,
          };
        case 'tree':
          return {
            keys: [
              ['↑↓  PgUp PgDn', 'move through the tree; scrolling stops following'],
              ['Home End', 'the top, or follow again'],
              ['→  ⏎', "open a folded subtree, or a node's detail"],
              conversation
                ? ['1–9', 'a developer, or All']
                : ['⇥ ⇧⇥  1–9', 'the next developer, or All'],
              ['←  esc', 'back to the grid'],
              ...playback,
            ],
            title: 'Work tree',
          };
      }
  }
};

/**
 * The footer's left part: the trail, the cursor's row, and the keys that work here.
 */
export const navSegments = (
  crumbs: readonly string[],
  cursor: null | string,
  keys: readonly KeyHint[],
): Segment[] => [
  { text: ' ' },
  ...crumbs.flatMap((crumb, index): Segment[] => [
    ...(index > 0 ? [{ fg: Palette.faint, text: ' › ' }] : []),
    index === crumbs.length - 1
      ? { bold: true, fg: Palette.white, text: crumb }
      : { fg: Palette.muted, text: crumb },
  ]),
  ...(cursor === null ? [] : [{ fg: Palette.accent, text: `  ▸ ${cursor}` }]),
  { fg: Palette.faint, text: '   ' },
  ...keys.flatMap(([key, does], index): Segment[] => [
    ...(index > 0 ? [{ fg: Palette.faint, text: ' · ' }] : []),
    { bold: true, fg: Palette.title, text: key },
    { fg: Palette.muted, text: ` ${does}` },
  ]),
];

/**
 * Defines what a key did at the desk: moved within it, asked to leave it, or was not the desk's.
 */
export type DeskMove = 'handled' | 'out' | 'unhandled';

/**
 * Describes the view a key moves: the desk, and the agent the stream's cursor is on.
 */
export interface DeskView {
  desk: Desk;
  focused: boolean;
  selected: null | string;
}

/**
 * Opens a row: an agent row selects that agent, a tab row opens that tab.
 */
const openRow = (view: DeskView, ctx: NavContext, index: number): void => {
  const items = panelItems(view.desk.focus, ctx);
  const item = itemAt(items, index);
  view.desk.item = Math.max(0, Math.min(index, items.length - 1));
  if (item?.agent !== undefined) {
    view.selected = item.agent;
  }
  if (item?.tab !== undefined && LevelDepth[view.desk.level] >= pickDepth(view.desk.focus)) {
    view.desk.tabs[view.desk.focus] = item.tab;
  }
};

/**
 * Moves the desk for one key, one level at a time: at the grid ↑↓ and Tab move between panels and ⏎
 * or → open one; in a panel ↑↓ select a row, Tab switches tabs and ⏎ or → open the row; ← or esc go
 * out one level, and out of the grid altogether.
 */
export const deskKey = (
  view: DeskView,
  input: string,
  key: Key,
  state: BoardState,
  display: number,
  cols: number,
  rows: number,
): DeskMove => {
  const { desk } = view;
  const ctx: NavContext = { cols, desk, display, rows, selected: view.selected, state };
  const back = key.leftArrow || key.escape;
  const enter = key.rightArrow || key.return;
  if (input === 'f') {
    desk.tree = { ...desk.tree, follow: true };
    return 'handled';
  }
  if (desk.level !== 'grid' && desk.focus === 'tree') {
    return treeKey(desk, input, key, ctx, treeBodyHeight(cols, rows));
  }
  if (desk.level === 'grid') {
    /* Every panel is reachable, those with no room in the grid at this width included: → opens one
       full screen. */
    const panels = PanelIds;
    if (back) {
      return 'out';
    }
    if (enter) {
      desk.level = 'panel';
      if (desk.focus !== 'tree') {
        const items = panelItems(desk.focus, ctx);
        // The picked row starts on the review being shown, or on an overview's first row.
        desk.item = Math.max(
          0,
          items.findIndex(({ tab }) => tab === tabIndex(desk.focus, ctx as FrameContext)),
        );
      }
      return 'handled';
    }
    if (key.upArrow || key.downArrow || key.tab) {
      desk.focus = nextPanel(desk.focus, key.upArrow || (key.tab && key.shift) ? -1 : 1, panels);
      desk.item = 0;
      return 'handled';
    }
    if (key.pageUp || key.home || key.pageDown || key.end) {
      desk.focus = (key.pageUp || key.home ? panels[0] : panels.at(-1)) ?? desk.focus;
      desk.item = 0;
      return 'handled';
    }
    return 'unhandled';
  }
  const items = panelItems(desk.focus, ctx);
  const count = panelTabs(desk.focus, ctx as FrameContext).length;
  if (back) {
    if (desk.level === 'detail') {
      desk.level = 'panel';
      // An overview panel shows its overview again; the row stays selected.
      switch (desk.focus) {
        case 'chart':
        case 'ci':
        case 'flow':
        case 'reviews':
        case 'rules':
        case 'story':
        case 'tree':
          break;
        case 'code':
        case 'pulls':
          desk.tabs[desk.focus] = 0;
          break;
      }
    } else {
      desk.level = 'grid';
    }
    return 'handled';
  }
  const at = cursorIndex(ctx, items);
  if (enter && desk.level === 'panel' && hasDetail(desk.focus) && items.length > 0) {
    desk.level = 'detail';
    openRow(view, ctx, at);
    return 'handled';
  }
  if ((key.upArrow || key.downArrow) && items.length > 0) {
    const step = key.upArrow ? -1 : 1;
    openRow(view, ctx, (at + step + items.length) % items.length);
    return 'handled';
  }
  if (key.pageUp || key.home || key.pageDown || key.end) {
    openRow(view, ctx, key.pageUp || key.home ? 0 : items.length - 1);
    return 'handled';
  }
  if (key.tab && hasTabs(desk.focus) && count > 0) {
    const current = desk.tabs[desk.focus] ?? (desk.focus === 'reviews' ? count - 1 : 0);
    desk.tabs[desk.focus] = (current + (key.shift ? -1 : 1) + count) % count;
    return 'handled';
  }
  if (/^[1-9]$/.test(input) && hasTabs(desk.focus) && count > 0) {
    desk.tabs[desk.focus] = Math.min(count - 1, Number.parseInt(input, 10) - 1);
    return 'handled';
  }
  return 'unhandled';
};

/**
 * Moves the work tree for one key: the cursor moves by node and stops the following, → opens a
 * folded subtree or the node's detail, Tab and the digits switch developer, and ← goes out one
 * level.
 */
const treeKey = (desk: Desk, input: string, key: Key, ctx: NavContext, h: number): DeskMove => {
  const lines = selectableLines(ctx);
  const { cursor, top } = treeViewport(lines, desk.tree, h, followedIn(ctx));
  const stops = lines.map((line, index) => ({ index, line })).filter(({ line }) => !line.rules);
  const at = Math.max(
    0,
    stops.findIndex(({ index }) => index === cursor),
  );

  const moveTo = (stop: number): void => {
    const target = itemAt(stops, Math.max(0, Math.min(stops.length - 1, stop)));
    if (target === undefined) {
      return;
    }
    const view = { ...desk.tree, cursor: target.line.node.id, follow: false, top };
    desk.tree = { ...view, top: treeViewport(lines, view, h).top };
  };

  if (key.leftArrow || key.escape) {
    desk.level = desk.level === 'detail' ? 'panel' : 'grid';
    return 'handled';
  }
  if (key.rightArrow || key.return) {
    const line = itemAt(lines, cursor);
    if (line === undefined) {
      return 'handled';
    }
    if (line.folded) {
      desk.tree = {
        ...desk.tree,
        cursor: line.node.id,
        follow: false,
        top,
        unfolded: [...desk.tree.unfolded, line.node.id],
      };
    } else {
      desk.tree = {
        ...desk.tree,
        cursor: line.node.id,
        follow: desk.level === 'panel' ? false : desk.tree.follow,
        top,
      };
      desk.level = 'detail';
    }
    return 'handled';
  }
  if (key.upArrow || key.downArrow) {
    moveTo(at + (key.upArrow ? -1 : 1));
    return 'handled';
  }
  if (key.pageUp || key.pageDown) {
    moveTo(at + (key.pageUp ? -h : h));
    return 'handled';
  }
  if (key.home) {
    moveTo(0);
    return 'handled';
  }
  if (key.end) {
    desk.tree = { ...desk.tree, follow: true };
    return 'handled';
  }
  const count = ctx.state.tree.developers.length + 1;

  const switchTo = (tab: number): void => {
    desk.tabs.tree = tab;
    desk.tree = { ...desk.tree, cursor: null, follow: true, top: 0 };
    desk.level = 'panel';
  };

  if (key.tab) {
    switchTo((treeTab(ctx) + (key.shift ? -1 : 1) + count) % count);
    return 'handled';
  }
  if (/^[1-9]$/.test(input)) {
    switchTo(Math.min(count - 1, Number.parseInt(input, 10) - 1));
    return 'handled';
  }
  return 'unhandled';
};
