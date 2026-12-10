import { z } from 'zod';
import type { Check } from '@tooling/monorepo/model';
import { findingsOf } from '@tooling/monorepo/model';

import type { GraphCheckContext } from './types.mts';

import { BuildState, EdgeKind, NodeKind, NodeStatus, RankDirection } from '../constants.mts';

/**
 * Defines one bullet line under a node's label, as a diagram source declares it.
 */
export const NodeBulletSchema = z
  .object({ status: z.nativeEnum(NodeStatus).optional(), text: z.string() })
  .readonly();

/**
 * Defines a graph node, as a diagram source declares it.
 */
export const GraphNodeSchema = z
  .object({
    badge: z.string().optional(),
    bullets: z.array(NodeBulletSchema).readonly().optional(),
    footer: z.string().optional(),
    group: z.string().optional(),
    href: z.string().optional(),
    id: z.string().min(1),
    kind: z.nativeEnum(NodeKind),
    label: z.string(),
    state: z.nativeEnum(BuildState).optional(),
    status: z.nativeEnum(NodeStatus).optional(),
    tip: z.string().optional(),
  })
  .readonly();

/**
 * Defines a group of graph nodes drawn inside one frame, as a diagram source declares it.
 */
export const GraphGroupSchema = z
  .object({
    color: z.string().optional(),
    id: z.string().min(1),
    label: z.string(),
    status: z.nativeEnum(NodeStatus).optional(),
  })
  .readonly();

/**
 * Defines a graph edge between two nodes, as a diagram source declares it.
 */
export const GraphEdgeSchema = z
  .object({
    from: z.string(),
    kind: z.nativeEnum(EdgeKind),
    label: z.string(),
    order: z.number().int().optional(),
    to: z.string(),
  })
  .readonly();

const GraphShapeSchema = z
  .object({
    direction: z.nativeEnum(RankDirection),
    edges: z.array(GraphEdgeSchema).readonly(),
    groups: z.array(GraphGroupSchema).readonly(),
    id: z.string().min(1),
    nodes: z.array(GraphNodeSchema).readonly(),
    title: z.string(),
  })
  .readonly();

const GraphChecks: readonly Check<GraphCheckContext>[] = [
  {
    applies: ({ duplicateIds }) => duplicateIds.length > 0,
    message: ({ duplicateIds, graphId }) =>
      `The graph ${graphId} declares an id twice: ${duplicateIds.join(', ')}.`,
  },
  {
    applies: ({ unknownGroups }) => unknownGroups.length > 0,
    message: ({ graphId, unknownGroups }) =>
      `The graph ${graphId} places a node in an undeclared group: ${unknownGroups.join(', ')}.`,
  },
  {
    applies: ({ unknownEndpoints }) => unknownEndpoints.length > 0,
    message: ({ graphId, unknownEndpoints }) =>
      `The graph ${graphId} draws an edge from or to an undeclared node: ` +
      `${unknownEndpoints.join(', ')}.`,
  },
  {
    applies: ({ clusterNamedIds }) => clusterNamedIds.length > 0,
    message: ({ clusterNamedIds, graphId }) =>
      `The graph ${graphId} names a node with the reserved prefix cluster_: ` +
      `${clusterNamedIds.join(', ')}.`,
  },
];

const duplicatesOf = (values: readonly string[]): string[] => {
  const counts = values.reduce(
    (tally, value) => tally.set(value, (tally.get(value) ?? 0) + 1),
    new Map<string, number>(),
  );
  return [...counts].flatMap(([value, count]) => (count > 1 ? [value] : []));
};

const checkContextOf = (graph: z.infer<typeof GraphShapeSchema>): GraphCheckContext => {
  const groupIds = new Set(graph.groups.map(group => group.id));
  const nodeIds = new Set(graph.nodes.map(node => node.id));
  return {
    clusterNamedIds: graph.nodes.map(node => node.id).filter(id => id.startsWith('cluster_')),
    duplicateIds: duplicatesOf([
      ...graph.groups.map(group => group.id),
      ...graph.nodes.map(node => node.id),
    ]),
    graphId: graph.id,
    unknownEndpoints: graph.edges.flatMap(edge =>
      [edge.from, edge.to].filter(endpoint => !nodeIds.has(endpoint)),
    ),
    unknownGroups: graph.nodes.flatMap(node =>
      node.group === undefined || groupIds.has(node.group) ? [] : [`${node.id} -> ${node.group}`],
    ),
  };
};

/**
 * Defines a graph as a diagram source declares it, refused where an id repeats, a node names an
 * undeclared group, an edge names an undeclared node, or a node id starts with `cluster_`.
 *
 * An id is unique across the groups and the nodes together, because Mermaid draws a subgraph and a
 * node from one namespace of ids. A node id may not start with `cluster_`, because dagre names a
 * group's cluster node `cluster_<groupId>`, which such an id would collide with.
 */
export const GraphSchema = GraphShapeSchema.superRefine((graph, refinement) => {
  findingsOf(GraphChecks, checkContextOf(graph)).forEach(message => {
    refinement.addIssue({ code: z.ZodIssueCode.custom, message });
  });
});
