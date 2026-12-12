import type { Actor } from '../events.ts';
import type { AgentKind, BoardState, Tone } from '../state.ts';

export const Palette = {
  accent: '#7dd3fc',
  agent: '#a78bfa',
  amber: '#fbbf24',
  background: '#0b1020',
  band: '#141c38',
  border: '#64748b',
  fail: '#ef4444',
  faint: '#6b7280',
  flash: '#14532d',
  green: '#22c55e',
  ink: '#0b1020',
  muted: '#9ca3af',
  panel: '#1e293b',
  rail: '#475569',
  red: '#f43f5e',
  teal: '#5eead4',
  teammate: '#f472b6',
  text: '#e5e7eb',
  title: '#f8fafc',
  track: '#334155',
  violet: '#c4b5fd',
  white: '#ffffff',
  you: '#38bdf8',
} as const;

/**
 * One hue per developer, dealt in the order the log names them. None is a status color.
 */
export const DeveloperColors = [
  '#38bdf8',
  '#f472b6',
  '#fbbf24',
  '#a78bfa',
  '#2dd4bf',
  '#fb923c',
] as const;

export const developerColor = (state: BoardState, login: string): string => {
  const index = state.developers.findIndex(developer => developer.login === login);
  return index < 0 ? Palette.muted : DeveloperColors[index % DeveloperColors.length]!;
};

export const developerName = (state: BoardState, login: string): string =>
  state.developers.find(developer => developer.login === login)?.name ?? login;

export const KindGlyph: Record<AgentKind, string> = {
  implementer: '●',
  resolver: '▲',
  reviewer: '◆',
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

export const pulse = (display: number, speed = 3): number =>
  (Math.sin(display * Math.PI * speed) + 1) / 2;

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

export const gradientAt = (stops: readonly string[], position: number): string => {
  const p = ((position % 1) + 1) % 1;
  const scaled = p * stops.length;
  const index = Math.floor(scaled);
  return mix(stops[index % stops.length]!, stops[(index + 1) % stops.length]!, scaled - index);
};

export const BannerStops = ['#38bdf8', '#a78bfa', '#f472b6', '#fbbf24', '#22c55e'] as const;

export const clock = (seconds: number): string => {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map(part => String(part).padStart(2, '0')).join(':');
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
