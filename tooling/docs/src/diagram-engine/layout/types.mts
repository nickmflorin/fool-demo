import type { EdgeKind, LayoutRanker } from '../constants.mts';
import type { GraphGroup, GraphNode } from '../graph/index.mts';

/**
 * Defines a position in a diagram's coordinate space.
 */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/**
 * Defines the extent of a node, a label or a whole diagram.
 */
export type Size = {
  readonly height: number;
  readonly width: number;
};

/**
 * Defines a rectangle by its top-left corner and its extent.
 */
export interface Box extends Point, Size {}

/**
 * Describes the spacing options dagre lays a graph out with, under dagre's own names.
 */
export interface LayoutSpacing {
  readonly edgesep: number;
  readonly marginx: number;
  readonly marginy: number;
  readonly nodesep: number;
  readonly ranksep: number;
}

/**
 * Defines how one diagram lays its graphs out.
 */
export interface LayoutOptions {
  /**
   * The size an edge label takes in the layout, given its caption.
   */
  readonly measureEdgeLabel: (label: string) => Size;
  /**
   * The size a node's box takes in the layout.
   */
  readonly measureNode: (node: GraphNode) => Size;
  readonly ranker: LayoutRanker;
  readonly spacing: LayoutSpacing;
}

/**
 * Defines a graph node with the box the layout placed it in.
 */
export interface LaidOutNode extends Box {
  readonly group?: GraphGroup;
  readonly node: GraphNode;
}

/**
 * Defines a graph group with the frame the layout placed around its members.
 */
export interface LaidOutCluster extends Box {
  readonly group: GraphGroup;
}

/**
 * Defines a graph edge with the route the layout gave it.
 */
export interface RoutedEdge {
  readonly from: string;
  readonly kind: EdgeKind;
  readonly label: string;
  /**
   * The horizontal centre of the edge's label, or of the route's first point on an unlabelled edge
   * that dagre gave no label position.
   */
  readonly labelX: number;
  /**
   * The vertical centre of the edge's label, or of the route's first point on an unlabelled edge
   * that dagre gave no label position.
   */
  readonly labelY: number;
  /**
   * The points the edge passes through, from its origin to its target.
   */
  readonly points: readonly [Point, Point, ...Point[]];
  readonly to: string;
}

/**
 * Defines a laid-out graph: its placed nodes, group frames and routed edges, and its extent.
 */
export interface GraphLayoutData extends Size {
  readonly clusters: readonly LaidOutCluster[];
  readonly edges: readonly RoutedEdge[];
  readonly nodes: readonly LaidOutNode[];
}

/**
 * Defines the distance a layout is moved by along each axis.
 */
export interface LayoutOffset {
  readonly dx: number;
  readonly dy: number;
}

/**
 * Defines a laid-out graph that can be moved as a whole.
 */
export interface IGraphLayout extends GraphLayoutData {
  /**
   * Derives the layout with every box, route and label moved by an offset.
   */
  translatedBy(offset: LayoutOffset): IGraphLayout;
}

/**
 * Defines a curve's path data partway through building it.
 */
export interface CurveProgress {
  /**
   * The control point of the next curve segment.
   */
  readonly control: Point;
  /**
   * The SVG path data built so far.
   */
  readonly path: string;
}
