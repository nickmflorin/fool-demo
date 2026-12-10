/**
 * Defines the roles a diagram node can play, each of which a node style draws.
 */
export const NodeKind = Object.freeze({
  Agent: 'agent',
  Ask: 'ask',
  Database: 'database',
  Decision: 'decision',
  Entry: 'entry',
  Event: 'event',
  Flow: 'flow',
  Ghost: 'ghost',
  Leaf: 'leaf',
  Primary: 'primary',
  Service: 'service',
  Step: 'step',
  Write: 'write',
} as const);

export type NodeKind = (typeof NodeKind)[keyof typeof NodeKind];

/**
 * Defines the relationships a diagram edge can draw, each of which an edge style draws.
 */
export const EdgeKind = Object.freeze({
  Auth: 'auth',
  Call: 'call',
  Data: 'data',
  Event: 'event',
  Flow: 'flow',
  Session: 'session',
} as const);

export type EdgeKind = (typeof EdgeKind)[keyof typeof EdgeKind];

/**
 * Defines the states of planned work a node can be marked with, each drawn as its own outline.
 */
export const NodeStatus = Object.freeze({
  Change: 'change',
  Gap: 'gap',
  Plan: 'plan',
} as const);

export type NodeStatus = (typeof NodeStatus)[keyof typeof NodeStatus];

/**
 * Defines how far the part a diagram node stands for has been built.
 *
 * Reference documentation draws a part that is not built yet as a marked placeholder beside the
 * parts already built.
 */
export const BuildState = Object.freeze({
  Built: 'built',
  Planned: 'planned',
} as const);

export type BuildState = (typeof BuildState)[keyof typeof BuildState];

/**
 * Defines each build state's legend text, `null` where the state adds no legend entry.
 */
export const BuildStates = {
  [BuildState.Built]: { legendText: null },
  [BuildState.Planned]: { legendText: 'Planned, not built yet' },
} as const satisfies Record<BuildState, { readonly legendText: null | string }>;

/**
 * Defines the file formats a diagram can be written in.
 */
export const OutputFormat = Object.freeze({
  Mermaid: 'mermaid',
  Svg: 'svg',
} as const);

export type OutputFormat = (typeof OutputFormat)[keyof typeof OutputFormat];

/**
 * Defines the directions a layout can rank a graph in.
 */
export const RankDirection = Object.freeze({
  /**
   * Ranks a graph from left to right.
   */
  LR: 'LR',
  /**
   * Ranks a graph from top to bottom.
   */
  TB: 'TB',
} as const);

export type RankDirection = (typeof RankDirection)[keyof typeof RankDirection];

/**
 * Defines the dagre ranking algorithms a layout can assign node ranks with.
 */
export const LayoutRanker = Object.freeze({
  LongestPath: 'longest-path',
  /**
   * The ranker dagre uses when none is passed, so passing it changes no layout.
   */
  NetworkSimplex: 'network-simplex',
  TightTree: 'tight-tree',
} as const);

export type LayoutRanker = (typeof LayoutRanker)[keyof typeof LayoutRanker];

/**
 * Defines the colour palettes a group of nodes can be drawn in.
 */
export const ClusterTone = Object.freeze({
  Client: 'client',
  CloudRun: 'cloud-run',
  Data: 'data',
  Gpu: 'gpu',
  Identity: 'identity',
  Portrait: 'portrait',
  Realtime: 'realtime',
  RealtimePool: 'realtime-pool',
} as const);

export type ClusterTone = (typeof ClusterTone)[keyof typeof ClusterTone];

/**
 * Defines the outlines a node style can draw a node with.
 */
export const NodeShape = Object.freeze({
  BarRect: 'bar-rect',
  Cylinder: 'cylinder',
  DoubleRect: 'double-rect',
  Hexagon: 'hexagon',
  Pill: 'pill',
  Rect: 'rect',
} as const);

export type NodeShape = (typeof NodeShape)[keyof typeof NodeShape];

/**
 * Defines the SVG `text-anchor` values a line of diagram text is aligned with.
 */
export const TextAnchor = Object.freeze({
  End: 'end',
  Middle: 'middle',
  Start: 'start',
} as const);

export type TextAnchor = (typeof TextAnchor)[keyof typeof TextAnchor];

/**
 * Defines the SVG `font-weight` values a line of diagram text is set in.
 */
export const FontWeight = Object.freeze({
  Bold: 'bold',
  Normal: 'normal',
} as const);

export type FontWeight = (typeof FontWeight)[keyof typeof FontWeight];

/**
 * Defines the forms a legend entry's swatch can take.
 */
export const LegendSwatch = Object.freeze({
  Edge: 'edge',
  Node: 'node',
  /**
   * A swatch whose colours the caller supplies, rather than a node or edge kind's style.
   */
  Palette: 'palette',
  State: 'state',
  Text: 'text',
} as const);

export type LegendSwatch = (typeof LegendSwatch)[keyof typeof LegendSwatch];
