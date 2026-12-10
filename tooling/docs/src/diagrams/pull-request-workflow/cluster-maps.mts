import { Lazy } from '@tooling/monorepo/model/base';

import type { FlowCluster } from './constants.mts';
import type {
  ClusterMap,
  ClusterMapEdge,
  ClusterRow,
  FlowClusterShape,
  IFlowWebResolution,
  ResolvedFlow,
} from './types.mts';
import type { GraphNode } from '../../diagram-engine/index.mts';

import { NodeKind, RankDirection } from '../../diagram-engine/index.mts';

import { FlowClusters, FlowEdgeStyle, FlowNodeKind, MermaidIdKind } from './constants.mts';
import { LeanFlows } from './lean-flows.mts';
import { FlowWebResolution } from './resolution.mts';
import { FlowWebViews } from './views.mts';

/**
 * Builds, for each cluster of the flow web, the map of its flows and the clusters it touches, and
 * the row that lists the cluster in the table of clusters.
 */
export class ClusterMaps {
  public get all(): readonly ClusterMap[] {
    return this.#all.value;
  }

  public get rows(): readonly ClusterRow[] {
    return this.#rows.value;
  }

  readonly #web: IFlowWebResolution;
  readonly #all = new Lazy((): readonly ClusterMap[] =>
    this.#web.clusters.map(cluster => this.clusterMapOf(cluster)),
  );
  readonly #byId = new Lazy(
    () =>
      new Map<string, ClusterMap>(
        this.#all.value.map(clusterMap => [clusterMap.cluster.id, clusterMap]),
      ),
  );
  readonly #clusterById = new Lazy(
    () =>
      new Map<string, FlowClusterShape>(this.#web.clusters.map(cluster => [cluster.id, cluster])),
  );
  readonly #crossings = new Lazy(() =>
    this.#web.edges.flatMap(edge => (edge.from.flow.id === edge.to.flow.id ? [] : [edge])),
  );
  readonly #entryEdges = new Lazy(() =>
    this.#web.edges.filter(edge => edge.from.node.kind === FlowNodeKind.Entry),
  );
  readonly #flowsByCluster = new Lazy(() =>
    this.#web.flows.reduce(
      (byCluster, flow) =>
        byCluster.set(flow.cluster, [...(byCluster.get(flow.cluster) ?? []), flow]),
      new Map<FlowCluster, readonly ResolvedFlow[]>(),
    ),
  );
  readonly #rows = new Lazy((): readonly ClusterRow[] =>
    this.#web.clusters.map(cluster => this.rowOf(cluster)),
  );

  private constructor(web: IFlowWebResolution) {
    this.#web = web;
  }

  public static of(web: IFlowWebResolution): ClusterMaps {
    return new ClusterMaps(web);
  }

  private static flowNodeIdOf(flow: ResolvedFlow): string {
    return LeanFlows.mermaidIdOf(MermaidIdKind.ClusterMapFlow, flow.id);
  }

  private static flowPairKeysOf(edge: ClusterMapEdge): readonly string[] {
    switch (edge.kind) {
      case FlowEdgeStyle.Call:
      case FlowEdgeStyle.Event:
        return [];
      case FlowEdgeStyle.Flow:
        return [ClusterMaps.pairKeyOf(edge)];
    }
  }

  private static ghostIdOf(cluster: FlowCluster): string {
    return LeanFlows.mermaidIdOf(MermaidIdKind.ClusterGhost, cluster);
  }

  private static pairKeyOf(edge: ClusterMapEdge): string {
    return `${edge.from}|${edge.to}`;
  }

  public of(clusterId: FlowCluster): ClusterMap {
    return FlowWebResolution.declared(this.#byId.value, clusterId);
  }

  private clusterMapOf(cluster: FlowClusterShape): ClusterMap {
    const flows = this.flowsOf(cluster.id);
    const touching = this.#crossings.value.filter(
      edge => edge.from.flow.cluster === cluster.id || edge.to.flow.cluster === cluster.id,
    );

    const endpointOf = (flow: ResolvedFlow): string =>
      flow.cluster === cluster.id
        ? ClusterMaps.flowNodeIdOf(flow)
        : ClusterMaps.ghostIdOf(flow.cluster);

    const routed = touching.map(
      (edge): ClusterMapEdge => ({
        from: endpointOf(edge.from.flow),
        kind: edge.kind,
        label: '',
        to: endpointOf(edge.to.flow),
      }),
    );
    const flowPairs = new Set(routed.flatMap(edge => ClusterMaps.flowPairKeysOf(edge)));
    const touches = FlowWebViews.uniqueBy(
      touching.flatMap(edge =>
        [edge.from.flow, edge.to.flow].flatMap(flow =>
          flow.cluster === cluster.id
            ? []
            : [FlowWebResolution.declared(this.#clusterById.value, flow.cluster)],
        ),
      ),
      touched => touched.id,
    );
    return {
      cluster,
      flows,
      graph: LeanFlows.graphOf({
        direction: RankDirection.LR,
        edges: FlowWebViews.uniqueBy(routed, pair => ClusterMaps.pairKeyOf(pair)).map(edge =>
          flowPairs.has(ClusterMaps.pairKeyOf(edge)) ? { ...edge, kind: FlowEdgeStyle.Flow } : edge,
        ),
        groups: [],
        id: cluster.id,
        nodes: [
          ...flows.map(
            (flow): GraphNode => ({
              id: ClusterMaps.flowNodeIdOf(flow),
              kind: NodeKind.Flow,
              label: flow.label,
              state: flow.state,
            }),
          ),
          ...touches.map(
            (touched): GraphNode => ({
              id: ClusterMaps.ghostIdOf(touched.id),
              kind: NodeKind.Ghost,
              label: touched.label,
            }),
          ),
        ],
        title: cluster.label,
      }),
      nodePalettes: new Map(
        flows.map(flow => [ClusterMaps.flowNodeIdOf(flow), FlowClusters[cluster.id].palette]),
      ),
      touches,
    };
  }

  private flowsOf(clusterId: FlowCluster): readonly ResolvedFlow[] {
    return this.#flowsByCluster.value.get(clusterId) ?? [];
  }

  private rowOf(cluster: FlowClusterShape): ClusterRow {
    return {
      cluster,
      entries: FlowWebViews.uniqueBy(
        this.#entryEdges.value.flatMap(edge =>
          edge.to.flow.cluster === cluster.id ? [edge.from] : [],
        ),
        entry => entry.node.id,
      ).map(entry => entry.node.label),
      flows: this.flowsOf(cluster.id),
    };
  }
}
