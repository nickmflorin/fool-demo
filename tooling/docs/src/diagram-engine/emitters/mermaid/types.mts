import type { MermaidArrow, MermaidClassLayer } from './constants.mts';
import type { BuildState, EdgeKind } from '../../constants.mts';
import type { GraphNode } from '../../graph/index.mts';
import type { Palette } from '../../theme/index.mts';

/**
 * Defines the delimiters Mermaid writes around a node's label to give the node a shape.
 */
export interface MermaidShape {
  readonly close: string;
  readonly open: string;
}

/**
 * Defines one Mermaid class a node can be drawn with.
 */
export interface MermaidClass {
  /**
   * The style declarations the class applies to the nodes it names.
   */
  readonly definition: string;
  readonly name: string;
}

/**
 * Defines a Mermaid class placed in the layer that orders it among a node's classes.
 */
export interface LayeredMermaidClass extends MermaidClass {
  readonly layer: MermaidClassLayer;
}

/**
 * Defines one Mermaid class together with the nodes it applies to.
 */
export interface MermaidClassMembers {
  readonly definition: string;
  /**
   * The identifiers of the nodes the class applies to.
   */
  readonly ids: readonly string[];
  readonly layer: MermaidClassLayer;
}

/**
 * Defines the palette one node is drawn in apart from its kind, under the name of the class that
 * carries it.
 */
export interface MermaidNodePalette {
  readonly name: string;
  readonly palette: Palette;
}

/**
 * Defines how the frame of one subgraph is drawn.
 */
export interface MermaidFrame {
  /**
   * The choice to draw the frame's outline dashed rather than solid.
   */
  readonly dashed: boolean;
  /**
   * The label drawn on the frame in place of the group's own.
   */
  readonly label?: string;
  readonly palette: Palette;
}

/**
 * Defines how one edge is drawn.
 */
export interface MermaidEdgeDrawing {
  readonly arrow: MermaidArrow;
  /**
   * The style declarations applied to the edge's link, or null where the link keeps Mermaid's
   * default look.
   */
  readonly linkStyle: null | string;
}

/**
 * Defines the look a {@link MermaidEmitter} draws a graph in.
 */
export interface IMermaidStyle {
  classesOf(node: GraphNode): readonly MermaidClass[];
  /**
   * The lines the style adds to the config of the diagram's frontmatter.
   */
  readonly configLines: readonly string[];
  edgeOf(kind: EdgeKind, state: BuildState): MermaidEdgeDrawing;
  /**
   * Builds the style declarations of a subgraph's frame, or null where the style draws no frame.
   */
  frameStyleOf(frame: MermaidFrame): null | string;
  /**
   * Builds the class that draws a node in its own palette, or null where the style draws no
   * palette.
   */
  paletteClassOf(nodePalette: MermaidNodePalette): MermaidClass | null;
  shapeOf(node: GraphNode): MermaidShape;
  textOf(node: GraphNode): string;
}

/**
 * Defines how a {@link MermaidEmitter} draws a graph beyond what the graph itself holds.
 */
export interface MermaidEmitOptions {
  /**
   * The frame of each subgraph, keyed by the subgraph's identifier.
   */
  readonly frames?: ReadonlyMap<string, MermaidFrame>;
  /**
   * The palette of each node drawn apart from its kind, keyed by the node's identifier.
   */
  readonly nodePalettes?: ReadonlyMap<string, MermaidNodePalette>;
  /**
   * The look the graph is drawn in.
   *
   * The plain look draws no frame style and no class, so under it a frame changes only its
   * subgraph's label and a node's palette changes nothing.
   *
   * @default PlainMermaidStyle.of()
   */
  readonly style?: IMermaidStyle;
}
