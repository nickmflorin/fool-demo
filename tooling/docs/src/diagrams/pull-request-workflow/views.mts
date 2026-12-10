import { posix } from 'node:path';

import { Lazy } from '@tooling/monorepo/model/base';

import type { DrawnNodeKind } from './constants.mts';
import type {
  FlowGroupFrame,
  FlowNodeDecorationOptions,
  FlowNodeShape,
  FlowViewShape,
  FlowWebView,
  IFlowWebResolution,
  ResolvedFlow,
  ResolvedNode,
} from './types.mts';
import type {
  GraphData,
  GraphEdge,
  GraphGroup,
  GraphNode,
  ITheme,
  LegendEntry,
  Palette,
} from '../../diagram-engine/index.mts';

import { Graph, LegendSwatch, NodeKind, RankDirection } from '../../diagram-engine/index.mts';

import {
  DetailLegendKinds,
  DrawnNodeKinds,
  FlowBuildFrames,
  FlowCluster,
  FlowClusterHomes,
  FlowClusters,
  FlowEdgeStyle,
  FlowEdgeStyles,
  FlowNodeKind,
  LegendEdgeStyles,
  NoOwner,
  OverviewId,
  OverviewLegendKinds,
  SourceName,
  WriteRoutes,
} from './constants.mts';
import { FlowWebResolution } from './resolution.mts';

const GhostLabelLimit = 70;

const FooterSeparator = ' · ';

const GroupSeparator = '  ·  ';

const OverviewTitleSuffix = 'overview of every flow, with the requests that enter each';

const EdgeLegend: readonly LegendEntry[] = LegendEdgeStyles.map(style => ({
  kind: style,
  swatch: LegendSwatch.Edge,
  text: FlowEdgeStyles[style].name,
}));

/**
 * Builds the flow web's views: the overview of every flow, and a detail view for each declared
 * view.
 */
export class FlowWebViews {
  public get all(): readonly FlowWebView[] {
    return this.#all.value;
  }

