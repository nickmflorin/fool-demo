import type { Actor } from '../events.ts';
import type { AgentKind, BoardState, Tone } from '../state.ts';

/**
 * Defines the only colors a frame reaches the terminal in: a terminal's data on black, amber
 * labels, grey for what is secondary, and green, red and amber only for what passed, failed or
 * waits.
 */
export const Terminal = {
  amber: '#ffb000',
  background: '#000000',
  dim: '#7a7a7a',
  green: '#3ccb5a',
  red: '#ff4d4d',
  text: '#d7d7d7',
} as const;

/**
 * Defines one hue per developer, dealt in the order the log names them, for the small marks that
 * say whose work a row is. None is a status color.
 */
export const DeveloperColors = ['#4aa8ff', '#f472b6', '#94a3b8', '#e879f9'] as const;

/**
 * Defines the hue of each kind of thing a view names. A session takes its developer's, and these
 * stay clear of every developer's hue and of the status colors.
 */
export const KindColors = {
  agent: '#ffffff',
  rule: '#b18cff',
  skill: '#2ee6d6',
} as const;

/**
 * Defines the names the renderers draw with, each mapped onto the terminal palette by what it
 * means.
 */
export const Palette = {
  accent: Terminal.amber,
  agent: Terminal.text,
  amber: Terminal.amber,
  background: Terminal.background,
  band: Terminal.background,
  border: Terminal.dim,
  fail: Terminal.red,
  faint: Terminal.dim,
  flash: Terminal.background,
  green: Terminal.green,
  ink: Terminal.background,
  muted: Terminal.dim,
  panel: Terminal.background,
  rail: Terminal.dim,
  red: Terminal.red,
  teal: Terminal.text,
  teammate: DeveloperColors[1],
  text: Terminal.text,
  title: Terminal.amber,
  track: Terminal.dim,
  violet: Terminal.dim,
  white: Terminal.text,
  you: DeveloperColors[0],
} as const;

const rgbOf = (hex: string): [number, number, number] => {
  const value = Number.parseInt(hex.slice(1, 7), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};

const Allowed: readonly string[] = [
  ...Object.values(Terminal),
  ...Object.values(KindColors),
  ...DeveloperColors,
];

const nearestCache = new Map<string, string>();

/**
 * Finds the allowed color nearest to any color a renderer computed, so a fade or a blend lands on a
 * palette color.
 */
const nearest = (hex: string): string => {
  const known = nearestCache.get(hex);
  if (known !== undefined) {
    return known;
  }
  const [r, g, b] = rgbOf(hex);
  let best: string = Terminal.text;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const color of Allowed) {
    const [cr, cg, cb] = rgbOf(color);
    const distance = (r - cr) ** 2 + (g - cg) ** 2 + (b - cb) ** 2;
    if (distance < bestDistance) {
      best = color;
      bestDistance = distance;
    }
  }
  nearestCache.set(hex, best);
  return best;
};

/**
 * Returns the colors a cell reaches the terminal in. The background is always black, so no fill,
 * tint or glow survives; a badge drawn as dark text on a colored fill becomes text in that color
 * instead; every foreground is the nearest palette color.
 */
export const terminalColors = (
  fg: string | undefined,
  bg: string | undefined,
): { bg: string; fg: string } => {
  const fill = bg === undefined ? Terminal.background : nearest(bg);
  const ink = fg === undefined ? Terminal.text : nearest(fg);
  /* Ink on a fill is a badge: its words take the fill's color, as a terminal draws no fill, so none
     goes unseen. */
  const badge = fill !== Terminal.background && ink === Terminal.background;
  return { bg: Terminal.background, fg: badge ? fill : ink };
};

export const developerColor = (state: BoardState, login: string): string => {
  const index = state.developers.findIndex(developer => developer.login === login);
  return index < 0
    ? Palette.muted
    : (DeveloperColors.at(index % DeveloperColors.length) ?? Palette.muted);
};

export const developerName = (state: BoardState, login: string): string =>
  state.developers.find(developer => developer.login === login)?.name ?? login;

export const KindGlyph: Record<AgentKind, string> = {
  implementer: '●',
  resolver: '▲',
  reviewer: '◎',
  writer: '■',
};

export const KindVerb: Record<AgentKind, string> = {
  implementer: 'builds',
  resolver: 'untangles',
  reviewer: 'reviews',
  writer: 'fixes',
};

export const easeInOut = (p: number): number => {
  const k = Math.min(1, Math.max(0, p));
  return k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
};

export const easeOut = (p: number): number => 1 - (1 - Math.min(1, Math.max(0, p))) ** 3;

export const ActorColor: Record<Actor, string> = {
  agent: Palette.agent,
  teammate: Palette.teammate,
  you: Palette.you,
};

export const ToneColor: Record<Tone, string> = {
  accent: Palette.accent,
  agent: Palette.agent,
  bad: Palette.red,
  good: Palette.green,
  muted: Palette.muted,
  teammate: Palette.teammate,
  text: Palette.text,
  warn: Palette.amber,
  you: Palette.you,
};

export const ModelColor = (model: string): string =>
  model.includes('opus') ? '#f0abfc' : model.includes('haiku') ? '#5eead4' : '#60a5fa';

export const SpinnerFrames = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

export const Spark = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'];

export const mix = (from: string, to: string, amount: number): string => {
  const a = Number.parseInt(from.slice(1), 16);
  const b = Number.parseInt(to.slice(1), 16);
  const k = Math.min(1, Math.max(0, amount));
  const channel = (shift: number): number =>
    Math.round(((a >> shift) & 255) * (1 - k) + ((b >> shift) & 255) * k);
  return `#${[16, 8, 0].map(shift => channel(shift).toString(16).padStart(2, '0')).join('')}`;
};

export const clock = (seconds: number): string => {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map(part => String(part).padStart(2, '0')).join(':');
};

/**
 * A run-clock span as every panel prints it, at any length of run: 45s, 2m10, 1h04.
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

export const shortClock = (seconds: number): string => {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

export const tokens = (count: number): string =>
  count >= 1e6
    ? `${(count / 1e6).toFixed(1)}M`
    : count >= 1e3
      ? `${Math.round(count / 1e3)}k`
      : String(count);

/**
 * Defines the color each severity of a finding is marked in.
 */
export const SeverityColor: Record<string, string> = {
  high: Palette.red,
  low: Palette.faint,
  medium: Palette.amber,
};
