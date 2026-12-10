import type {
  BuildState,
  ClusterTone,
  EdgeKind,
  FontWeight,
  NodeKind,
  NodeShape,
  NodeStatus,
} from '../constants.mts';

/**
 * Defines the fill and stroke colours a shape is painted in.
 */
export interface Palette {
  readonly fill: string;
  readonly stroke: string;
}

/**
 * Defines how one node kind is drawn.
 */
export interface NodeStyle extends Palette {
  /**
   * The SVG dash pattern of the outline, or absent for a solid one.
   */
  readonly dash?: string;
  /**
   * The corner radius of the node's box.
   */
  readonly rx: number;
  readonly shape: NodeShape;
  readonly strokeWidth: number;
  readonly titleWeight: FontWeight;
}

/**
 * Defines the stroke a node's outline is drawn with once its status is applied.
 */
export interface ShapeStroke {
  readonly color: string;
  readonly width: number;
}

/**
 * Defines the outline a status draws in place of a node's or a group's own stroke.
 */
export interface StatusOutline {
  readonly stroke: string;
  readonly width: number;
}

/**
 * Defines the dash and the opacity a build state draws a node, and the edges touching it, in.
 */
export interface BuildStateLook {
  readonly dash: string;
  readonly opacity: number;
}

/**
 * Defines how one edge kind is drawn.
 */
export interface EdgeStyle {
  readonly color: string;
  /**
   * The SVG dash pattern of the line, or absent for a solid one.
   */
  readonly dash?: string;
  readonly width: number;
}

/**
 * Defines the type and the base colours a theme sets for every diagram it draws.
 */
export interface ThemeTokens {
  /**
   * The size of a node's body text, in SVG user units.
   */
  readonly bodySize: number;
  readonly fontFamily: string;
  /**
   * The colour of headings and node titles.
   */
  readonly ink: string;
  /**
   * The colour of the legend's frame.
   */
  readonly legendBorder: string;
  /**
   * The distance between two lines of a node's body, in SVG user units.
   */
  readonly lineHeight: number;
  /**
   * The colour of secondary text.
   */
  readonly muted: string;
  /**
   * The colour of a node's stroke.
   */
  readonly outline: string;
  /**
   * The background colour of the diagram and its legend.
   */
  readonly paper: string;
  /**
   * The size of a node's title text, in SVG user units.
   */
  readonly titleSize: number;
}

/**
 * Defines the data a theme is built from, a style for every tone, kind, status and build state it
 * can draw.
 */
export interface ThemeData {
  readonly clusters: Readonly<Record<ClusterTone, Palette>>;
  readonly edges: Readonly<Record<EdgeKind, EdgeStyle>>;
  readonly nodes: Readonly<Record<NodeKind, NodeStyle>>;
  /**
   * The look each build state draws, where `null` draws the node as a built one.
   */
  readonly states: Readonly<Record<BuildState, BuildStateLook | null>>;
  /**
   * The outline each status draws, where `null` leaves the node or group its own stroke.
   */
  readonly statuses: Readonly<Record<NodeStatus, null | StatusOutline>>;
  readonly tokens: ThemeTokens;
}

/**
 * Defines the theme a diagram is drawn in, as an emitter reads it.
 */
export interface ITheme extends ThemeTokens {
  /**
   * Resolves the palette a group of the tone is drawn in.
   */
  cluster(tone: ClusterTone): Palette;
  /**
   * Resolves the style an edge of the kind is drawn in.
   */
  edge(kind: EdgeKind): EdgeStyle;
  /**
   * Resolves the style a node of the kind is drawn in.
   */
  node(kind: NodeKind): NodeStyle;
  /**
   * Resolves the look a node in the build state is drawn in, or `null` where it draws as a built
   * one.
   */
  state(state: BuildState): BuildStateLook | null;
  /**
   * Resolves the outline the status draws, or `null` where the node or group keeps its own stroke.
   */
  status(status: NodeStatus): null | StatusOutline;
}
