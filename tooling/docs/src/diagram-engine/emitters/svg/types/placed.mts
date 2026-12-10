import type { EdgeKind, NodeKind, NodeStatus, TextAnchor } from '../../../constants.mts';
import type { GraphNode, NodeBullet } from '../../../graph/index.mts';
import type { Box, Point, Size } from '../../../layout/index.mts';
import type { Palette } from '../../../theme/index.mts';

/**
 * Defines a node ready to draw as SVG, with its text already wrapped into lines.
 */
export interface PlacedNode extends Box, Pick<GraphNode, 'state'> {
  /**
   * The small caption drawn above the title.
   */
  readonly badge?: string;
  /**
   * The lines drawn beneath the title.
   */
  readonly body: readonly string[];
  readonly bullets?: readonly NodeBullet[];
  /**
   * The colour that fills this node in place of its kind's fill, so one node can be tinted apart
   * from the others of its kind.
   */
  readonly fill?: string;
  /**
   * The link the node opens when it is clicked.
   */
  readonly href?: string;
  /**
   * The identifier of the graph node the box draws.
   */
  readonly id?: string;
  readonly kind: NodeKind;
  readonly status?: NodeStatus;
  /**
   * The tooltip shown on hover, in place of the title.
   */
  readonly tip?: string;
  /**
   * The lines of the title.
   */
  readonly title: readonly string[];
}

/**
 * Defines a group's frame ready to draw as SVG.
 */
export interface PlacedCluster extends Box {
  /**
   * The choice to draw the frame with a dashed stroke rather than a solid one.
   */
  readonly dashed?: boolean;
  readonly label: string;
  readonly palette: Palette;
  readonly status?: NodeStatus;
}

/**
 * Defines an edge ready to draw as SVG.
 */
export interface PlacedEdge {
  /**
   * The choice to draw an arrowhead at the origin as well as at the target.
   */
  readonly bothEnds?: boolean;
  /**
   * The identifier of the node the edge leaves.
   */
  readonly from?: string;
  readonly kind: EdgeKind;
  /**
   * The SVG path data of the edge's line.
   */
  readonly path: string;
  /**
   * The identifier of the node the edge enters.
   */
  readonly to?: string;
}

/**
 * Defines an edge's label ready to draw as SVG, centred vertically on its point.
 */
export interface PlacedLabel extends Point {
  readonly anchor: TextAnchor;
  /**
   * The kind of the edge the label belongs to, whose colour the label takes.
   */
  readonly kind: EdgeKind;
  readonly lines: readonly string[];
}

/**
 * Defines a whole diagram ready to draw as SVG.
 */
export interface PlacedGraph extends Size {
  readonly clusters: readonly PlacedCluster[];
  readonly edges: readonly PlacedEdge[];
  readonly labels: readonly PlacedLabel[];
  readonly nodes: readonly PlacedNode[];
}
