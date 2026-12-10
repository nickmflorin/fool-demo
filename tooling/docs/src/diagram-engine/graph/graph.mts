import type { Result } from '@tooling/lib/errors';
import { Lazy } from '@tooling/monorepo/model/base';

import type { RankDirection } from '../constants.mts';
import type { GraphData, GraphEdge, GraphGroup, GraphNode, IGraph } from './types.mts';

import { InvalidGraphError } from './errors.mts';
import { GraphSchema } from './schema.mts';

/**
 * Owns a diagram's nodes, groups and edges, and the lookups a layout makes over them.
 */
export class Graph implements IGraph {
  public get direction(): RankDirection {
    return this.#data.direction;
  }

  public get edges(): readonly GraphEdge[] {
    return this.#data.edges;
  }

  public get groups(): readonly GraphGroup[] {
    return this.#data.groups;
  }

  public get id(): string {
    return this.#data.id;
  }

  public get loose(): readonly GraphNode[] {
    return this.#loose.value;
  }

  public get nodes(): readonly GraphNode[] {
    return this.#data.nodes;
  }

  public get title(): string {
    return this.#data.title;
  }

  readonly #data: GraphData;
  readonly #loose = new Lazy(() => this.#data.nodes.filter(node => node.group === undefined));
  readonly #mergedEdges = new Lazy(() =>
    this.#data.edges.reduce<readonly GraphEdge[]>(
      (merged, edge) =>
        merged.some(candidate => Graph.isSameRoute(candidate, edge))
          ? merged.map(candidate =>
              Graph.isSameRoute(candidate, edge)
                ? {
                    ...candidate,
                    label: [candidate.label, edge.label].filter(label => label !== '').join('; '),
                  }
                : candidate,
            )
          : [...merged, edge],
      [],
    ),
  );

  private constructor(data: GraphData) {
    this.#data = data;
  }

  public static parse(raw: unknown): Result<Graph, InvalidGraphError> {
    const parsed = GraphSchema.safeParse(raw);
    return parsed.success
      ? { data: new Graph(parsed.data) }
      : { error: new InvalidGraphError({ cause: parsed.error }) };
  }

  private static isSameRoute(left: GraphEdge, right: GraphEdge): boolean {
    return left.from === right.from && left.to === right.to && left.kind === right.kind;
  }

  public labelOf(edge: GraphEdge): string {
    return edge.order === undefined ? edge.label : `${edge.order}. ${edge.label}`;
  }

  public membersOf(groupId: string): readonly GraphNode[] {
    return this.#data.nodes.filter(node => node.group === groupId);
  }

  public withMergedEdges(): Graph {
    return new Graph({ ...this.#data, edges: this.#mergedEdges.value });
  }
}
