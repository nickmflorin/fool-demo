import type { Segment, Style } from './grid.ts';

import { KindColors, Palette } from './theme.ts';

/**
 * Defines the icon and the hue of each kind of thing a view names. The icon tells the kind on its
 * own, for where the color already says something else.
 */
export const KindMarks = {
  agent: { icon: '●', style: { bold: true, fg: KindColors.agent } },
  rule: { icon: '§', style: { fg: KindColors.rule } },
  session: { icon: '◉', style: { bold: true, fg: Palette.text } },
  skill: { icon: '◆', style: { fg: KindColors.skill } },
} as const satisfies Record<string, { icon: string; style: Style }>;

export type MarkedKind = keyof typeof KindMarks;

/**
 * Defines what a guardrail did to a change. `later` is a moment still to come, and `unsaid` one
 * that passed with nothing in the log about it. A `running` one takes the spinner as its icon.
 */
export const GuardMarks = {
  clean: { icon: '✓', style: { fg: Palette.muted } },
  finding: { icon: '✗', style: { bold: true, fg: Palette.red } },
  fixed: { icon: '✓', style: { fg: Palette.green } },
  held: { icon: '⏸', style: { bold: true, fg: Palette.amber } },
  later: { icon: '○', style: { fg: Palette.muted } },
  running: { icon: '', style: { bold: true, fg: Palette.amber } },
  unsaid: { icon: '–', style: { fg: Palette.muted } },
} as const satisfies Record<string, { icon: string; style: Style }>;

export type GuardMark = keyof typeof GuardMarks;

/**
 * Returns a thing's name after the icon of its kind, both in the kind's hue. `style` is laid over
 * it: a session's developer color, or grey for work that is over.
 */
export const markedName = (kind: MarkedKind, name: string, style: Style = {}): Segment[] => {
  const marked = { ...KindMarks[kind].style, ...style };
  return [
    { ...marked, text: `${KindMarks[kind].icon} ` },
    { ...marked, text: name },
  ];
};

const separated = (entries: readonly Segment[][]): Segment[] =>
  entries.flatMap((entry, index) => (index > 0 ? [{ text: '  ' }, ...entry] : entry));

/**
 * Returns the legend of the kinds a view names.
 */
export const kindLegend = (
  kinds: readonly MarkedKind[] = ['session', 'agent', 'skill', 'rule'],
): Segment[] => separated(kinds.map(kind => markedName(kind, kind)));

const GuardWords = {
  clean: 'clean',
  finding: 'finding',
  fixed: 'fixed',
  held: 'held',
  later: 'not yet',
} as const satisfies Partial<Record<GuardMark, string>>;

/**
 * Returns the legend of what a guardrail can say.
 */
export const guardLegend = (): Segment[] =>
  separated(
    (['held', 'finding', 'fixed', 'clean', 'later'] as const).map(mark => [
      { ...GuardMarks[mark].style, text: `${GuardMarks[mark].icon} ${GuardWords[mark]}` },
    ]),
  );
