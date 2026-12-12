import type { FrameContext } from './context.ts';
import type { Grid } from './grid.ts';
import type { Tween } from '../state.ts';

import { tweenAt } from '../state.ts';

import { bigDigits, bigDigitsWidth } from './digits.ts';
import { width } from './grid.ts';
import { mix, Palette } from './theme.ts';

interface Counter {
  big: boolean;
  color: string;
  label: string;
  /**
   * Seconds since the number last moved, for the glow that marks a tick.
   */
  moved: number;
  short: string;
  value: number;
}

const sinceTween = (tween: Tween, display: number): number =>
  tween.to === tween.from ? 99 : display - tween.start;

const grouped = (value: number): string => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/**
 * Every way to write the number, most precise first. The widest one that fits its cell is drawn.
 */
const formats = (value: number, big: boolean): string[] => {
  const whole = Math.round(value);
  if (!big) {
    return [grouped(whole), String(whole)];
  }
  if (whole >= 1e6) {
    return [`${(value / 1e6).toFixed(1)}M`, `${Math.round(value / 1e6)}M`];
  }
  if (whole >= 1e5) {
    return [grouped(whole), `${Math.round(value / 1e3)}k`];
  }
  return [
    grouped(whole),
    String(whole),
    `${(value / 1e3).toFixed(1)}k`,
    `${Math.round(value / 1e3)}k`,
  ];
};

const counters = (ctx: FrameContext): Counter[] => {
  const { display, state } = ctx;
  const metric = (name: 'hooksFired' | 'rulesRead' | 'tokens' | 'toolCalls'): [number, number] => [
    tweenAt(state.metrics[name], display),
    sinceTween(state.metrics[name], display),
  ];
  const [rules, rulesMoved] = metric('rulesRead');
  const [tokens, tokensMoved] = metric('tokens');
  const [tools, toolsMoved] = metric('toolCalls');
  const [hooks, hooksMoved] = metric('hooksFired');
  const guards = Object.values(state.guards);
  const stops = guards.reduce((sum, row) => sum + row.deny + row.hold, 0);
  const stopMoved =
    guards.length === 0 ? 99 : display - Math.max(...guards.map(row => row.lastDisplay));
  const working = state.agents.filter(agent => agent.finished === null);
  const agentMoved =
    state.agents.length === 0
      ? 99
      : display -
        Math.max(...state.agents.map(agent => agent.finished?.display ?? agent.launchedDisplay));
  return [
    {
      big: true,
      color: Palette.title,
      label: 'RULES READ',
      moved: rulesMoved,
      short: 'RULES READ',
      value: rules,
    },
    {
      big: true,
      color: Palette.title,
      label: 'CONTEXT TOKENS',
      moved: tokensMoved,
      short: 'TOKENS',
      value: tokens,
    },
    {
      big: true,
      color: Palette.title,
      label: 'TOOL CALLS',
      moved: toolsMoved,
      short: 'TOOL CALLS',
      value: tools,
    },
    {
      big: true,
      color: Palette.title,
      label: 'HOOKS FIRED',
      moved: hooksMoved,
      short: 'HOOKS FIRED',
      value: hooks,
    },
    {
      big: false,
      color: Palette.fail,
      label: 'GUARDRAIL STOPS',
      moved: stopMoved,
      short: 'STOPS',
      value: stops,
    },
    {
      big: false,
      color: Palette.amber,
      label: 'AGENTS WORKING',
      moved: agentMoved,
      short: 'AGENTS',
      value: working.length,
    },
    {
      big: false,
      color: Palette.green,
      label: 'PULL REQUESTS MERGED',
      moved: state.lastMergeDisplay === null ? 99 : display - state.lastMergeDisplay,
      short: 'MERGED',
      value: state.mergedCount,
    },
  ];
};

/**
 * The odometer strip. `tall` draws three-row digits over a label row; otherwise one bold row over the labels.
 */
export const drawCounters = (grid: Grid, ctx: FrameContext, y: number, tall: boolean): void => {
  const list = counters(ctx);
  const cell = Math.floor((ctx.cols - 2) / list.length);
  const left = Math.floor((ctx.cols - cell * list.length) / 2);
  list.forEach((counter, index) => {
    const x = left + index * cell;
    const room = cell - 2;
    const ticking = counter.moved >= 0 && counter.moved < 0.7;
    const glow = ticking ? 1 - counter.moved / 0.7 : 0;
    const color =
      counter.color === Palette.title
        ? mix('#cbd5e1', Palette.white, glow)
        : mix(counter.color, Palette.white, glow * 0.5);
    const options = formats(counter.value, counter.big);
    if (tall) {
      const text =
        options.find(option => bigDigitsWidth(option) <= room) ?? options[options.length - 1]!;
      const lines = bigDigits(text);
      const offset = Math.max(0, Math.floor((cell - bigDigitsWidth(text)) / 2));
      lines.forEach((line, row) => grid.put(x + offset, y + row, line, { bold: true, fg: color }));
    } else {
      const text = options.find(option => width(option) <= room) ?? options[options.length - 1]!;
      grid.put(x + Math.max(0, Math.floor((cell - width(text)) / 2)), y, text, {
        bold: true,
        fg: color,
      });
    }
    const label = width(counter.label) < cell ? counter.label : counter.short;
    grid.put(x + Math.max(0, Math.floor((cell - width(label)) / 2)), y + (tall ? 3 : 1), label, {
      fg: ticking ? Palette.text : Palette.muted,
    });
  });
};
