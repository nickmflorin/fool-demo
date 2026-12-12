import type { Key } from 'ink';

import type { BoardState } from '../state.ts';
import type { Desk, FrameContext, PanelId } from './context.ts';
import type { Segment } from './grid.ts';

import { nextPanel, PanelIds, PanelNames } from './context.ts';
import { panelTabs, writers } from './desk.ts';
import { agentLabel } from './inspector.ts';
import { streamAgents } from './stream.ts';
import { Palette } from './theme.ts';

/**
 * Describes what the navigation reads from a frame: the board, its clock and the desk.
 */
export type NavContext = Pick<FrameContext, 'desk' | 'display' | 'state'> & {
  selected?: null | string;
};

/**
 * The row the cursor is on. In an agent panel it is the selected agent's row, since that list grows as agents launch
 * and an index into it would drift.
 */
const cursorIndex = (ctx: NavContext, items: readonly NavItem[]): number => {
  if (AgentPanels.has(ctx.desk.focus)) {
    const index = items.findIndex(item => item.agent !== undefined && item.agent === ctx.selected);
    return index < 0 ? 0 : index;
  }
  return Math.min(ctx.desk.item, Math.max(0, items.length - 1));
};

/**
 * Describes one selectable row of an open panel: the agent it selects, or the tab that is its detail.
 */
export interface NavItem {
  agent?: string;
  label: string;
  tab?: number;
}

/**
 * Defines the panels whose rows are the agents themselves.
 */
const AgentPanels: ReadonlySet<PanelId> = new Set<PanelId>(['flow', 'inspector']);

/**
 * Defines the panels whose first tab is an overview, and whose every other tab is one row's detail.
 */
const OverviewPanels: ReadonlySet<PanelId> = new Set<PanelId>(['ci', 'code', 'pulls', 'team']);

/**
 * The rows of a panel, in the order ↑↓ moves through them.
 */
export const panelItems = (panel: PanelId, ctx: NavContext): NavItem[] => {
  if (AgentPanels.has(panel)) {
    return streamAgents(ctx)
      .filter(agent => agent.launchedDisplay <= ctx.display)
      .map(agent => ({ agent: agent.id, label: agentLabel(agent) }));
  }
  const tabs = panelTabs(panel, ctx as FrameContext);
  if (OverviewPanels.has(panel)) {
    const agents = panel === 'code' ? writers(ctx) : [];
    return tabs.slice(1).map((tab, index) => ({
      agent: agents[index]?.id,
      label: tab.label,
      tab: index + 1,
    }));
  }
  if (panel === 'reviews') {
    return tabs.map((tab, index) => ({ label: tab.label, tab: index }));
  }
  return [];
};

/**
 * Whether a panel's rows open onto a detail of their own.
 */
export const hasDetail = (panel: PanelId): boolean =>
  panel !== 'inspector' && panel !== 'system' && panel !== 'story';

/**
 * Whether Tab switches the open panel's tabs.
 */
export const hasTabs = (panel: PanelId): boolean => !AgentPanels.has(panel) && panel !== 'story';

/**
 * The trail from the top of the run to where the desk is open, and the row the cursor is on at the panel level.
 */
