import type { BoardState } from '../state.ts';

/**
 * The panels of the desk, in the order Tab moves focus through them.
 */
export type PanelId =
  | 'chart'
  | 'ci'
  | 'code'
  | 'flow'
  | 'pulls'
  | 'reviews'
  | 'rules'
  | 'story'
  | 'tree';

export const PanelIds: readonly PanelId[] = [
  'flow',
  'tree',
  'chart',
  'story',
  'pulls',
  'reviews',
  'rules',
  'code',
  'ci',
];

export const PanelNames: Record<PanelId, { name: string; short: string; title: string }> = {
  chart: { name: 'Agent flowchart', short: 'Chart', title: 'AGENT FLOWCHART' },
  ci: { name: 'CI', short: 'CI', title: 'CI' },
  code: { name: 'Code checks', short: 'Checks', title: 'CODE CHECKS' },
  flow: { name: 'Skill flow', short: 'Flow', title: 'SKILL FLOW' },
  pulls: { name: 'Pull requests', short: 'PRs', title: 'PULL REQUESTS & CI' },
  reviews: { name: 'Reviews', short: 'Reviews', title: 'REVIEWS' },
  rules: { name: 'Rules loaded', short: 'Rules', title: 'RULES LOADED' },
  story: { name: 'The story', short: 'Story', title: 'STORY' },
  tree: { name: 'Work tree', short: 'Tree', title: 'WORK TREE' },
};

/**
 * Describes where the work tree is scrolled: following the most active node, or held where the
 * presenter scrolled, with the node the cursor is on and the finished subtrees opened again.
 */
export interface TreeView {
  /**
   * The developer the tree follows while the presenter has picked no tab, and one busier than them
   * since a display second; null until the timer first steers it.
   */
  auto: null | { challenger: null | { login: string; since: number }; login: string };
  cursor: null | string;
  follow: boolean;
  top: number;
  unfolded: string[];
}

export const initialTreeView = (): TreeView => ({
  auto: null,
  cursor: null,
  follow: true,
  top: 0,
  unfolded: [],
});

/**
 * Defines how deep the desk is opened: the grid of panels, one panel filling the screen with its
 * rows selectable, or one row's detail.
 */
export type DeskLevel = 'detail' | 'grid' | 'panel';

/**
 * Defines what the desk shows: the focused panel, whether it fills the screen, and the tab each
 * panel has open.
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
  /**
   * The last seek, shown for a moment as ⏪/⏩ beside the clock.
   */
  seek: null | { delta: number };
  tabs: Partial<Record<PanelId, number>>;
  tree: TreeView;
  /**
   * Which of the run's two views shows: the grid of panels, or the agents' flowchart.
   */
  view: 'agents' | 'panels';
}

/**
 * Tells whether a panel fills the screen rather than the grid showing. The work tree stays in the
 * grid while its rows are picked.
 */
export const isOpen = (desk: Desk): boolean => {
  switch (desk.level) {
    case 'detail':
      return true;
    case 'grid':
      return false;
    case 'panel':
      return !StaysInGrid[desk.focus];
  }
};

/**
 * Defines which panels stay in their place in the grid while their rows are picked.
 */
const StaysInGrid = {
  chart: false,
  ci: false,
  code: false,
  flow: false,
  pulls: false,
  reviews: false,
  rules: false,
  story: false,
  tree: true,
} as const satisfies Record<PanelId, boolean>;

/**
 * The panel drawn filling the screen.
 */
export const shownPanel = (desk: Desk): PanelId => desk.focus;

export const initialDesk = (): Desk => ({
  focus: 'tree',
  hover: null,
  item: 0,
  level: 'grid',
  seek: null,
  tabs: {},
  tree: initialTreeView(),
  view: 'panels',
});

export const nextPanel = (
  focus: PanelId,
  step: -1 | 1,
  present: readonly PanelId[] = PanelIds,
): PanelId => {
  const list = present.length > 0 ? present : PanelIds;
  const index = Math.max(0, list.indexOf(focus));
  return list.at((index + step + list.length) % list.length) ?? focus;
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
 * Defines who plays the agents: live sessions, a recording of them that a rehearsal of LIVE plays
 * back, or the engine.
 */
export type AgentSource = 'live' | 'recorded' | 'scripted';

/**
 * The active run profile as the header shows it.
 */
export interface ProfileBadge {
  /**
   * Who plays the agents; absent where the screen does not say.
   */
  agents?: AgentSource;
  /**
   * Whether CI is the local stand-in or GitHub Actions; absent where the screen does not say.
   */
  ci?: 'actions' | 'simulated';
  github: 'real' | 'simulated';
  name: string;
}

export interface FrameContext {
  /**
   * The pull requests a question is open about, each with the developer it waits for.
   */
  asked?: readonly { developer: string; pullRequest: number }[];
  cols: number;
  /**
   * Set where the developers' conversations drive the run, which tab and ← go back to.
   */
  conversation?: boolean;
  desk: Desk;
  /**
   * Seconds on the log's display clock: the position every event's `displayAt` is measured on.
   */
  display: number;
  displayDuration: number;
  factor: number;
  focused: boolean;
  /**
   * Set while the run stands at a pause point, to show the moment on GitHub.
   */
  halt?: { pr: null | number; reason: string };
  /**
   * Set where real agents play the run, which has no speed but theirs.
   */
  isRealTime?: boolean;
  /**
   * Set when the frame follows a run as it happens rather than replaying a finished log.
   */
  live?: LiveInfo;
  /**
   * Who submits an engine run's actions; absent for a log.
   */
  mode?: 'autonomous' | 'manual';
  paused: boolean;
  /**
   * The engine run's speed before its last change, where it has changed.
   */
  previousSpeed?: null | number;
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
  /**
   * Set while the engine waits for a write to GitHub to land.
   */
  syncing?: boolean;
}

export interface LiveInfo {
  finished: boolean;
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
