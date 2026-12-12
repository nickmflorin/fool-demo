import type { FrameContext } from './context.ts';
import type { Grid } from './grid.ts';
import type { Tween } from '../state.ts';

import { tweenAt } from '../state.ts';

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
 * Renders the counters as one row: each label, then its number right-aligned. `tall` is kept by the layout's callers
 * and changes nothing.
 */
export const drawCounters = (grid: Grid, ctx: FrameContext, y: number, tall: boolean): void => {
  const list = counters(ctx);
  const cell = Math.floor((ctx.cols - 2) / list.length);
  const left = Math.floor((ctx.cols - cell * list.length) / 2);
  list.forEach((counter, index) => {
    const x = left + index * cell;
    const room = cell - 2;
    // A label in amber at the left of its cell, and the number right-aligned after it, as one row of a table.
    const options = formats(counter.value, counter.big);
    const text = options.find(option => width(option) <= room - 6) ?? options[options.length - 1]!;
    const fits = (name: string): boolean => width(name) + width(text) + 1 <= room;
    const label = fits(counter.label)
      ? counter.label
      : fits(counter.short)
        ? counter.short
        : counter.short.slice(0, Math.max(0, room - width(text) - 1));
    grid.put(x + 1, y, label, { fg: Palette.title });
    grid.put(x + 1 + room - width(text), y, text, {
      bold: true,
      fg: counter.color === Palette.title ? Palette.text : counter.color,
    });
  });
};