export const deskTrail = (
  ctx: NavContext,
  root: string,
): { crumbs: string[]; cursor: null | string } => {
  const { desk } = ctx;
  if (desk.level === 'grid') {
    return { crumbs: [root], cursor: PanelNames[desk.focus].name };
  }
  const items = panelItems(desk.focus, ctx);
  const item = items[cursorIndex(ctx, items)];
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
export const deskKeys = (desk: Desk): KeyHint[] => {
  switch (desk.level) {
    case 'grid':
      return [
        ['↑↓', 'panel'],
        ['→', 'open'],
        ['←', 'home'],
        ['?', 'keys'],
      ];
    case 'panel':
      // The story is read, not picked from: it has no rows, so it offers only the way back.
      return desk.focus === 'story'
        ? [
            ['←', 'back'],
            ['?', 'keys'],
          ]
        : [
            ['↑↓', 'select'],
            ...(hasDetail(desk.focus) ? [['→', 'open'] as const] : []),
            ...(hasTabs(desk.focus) ? [['⇥', 'tab'] as const] : []),
            ['←', 'back'],
            ['?', 'keys'],
          ];
    case 'detail':
      return [
        ['↑↓', 'next'],
        ['←', 'back'],
        ['?', 'keys'],
      ];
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
  ['n', 'the next demo'],
  ['m', 'mouse on or off (hold ⌥ to select text)'],
  ['q', 'home'],
];

/**
 * Every key at the desk's level, for the `?` overlay.
 */
export const deskHelp = (desk: Desk, live: boolean): { title: string; keys: KeyHint[] } => {
  const playback = live
    ? [
        ['space', 'hold the picture, or follow again'] as const,
        ...PlaybackKeys.filter(([name]) => name === 'm' || name === 'q'),
      ]
    : PlaybackKeys;
  switch (desk.level) {
    case 'grid':
      return {
        keys: [
          ['↑↓  ⇥ ⇧⇥', 'move between panels, in reading order'],
          ['PgUp PgDn  Home End', 'first or last panel'],
          ['→  ⏎', 'open the panel'],
          ['←  esc', 'back to Home'],
          ...playback,
        ],
        title: 'The run',
      };
    case 'panel':
      return {
        keys: [
          ['↑↓', 'select a row'],
          ['PgUp PgDn  Home End', 'first or last row'],
          ...(hasDetail(desk.focus) ? [['→  ⏎', 'open the row'] as const] : []),
          ...(hasTabs(desk.focus) ? [['⇥ ⇧⇥', 'next or previous tab'] as const] : []),
          ['←  esc', 'back to the grid'],
          ...playback,
        ],
        title: PanelNames[desk.focus].name,
      };
    case 'detail':
      return {
        keys: [
          ['↑↓', 'the next or previous row, still open'],
          ...(hasTabs(desk.focus) ? [['⇥ ⇧⇥', 'next or previous tab'] as const] : []),
          ['←  esc', `back to ${PanelNames[desk.focus].name.toLowerCase()}`],
          ...playback,
        ],
        title: `${PanelNames[desk.focus].name}, one row`,
      };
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
  const item = items[index];
  view.desk.item = Math.max(0, Math.min(index, items.length - 1));
  if (item?.agent !== undefined) {
    view.selected = item.agent;
  }
  if (item?.tab !== undefined && view.desk.level === 'detail') {
    view.desk.tabs[view.desk.focus] = item.tab;
  }
};

/**
 * Moves the desk for one key, one level at a time: at the grid ↑↓ and Tab move between panels and ⏎ or → open one;
 * in a panel ↑↓ select a row, Tab switches tabs and ⏎ or → open the row; ← or esc go out one level, and out of the
 * grid altogether.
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
  const ctx: NavContext = { desk, display, selected: view.selected, state };
  const back = key.leftArrow || key.escape;
  const enter = key.rightArrow || key.return;
  if (input.toLowerCase() === 'm') {
    desk.mouse = desk.mouse === false;
    return 'handled';
  }
  if (desk.level === 'grid') {
    // Every panel is reachable, those with no room in the grid at this width included: → opens one full screen.
    const panels = PanelIds;
    if (back) {
      return 'out';
    }
    if (enter) {
      desk.level = 'panel';
      openRow(view, ctx, cursorIndex(ctx, panelItems(desk.focus, ctx)));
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
      if (OverviewPanels.has(desk.focus)) {
        desk.tabs[desk.focus] = 0;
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
  if (/^[1-9]$/.test(input) && count > 0) {
    desk.tabs[desk.focus] = Math.min(count - 1, Number.parseInt(input, 10) - 1);
    return 'handled';
  }
  return 'unhandled';
};
