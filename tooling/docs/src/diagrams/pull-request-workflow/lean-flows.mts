import { Lazy } from '@tooling/monorepo/model/base';

import type {
  FlowEventLine,
  FlowNodeDecorationOptions,
  IFlowWebResolution,
  LeanEdgeFiling,
  LeanFlow,
  LeanFlowEdges,
  LeanFlowFrame,
  LeanFlowNodes,
  ResolvedEdge,
  ResolvedFlow,
  ResolvedNode,
} from './types.mts';
import type { GraphData, GraphEdge, GraphNode } from '../../diagram-engine/index.mts';

import { Graph, NodeKind, RankDirection } from '../../diagram-engine/index.mts';

import {
  EmptyLeanFlowEdges,
  EmptyLeanFlowNodes,
  FlowBuildFrames,
  FlowClusters,
  FlowEdgeStyle,
  FlowNodeKind,
  FlowNoteSeparator,
  FlowTitleSuffixes,
  LeanEdgeRole,
  MermaidIdFiller,
  MermaidIdKind,
  MermaidIdKinds,
  MermaidIdUnsafeCharacters,
  NoOwner,
} from './constants.mts';
import { FlowWebResolution } from './resolution.mts';
import { FlowWebViews } from './views.mts';

/**
 * Builds, for each flow of the web, its lean view: a graph of the flow's own nodes with a ghost
 * for each place it continues, and the flows and outside events it relates to.
 */
export class LeanFlows {
  public get all(): readonly LeanFlow[] {
    return this.#all.value;
  }

