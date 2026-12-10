import { Lazy } from '@tooling/monorepo/model/base';

import type { LegendEntry, LegendOptions, LegendPlacement } from './types/index.mts';
import type { BuildState } from '../../constants.mts';
import type { Point } from '../../layout/index.mts';
import type { EdgeStyle, ITheme, NodeStyle, Palette } from '../../theme/index.mts';

import { FontWeight, LegendSwatch, TextAnchor } from '../../constants.mts';
import { Theme } from '../../theme/index.mts';

import { dashAttribute, opacityAttribute, svgText } from './markup.mts';

/**
 * Draws a diagram's legend in SVG: a framed panel of entries, each a swatch and its text.
 */
export class Legend {
  private static readonly firstRowOffset = 40;
  private static readonly frameHeight = 38;
  private static readonly inset = 14;
  private static readonly rowHeight = 18;
  private static readonly swatchLength = 40;
  private static readonly swatchTextOffset = 50;
  private static readonly titleOffset = 20;

  /**
   * The height of the panel the legend draws, in SVG user units.
   */
  public get height(): number {
    return this.#height.value;
  }

  readonly #columns: number;
  readonly #entries: readonly LegendEntry[];
  readonly #rows = new Lazy(() => Math.ceil(this.#entries.length / this.#columns));
  readonly #height = new Lazy(() => Legend.frameHeight + Legend.rowHeight * this.#rows.value);
  readonly #theme: ITheme;

  private constructor(
    entries: readonly LegendEntry[],
    { columns, theme }: Required<LegendOptions>,
  ) {
    this.#entries = entries;
    this.#columns = columns;
    this.#theme = theme;
  }

  public static of(
    entries: readonly LegendEntry[],
    { columns = 1, theme = Theme.overview }: LegendOptions = {},
  ): Legend {
    return new Legend(entries, { columns, theme });
  }

  private static edgeSwatch(style: EdgeStyle, at: Point): string {
    return (
      `<line x1="${at.x}" y1="${at.y - 4}" x2="${at.x + Legend.swatchLength}" y2="${at.y - 4}" ` +
      `stroke="${style.color}" stroke-width="2"${dashAttribute(style.dash)}/>`
    );
  }

  private static nodeSwatch(style: NodeStyle, at: Point): string {
    return (
      `<rect x="${at.x}" y="${at.y - 10}" width="${Legend.swatchLength}" height="12" rx="3" ` +
      `fill="${style.fill}" stroke="${style.stroke}" stroke-width="${style.strokeWidth}"` +
      `${dashAttribute(style.dash)}/>`
    );
  }

  private static paletteSwatch(palette: Palette, at: Point): string {
    return (
      `<rect x="${at.x}" y="${at.y - 10}" width="${Legend.swatchLength}" height="12" rx="3" ` +
      `fill="${palette.fill}" stroke="${palette.stroke}" stroke-width="1"/>`
    );
  }

  public render(placement: LegendPlacement): string {
    const columnWidth = (placement.width - 2 * Legend.inset) / this.#columns;
    return [
      `<rect x="${placement.x}" y="${placement.y}" width="${placement.width}" ` +
        `height="${this.height}" rx="10" ` +
        `fill="${this.#theme.paper}" stroke="${this.#theme.legendBorder}"/>`,
      svgText({
        anchor: TextAnchor.Start,
        fill: this.#theme.ink,
        size: 11.5,
        text: 'Legend',
        weight: FontWeight.Bold,
        x: placement.x + Legend.inset,
        y: placement.y + Legend.titleOffset,
      }),
      ...this.#entries.map((entry, index) =>
        this.entryOf(entry, {
          x: placement.x + Legend.inset + columnWidth * Math.floor(index / this.#rows.value),
          y: placement.y + Legend.firstRowOffset + Legend.rowHeight * (index % this.#rows.value),
        }),
      ),
    ].join('\n');
  }

  private entryOf(entry: LegendEntry, at: Point): string {
    switch (entry.swatch) {
      case LegendSwatch.Edge:
        return [
          Legend.edgeSwatch(this.#theme.edge(entry.kind), at),
          this.swatchedTextAt(entry.text, at),
        ].join('\n');
      case LegendSwatch.Node:
        return [
          Legend.nodeSwatch(this.#theme.node(entry.kind), at),
          this.swatchedTextAt(entry.text, at),
        ].join('\n');
      case LegendSwatch.Palette:
        return [Legend.paletteSwatch(entry.palette, at), this.swatchedTextAt(entry.text, at)].join(
          '\n',
        );
      case LegendSwatch.State:
        return [this.stateSwatch(entry.state, at), this.swatchedTextAt(entry.text, at)].join('\n');
      case LegendSwatch.Text:
        return this.textAt(entry.text, at);
    }
  }

  private stateSwatch(state: BuildState, at: Point): string {
    const look = this.#theme.state(state);
    return (
      `<rect x="${at.x}" y="${at.y - 10}" width="${Legend.swatchLength}" height="12" rx="3" ` +
      `fill="${this.#theme.paper}" stroke="${this.#theme.outline}" stroke-width="1.2"` +
      `${dashAttribute(look?.dash)}${opacityAttribute(look?.opacity)}/>`
    );
  }

  private swatchedTextAt(text: string, at: Point): string {
    return this.textAt(text, { x: at.x + Legend.swatchTextOffset, y: at.y });
  }

  private textAt(text: string, at: Point): string {
    return svgText({
      anchor: TextAnchor.Start,
      fill: this.#theme.muted,
      size: 10,
      text,
      x: at.x,
      y: at.y,
    });
  }
}
