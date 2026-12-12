import type { BoardState } from '../state.ts';

/**
 * The panels of the desk, in the order Tab moves focus through them.
 */
export type PanelId =
  | 'ci'
  | 'code'
  | 'flow'
  | 'inspector'
  | 'pulls'
  | 'reviews'
  | 'story'
  | 'system'
  | 'team';

export const PanelIds: readonly PanelId[] = [
  'flow',
  'story',
  'inspector',
  'code',
  'pulls',
  'reviews',
  'system',
  'ci',
  'team',
];

export const PanelNames: Record<PanelId, { name: string; short: string; title: string }> = {
  ci: { name: 'CI', short: 'CI', title: 'CI' },
  code: { name: 'Code pipeline', short: 'Code', title: 'CODE PIPELINE' },
  flow: { name: 'Skill flow', short: 'Flow', title: 'SKILL FLOW' },
  inspector: { name: 'Under the hood', short: 'Agent', title: 'UNDER THE HOOD' },
  pulls: { name: 'Pull requests', short: 'PRs', title: 'PULL REQUESTS' },
  reviews: { name: 'Reviews', short: 'Reviews', title: 'REVIEWS' },
  story: { name: 'The story', short: 'Story', title: 'STORY' },
  system: { name: 'The system at work', short: 'System', title: 'THE SYSTEM AT WORK' },
  team: { name: 'Developers', short: 'Team', title: 'DEVELOPERS' },
};

/**
 * Defines how deep the desk is opened: the grid of panels, one panel filling the screen with its rows selectable, or
 * one row's detail.
 */
export type DeskLevel = 'detail' | 'grid' | 'panel';

/**
 * What the desk shows: the focused panel, whether it fills the screen, and the tab each panel has open.
 */
export interface Desk {
  focus: PanelId;
  /**
   * The cell the pointer is over, when mouse mode is on.
   */
  hover?: null | { x: number; y: number };
  /**
   * The row the cursor is on inside the open panel.
   */
  item: number;
  level: DeskLevel;
  mouse?: boolean;
  /**
   * The last seek, shown for a moment as ⏪/⏩ beside the clock.
   */
  seek: null | { delta: number };
  tabs: Partial<Record<PanelId, number>>;
}

/**
 * Whether a panel fills the screen rather than the grid showing.
 */
export const isOpen = (desk: Desk): boolean => desk.level !== 'grid';

/**
 * The panel drawn filling the screen: an agent's detail is the inspector, whichever panel it was opened from.
 */
export const shownPanel = (desk: Desk): PanelId =>
  desk.level === 'detail' && desk.focus === 'flow' ? 'inspector' : desk.focus;

export const initialDesk = (): Desk => ({
  focus: 'flow',
  hover: null,
  item: 0,
  level: 'grid',
  mouse: true,
  seek: null,
  tabs: {},
});

export const nextPanel = (
  focus: PanelId,
  step: -1 | 1,
  present: readonly PanelId[] = PanelIds,
): PanelId => {
  const list = present.length > 0 ? present : PanelIds;
  const index = Math.max(0, list.indexOf(focus));
  return list[(index + step + list.length) % list.length]!;
};

export interface ShowPosition {
  active: string;
  /**
   * Seconds into the whole show, title card included.
   */
  at: number;
  duration: number;
  /**
   * Seconds into the active segment.
   */
  local: number;
  segments: { id: string; name: string }[];
}

/**
 * The active run profile as the header shows it.
 */
export interface ProfileBadge {
  github: 'real' | 'simulated';
  name: string;
}

export interface FrameContext {
  cols: number;
  desk: Desk;
  /**
   * Seconds on the log's display clock: the position every event's `displayAt` is measured on.
   */
  display: number;
  displayDuration: number;
  factor: number;
  focused: boolean;
  /**
   * Set when the frame follows a run as it happens rather than replaying a finished log.
   */
  live?: LiveInfo;
  paused: boolean;
  /**
   * The active run profile, named in the header with its GitHub badge.
   */
  profile?: ProfileBadge;
  rows: number;
  runClock: number;
  runDuration: number;
  /**
   * The agent the stream's cursor is on, and whether its pane is expanded.
   */
  selected: null | string;
  show: ShowPosition;
  speed: number;
  state: BoardState;
}

export interface LiveInfo {
  finished: boolean;
  /**
   * Nothing is recording, so the screen waits for a run to start rather than for an event.
   */
  idle?: boolean;
  /**
   * This screen started the run it follows, so leaving it asks whether to stop the run.
   */
  recording?: boolean;
  /**
   * Set while the presenter is asked whether to stop the run.
   */
  stopping?: boolean;
  /**
   * The file is not there yet.
   */
  missing: boolean;
  path: string;
  /**
   * No event has arrived yet.
   */
  waiting: boolean;
}

export const MinColumns = 118;
export const MinRows = 34;
