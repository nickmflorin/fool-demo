import type { FrameContext } from './context.ts';
import type { Rect } from './effects.ts';
import type { Grid, Segment } from './grid.ts';
import type { PullOutcome } from '../outcome.ts';

import { pullOutcomes } from '../outcome.ts';
import { plainTitle, plural } from '../words.ts';

import { drawBox } from './flowchart.ts';
import { fit, width } from './grid.ts';
import { developerColor, Palette, span } from './theme.ts';

/**
 * Defines one step of a change's path: what it is called and what it did, which
 * is nothing where the change never took the step.
 */
interface PathStep {
  isOpen?: boolean;
  lines: readonly string[];
  title: string;
}

/**
 * Defines the columns between two steps, where the arrow runs.
 */
const Gap = 3;

/**
 * Defines the rows a change takes drawn as boxes: its title, its boxes, and the blank under them.
 */
const BoxRows = 6;
const ChangeRows = BoxRows + 2;

const answersOf = ({ declined, fixed }: PullOutcome['answered']): string[] => [
  ...(fixed > 0 ? [`${fixed} fixed`] : []),
  ...(declined > 0 ? [`${declined} declined`] : []),
];

const pathOf = (outcome: PullOutcome): readonly PathStep[] => [
  {
    lines:
      outcome.written === null
        ? []
        : [
            plural(outcome.written.files, 'file'),
            outcome.written.fixed === 0
              ? 'no problems'
              : plural(outcome.written.fixed, 'fix', 'fixes'),
            ...(outcome.written.seconds === null ? [] : [`in ${span(outcome.written.seconds)}`]),
          ],
    title: 'write',
  },
  {
    lines:
      outcome.selfReview === null
        ? []
        : [
            'by agents',
            outcome.selfReview === 0 ? 'no comments' : plural(outcome.selfReview, 'comment'),
          ],
    title: 'own review',
  },
  {
    lines:
      outcome.teammates === null
        ? []
        : [
            plural(outcome.teammates.rounds, 'round'),
            plural(outcome.teammates.comments, 'comment'),
            ...(outcome.teammates.approved ? ['approved'] : []),
          ],
    title: 'review',
  },
  { lines: answersOf(outcome.answered), title: 'answers' },
  {
    lines:
      outcome.ci.runs === 0
        ? []
        : [
            plural(outcome.ci.runs, 'run'),
            outcome.ci.failed === 0 ? 'none failed' : `${outcome.ci.failed} failed`,
            ...(outcome.ci.fixed > 0 ? ['fixed'] : []),
          ],
    title: 'tests',
  },
  {
    lines:
      outcome.rebased === null
        ? []
        : /conflict/i.test(outcome.rebased)
          ? ['conflict', 'resolved']
          : ['caught up', 'with main'],
    title: 'rebase',
  },
  {
    isOpen: !outcome.merged,
    lines: outcome.merged
      ? ['into main', ...(outcome.took === null ? [] : [`after ${span(outcome.took)}`])]
      : ['still open'],
    title: 'merge',
  },
];

const titleOf = (ctx: FrameContext, outcome: PullOutcome): Segment[] => [
  { fg: developerColor(ctx.state, outcome.author), text: '■ ' },
  { bold: true, fg: Palette.title, text: `#${outcome.number} ` },
  { bold: true, fg: Palette.text, text: plainTitle(outcome.title) },
];

/**
 * Draws one change as a row of boxes, each step in its own column so the changes compare, with the
 * arrow running straight past a step the change never took.
 */
const drawPath = (grid: Grid, ctx: FrameContext, rect: Rect, path: readonly PathStep[]): void => {
  const w = Math.floor((rect.w - (path.length - 1) * Gap) / path.length);
  const taken = path.flatMap((step, index) =>
    step.lines.length === 0 ? [] : [{ step, x: rect.x + index * (w + Gap) }],
  );
  taken.forEach(({ step, x }, index) => {
    drawBox(
      grid,
      ctx,
      { h: BoxRows, w, x, y: rect.y },
      {
        id: step.title,
        lines: step.lines.map(text => [{ fg: Palette.text, text }]),
        state: step.isOpen === true ? 'queued' : 'done',
        time: '',
        title: step.title,
      },
    );
    const next = taken.at(index + 1);
    if (next !== undefined) {
      grid.put(x + w, rect.y + 2, `${'─'.repeat(next.x - x - w - 1)}▶`, { fg: Palette.rail });
    }
  });
};

/**
 * Tells whether a step's title and the first of what it did fit its column.
 */
const isRoomy = ({ lines: [first = ''], title }: PathStep, w: number): boolean =>
  width(title) + width(first) + 6 <= w;

