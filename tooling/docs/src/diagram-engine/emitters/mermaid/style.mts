import type {
  IMermaidStyle,
  MermaidClass,
  MermaidEdgeDrawing,
  MermaidFrame,
  MermaidNodePalette,
  MermaidShape,
} from './types.mts';
import type { EdgeKind, NodeKind } from '../../constants.mts';
import type { GraphNode } from '../../graph/index.mts';
import type { ITheme, NodeStyle } from '../../theme/index.mts';

import { BuildState, NodeShape } from '../../constants.mts';

import {
  MermaidArrow,
  MermaidConfigLines,
  MermaidFontSize,
  MermaidShapes,
  MermaidStateMarkers,
  PlannedClassName,
  RoundedCornerRadius,
  RoundedShape,
  ThickEdgeWidth,
} from './constants.mts';

/**
 * Maps a theme's node, edge and frame values, and each node's own palette, onto Mermaid classes,
 * arrows and style declarations, and sets the diagram's text size and spacing.
 *
 * Opacity, paper and arrowhead colour are left out because GitHub's Mermaid either cannot set them
 * or sets them itself.
 *
 * No font weight is set, so that a diagram's text is not all bold.
 */
export class MermaidStyle implements IMermaidStyle {
  public readonly configLines = MermaidConfigLines;
  readonly #theme: ITheme;

  private constructor(theme: ITheme) {
    this.#theme = theme;
  }

  public static of(theme: ITheme): MermaidStyle {
    return new MermaidStyle(theme);
  }

  private static arrowOf(width: number, dash: string | undefined): MermaidArrow {
    if (dash !== undefined) {
      return MermaidArrow.Dotted;
    }
    return width >= ThickEdgeWidth ? MermaidArrow.Thick : MermaidArrow.Solid;
  }

  private static dashesOf(dash: string | undefined): readonly string[] {
    return dash === undefined ? [] : [`stroke-dasharray:${dash}`];
  }

  private static shapeOfStyle(style: NodeStyle): MermaidShape {
    switch (style.shape) {
      case NodeShape.BarRect:
      case NodeShape.Cylinder:
      case NodeShape.DoubleRect:
      case NodeShape.Hexagon:
      case NodeShape.Pill:
        return MermaidShapes[style.shape];
      case NodeShape.Rect:
        return style.rx >= RoundedCornerRadius ? RoundedShape : MermaidShapes[style.shape];
    }
  }

  public classesOf(node: GraphNode): readonly MermaidClass[] {
    const kindClass = this.kindClassOf(node.kind);
    switch (node.state) {
      case BuildState.Built:
      case undefined:
        return [kindClass];
      case BuildState.Planned: {
        const look = this.#theme.state(BuildState.Planned);
        return look === null
          ? [kindClass]
          : [kindClass, { definition: `stroke-dasharray:${look.dash}`, name: PlannedClassName }];
      }
    }
  }

  public edgeOf(kind: EdgeKind, state: BuildState): MermaidEdgeDrawing {
    const style = this.#theme.edge(kind);
    const dash = this.#theme.state(state)?.dash ?? style.dash;
    return {
      arrow: MermaidStyle.arrowOf(style.width, dash),
      linkStyle: [
        `stroke:${style.color}`,
        `stroke-width:${style.width}px`,
        ...MermaidStyle.dashesOf(dash),
      ].join(','),
    };
  }

  public frameStyleOf(frame: MermaidFrame): string {
    return [
      `fill:${frame.palette.fill}`,
      `stroke:${frame.palette.stroke}`,
      `color:${this.#theme.ink}`,
      ...(frame.dashed ? MermaidStyle.dashesOf(this.#theme.state(BuildState.Planned)?.dash) : []),
    ].join(',');
  }

  public paletteClassOf({ name, palette }: MermaidNodePalette): MermaidClass {
    return { definition: `fill:${palette.fill},stroke:${palette.stroke}`, name };
  }

  public shapeOf(node: GraphNode): MermaidShape {
    return MermaidStyle.shapeOfStyle(this.#theme.node(node.kind));
  }

  public textOf(node: GraphNode): string {
    const footer = (node.footer ?? '') === '' ? '' : `<br/><i>${node.footer}</i>`;
    return `${node.label}${MermaidStateMarkers[node.state ?? BuildState.Built]}${footer}`;
  }

  /**
   * Builds the class that draws the nodes of one kind in the theme's look.
   *
   * The class carries the theme's ink as its text colour, so a light fill keeps dark text under
   * GitHub's dark mode.
   */
  private kindClassOf(kind: NodeKind): MermaidClass {
    const style = this.#theme.node(kind);
    return {
      definition: [
        `fill:${style.fill}`,
        `stroke:${style.stroke}`,
        `stroke-width:${style.strokeWidth}px`,
        `color:${this.#theme.ink}`,
        `font-size:${MermaidFontSize}`,
        ...MermaidStyle.dashesOf(style.dash),
      ].join(','),
      name: kind,
    };
  }
}
