import type { RuleUse } from '../guardrails.ts';
import type { FrameContext } from './context.ts';
import type { Rect } from './effects.ts';
import type { Grid, Segment, Style } from './grid.ts';

import { ruleCard } from '../rule-cards.ts';
import { baseName, plural } from '../words.ts';

import { clip, fit, width, wrap } from './grid.ts';
import { isJudged } from './guard-cells.ts';
import { GuardMarks, KindMarks, markedName } from './marks.ts';
import { developerColor, Palette, span } from './theme.ts';
import { spinner, treeDeveloper, treeTab } from './tree.ts';
import { ownerOf, writerName, writerOf } from './writers.ts';

/**
 * Describes one rule as the panel tells it: whose write it met, what it is doing to it, and since
 * when.
 */
interface Play {
  agentId: string;
  at: number;
  id: string;
  /**
   * Whether it still holds a write, is being read, or names a finding nobody has fixed yet.
   */
  isActive: boolean;
  login: string;
  state: Segment;
  title: string;
}

/**
 * Defines how long a rule read with no write waiting on it counts as being read, in display
 * seconds, as the log says only that it was.
 */
const ReadSeconds = 4;

const isBeingRead = ({ file, met }: Pick<RuleUse, 'file' | 'met'>, display: number): boolean =>
  file === null && display - met < ReadSeconds;

/**
 * Defines the fewest columns a card takes, so a requirement reads as a sentence.
 */
const CardColumns = 42;

/**
 * Defines the fewest rows a card takes: its name, who met it, and three requirements.
 */
const CardRows = 9;

/**
 * Defines the most rows a card takes, past which a requirement is only further apart.
 */
const CardRowLimit = 14;

/**
 * Defines the fewest columns a rule that let go takes on its one line.
 */
const LineColumns = 64;

/**
 * Defines how many requirements of a rule are shown.
 */
const BulletLimit = 5;

/**
 * Returns what a rule is doing to the write it met: holding it, read in full, or let past on the
 * short card the gate delivered.
 */
const useState = ({ file, met, read, released }: RuleUse, display: number): Segment => {
  if (isBeingRead({ file, met }, display)) {
    return { bold: true, fg: Palette.amber, text: `${spinner(display)} reading it now` };
  }
  const on = file === null ? '' : baseName(file);
  if (released === null) {
    return {
      ...GuardMarks.held.style,
      text: [
        `${GuardMarks.held.icon} HOLDS ${on}`,
        ...(read === null ? [] : [`${spinner(display)} being read`]),
      ].join(' '),
    };
  }
  return {
    fg: Palette.muted,
    text: [
      `${read === null ? 'card given' : 'read'} ${span(display - released)} ago`,
      ...(on === '' ? [] : [on]),
    ].join(' · '),
  };
};

/**
 * Returns the rules in play: those holding a write or broken by a finding still open, oldest first
 * so none hops, then the ones that let go, newest first.
 */
const playsOf = (ctx: FrameContext): Play[] => {
  const picked = treeDeveloper(ctx.state, treeTab(ctx));
  const met = ctx.state.activity.guardrails.rules.map(use => ({
    ...use,
    at: use.released ?? use.met,
    isActive: use.released === null || isBeingRead(use, ctx.display),
    state: useState(use, ctx.display),
  }));
  const broken = Object.values(ctx.state.activity.findings)
    .filter(finding => isJudged(finding) && finding.fixed === null)
    .flatMap(({ agentId, file, message, raisedDisplay, rule }) =>
      agentId === null
        ? []
        : [
            {
              agentId,
              at: raisedDisplay,
              id: rule,
              isActive: true,
              state: {
                ...GuardMarks.finding.style,
                text: `${GuardMarks.finding.icon} BROKEN in ${baseName(file)}: ${message}`,
              },
              title: ruleCard(rule)?.title ?? rule,
            },
          ],
    );
  const plays = [...met, ...broken].flatMap((play): Play[] => {
    const login = ownerOf(ctx.state, { agentId: play.agentId, pullRequest: null });
    return login === null || (picked !== null && login !== picked) ? [] : [{ ...play, login }];
  });
  const active = plays.filter(({ isActive }) => isActive).sort((a, b) => a.at - b.at);
  const shown = new Set(active.map(({ id }) => id));
  const ended = plays
    .filter(({ isActive }) => !isActive)
    .sort((a, b) => b.at - a.at)
    .filter(({ id }) => !shown.has(id) && shown.add(id).has(id));
  return [...active, ...ended];
};

/**
 * Draws one rule: its name, the write it met and what it is doing to it, then what it requires in
 * its card's own words.
 */
