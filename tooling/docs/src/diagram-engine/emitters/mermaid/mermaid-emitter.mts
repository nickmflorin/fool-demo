import type {
  IMermaidStyle,
  LayeredMermaidClass,
  MermaidClassMembers,
  MermaidEdgeDrawing,
  MermaidEmitOptions,
  MermaidFrame,
  MermaidNodePalette,
} from './types.mts';
import type { GraphEdge, GraphGroup, GraphNode, IGraph } from '../../graph/index.mts';

import { BuildState, OutputFormat } from '../../constants.mts';
import { DiagramEmitter } from '../diagram-emitter.mts';

import { MermaidClassLayers, PlannedClassName } from './constants.mts';
import { MermaidClassConflictError } from './errors.mts';
import { PlainMermaidStyle } from './plain-style.mts';

/**
 * Emits one graph as a titled Mermaid flowchart in the look an {@link IMermaidStyle} sets.
 *
 * The title is Mermaid frontmatter because Mermaid shows a `%%` comment nowhere in the rendered
 * chart, and the emitter takes one graph because one Mermaid document holds one flowchart.
 */
export class MermaidEmitter extends DiagramEmitter<IGraph, string> {
  public readonly format = OutputFormat.Mermaid;
  readonly #frames: ReadonlyMap<string, MermaidFrame>;
  readonly #nodePalettes: ReadonlyMap<string, MermaidNodePalette>;
  readonly #style: IMermaidStyle;

  private constructor({ frames, nodePalettes, style }: MermaidEmitOptions) {
    super();
    this.#frames = frames ?? new Map();
    this.#nodePalettes = nodePalettes ?? new Map();
    this.#style = style ?? PlainMermaidStyle.of();
  }

  public static of(options: MermaidEmitOptions = {}): MermaidEmitter {
    return new MermaidEmitter(options);
  }

  private static linkStyleLinesOf(drawings: readonly MermaidEdgeDrawing[]): string[] {
    const indexesByStyle = new Map<string, number[]>();
    drawings.forEach(({ linkStyle }, index) => {
      if (linkStyle !== null) {
        indexesByStyle.set(linkStyle, [...(indexesByStyle.get(linkStyle) ?? []), index]);
      }
    });
    return [...indexesByStyle].map(
      ([linkStyle, indexes]) => `  linkStyle ${indexes.join(',')} ${linkStyle}`,
    );
  }

  private static plannedIdsOf(node: GraphNode): string[] {
    switch (node.state) {
      case BuildState.Built:
      case undefined:
        return [];
      case BuildState.Planned:
        return [node.id];
    }
  }

  /**
   * Replaces each double quote in a label with a single quote.
   *
   * Mermaid reads a double quote inside a quoted label as the end of the label.
   */
  private static sanitize(label: string): string {
    return label.replaceAll('"', "'");
  }

  public emit(graph: IGraph): string {
    return [
      '---',
      `title: "${MermaidEmitter.sanitize(graph.title)}"`,
      ...this.#style.configLines,
      '---',
      this.flowchartOf(graph),
    ].join('\n');
  }

  protected serialize(document: string): string {
    return `${document}\n`;
  }

  private classLinesOf(graph: IGraph): string[] {
    const membersByName = new Map<string, MermaidClassMembers>();
    for (const node of graph.nodes) {
      for (const { definition, layer, name } of this.layeredClassesOf(node)) {
        const known = membersByName.get(name);
        if (known === undefined) {
          membersByName.set(name, { definition, ids: [node.id], layer });
        } else if (known.definition === definition) {
          membersByName.set(name, { ...known, ids: [...known.ids, node.id] });
        } else {
          throw new MermaidClassConflictError({
            className: name,
            definitions: [known.definition, definition],
          });
        }
      }
    }
    const ordered = [...membersByName].toSorted(
      ([, first], [, second]) =>
        MermaidClassLayers.indexOf(first.layer) - MermaidClassLayers.indexOf(second.layer),
    );
    return [
      ...ordered.map(([name, { definition }]) => `  classDef ${name} ${definition}`),
      ...ordered.map(([name, { ids }]) => `  class ${ids.join(',')} ${name}`),
    ];
  }

  private edgeLineOf(graph: IGraph, edge: GraphEdge, drawing: MermaidEdgeDrawing): string {
    const label = MermaidEmitter.sanitize(graph.labelOf(edge));
    return `  ${edge.from} ${drawing.arrow}${label === '' ? '' : `|"${label}"|`} ${edge.to}`;
  }

  private flowchartOf(graph: IGraph): string {
    const plannedIds = new Set(graph.nodes.flatMap(node => MermaidEmitter.plannedIdsOf(node)));
    const drawn = graph.edges.map(edge => ({
      drawing: this.#style.edgeOf(
        edge.kind,
        plannedIds.has(edge.from) || plannedIds.has(edge.to)
          ? BuildState.Planned
          : BuildState.Built,
      ),
      edge,
    }));
    return [
      `flowchart ${graph.direction}`,
      ...graph.groups.flatMap(group => [
        this.subgraphLineOf(group),
        ...graph.membersOf(group.id).map(node => this.nodeLineOf(node, '    ')),
        '  end',
      ]),
      ...graph.loose.map(node => this.nodeLineOf(node, '  ')),
      ...drawn.map(({ drawing, edge }) => this.edgeLineOf(graph, edge, drawing)),
      ...this.classLinesOf(graph),
      ...this.frameStyleLinesOf(graph),
      ...MermaidEmitter.linkStyleLinesOf(drawn.map(({ drawing }) => drawing)),
    ].join('\n');
  }

  private frameStyleLinesOf(graph: IGraph): string[] {
    return graph.groups.flatMap(group => {
      const frame = this.#frames.get(group.id);
      if (frame === undefined) {
        return [];
      }
      const text = this.#style.frameStyleOf(frame);
      return text === null ? [] : [`  style ${group.id} ${text}`];
    });
  }

  private layeredClassesOf(node: GraphNode): LayeredMermaidClass[] {
    const styleClasses = this.#style.classesOf(node).map(
      (mermaidClass): LayeredMermaidClass => ({
        ...mermaidClass,
        layer: mermaidClass.name === PlannedClassName ? 'planned' : 'style',
      }),
    );
    const nodePalette = this.#nodePalettes.get(node.id);
    if (nodePalette === undefined) {
      return styleClasses;
    }
    const paletteClass = this.#style.paletteClassOf(nodePalette);
    return paletteClass === null
      ? styleClasses
      : [...styleClasses, { ...paletteClass, layer: 'palette' }];
  }

  private nodeLineOf(node: GraphNode, indent: string): string {
    const { close, open } = this.#style.shapeOf(node);
    return [
      `${indent}${node.id}${open}"`,
      MermaidEmitter.sanitize(this.#style.textOf(node)),
      `"${close}`,
    ].join('');
  }

  private subgraphLineOf(group: GraphGroup): string {
    return [
      `  subgraph ${group.id}["`,
      MermaidEmitter.sanitize(this.#frames.get(group.id)?.label ?? group.label),
      '"]',
    ].join('');
  }
}
