import type { MermaidShape } from './types.mts';

import { BuildState, NodeShape } from '../../constants.mts';

/**
 * Defines the text size of a styled Mermaid diagram.
 *
 * The size is smaller than Mermaid's default so that a diagram takes less room in a page.
 */
export const MermaidFontSize = '12px';

/**
 * Defines the frontmatter config lines that set a styled Mermaid diagram's text size, spacing and
 * label wrapping.
 *
 * The values make a diagram in a page wider and less tall, so that it needs less scrolling.
 *
 * No theme is set, because setting one replaces the theme GitHub picks for light or dark mode. No
 * layout is set, because Mermaid's layout engine differs by the version the host runs.
 */
export const MermaidConfigLines = [
  'config:',
  '  themeVariables:',
  `    fontSize: ${MermaidFontSize}`,
  '  flowchart:',
  '    nodeSpacing: 30',
  '    rankSpacing: 36',
  '    padding: 8',
  '    diagramPadding: 8',
  '    wrappingWidth: 220',
] as const;

/**
 * Defines the arrow tokens Mermaid draws an edge with.
 */
export const MermaidArrow = Object.freeze({
  Dotted: '-.->',
  Solid: '-->',
  Thick: '==>',
} as const);

export type MermaidArrow = (typeof MermaidArrow)[keyof typeof MermaidArrow];

/**
 * Defines the delimiters Mermaid writes around a label for each node shape.
 *
 * Mermaid's flowchart syntax has no barred rectangle, so the bar-rect shape is drawn as a
 * parallelogram.
 */
export const MermaidShapes = {
  [NodeShape.BarRect]: { close: '/]', open: '[/' },
  [NodeShape.Cylinder]: { close: ')]', open: '[(' },
  [NodeShape.DoubleRect]: { close: ']]', open: '[[' },
  [NodeShape.Hexagon]: { close: '}}', open: '{{' },
  [NodeShape.Pill]: { close: '])', open: '([' },
  [NodeShape.Rect]: { close: ']', open: '[' },
} as const satisfies Record<NodeShape, MermaidShape>;

/**
 * Defines the delimiters of a rectangle with rounded corners.
 */
export const RoundedShape = { close: ')', open: '(' } as const satisfies MermaidShape;

/**
 * Defines the corner radius from which a rectangle node is drawn with rounded corners.
 *
 * Mermaid has only square and round-edged rectangles, so a theme's radius is reduced to one of the
 * two at this cut.
 */
export const RoundedCornerRadius = 12;

/**
 * Defines the stroke width from which an edge is drawn with Mermaid's thick arrow.
 */
export const ThickEdgeWidth = 2;

/**
 * Defines the text appended to the label of a node that is not yet built.
 */
export const PlannedMarker = ' (planned)';

/**
 * Defines the name of the Mermaid class that dashes the outline of a planned node.
 */
export const PlannedClassName = 'planned';

/**
 * Defines the order in which a node's classes are written, from the one the others override.
 *
 * Where two classes set the same declaration, Mermaid applies the one written later, so a node's
 * palette and the planned dash are written after the class of its kind.
 */
export const MermaidClassLayers = ['style', 'palette', 'planned'] as const;

/**
 * Defines the layer a class belongs to, which places it in {@link MermaidClassLayers}.
 */
export type MermaidClassLayer = (typeof MermaidClassLayers)[number];

/**
 * Defines, for each build state, the text appended to a node's label.
 */
export const MermaidStateMarkers = {
  [BuildState.Built]: '',
  [BuildState.Planned]: PlannedMarker,
} as const satisfies Record<BuildState, string>;
