import type { Check } from '@tooling/monorepo/model';
import { findingsOf } from '@tooling/monorepo/model';
import { Lazy } from '@tooling/monorepo/model/base';

import type { FlowNodeShape, FlowWebCheckContext, FlowWebShape } from './types.mts';

import { FlowEdgeStyle, FlowNodeKind, OverviewId } from './constants.mts';

/**
 * Audits the shape of the flow web's source, and lists every problem it finds there.
 */
export class FlowWebAudit {
  private static readonly checks: readonly Check<FlowWebCheckContext>[] = [
    FlowWebAudit.listCheck(({ duplicateFlows }) => duplicateFlows, 'A flow id is declared twice'),
    FlowWebAudit.listCheck(({ duplicateViews }) => duplicateViews, 'A view id is declared twice'),
    FlowWebAudit.listCheck(({ duplicateNodes }) => duplicateNodes, 'A node id is declared twice'),
    FlowWebAudit.listCheck(({ reservedViews }) => reservedViews, 'A view takes the overview id'),
    FlowWebAudit.listCheck(
      ({ unknownViewFlows }) => unknownViewFlows,
      'A view draws an unknown flow',
    ),
    FlowWebAudit.listCheck(({ flowsInTwoViews }) => flowsInTwoViews, 'A flow sits in two views'),
    FlowWebAudit.listCheck(({ flowsInNoView }) => flowsInNoView, 'No view draws the flow'),
    FlowWebAudit.listCheck(({ unknownClusters }) => unknownClusters, 'An unknown cluster is named'),
    FlowWebAudit.listCheck(
      ({ nodesWithoutFlow }) => nodesWithoutFlow,
      'A node has an unknown or missing flow',
    ),
    FlowWebAudit.listCheck(
      ({ endpointsUnknown }) => endpointsUnknown,
      'An edge names an unknown node',
    ),
    FlowWebAudit.listCheck(
      ({ nodesUntouched }) => nodesUntouched,
      'No edge reaches or leaves the node',
    ),
    FlowWebAudit.listCheck(
      ({ kindBreaches }) => kindBreaches,
      'A node breaks the rule of its kind',
    ),
    FlowWebAudit.listCheck(
      ({ statelessExtensions }) => statelessExtensions,
      'An owner is said to be extended where no state is named',
    ),
  ];

  public get problems(): readonly string[] {
    return this.#problems.value;
  }

  readonly #context = new Lazy(() => this.contextOf());
  readonly #problems = new Lazy(() => findingsOf(FlowWebAudit.checks, this.#context.value));
  readonly #shape: FlowWebShape;

  private constructor(shape: FlowWebShape) {
    this.#shape = shape;
  }

  public static of(shape: FlowWebShape): FlowWebAudit {
    return new FlowWebAudit(shape);
  }

  private static duplicatesOf(values: readonly string[]): readonly string[] {
    const counts = values.reduce(
      (tally, value) => tally.set(value, (tally.get(value) ?? 0) + 1),
      new Map<string, number>(),
    );
    return [...counts].flatMap(([value, count]) => (count > 1 ? [value] : []));
  }

  private static kindBreachesOf(node: FlowNodeShape, branches: number): readonly string[] {
    switch (node.kind) {
      case FlowNodeKind.Agent:
      case FlowNodeKind.Ask:
      case FlowNodeKind.Entry:
      case FlowNodeKind.Event:
      case FlowNodeKind.Step:
      case FlowNodeKind.Write:
        return [];
      case FlowNodeKind.Decision:
        return branches < 2 ? [`${node.id} (a decision has at least two branches)`] : [];
      case FlowNodeKind.Leaf:
        return branches > 0 && node.continues !== true
          ? [`${node.id} (a leaf has no way out unless it continues)`]
          : [];
    }
  }

  private static listCheck(
    select: (context: FlowWebCheckContext) => readonly string[],
    problem: string,
  ): Check<FlowWebCheckContext> {
    return {
      applies: context => select(context).length > 0,
      message: context => `${problem}: ${select(context).join(', ')}`,
    };
  }

  private contextOf(): FlowWebCheckContext {
    const flowIds = new Set(this.#shape.flows.map(flow => flow.id));
    const nodeIds = new Set(this.#shape.nodes.map(node => node.id));
    const clusterIds = new Set(this.#shape.clusters.map(cluster => cluster.id));
    const clustersWithFlows = new Set(this.#shape.flows.map(flow => flow.cluster));
    const touched = new Set(this.#shape.edges.flatMap(edge => [edge.from, edge.to]));
    const branchCounts = this.#shape.edges
      .filter(edge => edge.kind !== FlowEdgeStyle.Call)
      .reduce(
        (tally, edge) => tally.set(edge.from, (tally.get(edge.from) ?? 0) + 1),
        new Map<string, number>(),
      );
    const placements = this.#shape.views.flatMap(view =>
      view.flows.map(flowId => ({ flowId, viewId: view.id })),
    );
    const placed = new Set(placements.map(placement => placement.flowId));
    return {
      duplicateFlows: FlowWebAudit.duplicatesOf(this.#shape.flows.map(flow => flow.id)),
      duplicateNodes: FlowWebAudit.duplicatesOf(this.#shape.nodes.map(node => node.id)),
      duplicateViews: FlowWebAudit.duplicatesOf(this.#shape.views.map(view => view.id)),
      endpointsUnknown: this.#shape.edges.flatMap(edge =>
        [edge.from, edge.to].flatMap(endpoint =>
          nodeIds.has(endpoint) ? [] : [`${edge.from} -> ${edge.to} (${endpoint})`],
        ),
      ),
      flowsInNoView: this.#shape.flows.flatMap(flow => (placed.has(flow.id) ? [] : [flow.id])),
      flowsInTwoViews: FlowWebAudit.duplicatesOf(placements.map(placement => placement.flowId)),
      kindBreaches: this.#shape.nodes.flatMap(node =>
        FlowWebAudit.kindBreachesOf(node, branchCounts.get(node.id) ?? 0),
      ),
      nodesUntouched: this.#shape.nodes.flatMap(node => (touched.has(node.id) ? [] : [node.id])),
      nodesWithoutFlow: this.#shape.nodes.flatMap(node =>
        ('flow' in node ? flowIds.has(node.flow) : clustersWithFlows.has(node.cluster))
          ? []
          : [node.id],
      ),
      reservedViews: this.#shape.views.flatMap(view => (view.id === OverviewId ? [view.id] : [])),
      statelessExtensions: [...this.#shape.flows, ...this.#shape.nodes].flatMap(item =>
        item.extends === undefined || item.state !== undefined ? [] : [item.id],
      ),
      unknownClusters: [
        ...this.#shape.flows.flatMap(flow =>
          clusterIds.has(flow.cluster) ? [] : [`flow ${flow.id} -> ${flow.cluster}`],
        ),
        ...this.#shape.views.flatMap(view =>
          clusterIds.has(view.cluster) ? [] : [`view ${view.id} -> ${view.cluster}`],
        ),
      ],
      unknownViewFlows: placements.flatMap(placement =>
        flowIds.has(placement.flowId) ? [] : [`view ${placement.viewId} -> ${placement.flowId}`],
      ),
    };
  }
}
