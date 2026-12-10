import type { RankDirection } from '../constants.mts';
import type {
  GraphEdgeSchema,
  GraphGroupSchema,
  GraphNodeSchema,
  GraphSchema,
  NodeBulletSchema,
} from './schema.mts';
import type { z } from 'zod';

export type NodeBullet = z.infer<typeof NodeBulletSchema>;

export type GraphNode = z.infer<typeof GraphNodeSchema>;

export type GraphGroup = z.infer<typeof GraphGroupSchema>;

export type GraphEdge = z.infer<typeof GraphEdgeSchema>;

export type GraphData = z.infer<typeof GraphSchema>;

/**
 * Defines the facts about one graph that the graph schema's checks judge.
 */
export interface GraphCheckContext {
  /**
   * The node ids that start with `cluster_`, the name dagre gives a group's cluster node.
   */
  readonly clusterNamedIds: readonly string[];
  readonly duplicateIds: readonly string[];
  readonly graphId: string;
  readonly unknownEndpoints: readonly string[];
  readonly unknownGroups: readonly string[];
}

/**
 * Defines a diagram's graph as a layout and an emitter read it.
 */
export interface IGraph {
  readonly direction: RankDirection;
  readonly edges: readonly GraphEdge[];
  readonly groups: readonly GraphGroup[];
  readonly id: string;
  /**
   * Resolves the caption drawn on an edge, led by the edge's step number where it has one.
   */
  labelOf(edge: GraphEdge): string;
  /**
   * The nodes that belong to no group.
   */
  readonly loose: readonly GraphNode[];
  /**
   * Lists the nodes placed in a group.
   */
  membersOf(groupId: string): readonly GraphNode[];
  readonly nodes: readonly GraphNode[];
  readonly title: string;
  /**
   * Derives the graph with each set of edges sharing an origin, a target and a kind merged into
   * one, whose label joins theirs.
   */
  withMergedEdges(): IGraph;
}
