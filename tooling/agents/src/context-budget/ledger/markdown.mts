import type { LedgerDelta } from './report.mts';

/**
 * Defines one step of the severity ramp a percentage change is graded against.
 */
interface SeverityBand {
  /**
   * The square shown beside the percentage.
   */
  readonly emoji: string;
  /**
   * The smallest absolute percentage that reaches this step.
   */
  readonly floor: number;
}

/**
 * Defines the squares shown beside a figure that grew, steepest first.
 *
 * Ten percent is where a move stops reading as the ordinary cost of editing a rule and starts
 * reading as a decision somebody made, so it is where the ramp turns red rather than amber.
 */
const IncreaseBands = [
  { emoji: '🟥', floor: 10 },
  { emoji: '🟧', floor: 5 },
  { emoji: '🟨', floor: 2 },
] as const satisfies readonly SeverityBand[];

/**
 * Defines the squares shown beside a figure that shrank, steepest first.
 *
 * The steep end is a circle because the emoji palette carries a single green square, so the shape
 * rather than the shade separates a corpus trimmed from one cut back deliberately.
 */
const DecreaseBands = [
  { emoji: '🟢', floor: 10 },
  { emoji: '🟩', floor: 2 },
] as const satisfies readonly SeverityBand[];

const NegligibleBand = '⬜';

const MissingCell = '-';

const SmallestGradedFloor = Math.min(
  ...IncreaseBands.map(band => band.floor),
  ...DecreaseBands.map(band => band.floor),
);

const bandOf = (percent: number): string => {
  const magnitude = Math.abs(percent);
  const bands = percent < 0 ? DecreaseBands : IncreaseBands;
  return bands.find(band => magnitude >= band.floor)?.emoji ?? NegligibleBand;
};

/**
 * Renders one ramp's steps as legend entries, shallowest first.
 *
 * Each step runs from its own floor to the next one up, and the steepest runs open-ended, so the
 * boundary figure itself is claimed by the step the grading gives it rather than by the one above.
 * The entries are read off the ramp rather than restated beside it, which is the only thing that
 * keeps the key and the squares it explains from disagreeing.
 */
const rampLegend = (bands: readonly SeverityBand[], direction: 'down' | 'up'): string[] =>
  bands.toReversed().map((band, index, ascending) => {
    const ceiling = ascending.at(index + 1)?.floor;
    const span = ceiling === undefined ? `${band.floor}%+` : `${band.floor}–${ceiling}%`;
    return `${band.emoji} ${direction} ${span}`;
  });

/**
 * Renders the key to the squares {@link deltaTable} grades its percentages with.
 */
export const bandLegend = (): string =>
  [
    `${NegligibleBand} under ${SmallestGradedFloor}% either way`,
    ...rampLegend(IncreaseBands, 'up'),
    ...rampLegend(DecreaseBands, 'down'),
  ].join(' · ');

/**
 * Groups a figure's digits in threes.
 *
 * The grouping is written out rather than taken from {@link Intl}, because a figure rendered into a
 * pull request comment has to read identically whatever ICU data the runner's node was built
 * against.
 */
const grouped = (value: number): string =>
  String(Math.abs(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/**
 * Renders the percentage a figure moved by, against what it was.
 *
 * A figure only one checkout measures has no percentage, because there is no original for the move
 * to be a proportion of, and neither has one that was zero. The first two name which side is
 * missing in `Δ %`; a figure that was zero prints a hyphen there instead, so the column itself
 * separates them.
 *
 * The square grades the rounded figure rather than the exact one, so that the colour and the number
 * beside it cannot disagree: a move of 9.96 percent prints as `+10.0%`, and grading what was
 * computed would show it amber under a legend that calls ten percent red.
 */
const percentCell = (delta: LedgerDelta): string => {
  if (delta.before === null) {
    return 'new';
  }
  if (delta.after === null) {
    return 'gone';
  }
  if (delta.before === 0) {
    return MissingCell;
  }
  const percent = ((delta.after - delta.before) / delta.before) * 100;
  const shown = percent.toFixed(1);
  return `${bandOf(Number(shown))} ${percent > 0 ? '+' : ''}${shown}%`;
};

const figureCell = (value: null | number): string =>
  value === null ? MissingCell : grouped(value);

const tokenCell = (delta: LedgerDelta): string => {
  const moved = (delta.after ?? 0) - (delta.before ?? 0);
  return `${moved < 0 ? '-' : '+'}${grouped(moved)}`;
};

/**
 * Renders the figures that moved as a table GitHub will render in a comment.
 *
 * The percentage carries a colored square rather than a color, because a comment body is sanitized
 * before it renders: the `style` attribute and the `font` element are both stripped, which leaves
 * an emoji, an externally hosted image, and a backticked color model GitHub draws a swatch for. The
 * swatch is the closest of the three and still loses: it prints the literal hex beside the
 * percentage, renders nowhere but a comment thread, and carries no shape to separate the two greens
 * the palette cannot distinguish by shade.
 */
export const deltaTable = (deltas: readonly LedgerDelta[]): string[] =>
  deltas.length === 0
    ? []
    : [
        '| Figure | Before | After | Δ tokens | Δ % |',
        '| --- | ---: | ---: | ---: | --- |',
        ...deltas.map(
          delta =>
            `| \`${delta.label}\` | ${figureCell(delta.before)} | ${figureCell(delta.after)} | ` +
            `${tokenCell(delta)} | ${percentCell(delta)} |`,
        ),
      ];