const drawCard = (grid: Grid, ctx: FrameContext, rect: Rect, play: Play): void => {
  const card = ruleCard(play.id);
  const body: Style = { fg: play.isActive ? Palette.text : Palette.muted };
  const edge: Style = { fg: play.isActive ? KindMarks.rule.style.fg : Palette.rail };
  for (let row = 0; row < rect.h - 1; row += 1) {
    grid.put(rect.x, rect.y + row, '│', edge);
  }
  const x = rect.x + 2;
  const w = rect.w - 2;
  grid.segments(
    x,
    rect.y,
    markedName('rule', play.title, play.isActive ? { bold: true } : { fg: Palette.muted }),
    w,
  );
  const writer = writerOf(ctx.state, play.agentId);
  grid.segments(
    x,
    rect.y + 1,
    [
      { fg: developerColor(ctx.state, play.login), text: '■ ' },
      ...(writer === undefined
        ? []
        : writerName(ctx.state, writer, play.isActive ? {} : { bold: false, fg: Palette.muted })),
    ],
    w,
  );
  const told = wrap(play.state.text, w).slice(0, 2);
  told.forEach((line, index) => {
    grid.put(x, rect.y + 2 + index, line, play.state);
  });
  let y = rect.y + 2 + told.length;
  const last = rect.y + rect.h - 1;
  for (const bullet of (card?.bullets ?? []).slice(0, BulletLimit)) {
    // A bullet can name a heading as a page writes it, such as `## Content`.
    const lines = wrap(bullet.replaceAll(/#{2,} /g, ''), w - 2);
    const room = Math.min(rect.h > CardRows ? 3 : 2, last - y);
    if (room <= 0) {
      break;
    }
    lines.slice(0, room).forEach((line, index) => {
      const isCut = index === room - 1 && lines.length > room;
      grid.segments(x, y + index, [
        { ...edge, text: index === 0 ? '• ' : '  ' },
        { ...body, text: isCut ? `${clip(line, w - 3).trimEnd()}…`.replace('……', '…') : line },
      ]);
    });
    y += Math.min(lines.length, room);
  }
};

/**
 * Draws a rule that let go on one line: its name, who met it, and whether a card did or it was read
 * in full.
 */
const drawLine = (
  grid: Grid,
  ctx: FrameContext,
  { w, x, y }: Pick<Rect, 'w' | 'x' | 'y'>,
  play: Play,
): void => {
  const writer = writerOf(ctx.state, play.agentId);
  const quiet: Style = { bold: false, fg: Palette.muted };
  grid.segments(
    x,
    y,
    [
      ...markedName('rule', play.title, quiet),
      { fg: developerColor(ctx.state, play.login), text: '  ■ ' },
      ...(writer === undefined ? [] : writerName(ctx.state, writer, quiet)),
      { fg: Palette.faint, text: `  ${play.state.text.split(' · ')[0] ?? ''}` },
    ],
    w,
  );
};

/**
 * Draws the rules holding a write or being read right now as cards, each with what it requires, the
 * wider the fewer there are. Those that let go keep a line each under them. With none holding, the
 * last one that did stays as the card, so what a rule asks is always on the panel.
 */
export const drawRulesInPlay = (grid: Grid, ctx: FrameContext, rect: Rect): void => {
  const plays = playsOf(ctx);
  if (plays.length === 0) {
    grid.put(
      rect.x,
      rect.y,
      fit(
        'No write has met a rule yet. Each one that holds a write shows here with what it asks.',
        rect.w,
      ),
      { fg: Palette.muted },
    );
    return;
  }
  const widest = Math.max(1, Math.floor(rect.w / CardColumns));
  const holding = Math.max(1, plays.filter(({ isActive }) => isActive).length);
  const deepest = Math.max(1, Math.floor(rect.h / CardRows));
  const columns = Math.min(widest, Math.max(holding, Math.min(2, plays.length)));
  const rows = Math.min(deepest, Math.ceil(holding / columns));
  const w = Math.floor(rect.w / columns);
  const h = Math.min(CardRowLimit, Math.floor(rect.h / rows));
  const cards = plays.slice(0, columns * rows);
  cards.forEach((play, index) => {
    drawCard(
      grid,
      ctx,
      {
        h,
        w: w - 2,
        x: rect.x + (index % columns) * w,
        y: rect.y + Math.floor(index / columns) * h,
      },
      play,
    );
  });
  const across = Math.max(1, Math.floor(rect.w / LineColumns));
  const lineW = Math.floor(rect.w / across);
  const left = rect.h - rows * h;
  plays.slice(cards.length, cards.length + across * left).forEach((play, index) => {
    drawLine(
      grid,
      ctx,
      {
        w: lineW - 2,
        x: rect.x + (index % across) * lineW,
        y: rect.y + rows * h + Math.floor(index / across),
      },
      play,
    );
  });
};

/**
 * Draws how many rules hold a write now, set into the panel's top edge after its title.
 */
export const drawRulesCount = (
  grid: Grid,
  ctx: FrameContext,
  { x, y }: Pick<Rect, 'x' | 'y'>,
): void => {
  const holding = playsOf(ctx).filter(({ isActive }) => isActive).length;
  const text = holding > 0 ? ` ${plural(holding, 'rule')} right now ` : ' none holds a write now ';
  grid.put(x, y, fit(text, width(text)), {
    bold: holding > 0,
    fg: holding > 0 ? Palette.amber : Palette.muted,
  });
};
