import type { Desk, FrameContext, PanelId } from './context.ts';
import type { Segment } from './grid.ts';

import { PanelNames } from './context.ts';
import { panelTabs, writers } from './desk.ts';
import { agentLabel } from './inspector.ts';
import { streamAgents } from './stream.ts';
import { Palette } from './theme.ts';

/**
 * Describes what the navigation reads from a frame: the board, its clock and the desk.
 */
export type NavContext = Pick<FrameContext, 'desk' | 'display' | 'state'>;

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
export const hasDetail = (panel: PanelId): boolean => panel !== 'inspector' && panel !== 'system';

/**
 * Whether Tab switches the open panel's tabs.
 */
export const hasTabs = (panel: PanelId): boolean => !AgentPanels.has(panel);

/**
 * The panel drawn filling the screen: an agent's detail is the inspector, whichever panel it was opened from.
 */
export const shownPanel = (desk: Desk): PanelId =>
  desk.level === 'detail' && desk.focus === 'flow' ? 'inspector' : desk.focus;

/**
 * The trail from the top of the run to where the desk is open, and the row the cursor is on at the panel level.
 */
export const deskTrail = (ctx: NavContext, root: string): { crumbs: string[]; cursor: null | string } => {
  const { desk } = ctx;
  if (desk.level === 'grid') {
    return { crumbs: [root], cursor: PanelNames[desk.focus].name };
  }
  const item = panelItems(desk.focus, ctx)[desk.item];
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
      return [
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
  ['r', 'restart'],
  ['m', 'mouse on or off (hold ⌥ to select text)'],
  ['q', 'home'],
];

/**
 * Every key at the desk's level, for the `?` overlay.
 */
export const deskHelp = (desk: Desk, live: boolean): { title: string; keys: KeyHint[] } => {
  const playback = live
    ? [['space', 'hold the picture, or follow again'] as const, ...PlaybackKeys.slice(4)]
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
export const navSegments = (crumbs: readonly string[], cursor: null | string, keys: readonly KeyHint[]): Segment[] => [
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
