import { Lazy } from '@tooling/monorepo/model/base';

import type { FlowLegendEdgeRow } from './types.mts';
import type { GraphNode, IGraph } from '../../diagram-engine/index.mts';

import { BuildStates } from '../../diagram-engine/constants.mts';
import { BuildState, NodeKind, RankDirection } from '../../diagram-engine/index.mts';

import {
  DetailLegendKinds,
  DrawnNodeKinds,
  FlowEdgeStyles,
  FlowLegendId,
  FlowRegionLine,
  FlowRegionLines,
  LegendEdgeStyles,
  MermaidIdKind,
} from './constants.mts';
import { LeanFlows } from './lean-flows.mts';

/**
 * Owns the legend of the flow web's shapes and lines: a graph with one node per drawn node kind
 * and a row naming each kind of line.
 */
export class FlowLegend {
  public get edgeRows(): readonly FlowLegendEdgeRow[] {
    return this.#edgeRows.value;
  }

  public get graph(): IGraph {
    return this.#graph.value;
  }

  readonly #edgeRows = new Lazy((): readonly FlowLegendEdgeRow[] =>
    LegendEdgeStyles.map(kind => ({ kind, name: FlowEdgeStyles[kind].name })),
  );
  readonly #graph = new Lazy(() =>
    LeanFlows.graphOf({
      direction: RankDirection.LR,
      edges: [],
      groups: [],
      id: FlowLegendId,
      nodes: [
        ...DetailLegendKinds.map(
          (kind): GraphNode => ({
            id: LeanFlows.mermaidIdOf(MermaidIdKind.Legend, kind),
            kind,
            label: DrawnNodeKinds[kind].name,
          }),
        ),
        {
          id: LeanFlows.mermaidIdOf(MermaidIdKind.Legend, BuildState.Planned),
          kind: NodeKind.Step,
          label: BuildStates[BuildState.Planned].legendText,
          state: BuildState.Planned,
        },
      ],
      title: FlowRegionLines[FlowRegionLine.Legend].name,
    }),
  );

  public static of(): FlowLegend {
    return new FlowLegend();
  }
}
