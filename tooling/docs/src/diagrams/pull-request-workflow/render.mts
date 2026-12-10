import type { FlowWebView } from './types.mts';
import type {
  IGraphLayout,
  ITheme,
  PlacedGraph,
  PlacedLabel,
  PlacedNode,
} from '../../diagram-engine/index.mts';

import { GraphLayout, SvgEmitter, TextAnchor } from '../../diagram-engine/index.mts';

import { FlowMeasure } from './measure.mts';
import { FlowWebResolution } from './resolution.mts';

const MinCanvasWidth = 1600;

const LegendTop = 70;

const LegendInset = 30;

const LegendColumns = 4;

const LegendFrameHeight = 38;

const LegendRowHeight = 18;

const LegendGraphGap = 16;

const LabelBaselineShift = 3;

/**
 * Renders one flow web view as an SVG document, its header and legend set above the graph.
 */
export class FlowViewRenderer {
  readonly #measure: FlowMeasure;
  readonly #theme: ITheme;

  private constructor(theme: ITheme, measure: FlowMeasure) {
    this.#theme = theme;
    this.#measure = measure;
  }

  public static of(theme: ITheme): FlowViewRenderer {
    return new FlowViewRenderer(theme, FlowMeasure.of(theme));
  }

  private static graphTopOf(view: FlowWebView): number {
    const entryCount =
      view.legend.length + SvgEmitter.stateLegendEntriesOf(view.graph.nodes).length;
    return (
      LegendTop +
      LegendFrameHeight +
      LegendRowHeight * Math.ceil(entryCount / LegendColumns) +
      LegendGraphGap
    );
  }

  private static placedLabelsOf(layout: IGraphLayout): readonly PlacedLabel[] {
    return layout.edges.flatMap(edge => {
      const lines = FlowMeasure.edgeLabelLines(edge.label);
      return lines.length === 0
        ? []
        : [
            {
              anchor: TextAnchor.Middle,
              kind: edge.kind,
              lines,
              x: edge.labelX,
              y: edge.labelY + LabelBaselineShift,
            },
          ];
    });
  }

  public render(view: FlowWebView): string {
    const placed = this.placedGraphOf(view);
    return SvgEmitter.of({
      header: view.header,
      legend: {
        columns: LegendColumns,
        entries: view.legend,
        placement: { width: placed.width - 2 * LegendInset, x: LegendInset, y: LegendTop },
      },
      theme: this.#theme,
    }).emit(placed);
  }

  private placedGraphOf(view: FlowWebView): PlacedGraph {
    const laidOut = GraphLayout.of(view.graph, this.#measure.layout);
    const top = FlowViewRenderer.graphTopOf(view);
    const layout = laidOut.translatedBy({ dx: 0, dy: top });
    return {
      clusters: layout.clusters.map(({ group, height, width, x, y }) => ({
        ...FlowWebResolution.declared(view.groupFrames, group.id),
        height,
        label: group.label,
        status: group.status,
        width,
        x,
        y,
      })),
      edges: layout.edges.map(edge => ({
        from: edge.from,
        kind: edge.kind,
        path: GraphLayout.smoothPathOf(edge.points),
        to: edge.to,
      })),
      height: Math.ceil(laidOut.height) + top,
      labels: FlowViewRenderer.placedLabelsOf(layout),
      nodes: this.placedNodesOf(layout, view.nodeFills),
      width: Math.max(Math.ceil(laidOut.width), MinCanvasWidth),
    };
  }

  private placedNodesOf(
    layout: IGraphLayout,
    nodeFills: ReadonlyMap<string, string>,
  ): readonly PlacedNode[] {
    return layout.nodes.map(({ height, node, width, x, y }) => {
      const { body, bullets, title } = this.#measure.node(node);
      return {
        badge: node.badge,
        body,
        bullets,
        fill: nodeFills.get(node.id),
        height,
        href: node.href,
        id: node.id,
        kind: node.kind,
        state: node.state,
        status: node.status,
        tip: node.tip,
        title,
        width,
        x,
        y,
      };
    });
  }
}
