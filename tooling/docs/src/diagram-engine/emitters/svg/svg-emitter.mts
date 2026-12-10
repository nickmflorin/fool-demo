import { Lazy } from '@tooling/monorepo/model/base';

import type { NodeStatus } from '../../constants.mts';
import type {
  LegendEntry,
  PlacedCluster,
  PlacedEdge,
  PlacedGraph,
  PlacedLabel,
  PlacedNode,
  SvgEmitterOptions,
} from './types/index.mts';
import type { GraphNode } from '../../graph/index.mts';
import type { BuildStateLook, ITheme, NodeStyle, ShapeStroke } from '../../theme/index.mts';

import {
  BuildState,
  BuildStates,
  EdgeKind,
  FontWeight,
  LegendSwatch,
  NodeShape,
  OutputFormat,
  TextAnchor,
} from '../../constants.mts';
import { Theme } from '../../theme/index.mts';
import { DiagramEmitter } from '../diagram-emitter.mts';

import { Legend } from './legend.mts';
import { dashAttribute, escapeXml, opacityAttribute, svgText } from './markup.mts';

/**
 * Emits a placed graph as one SVG document, with the header and the legend its options carry and
 * each node drawn in the look of its build state.
 *
 * The legend gains an entry for each build state with legend text that a node of the graph is in,
 * and the document grows to hold a legend panel that ends below the graph.
 */
