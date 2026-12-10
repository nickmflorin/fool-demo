import type { IMermaidStyle, MermaidClass, MermaidEdgeDrawing, MermaidShape } from './types.mts';
import type { EdgeKind } from '../../constants.mts';
import type { GraphNode } from '../../graph/index.mts';

import { BuildState, NodeShape } from '../../constants.mts';

import { MermaidArrow, MermaidShapes, MermaidStateMarkers } from './constants.mts';

/**
 * Draws a graph in Mermaid's default look.
 */
export class PlainMermaidStyle implements IMermaidStyle {
  public readonly configLines = [] as const;

  public static of(): PlainMermaidStyle {
    return new PlainMermaidStyle();
  }

  public classesOf(): readonly MermaidClass[] {
    return [];
  }

  public edgeOf(_kind: EdgeKind, state: BuildState): MermaidEdgeDrawing {
    switch (state) {
      case BuildState.Built:
        return { arrow: MermaidArrow.Solid, linkStyle: null };
      case BuildState.Planned:
        return { arrow: MermaidArrow.Dotted, linkStyle: null };
    }
  }

  public frameStyleOf(): null {
    return null;
  }

  public paletteClassOf(): null {
    return null;
  }

  public shapeOf(): MermaidShape {
    return MermaidShapes[NodeShape.Rect];
  }

  public textOf(node: GraphNode): string {
    return `${node.label}${MermaidStateMarkers[node.state ?? BuildState.Built]}`;
  }
}