/**
 * Draws one change as a line of steps with arrows between them, where there are too many for boxes,
 * and what each step did in a line under it where there is one. Without one, a step in `brief` says
 * the first of what it did beside its title.
 */
const drawPathLine = (
  grid: Grid,
  rect: Rect,
  path: readonly PathStep[],
  brief: ReadonlySet<string>,
): void => {
  const w = Math.floor(rect.w / path.length);
  const taken = path.flatMap((step, index) =>
    step.lines.length === 0 ? [] : [{ step, x: rect.x + index * w }],
  );
  taken.forEach(({ step, x }, index) => {
    const isOpen = step.isOpen === true;
    const end = grid.segments(x, rect.y, [
      { fg: isOpen ? Palette.faint : Palette.green, text: isOpen ? '· ' : '✓ ' },
      { fg: isOpen ? Palette.faint : Palette.text, text: step.title },
      ...(brief.has(step.title) ? [{ fg: Palette.muted, text: ` ${step.lines.at(0) ?? ''}` }] : []),
    ]);
    const next = taken.at(index + 1);
    if (next !== undefined) {
      grid.put(end + 1, rect.y, `${'─'.repeat(Math.max(0, next.x - end - 3))}▶`, {
        fg: Palette.rail,
      });
    }
    if (rect.h > 1) {
      grid.put(x + 2, rect.y + 1, fit(step.lines.join(' · '), w - 3), { fg: Palette.muted });
    }
  });
};

/**
 * Returns the run in a line: what it opened and merged, and what was found and fixed on the way.
 */
const runLine = (outcomes: readonly PullOutcome[], ctx: FrameContext): Segment[] => {
  const sum = (count: (outcome: PullOutcome) => number): number =>
    outcomes.reduce((total, outcome) => total + count(outcome), 0);

  const merged = outcomes.filter(outcome => outcome.merged).length;
  const failed = sum(({ ci }) => ci.fixed);
  const facts = [
    `${merged} of ${plural(outcomes.length, 'pull request')} merged`,
    `${plural(ctx.state.activity.reviewCards.length, 'review')} posted`,
    `${plural(
      sum(({ answered }) => answered.fixed),
      'comment',
    )} fixed`,
    `${sum(({ answered }) => answered.declined)} declined`,
    ...(failed > 0 ? [`${plural(failed, 'CI failure')} fixed`] : []),
  ];
  return [
    { bold: true, fg: Palette.title, text: 'THE RUN  ' },
    { fg: Palette.text, text: facts.join(' · ') },
  ];
};

/**
 * Renders the path every pull request of the run took, once nothing is left to follow: a row of
 * boxes each where they fit, and otherwise a line each.
 */
export const drawOutcome = (grid: Grid, ctx: FrameContext, rect: Rect): void => {
  const outcomes = pullOutcomes(ctx.state);
  grid.segments(rect.x, rect.y + 1, runLine(outcomes, ctx), rect.w);
  const area: Rect = { ...rect, h: rect.h - 3, y: rect.y + 3 };
  if (outcomes.length * ChangeRows <= area.h + 1) {
    const spare = Math.floor((area.h - outcomes.length * ChangeRows) / (outcomes.length + 1));
    const each = ChangeRows + Math.min(3, Math.max(0, spare));
    const top = area.y + Math.max(0, Math.floor((area.h - outcomes.length * each + 1) / 2));
    outcomes.forEach((outcome, index) => {
      const y = top + index * each;
      grid.segments(area.x, y, titleOf(ctx, outcome), area.w);
      drawPath(grid, ctx, { ...area, y: y + 1 }, pathOf(outcome));
    });
    return;
  }
  const each = [4, 3, 2].find(rows => outcomes.length * rows <= area.h + 1) ?? 2;
  const isBrief = each < 4;
  const paths = outcomes.map(pathOf);
  // A step says what it did on every line or on none, so a missing count never reads as nothing.
  const brief = new Set(
    (isBrief ? (paths.at(0) ?? []) : [])
      .map(({ title }) => title)
      .filter(title =>
        paths.every(path =>
          path
            .filter(step => step.title === title)
            .every(step => isRoomy(step, Math.floor((area.w - 2) / path.length))),
        ),
      ),
  );
  outcomes.slice(0, Math.floor((area.h + 1) / each)).forEach((outcome, index) => {
    const y = area.y + index * each;
    grid.segments(area.x, y, titleOf(ctx, outcome), area.w);
    drawPathLine(
      grid,
      { h: isBrief ? 1 : 2, w: area.w - 2, x: area.x + 2, y: y + 1 },
      pathOf(outcome),
      brief,
    );
  });
};
