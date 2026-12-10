import dagre from '@dagrejs/dagre';

import type {
  Box,
  CurveProgress,
  GraphLayoutData,
  IGraphLayout,
  LaidOutCluster,
  LaidOutNode,
  LayoutOffset,
  LayoutOptions,
  Point,
  RoutedEdge,
} from './types.mts';
import type { IGraph } from '../graph/index.mts';
import type { EdgeLabel, GraphLabel, NodeLabel } from '@dagrejs/dagre';

import {
  DagreBoxSchema,
  DagreEdgeSchema,
  DagreExtentSchema,
  DagreUnlabelledEdgeSchema,
} from './schemas.mts';

/**
 * Places a graph's nodes and groups as boxes and routes its edges, using dagre.
 */
export class GraphLayout implements IGraphLayout {
  public get clusters(): readonly LaidOutCluster[] {
    return this.#data.clusters;
  }

  public get edges(): readonly RoutedEdge[] {
    return this.#data.edges;
  }

  public get height(): number {
    return this.#data.height;
  }

  public get nodes(): readonly LaidOutNode[] {
    return this.#data.nodes;
  }

  public get width(): number {
    return this.#data.width;
  }

  readonly #data: GraphLayoutData;

  private constructor(data: GraphLayoutData) {
    this.#data = data;
  }

  public static of(graph: IGraph, options: LayoutOptions): GraphLayout {
    const dagreGraph = new dagre.graphlib.Graph<GraphLabel, NodeLabel, EdgeLabel>({
      compound: true,
      multigraph: true,
    });
    dagreGraph.setGraph({ ...options.spacing, rankdir: graph.direction, ranker: options.ranker });
    /* istanbul ignore next -- dagre calls this factory only for an edge its own layout algorithm
       synthesizes with no label, which the graphs laid out here never cause it to do. */
    dagreGraph.setDefaultEdgeLabel(() => ({}));

    graph.groups.forEach(group => {
      dagreGraph.setNode(GraphLayout.clusterIdOf(group.id), {
        clusterLabelPos: 'top',
        height: 0,
        label: group.label,
        width: 0,
      });
      graph.membersOf(group.id).forEach(node => {
        dagreGraph.setNode(node.id, options.measureNode(node));
        dagreGraph.setParent(node.id, GraphLayout.clusterIdOf(group.id));
      });
    });
    graph.loose.forEach(node => {
      dagreGraph.setNode(node.id, options.measureNode(node));
    });
    graph.edges.forEach((edge, index) => {
      dagreGraph.setEdge(
        edge.from,
        edge.to,
        options.measureEdgeLabel(graph.labelOf(edge)),
        GraphLayout.edgeNameOf(index),
      );
    });

    dagre.layout(dagreGraph);

    const { height, width } = DagreExtentSchema.parse(dagreGraph.graph());
    return new GraphLayout({
      clusters: graph.groups.map(
        (group): LaidOutCluster => ({
          group,
          ...GraphLayout.topLeftBoxOf(dagreGraph.node(GraphLayout.clusterIdOf(group.id))),
        }),
      ),
      edges: graph.edges.map((edge, index): RoutedEdge => {
        const label = graph.labelOf(edge);
        const routed = (label === '' ? DagreUnlabelledEdgeSchema : DagreEdgeSchema).parse(
          dagreGraph.edge(edge.from, edge.to, GraphLayout.edgeNameOf(index)),
        );
        return {
          from: edge.from,
          kind: edge.kind,
          label,
          labelX: routed.x,
          labelY: routed.y,
          points: routed.points,
          to: edge.to,
        };
      }),
      height,
      nodes: [
        ...graph.groups.flatMap(group =>
          graph.membersOf(group.id).map(
            (node): LaidOutNode => ({
              group,
              node,
              ...GraphLayout.topLeftBoxOf(dagreGraph.node(node.id)),
            }),
          ),
        ),
        ...graph.loose.map(
          (node): LaidOutNode => ({ node, ...GraphLayout.topLeftBoxOf(dagreGraph.node(node.id)) }),
        ),
      ],
      width,
    });
  }

  public static smoothPathOf([first, second, ...rest]: readonly [
    Point,
    Point,
    ...Point[],
  ]): string {
    const start = `M${GraphLayout.coordinateOf(first)}`;
    if (rest.length === 0) {
      return `${start} L${GraphLayout.coordinateOf(second)}`;
    }
    return rest.reduce<CurveProgress>(
      (progress, next, index) => {
        const end =
          index === rest.length - 1 ? next : GraphLayout.midpointOf(progress.control, next);
        const control = GraphLayout.coordinateOf(progress.control);
        return {
          control: next,
          path: `${progress.path} Q${control} ${GraphLayout.coordinateOf(end)}`,
        };
      },
      { control: second, path: start },
    ).path;
  }

  private static clusterIdOf(groupId: string): `cluster_${string}` {
    return `cluster_${groupId}`;
  }

  private static coordinateOf(point: Point): string {
    return `${point.x.toFixed(1)},${point.y.toFixed(1)}`;
  }

  private static edgeNameOf(index: number): `e${number}` {
    return `e${index}`;
  }

  private static midpointOf(from: Point, to: Point): Point {
    return { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  }

  private static topLeftBoxOf(label: NodeLabel): Box {
    const { height, width, x, y } = DagreBoxSchema.parse(label);
    return { height, width, x: x - width / 2, y: y - height / 2 };
  }

  public translatedBy({ dx, dy }: LayoutOffset): GraphLayout {
    const shift = (point: Point): Point => ({ x: point.x + dx, y: point.y + dy });
    return new GraphLayout({
      ...this.#data,
      clusters: this.#data.clusters.map(cluster => ({ ...cluster, ...shift(cluster) })),
      edges: this.#data.edges.map(edge => {
        const [first, second, ...rest] = edge.points;
        return {
          ...edge,
          labelX: edge.labelX + dx,
          labelY: edge.labelY + dy,
          points: [shift(first), shift(second), ...rest.map(shift)],
        };
      }),
      nodes: this.#data.nodes.map(node => ({ ...node, ...shift(node) })),
    });
  }
}
