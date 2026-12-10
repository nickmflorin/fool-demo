import type { LegendEntry, LegendOptions, LegendPlacement } from './legend.mts';
import type { FontWeight, TextAnchor } from '../../../constants.mts';
import type { Point } from '../../../layout/index.mts';
import type { ITheme } from '../../../theme/index.mts';

/**
 * Defines the legend an SVG diagram draws.
 */
export interface SvgLegend extends Pick<LegendOptions, 'columns'> {
  readonly entries: readonly LegendEntry[];
  readonly placement: LegendPlacement;
}

/**
 * Defines the heading drawn at the top of an SVG diagram.
 */
export interface SvgHeader {
  /**
   * The line set beneath the title, in muted type.
   */
  readonly note?: string;
  readonly title: string;
}

/**
 * Defines what an SVG diagram draws around its placed graph, and the theme it is drawn in.
 */
export interface SvgEmitterOptions {
  readonly header?: SvgHeader;
  readonly legend?: SvgLegend;
  /**
   * The theme the diagram is drawn in.
   *
   * @default `Theme.overview`
   */
  readonly theme?: ITheme;
}

/**
 * Defines one line of SVG text and the type it is set in.
 */
export interface SvgText extends Point {
  readonly anchor: TextAnchor;
  /**
   * The colour of the text.
   */
  readonly fill: string;
  /**
   * The font size, in SVG user units.
   */
  readonly size: number;
  readonly text: string;
  readonly weight?: FontWeight;
}
