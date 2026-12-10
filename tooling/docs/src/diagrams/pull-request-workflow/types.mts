import type { IFlowRegions, WorkflowClaims } from '@tooling/monorepo/model';

import type { ClusterMaps } from './cluster-maps.mts';
import type { FlowEdgeStyle, LeanEdgeRole } from './constants.mts';
import type { FlowLegend } from './flow-legend.mts';
import type { LeanFlows } from './lean-flows.mts';
import type {
  FlowClusterSchema,
  FlowEdgeSchema,
  FlowNodeSchema,
  FlowSchema,
  FlowViewSchema,
  FlowWebMetaSchema,
  FlowWebShapeSchema,
} from './schema.mts';
import type {
  BuildState,
  GraphEdge,
  IGraph,
  ITheme,
  LegendEntry,
  NodeBullet,
  Palette,
  Size,
  SvgHeader,
} from '../../diagram-engine/index.mts';
import type { z } from 'zod';

export type FlowWebShape = z.infer<typeof FlowWebShapeSchema>;

export type FlowWebMeta = z.infer<typeof FlowWebMetaSchema>;

export type FlowClusterShape = z.infer<typeof FlowClusterSchema>;

export type FlowShape = z.infer<typeof FlowSchema>;

export type FlowViewShape = z.infer<typeof FlowViewSchema>;

export type FlowNodeShape = z.infer<typeof FlowNodeSchema>;

export type FlowEdgeShape = z.infer<typeof FlowEdgeSchema>;

/**
 * Defines how one group of a flow web view's graph is framed.
 */
export interface FlowGroupFrame {
  readonly dashed: boolean;
  readonly palette: Palette;
}

/**
 * Defines the build a flow or node declares.
 */
export interface DeclaredBuild {
  /**
   * The choice to build the flow or node as an addition to an owner already committed, rather than
   * as a new owner.
   */
  readonly extendsOwner: boolean;
  readonly state: BuildState;
}

/**
 * Defines a flow with its resolved build state and the view that draws it.
 */
export type ResolvedFlow = FlowShape & {
  readonly state: BuildState;
  readonly view: FlowViewShape;
};

/**
 * Defines a node with the values it inherits from its home flow where it declares none.
 */
export interface ResolvedNode {
  /**
   * The choice to build the node as an addition to an owner already committed, rather than as a new
   * owner.
   */
  readonly extendsOwner: boolean;
  /**
   * The flow the node belongs to.
   */
  readonly flow: ResolvedFlow;
  /**
   * The choice to draw the node outside its flow's cluster.
   */
  readonly loose: boolean;
  /**
   * The node as the source declares it.
   */
  readonly node: FlowNodeShape;
  readonly owner: string;
  readonly state: BuildState;
}

/**
 * Defines an edge with the resolved nodes at its two ends.
 */
export interface ResolvedEdge {
  readonly from: ResolvedNode;
  readonly kind: FlowEdgeStyle;
  readonly label: string;
  readonly to: ResolvedNode;
}

/**
 * Defines the flow web once its source is validated and every cross-reference resolved.
 */
export interface IFlowWebResolution {
  /**
   * The claims the flow web makes about which of its steps are built, and the kind of each owner
   * its steps name.
   */
  readonly claims: WorkflowClaims;
  readonly clusters: readonly FlowClusterShape[];
  readonly edges: readonly ResolvedEdge[];
  readonly flows: readonly ResolvedFlow[];
  readonly meta: FlowWebMeta;
  readonly nodes: readonly ResolvedNode[];
  readonly views: readonly FlowViewShape[];
}

/**
 * Defines the problems found in a flow web source, one list of the offending entries per check.
 */
export interface FlowWebCheckContext {
  readonly duplicateFlows: readonly string[];
  readonly duplicateNodes: readonly string[];
  readonly duplicateViews: readonly string[];
  readonly endpointsUnknown: readonly string[];
  readonly flowsInNoView: readonly string[];
  readonly flowsInTwoViews: readonly string[];
  readonly kindBreaches: readonly string[];
  readonly nodesUntouched: readonly string[];
  readonly nodesWithoutFlow: readonly string[];
  /**
   * The ids of declared views that take {@link OverviewId}, the id the overview is drawn under.
   */
  readonly reservedViews: readonly string[];
  readonly statelessExtensions: readonly string[];
  readonly unknownClusters: readonly string[];
  readonly unknownViewFlows: readonly string[];
}

/**
 * Defines a flow web node's text wrapped into lines, and the size of the box that holds it.
 */
export interface MeasuredNode extends Size {
  readonly body: readonly string[];
  readonly bullets: readonly NodeBullet[];
  readonly title: readonly string[];
}

/**
 * Defines one flow web view ready to render: its graph, its header, its legend and its colours.
 */
