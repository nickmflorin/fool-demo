import { Paths } from '@tooling/monorepo/config/paths';

import type { LeanFlowEdges, LeanFlowNodes } from './types.mts';
import type { Palette } from '../../diagram-engine/index.mts';

import { PlannedMarker } from '../../diagram-engine/emitters/mermaid/constants.mts';
import { BuildState, EdgeKind, NodeKind } from '../../diagram-engine/index.mts';

/**
 * Defines the clusters the flow web groups its flows under, each drawn in its own palette.
 */
export const FlowCluster = Object.freeze({
  Ci: 'ci',
  File: 'file',
  Groom: 'groom',
  Link: 'link',
  Ms: 'ms',
  Pr: 'pr',
  Review: 'review',
  Run: 'run',
  Shared: 'shared',
} as const);

export type FlowCluster = (typeof FlowCluster)[keyof typeof FlowCluster];

/**
 * Defines who or what makes the choice at a flow web node.
 */
export const Decider = Object.freeze({
  Agent: 'agent',
  Developer: 'developer',
  GitHub: 'github',
  Hook: 'hook',
  Script: 'script',
  Skill: 'skill',
} as const);

export type Decider = (typeof Decider)[keyof typeof Decider];

/**
 * Defines the routes a write node's change reaches its destination through.
 */
export const WriteRoute = Object.freeze({
  Git: 'git',
  GitHub: 'github',
  IssueGate: 'issue-gate',
  Pipeline: 'pipeline',
} as const);

export type WriteRoute = (typeof WriteRoute)[keyof typeof WriteRoute];

/**
 * Defines the node kinds the flow web's source may declare.
 */
export const FlowNodeKind = Object.freeze({
  Agent: NodeKind.Agent,
  Ask: NodeKind.Ask,
  Decision: NodeKind.Decision,
  Entry: NodeKind.Entry,
  Event: NodeKind.Event,
  Leaf: NodeKind.Leaf,
  Step: NodeKind.Step,
  Write: NodeKind.Write,
} as const);

export type FlowNodeKind = (typeof FlowNodeKind)[keyof typeof FlowNodeKind];

/**
 * Defines the node kinds a flow web view draws: the declared kinds, a flow drawn as one node, and a
 * ghost standing for a node in another view.
 */
export const DrawnNodeKind = Object.freeze({
  ...FlowNodeKind,
  Flow: NodeKind.Flow,
  Ghost: NodeKind.Ghost,
} as const);

export type DrawnNodeKind = (typeof DrawnNodeKind)[keyof typeof DrawnNodeKind];

/**
 * Defines the edge kinds the flow web's source may declare.
 */
export const FlowEdgeStyle = Object.freeze({
  Call: EdgeKind.Call,
  Event: EdgeKind.Event,
  Flow: EdgeKind.Flow,
} as const);

export type FlowEdgeStyle = (typeof FlowEdgeStyle)[keyof typeof FlowEdgeStyle];

/**
 * Defines the palette each flow web cluster is drawn in.
 */
export const FlowClusters: Record<FlowCluster, { readonly palette: Palette }> = {
  [FlowCluster.Ci]: { palette: { fill: '#fff7ed', stroke: '#fdba74' } },
  [FlowCluster.File]: { palette: { fill: '#f0fdf4', stroke: '#86efac' } },
  [FlowCluster.Groom]: { palette: { fill: '#f0fdfa', stroke: '#5eead4' } },
  [FlowCluster.Link]: { palette: { fill: '#fdf2f8', stroke: '#f9a8d4' } },
  [FlowCluster.Ms]: { palette: { fill: '#fffbeb', stroke: '#fcd34d' } },
  [FlowCluster.Pr]: { palette: { fill: '#eff6ff', stroke: '#93c5fd' } },
  [FlowCluster.Review]: { palette: { fill: '#f5f3ff', stroke: '#c4b5fd' } },
  [FlowCluster.Run]: { palette: { fill: '#eef2ff', stroke: '#a5b4fc' } },
  [FlowCluster.Shared]: { palette: { fill: '#f8fafc', stroke: '#cbd5e1' } },
};

/**
 * Defines the directory each flow web cluster's SVG files are written to.
 *
 * Where a generated diagram lives is a documentation-layout decision: each sits beside the pages of
 * the area it draws.
 */
export const FlowClusterHomes = {
  [FlowCluster.Ci]: Paths.docs.references.workflows['pull-requests'].diagrams,
  [FlowCluster.File]: Paths.docs.references.workflows.issues.diagrams,
  [FlowCluster.Groom]: Paths.docs.references.workflows.issues.diagrams,
  [FlowCluster.Link]: Paths.docs.references.workflows.issues.diagrams,
  [FlowCluster.Ms]: Paths.docs.references.workflows.issues.diagrams,
  [FlowCluster.Pr]: Paths.docs.references.workflows['pull-requests'].diagrams,
  [FlowCluster.Review]: Paths.docs.references.workflows['pull-requests'].diagrams,
  [FlowCluster.Run]: Paths.docs.references.workflows['pull-requests'].diagrams,
  [FlowCluster.Shared]: Paths.docs.references.workflows.diagrams,
} as const satisfies Record<FlowCluster, { readonly path: string }>;