  readonly #web: IFlowWebResolution;
  readonly #all = new Lazy((): readonly FlowWebView[] => [
    this.overview(),
    ...this.#web.views.map(view => this.detailViewOf(view)),
  ]);
  readonly #flowById = new Lazy(() => new Map(this.#web.flows.map(flow => [flow.id, flow])));
  readonly #theme: ITheme;

  private constructor(web: IFlowWebResolution, theme: ITheme) {
    this.#web = web;
    this.#theme = theme;
  }

  public static fileOf(viewId: string): string {
    return `${viewId}.svg`;
  }

  public static isAlone(node: ResolvedNode): boolean {
    return node.loose && node.node.kind !== FlowNodeKind.Entry;
  }

  public static kindNotesOf(node: FlowNodeShape): string[] {
    switch (node.kind) {
      case FlowNodeKind.Agent:
      case FlowNodeKind.Ask:
      case FlowNodeKind.Entry:
      case FlowNodeKind.Event:
      case FlowNodeKind.Leaf:
      case FlowNodeKind.Step:
        return [];
      case FlowNodeKind.Decision:
        return [`${node.by} decides`];
      case FlowNodeKind.Write:
        return [`via ${WriteRoutes[node.via].name}`];
    }
  }

  public static of(web: IFlowWebResolution, theme: ITheme): FlowWebViews {
    return new FlowWebViews(web, theme);
  }

  public static ownerTextsOf(owner: string): string[] {
    return owner === NoOwner ? [] : [owner];
  }

  public static pathOf(viewId: string, cluster: FlowCluster): string {
    return FlowClusterHomes[cluster].join(FlowWebViews.fileOf(viewId));
  }

  public static uniqueBy<T>(items: readonly T[], keyOf: (item: T) => string): T[] {
    return [
      ...items
        .reduce(
          (kept, item) => (kept.has(keyOf(item)) ? kept : kept.set(keyOf(item), item)),
          new Map<string, T>(),
        )
        .values(),
    ];
  }

  /**
   * Builds the text of an entry's bullet on its flow's overview node, naming the entry's build only
   * where it differs from the flow's.
   */
  private static bulletTextOf(entry: ResolvedNode, flow: ResolvedFlow): string {
    return entry.state === flow.state ? entry.node.label : `${entry.node.label} (${entry.state})`;
  }

  private static edgeKeyOf(edge: GraphEdge): string {
    return [edge.from, edge.to, edge.kind, edge.label].join('|');
  }

  private static flowNodeIdOf(flow: ResolvedFlow): string {
    return `flow:${flow.id}`;
  }

  private static ghostIdOf(node: ResolvedNode): string {
    return FlowWebViews.isAlone(node) ? `ghost:${node.node.id}` : `ghost:${node.flow.id}`;
  }

  private static ghostOf(node: ResolvedNode, from: FlowCluster): GraphNode {
    return {
      footer: `in ${FlowWebViews.fileOf(node.flow.view.id)}`,
      href: FlowWebViews.linkOf(from, node.flow.view),
      id: FlowWebViews.ghostIdOf(node),
      kind: NodeKind.Ghost,
      label: FlowWebViews.isAlone(node)
        ? FlowWebViews.shortened(node.node.label, GhostLabelLimit)
        : `${node.flow.view.label}: ${node.flow.label}`,
      state: FlowWebViews.isAlone(node) ? node.state : node.flow.state,
    };
  }

  private static graphOf(data: GraphData): Graph {
    const parsed = Graph.parse(data);
    if (parsed.error !== undefined) {
      throw new Error(`The flow web view ${data.id} is not a valid graph.`, {
        cause: parsed.error,
      });
    }
    return parsed.data;
  }

  private static groupIdOf(flow: ResolvedFlow): string {
    return `group:${flow.id}`;
  }

  private static groupOf(flow: ResolvedFlow): GraphGroup {
    return {
      id: FlowWebViews.groupIdOf(flow),
      label: [flow.label, ...FlowWebViews.ownerTextsOf(flow.owner)].join(GroupSeparator),
    };
  }

  private static legendOf(kinds: readonly DrawnNodeKind[]): readonly LegendEntry[] {
    return [
      ...kinds.map(
        (kind): LegendEntry => ({
          kind,
          swatch: LegendSwatch.Node,
          text: DrawnNodeKinds[kind].name,
        }),
      ),
      ...EdgeLegend,
    ];
  }

  private static linkOf(from: FlowCluster, view: FlowViewShape): string {
    return posix.relative(FlowClusterHomes[from].path, FlowWebViews.pathOf(view.id, view.cluster));
  }

  private static pairKeyOf(edge: GraphEdge): string {
    return `${edge.from}|${edge.to}`;
  }

  private static representativeOf(node: ResolvedNode): string {
    return FlowWebViews.isAlone(node) ? node.node.id : FlowWebViews.flowNodeIdOf(node.flow);
  }

  private static shortened(text: string, limit: number): string {
    return text.length <= limit ? text : `${text.slice(0, limit - 1).trimEnd()}…`;
  }

  private clusterSwatchOf(cluster: FlowCluster): Palette {
    return {
      fill: FlowClusters[cluster].palette.fill,
      stroke: this.#theme.node(NodeKind.Flow).stroke,
    };
  }

  private decorated(resolved: ResolvedNode, { group }: FlowNodeDecorationOptions = {}): GraphNode {
    const showsOwner =
      resolved.node.kind === FlowNodeKind.Agent ||
      group === undefined ||
      resolved.owner !== resolved.flow.owner;
    return {
      footer: [
        ...FlowWebViews.kindNotesOf(resolved.node),
        ...(showsOwner ? FlowWebViews.ownerTextsOf(resolved.owner) : []),
      ].join(FooterSeparator),
      group,
      id: resolved.node.id,
      kind: resolved.node.kind,
      label: resolved.node.label,
      state: resolved.state,
      tip: [
        resolved.node.id,
        ...FlowWebViews.ownerTextsOf(resolved.owner).map(owner => `owner: ${owner}`),
      ].join(FooterSeparator),
    };
  }

  private detailViewOf(view: FlowViewShape): FlowWebView {
    const inside = this.#web.nodes.filter(node => node.flow.view.id === view.id);
    const insideIds = new Set(inside.map(node => node.node.id));
    const groupedFlowIds = new Set(inside.flatMap(node => (node.loose ? [] : [node.flow.id])));

    const endpointOf = (node: ResolvedNode): string =>
      insideIds.has(node.node.id) ? node.node.id : FlowWebViews.ghostIdOf(node);

    const crossing = this.#web.edges.filter(
      edge => insideIds.has(edge.from.node.id) || insideIds.has(edge.to.node.id),
    );
    const ghosts = FlowWebViews.uniqueBy(
      crossing.flatMap(edge =>
        [edge.from, edge.to].flatMap(node =>
          insideIds.has(node.node.id) ? [] : [FlowWebViews.ghostOf(node, view.cluster)],
        ),
      ),
      ghost => ghost.id,
    );
    const routed = crossing.flatMap((edge): readonly GraphEdge[] => {
      const from = endpointOf(edge.from);
      const to = endpointOf(edge.to);
      return from === to ? [] : [{ from, kind: edge.kind, label: edge.label, to }];
    });
    const groupedFlows = view.flows.flatMap(flowId =>
      groupedFlowIds.has(flowId) ? [FlowWebResolution.declared(this.#flowById.value, flowId)] : [],
    );
    const title = `${this.#web.meta.title}: ${view.label}`;
    return {
      file: FlowWebViews.fileOf(view.id),
      graph: FlowWebViews.graphOf({
        direction: view.rankdir ?? RankDirection.TB,
        edges: FlowWebViews.uniqueBy(routed, edge => FlowWebViews.edgeKeyOf(edge)),
        groups: groupedFlows.map(flow => FlowWebViews.groupOf(flow)),
        id: view.id,
        nodes: [
          ...inside.flatMap(node =>
            node.loose ? [] : [this.decorated(node, { group: FlowWebViews.groupIdOf(node.flow) })],
          ),
          ...inside.flatMap(node => (node.loose ? [this.decorated(node)] : [])),
          ...ghosts,
        ],
        title,
      }).withMergedEdges(),
      groupFrames: new Map(
        groupedFlows.map(flow => [
          FlowWebViews.groupIdOf(flow),
          { ...FlowBuildFrames[flow.state], palette: FlowClusters[view.cluster].palette },
        ]),
      ),
      header: this.headerOf(title),
      legend: FlowWebViews.legendOf(DetailLegendKinds),
      nodeFills: new Map<string, string>(),
      path: FlowWebViews.pathOf(view.id, view.cluster),
    };
  }

  private headerOf(title: string): FlowWebView['header'] {
    return {
      note: `generated from ${SourceName}${FooterSeparator}${this.#web.meta.date}`,
      title,
    };
  }

  private overview(): FlowWebView {
    const entriesByFlow = this.#web.edges
      .filter(edge => edge.from.node.kind === FlowNodeKind.Entry)
      .reduce(
        (byFlow, edge) =>
          byFlow.set(edge.from.flow.id, [...(byFlow.get(edge.from.flow.id) ?? []), edge.from]),
        new Map<string, readonly ResolvedNode[]>(),
      );
    const title = `${this.#web.meta.title}: ${OverviewTitleSuffix}`;
    return {
      file: FlowWebViews.fileOf(OverviewId),
      graph: FlowWebViews.graphOf({
        direction: RankDirection.TB,
        edges: this.overviewEdges(),
        groups: [],
        id: OverviewId,
        nodes: [
          ...this.#web.flows.map(
            (flow): GraphNode => ({
              bullets: (entriesByFlow.get(flow.id) ?? []).map(entry => ({
                text: FlowWebViews.bulletTextOf(entry, flow),
              })),
              footer: [
                ...FlowWebViews.ownerTextsOf(flow.owner),
                FlowWebViews.fileOf(flow.view.id),
              ].join(FooterSeparator),
              href: FlowWebViews.linkOf(FlowCluster.Shared, flow.view),
              id: FlowWebViews.flowNodeIdOf(flow),
              kind: NodeKind.Flow,
              label: flow.label,
              state: flow.state,
            }),
          ),
          ...this.#web.nodes.flatMap(node =>
            FlowWebViews.isAlone(node)
              ? [
                  {
                    ...this.decorated(node),
                    href: FlowWebViews.linkOf(FlowCluster.Shared, node.flow.view),
                  },
                ]
              : [],
          ),
        ],
        title,
      }),
      groupFrames: new Map<string, FlowGroupFrame>(),
      header: this.headerOf(title),
      legend: this.overviewLegend(),
      nodeFills: new Map(
        this.#web.flows.map(flow => [
          FlowWebViews.flowNodeIdOf(flow),
          FlowClusters[flow.cluster].palette.fill,
        ]),
      ),
      path: FlowWebViews.pathOf(OverviewId, FlowCluster.Shared),
    };
  }

  private overviewEdges(): readonly GraphEdge[] {
    const routed = this.#web.edges
      .filter(edge => edge.kind !== FlowEdgeStyle.Call)
      .flatMap((edge): readonly GraphEdge[] => {
        const intoOwnFlow =
          edge.from.node.kind === FlowNodeKind.Entry && edge.to.flow.id === edge.from.flow.id;
        const from = FlowWebViews.representativeOf(edge.from);
        const to = FlowWebViews.representativeOf(edge.to);
        return intoOwnFlow || from === to ? [] : [{ from, kind: edge.kind, label: '', to }];
      });
    const flowPairs = new Set(
      routed
        .filter(edge => edge.kind === FlowEdgeStyle.Flow)
        .map(edge => FlowWebViews.pairKeyOf(edge)),
    );
    return FlowWebViews.uniqueBy(routed, pair => FlowWebViews.pairKeyOf(pair)).map(edge =>
      flowPairs.has(FlowWebViews.pairKeyOf(edge)) ? { ...edge, kind: FlowEdgeStyle.Flow } : edge,
    );
  }

  private overviewLegend(): readonly LegendEntry[] {
    return [
      ...this.#web.clusters.map(
        (cluster): LegendEntry => ({
          palette: this.clusterSwatchOf(cluster.id),
          swatch: LegendSwatch.Palette,
          text: cluster.label,
        }),
      ),
      ...FlowWebViews.legendOf(OverviewLegendKinds),
    ];
  }
}