export interface FlowWebView {
  /**
   * The base name of the SVG file the view is written to.
   */
  readonly file: string;
  readonly graph: IGraph;
  /**
   * The frame each group of the graph is drawn with, its palette and whether it is dashed, keyed by
   * group id, with an entry for every group.
   */
  readonly groupFrames: ReadonlyMap<string, FlowGroupFrame>;
  readonly header: SvgHeader;
  readonly legend: readonly LegendEntry[];
  /**
   * The fills of the nodes tinted apart from their kind, keyed by node id; a node with no entry
   * keeps its kind's fill.
   */
  readonly nodeFills: ReadonlyMap<string, string>;
  /**
   * The repository-relative path of the SVG file the view is written to.
   */
  readonly path: string;
}

/**
 * Defines one rendered flow web view: its SVG text and the file it is written to.
 */
export interface FlowDocument {
  /**
   * The base name of the SVG file.
   */
  readonly file: string;
  /**
   * The repository-relative path of the SVG file.
   */
  readonly path: string;
  readonly svg: string;
}

/**
 * Defines the group a flow web node is drawn in when it becomes a graph node.
 */
export interface FlowNodeDecorationOptions {
  /**
   * The id of the group the node is drawn in, or absent for a node drawn outside every group.
   */
  readonly group?: string;
}

/**
 * Defines a flow named in a region line, with the note that qualifies the reference.
 */
export interface FlowReference {
  readonly flow: ResolvedFlow;
  readonly note: string;
}

/**
 * Defines an event outside Claude and the flows that notice it.
 */
export interface FlowEventLine {
  readonly event: ResolvedNode;
  readonly noticedBy: readonly FlowReference[];
}

/**
 * Defines the frame of one group of a lean flow's graph: its palette, its dash and the label it
 * carries.
 */
export interface LeanFlowFrame extends FlowGroupFrame {
  readonly label: string;
}

/**
 * Defines a flow's lean view: the graph of its own nodes with its frames, and the flows and outside
 * events it relates to.
 */
export interface LeanFlow {
  readonly continuesIn: readonly ResolvedFlow[];
  readonly events: readonly FlowEventLine[];
  readonly flow: ResolvedFlow;
  readonly frames: ReadonlyMap<string, LeanFlowFrame>;
  readonly graph: IGraph;
  readonly reachedFrom: readonly ResolvedFlow[];
  readonly uses: readonly ResolvedFlow[];
}

/**
 * Defines a flow's nodes split into those its graph draws and the outside events it only lists.
 */
export interface LeanFlowNodes {
  readonly drawn: readonly ResolvedNode[];
  readonly events: readonly ResolvedNode[];
}

/**
 * Defines a flow's edges filed under the role each plays in its lean view.
 */
export type LeanFlowEdges = Readonly<Record<LeanEdgeRole, readonly ResolvedEdge[]>>;

/**
 * Defines the flow an edge is filed under and the role it plays there.
 */
export interface LeanEdgeFiling {
  readonly flowId: string;
  readonly role: LeanEdgeRole;
}

/**
 * Defines a cluster's map: its flows drawn as one node each, the palette of each, and the clusters
 * its flows are linked to.
 */
export interface ClusterMap {
  readonly cluster: FlowClusterShape;
  readonly flows: readonly ResolvedFlow[];
  readonly graph: IGraph;
  readonly nodePalettes: ReadonlyMap<string, Palette>;
  readonly touches: readonly FlowClusterShape[];
}

/**
 * Defines an edge of a cluster map, whose kind is one the flow web's source may declare.
 */
export interface ClusterMapEdge extends GraphEdge {
  readonly kind: FlowEdgeStyle;
}

/**
 * Defines a cluster's row in the table of clusters: its flows and the requests that enter them.
 */
export interface ClusterRow {
  readonly cluster: FlowClusterShape;
  readonly entries: readonly string[];
  readonly flows: readonly ResolvedFlow[];
}

/**
 * Defines a row of the legend's table of lines: the kind of line and the name it prints.
 */
export interface FlowLegendEdgeRow {
  readonly kind: FlowEdgeStyle;
  readonly name: string;
}

/**
 * Defines the generated body of one region, with the region's name and the page it sits on.
 */
export interface FlowRegionBody {
  readonly body: string;
  readonly name: string;
  readonly path: string;
}

/**
 * Defines what region bodies are rendered from: the lean flows, the cluster maps, the legend, the
 * regions pages claim and the theme.
 */
export interface FlowRegionBodiesOptions {
  readonly clusters: ClusterMaps;
  readonly flows: LeanFlows;
  readonly legend: FlowLegend;
  readonly regions: IFlowRegions;
  readonly theme: ITheme;
}