export class SvgEmitter extends DiagramEmitter<PlacedGraph, string> {
  private static readonly badgeHeight = 9;
  private static readonly bulletGap = 6;
  private static readonly bulletLineHeight = 11;
  private static readonly cylinderCap = 8;
  private static readonly hexagonInset = 14;
  private static readonly labelLineHeight = 11;
  /**
   * Defines the space kept below a legend panel that runs past the graph, in SVG user units.
   */
  private static readonly legendMargin = 14;
  private static readonly smallSize = 8.5;
  private static readonly titleBodyGap = 15;
  private static readonly titleLineHeight = 14;
  public readonly format = OutputFormat.Svg;
  readonly #options: SvgEmitterOptions;
  readonly #theme: ITheme;
  readonly #header = new Lazy((): string[] => {
    if (this.#options.header === undefined) {
      return [];
    }
    return [
      svgText({
        anchor: TextAnchor.Start,
        fill: this.#theme.ink,
        size: 18,
        text: this.#options.header.title,
        weight: FontWeight.Bold,
        x: 30,
        y: 34,
      }),
      ...(this.#options.header.note === undefined
        ? []
        : [
            svgText({
              anchor: TextAnchor.Start,
              fill: this.#theme.muted,
              size: 11,
              text: this.#options.header.note,
              x: 30,
              y: 54,
            }),
          ]),
    ];
  });

  private constructor(options: SvgEmitterOptions, theme: ITheme) {
    super();
    this.#options = options;
    this.#theme = theme;
  }

  public static of(options: SvgEmitterOptions = {}): SvgEmitter {
    return new SvgEmitter(options, options.theme ?? Theme.overview);
  }

  /**
   * Lists the legend entries {@link SvgEmitter.emit} appends for the build states of the given
   * nodes, one for each state that a node is in and that has legend text.
   */
  public static stateLegendEntriesOf(nodes: readonly Pick<GraphNode, 'state'>[]): LegendEntry[] {
    return Object.values(BuildState).flatMap(state => {
      const { legendText } = BuildStates[state];
      return typeof legendText === 'string' && nodes.some(node => node.state === state)
        ? [{ state, swatch: LegendSwatch.State, text: legendText }]
        : [];
    });
  }

  private static badgeHeightOf(node: PlacedNode): number {
    return node.badge === undefined ? 0 : SvgEmitter.badgeHeight;
  }

  private static bulletBlockOf(node: PlacedNode): number {
    const count = node.bullets?.length ?? 0;
    return count === 0 ? 0 : SvgEmitter.bulletGap + SvgEmitter.bulletLineHeight * count;
  }

  private static labelLineY(label: PlacedLabel, index: number): number {
    return (
      label.y -
      ((label.lines.length - 1) * SvgEmitter.labelLineHeight) / 2 +
      index * SvgEmitter.labelLineHeight
    );
  }

  private static statesOf(placed: PlacedGraph): Map<string, BuildState> {
    return new Map(
      placed.nodes.flatMap(node =>
        node.id === undefined || node.state === undefined ? [] : [[node.id, node.state] as const],
      ),
    );
  }

  public emit(placed: PlacedGraph): string {
    const states = SvgEmitter.statesOf(placed);
    const { documentHeight, legendLines } = this.legendOf(placed);
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${placed.width}" ` +
        `height="${documentHeight}" viewBox="0 0 ${placed.width} ${documentHeight}" ` +
        `font-family="${this.#theme.fontFamily}">`,
      `<defs>${Object.values(EdgeKind)
        .flatMap(kind =>
          placed.edges.some(edge => edge.kind === kind) ? [this.markerOf(kind)] : [],
        )
        .join('')}</defs>`,
      `<rect width="${placed.width}" height="${documentHeight}" fill="${this.#theme.paper}"/>`,
      ...this.#header.value,
      ...placed.clusters.map(cluster => this.clusterOf(cluster)),
      ...placed.edges.map(edge => this.edgeOf(edge, states)),
      ...placed.nodes.map(node => this.nodeOf(node)),
      ...placed.labels.map(label => this.labelOf(label)),
      ...legendLines,
      '</svg>',
      '',
    ].join('\n');
  }

  protected serialize(svg: string): string {
    return svg;
  }

  private badgeOf(node: PlacedNode, top: number): string[] {
    if (node.badge === undefined) {
      return [];
    }
    return [
      svgText({
        anchor: TextAnchor.Middle,
        fill: this.strokeOf(node, this.#theme.node(node.kind)).color,
        size: SvgEmitter.smallSize,
        text: node.badge,
        weight: FontWeight.Bold,
        x: node.x + node.width / 2,
        y: top + 7,
      }),
    ];
  }

  private bulletFillOf(status: NodeStatus | undefined): string {
    return status === undefined
      ? this.#theme.muted
      : (this.#theme.status(status)?.stroke ?? this.#theme.muted);
  }

  private clusterOf(cluster: PlacedCluster): string {
    const outline = cluster.status === undefined ? null : this.#theme.status(cluster.status);
    const dash = cluster.dashed === true ? ' stroke-dasharray="7 5"' : '';
    return [
      `<rect x="${cluster.x}" y="${cluster.y}" width="${cluster.width}" ` +
        `height="${cluster.height}" rx="14" fill="${cluster.palette.fill}" ` +
        `stroke="${outline?.stroke ?? cluster.palette.stroke}" ` +
        `stroke-width="${outline?.width ?? 1.5}"${dash}/>`,
      svgText({
        anchor: TextAnchor.Start,
        fill: this.#theme.ink,
        size: 12.5,
        text: cluster.label,
        weight: FontWeight.Bold,
        x: cluster.x + 12,
        y: cluster.y + 19,
      }),
    ].join('\n');
  }

  private edgeOf(edge: PlacedEdge, states: ReadonlyMap<string, BuildState>): string {
    const style = this.#theme.edge(edge.kind);
    const look = this.endLookOf(edge.from, states) ?? this.endLookOf(edge.to, states);
    const start = edge.bothEnds === true ? ` marker-start="url(#arrow-${edge.kind})"` : '';
    return (
      `<path d="${edge.path}" fill="none" stroke="${style.color}" ` +
      `stroke-width="${style.width}"${dashAttribute(look?.dash ?? style.dash)}` +
      `${opacityAttribute(look?.opacity)} marker-end="url(#arrow-${edge.kind})"${start}/>`
    );
  }

  private endLookOf(
    end: string | undefined,
    states: ReadonlyMap<string, BuildState>,
  ): BuildStateLook | null {
    const state = end === undefined ? undefined : states.get(end);
    return state === undefined ? null : this.#theme.state(state);
  }

  private labelOf(label: PlacedLabel): string {
    return label.lines
      .map(
        (line, index) =>
          `<text x="${label.x}" y="${SvgEmitter.labelLineY(label, index)}" font-size="10" ` +
          `fill="${this.#theme.edge(label.kind).color}" text-anchor="${label.anchor}" ` +
          `stroke="${this.#theme.paper}" stroke-width="3" paint-order="stroke">` +
          `${escapeXml(line)}</text>`,
      )
      .join('\n');
  }

  private legendOf(placed: PlacedGraph): {
    readonly documentHeight: number;
    readonly legendLines: string[];
  } {
    if (this.#options.legend === undefined) {
      return { documentHeight: placed.height, legendLines: [] };
    }
    const legend = Legend.of(
      [...this.#options.legend.entries, ...SvgEmitter.stateLegendEntriesOf(placed.nodes)],
      { columns: this.#options.legend.columns, theme: this.#theme },
    );
    const bottom = this.#options.legend.placement.y + legend.height;
    return {
      documentHeight: bottom > placed.height ? bottom + SvgEmitter.legendMargin : placed.height,
      legendLines: [legend.render(this.#options.legend.placement)],
    };
  }

  private markerOf(kind: EdgeKind): string {
    return (
      `<marker id="arrow-${kind}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" ` +
      `markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" ` +
      `fill="${this.#theme.edge(kind).color}"/></marker>`
    );
  }

  private nodeOf(node: PlacedNode): string {
    const look = node.state === undefined ? null : this.#theme.state(node.state);
    const drawn = [this.shapeOf(node, look), ...this.textOf(node)];
    const parts =
      look === null ? drawn : [`<g${opacityAttribute(look.opacity)}>`, ...drawn, '</g>'];
    if (node.href !== undefined) {
      const tooltip = `<title>${escapeXml(node.tip ?? node.title.join(' '))}</title>`;
      return [`<a href="${escapeXml(node.href)}">${tooltip}`, ...parts, '</a>'].join('\n');
    }
    if (node.tip !== undefined) {
      return [`<g><title>${escapeXml(node.tip)}</title>`, ...parts, '</g>'].join('\n');
    }
    return parts.join('\n');
  }

  private shapeOf(node: PlacedNode, look: BuildStateLook | null): string {
    const style = this.#theme.node(node.kind);
    const stroke = this.strokeOf(node, style);
    const paint =
      `fill="${node.fill ?? style.fill}" stroke="${stroke.color}" stroke-width="${stroke.width}"` +
      dashAttribute(look?.dash ?? style.dash);
    const right = node.x + node.width;
    switch (style.shape) {
      case NodeShape.BarRect:
        return (
          `<rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" ` +
          `rx="${style.rx}" ${paint}/>\n<rect x="${node.x}" y="${node.y}" width="6" ` +
          `height="${node.height}" fill="${stroke.color}"/>`
        );
      case NodeShape.Cylinder: {
        const radiusX = node.width / 2;
        const top = node.y + SvgEmitter.cylinderCap;
        const bottom = node.y + node.height - SvgEmitter.cylinderCap;
        const arc = `A${radiusX},${SvgEmitter.cylinderCap}`;
        return [
          `<path d="M${node.x},${top} ${arc} 0 0 1 ${right},${top} L${right},${bottom} ` +
            `${arc} 0 0 1 ${node.x},${bottom} Z" ${paint}/>`,
          `<path d="M${node.x},${top} ${arc} 0 0 0 ${right},${top}" fill="none" ` +
            `stroke="${stroke.color}" stroke-width="${stroke.width}"/>`,
        ].join('\n');
      }
      case NodeShape.DoubleRect:
        return (
          `<rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" ` +
          `rx="${style.rx}" ${paint}/>\n<rect x="${node.x + 3}" y="${node.y + 3}" ` +
          `width="${node.width - 6}" height="${node.height - 6}" rx="${style.rx - 2}" ` +
          `fill="none" stroke="${stroke.color}" stroke-width="0.8"/>`
        );
      case NodeShape.Hexagon: {
        const middle = node.y + node.height / 2;
        const bottom = node.y + node.height;
        const points = [
          `${node.x + SvgEmitter.hexagonInset},${node.y}`,
          `${right - SvgEmitter.hexagonInset},${node.y}`,
          `${right},${middle}`,
          `${right - SvgEmitter.hexagonInset},${bottom}`,
          `${node.x + SvgEmitter.hexagonInset},${bottom}`,
          `${node.x},${middle}`,
        ];
        return `<polygon points="${points.join(' ')}" ${paint}/>`;
      }
      case NodeShape.Pill:
        return (
          `<rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" ` +
          `rx="${Math.min(style.rx, node.height / 2)}" ${paint}/>`
        );
      case NodeShape.Rect:
        return (
          `<rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" ` +
          `rx="${style.rx}" ${paint}/>`
        );
    }
  }

  private strokeOf(node: PlacedNode, style: NodeStyle): ShapeStroke {
    const outline = node.status === undefined ? null : this.#theme.status(node.status);
    return outline === null
      ? { color: style.stroke, width: style.strokeWidth }
      : { color: outline.stroke, width: outline.width };
  }

  private textBlockHeightOf(node: PlacedNode): number {
    return (
      SvgEmitter.badgeHeightOf(node) +
      1 +
      SvgEmitter.titleLineHeight * node.title.length +
      this.#theme.lineHeight * node.body.length +
      SvgEmitter.bulletBlockOf(node)
    );
  }

  private textOf(node: PlacedNode): string[] {
    const centerX = node.x + node.width / 2;
    const top = node.y + (node.height - this.textBlockHeightOf(node)) / 2;
    const titleY = top + SvgEmitter.badgeHeightOf(node) + 12;
    const lastTitleY = titleY + SvgEmitter.titleLineHeight * (node.title.length - 1);
    const lastBodyY =
      lastTitleY + SvgEmitter.titleBodyGap + this.#theme.lineHeight * (node.body.length - 1);
    return [
      ...this.badgeOf(node, top),
      ...node.title.map((line, index) =>
        svgText({
          anchor: TextAnchor.Middle,
          fill: this.#theme.ink,
          size: this.#theme.titleSize,
          text: line,
          weight: this.#theme.node(node.kind).titleWeight,
          x: centerX,
          y: titleY + SvgEmitter.titleLineHeight * index,
        }),
      ),
      ...node.body.map((line, index) =>
        svgText({
          anchor: TextAnchor.Middle,
          fill: this.#theme.muted,
          size: this.#theme.bodySize,
          text: line,
          x: centerX,
          y: lastTitleY + SvgEmitter.titleBodyGap + this.#theme.lineHeight * index,
        }),
      ),
      ...(node.bullets ?? []).map((bullet, index) =>
        svgText({
          anchor: TextAnchor.Start,
          fill: this.bulletFillOf(bullet.status),
          size: SvgEmitter.smallSize,
          text: bullet.text,
          x: node.x + 12,
          y: lastBodyY + SvgEmitter.bulletGap + SvgEmitter.bulletLineHeight * (index + 1),
        }),
      ),
    ];
  }
}