  readonly #web: IFlowWebResolution;
  readonly #all = new Lazy((): readonly LeanFlow[] =>
    this.#web.flows.map(flow => this.leanFlowOf(flow)),
  );
  readonly #byId = new Lazy(() => new Map(this.#all.value.map(lean => [lean.flow.id, lean])));
  readonly #edgesByFlow = new Lazy(() =>
    this.#web.edges.reduce(
      (byFlow, edge) =>
        LeanFlows.filingsOf(edge).reduce(
          (filed, filing) => LeanFlows.filed(filed, filing, edge),
          byFlow,
        ),
      new Map<string, LeanFlowEdges>(),
    ),
  );
  readonly #nodesByFlow = new Lazy(() =>
    this.#web.nodes.reduce(
      (byFlow, node) =>
        byFlow.set(
          node.flow.id,
          LeanFlows.withNode(byFlow.get(node.flow.id) ?? EmptyLeanFlowNodes, node),
        ),
      new Map<string, LeanFlowNodes>(),
    ),
  );

  private constructor(web: IFlowWebResolution) {
    this.#web = web;
  }

  public static graphOf(data: GraphData): Graph {
    const parsed = Graph.parse(data);
    if (parsed.error !== undefined) {
      throw new Error(`The flow web graph ${data.id} is not a valid graph.`, {
        cause: parsed.error,
      });
    }
    return parsed.data;
  }

  public static mermaidIdOf(kind: MermaidIdKind, id: string): string {
    return MermaidIdKinds[kind].prefix.concat(
      id.replaceAll(MermaidIdUnsafeCharacters, MermaidIdFiller),
    );
  }

  public static of(web: IFlowWebResolution): LeanFlows {
    return new LeanFlows(web);
  }

  private static edgeKeyOf(edge: GraphEdge): string {
    return [edge.from, edge.to, edge.kind, edge.label].join('|');
  }

  private static eventLineOf(event: ResolvedNode, edges: readonly ResolvedEdge[]): FlowEventLine {
    return {
      event,
      noticedBy: FlowWebViews.uniqueBy(
        edges.flatMap(edge =>
          edge.from.node.id === event.node.id ? [{ flow: edge.to.flow, note: edge.label }] : [],
        ),
        reference => `${reference.flow.id}|${reference.note}`,
      ),
    };
  }

  private static filed(
    byFlow: Map<string, LeanFlowEdges>,
    { flowId, role }: LeanEdgeFiling,
    edge: ResolvedEdge,
  ): Map<string, LeanFlowEdges> {
    const edges = byFlow.get(flowId) ?? EmptyLeanFlowEdges;
    return byFlow.set(flowId, { ...edges, [role]: [...edges[role], edge] });
  }

  private static filingsOf(edge: ResolvedEdge): readonly LeanEdgeFiling[] {
    switch (edge.from.node.kind) {
      case FlowNodeKind.Agent:
      case FlowNodeKind.Ask:
      case FlowNodeKind.Decision:
      case FlowNodeKind.Entry:
      case FlowNodeKind.Leaf:
      case FlowNodeKind.Step:
      case FlowNodeKind.Write:
        return [
          { flowId: edge.from.flow.id, role: LeanFlows.outgoingRoleOf(edge) },
          ...LeanFlows.inboundFilingsOf(edge),
        ];
      case FlowNodeKind.Event:
        return [{ flowId: edge.from.flow.id, role: LeanEdgeRole.Events }];
    }
  }

  private static flowRoleOf(target: ResolvedNode): LeanEdgeRole {
    switch (target.node.kind) {
      case FlowNodeKind.Agent:
      case FlowNodeKind.Ask:
      case FlowNodeKind.Decision:
      case FlowNodeKind.Entry:
      case FlowNodeKind.Leaf:
      case FlowNodeKind.Step:
      case FlowNodeKind.Write:
        return LeanEdgeRole.Drawn;
      case FlowNodeKind.Event:
        return LeanEdgeRole.Unlisted;
    }
  }

  private static ghostOf(node: ResolvedNode): GraphNode {
    return FlowWebViews.isAlone(node)
      ? {
          id: LeanFlows.mermaidIdOf(MermaidIdKind.Ghost, node.node.id),
          kind: NodeKind.Ghost,
          label: node.node.label,
          state: node.state,
        }
      : {
          id: LeanFlows.mermaidIdOf(MermaidIdKind.Ghost, node.flow.id),
          kind: NodeKind.Ghost,
          label: node.flow.label,
          state: node.flow.state,
        };
  }

  private static inboundFilingsOf(edge: ResolvedEdge): readonly LeanEdgeFiling[] {
    return edge.from.flow.id === edge.to.flow.id
      ? []
      : [{ flowId: edge.to.flow.id, role: LeanEdgeRole.Inbound }];
  }

  private static nodeOf(resolved: ResolvedNode, { group }: FlowNodeDecorationOptions): GraphNode {
    return {
      footer: [
        ...FlowWebViews.kindNotesOf(resolved.node),
        ...(resolved.owner === resolved.flow.owner
          ? []
          : FlowWebViews.ownerTextsOf(resolved.owner)),
      ].join(FlowNoteSeparator),
      group,
      id: LeanFlows.mermaidIdOf(MermaidIdKind.Node, resolved.node.id),
      kind: resolved.node.kind,
      label: resolved.node.label,
      state: resolved.state,
    };
  }

  private static outgoingRoleOf(edge: ResolvedEdge): LeanEdgeRole {
    switch (edge.kind) {
      case FlowEdgeStyle.Call:
        return LeanEdgeRole.Uses;
      case FlowEdgeStyle.Event:
        return LeanEdgeRole.Unlisted;
      case FlowEdgeStyle.Flow:
        return LeanFlows.flowRoleOf(edge.to);
    }
  }

  private static withNode(nodes: LeanFlowNodes, node: ResolvedNode): LeanFlowNodes {
    switch (node.node.kind) {
      case FlowNodeKind.Agent:
      case FlowNodeKind.Ask:
      case FlowNodeKind.Decision:
      case FlowNodeKind.Entry:
      case FlowNodeKind.Leaf:
      case FlowNodeKind.Step:
      case FlowNodeKind.Write:
        return { ...nodes, drawn: [...nodes.drawn, node] };
      case FlowNodeKind.Event:
        return { ...nodes, events: [...nodes.events, node] };
    }
  }

  public of(flowId: string): LeanFlow {
    return FlowWebResolution.declared(this.#byId.value, flowId);
  }

  private leanFlowOf(flow: ResolvedFlow): LeanFlow {
    const nodes = this.#nodesByFlow.value.get(flow.id) ?? EmptyLeanFlowNodes;
    const edges = this.#edgesByFlow.value.get(flow.id) ?? EmptyLeanFlowEdges;
    const frameId = LeanFlows.mermaidIdOf(MermaidIdKind.Frame, flow.id);
    const frames = new Map<string, LeanFlowFrame>(
      nodes.drawn.some(node => !node.loose)
        ? [
            [
              frameId,
              {
                ...FlowBuildFrames[flow.state],
                label: flow.owner === NoOwner ? flow.label : flow.owner,
                palette: FlowClusters[flow.cluster].palette,
              },
            ],
          ]
        : [],
    );
    const outward = edges.drawn.flatMap(edge => (edge.to.flow.id === flow.id ? [] : [edge.to]));
    return {
      continuesIn: FlowWebViews.uniqueBy(
        outward.map(node => node.flow),
        target => target.id,
      ),
      events: nodes.events.map(event => LeanFlows.eventLineOf(event, edges.events)),
      flow,
      frames,
      graph: LeanFlows.graphOf({
        direction: RankDirection.LR,
        edges: FlowWebViews.uniqueBy(
          edges.drawn.map(
            (edge): GraphEdge => ({
              from: LeanFlows.mermaidIdOf(MermaidIdKind.Node, edge.from.node.id),
              kind: edge.kind,
              label: edge.label,
              to:
                edge.to.flow.id === flow.id
                  ? LeanFlows.mermaidIdOf(MermaidIdKind.Node, edge.to.node.id)
                  : LeanFlows.ghostOf(edge.to).id,
            }),
          ),
          edge => LeanFlows.edgeKeyOf(edge),
        ),
        groups: [...frames].map(([id, { label }]) => ({ id, label })),
        id: flow.id,
        nodes: [
          ...nodes.drawn.map(node => LeanFlows.nodeOf(node, node.loose ? {} : { group: frameId })),
          ...FlowWebViews.uniqueBy(
            outward.map(node => LeanFlows.ghostOf(node)),
            ghost => ghost.id,
          ),
        ],
        title: `${flow.label}${FlowTitleSuffixes[flow.state]}`,
      }).withMergedEdges(),
      reachedFrom: FlowWebViews.uniqueBy(
        edges.inbound.map(edge => edge.from.flow),
        source => source.id,
      ),
      uses: FlowWebViews.uniqueBy(
        edges.uses.flatMap(edge => (edge.to.flow.id === flow.id ? [] : [edge.to.flow])),
        target => target.id,
      ),
    };
  }
}
