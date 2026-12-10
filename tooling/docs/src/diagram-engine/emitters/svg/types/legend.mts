import type { BuildState, EdgeKind, LegendSwatch, NodeKind } from '../../../constants.mts';
import type { Point } from '../../../layout/index.mts';
import type { ITheme, Palette } from '../../../theme/index.mts';

/**
 * Defines one entry of a diagram's legend, by the swatch drawn beside its text, if any.
 */
export type LegendEntry =
  | {
      readonly kind: EdgeKind;
      readonly palette?: never;
      readonly state?: never;
      readonly swatch: typeof LegendSwatch.Edge;
      readonly text: string;
    }
  | {
      readonly kind: NodeKind;
      readonly palette?: never;
      readonly state?: never;
      readonly swatch: typeof LegendSwatch.Node;
      readonly text: string;
    }
  | {
      readonly kind?: never;
      readonly palette: Palette;
      readonly state?: never;
      readonly swatch: typeof LegendSwatch.Palette;
      readonly text: string;
    }
  | {
      readonly kind?: never;
      readonly palette?: never;
      readonly state: BuildState;
      readonly swatch: typeof LegendSwatch.State;
      readonly text: string;
    }
  | {
      readonly kind?: never;
      readonly palette?: never;
      readonly state?: never;
      readonly swatch: typeof LegendSwatch.Text;
      readonly text: string;
    };

/**
 * Defines where a legend's panel is drawn, by its top-left corner and its width.
 */
export interface LegendPlacement extends Point {
  readonly width: number;
}

/**
 * Defines how a legend lays out its entries and the theme it is drawn in.
 */
export interface LegendOptions {
  /**
   * The number of columns the entries are set in.
   *
   * @default `1`
   */
  readonly columns?: number;
  /**
   * The theme the legend is drawn in.
   *
   * @default `Theme.overview`
   */
  readonly theme?: ITheme;
}