/**
 * Defines, for each build state, whether the group frame of a flow in that state is drawn dashed.
 */
export const FlowBuildFrames = {
  [BuildState.Built]: { dashed: false },
  [BuildState.Planned]: { dashed: true },
} as const satisfies Record<BuildState, { readonly dashed: boolean }>;

/**
 * Defines the name each write route is printed under.
 */
export const WriteRoutes = {
  [WriteRoute.Git]: { name: 'git' },
  [WriteRoute.GitHub]: { name: 'github' },
  [WriteRoute.IssueGate]: { name: 'the issue gate' },
  [WriteRoute.Pipeline]: { name: 'the feedback pipeline' },
} as const satisfies Record<WriteRoute, { readonly name: string }>;

/**
 * Defines, for each drawn node kind, the name its legend entry prints and whether a node of the
 * kind is always drawn outside every cluster.
 */
export const DrawnNodeKinds = {
  [DrawnNodeKind.Agent]: { alwaysLoose: false, name: 'agent call' },
  [DrawnNodeKind.Ask]: { alwaysLoose: false, name: 'question to the developer' },
  [DrawnNodeKind.Decision]: { alwaysLoose: false, name: 'decision' },
  [DrawnNodeKind.Entry]: { alwaysLoose: true, name: 'request to Claude' },
  [DrawnNodeKind.Event]: { alwaysLoose: true, name: 'event outside Claude' },
  [DrawnNodeKind.Flow]: { alwaysLoose: false, name: 'flow' },
  [DrawnNodeKind.Ghost]: { alwaysLoose: false, name: 'continues in another view' },
  [DrawnNodeKind.Leaf]: { alwaysLoose: false, name: 'end state' },
  [DrawnNodeKind.Step]: { alwaysLoose: false, name: 'step' },
  [DrawnNodeKind.Write]: { alwaysLoose: false, name: 'write' },
} as const satisfies Record<
  DrawnNodeKind,
  { readonly alwaysLoose: boolean; readonly name: string }
>;

/**
 * Defines the name each edge kind's legend entry prints.
 */
export const FlowEdgeStyles = {
  [FlowEdgeStyle.Call]: { name: 'uses a shared service' },
  [FlowEdgeStyle.Event]: { name: 'what notices an outside event' },
  [FlowEdgeStyle.Flow]: { name: 'flow, labelled by its branch' },
} as const satisfies Record<FlowEdgeStyle, { readonly name: string }>;

/**
 * Defines the node kinds a detail view's legend lists, in the order it lists them.
 */
export const DetailLegendKinds = [
  DrawnNodeKind.Entry,
  DrawnNodeKind.Event,
  DrawnNodeKind.Decision,
  DrawnNodeKind.Step,
  DrawnNodeKind.Agent,
  DrawnNodeKind.Write,
  DrawnNodeKind.Ask,
  DrawnNodeKind.Leaf,
  DrawnNodeKind.Ghost,
] as const satisfies readonly DrawnNodeKind[];

/**
 * Defines the node kinds the overview's legend lists, in the order it lists them.
 */
export const OverviewLegendKinds = [
  DrawnNodeKind.Event,
  DrawnNodeKind.Leaf,
] as const satisfies readonly DrawnNodeKind[];

/**
 * Defines the edge kinds a view's legend lists, in the order it lists them.
 */
export const LegendEdgeStyles = [
  FlowEdgeStyle.Flow,
  FlowEdgeStyle.Call,
  FlowEdgeStyle.Event,
] as const satisfies readonly FlowEdgeStyle[];

/**
 * Defines the owner the source names for a step that no skill, agent or hook owns.
 */
export const NoOwner = 'none';

/**
 * Defines the name of the flow web's source file, as messages about it print it.
 */
export const SourceName = 'flow.yaml';

/**
 * Defines the id of the flow web's overview, the view that draws each flow as one node.
 */
export const OverviewId = 'workflow-overview';

/**
 * Defines the labelled lines a flow or cluster region lists beneath its diagram.
 */
export const FlowRegionLine = Object.freeze({
  ContinuesIn: 'continues-in',
  Events: 'events',
  Legend: 'legend',
  ReachedFrom: 'reached-from',
  Touches: 'touches',
  Uses: 'uses',
} as const);

export type FlowRegionLine = (typeof FlowRegionLine)[keyof typeof FlowRegionLine];

/**
 * Defines the label each region line is printed under.
 */
export const FlowRegionLines = {
  [FlowRegionLine.ContinuesIn]: { name: 'Continues in' },
  [FlowRegionLine.Events]: { name: 'Outside events' },
  [FlowRegionLine.Legend]: { name: 'Shapes and lines' },
  [FlowRegionLine.ReachedFrom]: { name: 'Reached from' },
  [FlowRegionLine.Touches]: { name: 'Touches' },
  [FlowRegionLine.Uses]: { name: 'Uses' },
} as const satisfies Record<FlowRegionLine, { readonly name: string }>;

/**
 * Defines the kinds of Mermaid id the flow web writes, each of which takes its own prefix.
 */
export const MermaidIdKind = Object.freeze({
  ClusterClass: 'cluster-class',
  ClusterGhost: 'cluster-ghost',
  ClusterMapFlow: 'cluster-map-flow',
  Frame: 'frame',
  Ghost: 'ghost',
  Legend: 'legend',
  Node: 'node',
} as const);

export type MermaidIdKind = (typeof MermaidIdKind)[keyof typeof MermaidIdKind];

/**
 * Defines the prefix each kind of Mermaid id carries, so that ids of different kinds never collide.
 */
export const MermaidIdKinds = {
  [MermaidIdKind.ClusterClass]: { prefix: 'cluster_' },
  [MermaidIdKind.ClusterGhost]: { prefix: 'c_' },
  [MermaidIdKind.ClusterMapFlow]: { prefix: 'f_' },
  [MermaidIdKind.Frame]: { prefix: 'flow_' },
  [MermaidIdKind.Ghost]: { prefix: 'ghost_' },
  [MermaidIdKind.Legend]: { prefix: 'legend_' },
  [MermaidIdKind.Node]: { prefix: '' },
} as const satisfies Record<MermaidIdKind, { readonly prefix: string }>;

/**
 * Defines the pattern matching each character of a source id that a Mermaid id cannot hold.
 *
 * Mermaid ids accept only letters, digits and underscores.
 */
export const MermaidIdUnsafeCharacters = /[^A-Za-z0-9]/gu;

/**
 * Defines the character that replaces each character a Mermaid id cannot hold.
 */
export const MermaidIdFiller = '_';

/**
 * Defines, for each build state, the text appended to a flow's title.
 */
export const FlowTitleSuffixes = {
  [BuildState.Built]: '',
  [BuildState.Planned]: PlannedMarker,
} as const satisfies Record<BuildState, string>;

/**
 * Defines the separator between the notes of a node's footer and between a flow reference and its
 * note.
 */
export const FlowNoteSeparator = ' · ';

/**
 * Defines the id of the graph that draws the legend's node shapes.
 */
export const FlowLegendId = 'legend';

/**
 * Defines the opening line of the fenced block a generated Mermaid diagram is written in.
 */
export const MermaidFenceOpening = '```mermaid';

/**
 * Defines the closing line of the fenced block a generated Mermaid diagram is written in.
 */
export const MermaidFenceClosing = '```';

/**
 * Defines the blank line between the fence, the list and the table of a region's body.
 */
export const RegionBlockSeparator = '\n\n';

/**
 * Defines the separator between the links of one region line and of one table cell.
 */
export const RegionLinkSeparator = ', ';

/**
 * Defines the separator between the events of a region's outside-events line.
 */
export const RegionEventSeparator = '; ';

/**
 * Defines the words that join an outside event to the flows that notice it.
 */
export const EventNoticedByText = 'noticed by';

/**
 * Defines the cell text of each column in a markdown table's header rule.
 */
export const MarkdownTableRule = '---';

/**
 * Defines the column headings of the table of flow clusters.
 */
export const FlowClustersTableColumns = ['Cluster', 'Flows', 'Entered from'] as const;

/**
 * Defines the column headings of the legend's table of lines.
 */
export const LegendEdgeTableColumns = ['Line', 'Meaning'] as const;

/**
 * Defines the roles an edge plays in a flow's lean view, which decide whether it is drawn or only
 * listed.
 */
export const LeanEdgeRole = Object.freeze({
  Drawn: 'drawn',
  Events: 'events',
  Inbound: 'inbound',
  Unlisted: 'unlisted',
  Uses: 'uses',
} as const);

export type LeanEdgeRole = (typeof LeanEdgeRole)[keyof typeof LeanEdgeRole];

/**
 * Defines the edges of a flow that has none in any role.
 */
export const EmptyLeanFlowEdges: LeanFlowEdges = {
  [LeanEdgeRole.Drawn]: [],
  [LeanEdgeRole.Events]: [],
  [LeanEdgeRole.Inbound]: [],
  [LeanEdgeRole.Unlisted]: [],
  [LeanEdgeRole.Uses]: [],
};

/**
 * Defines the nodes of a flow that declares none.
 */
export const EmptyLeanFlowNodes: LeanFlowNodes = { drawn: [], events: [] };
