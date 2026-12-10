import { Lazy } from '@tooling/monorepo/model/base';

import type { MeasuredNode } from './types.mts';
import type {
  GraphNode,
  ITheme,
  LayoutOptions,
  NodeBullet,
  Size,
} from '../../diagram-engine/index.mts';

import { LayoutRanker, NodeKind } from '../../diagram-engine/index.mts';

const TitleCharWidth = 6.6;

const BodyCharWidth = 5.3;

const BulletCharWidth = 4.7;

const BadgeCharWidth = 5.4;

const LabelCharWidth = 5.5;

const TitleLineHeight = 14;

const BadgeHeight = 9;

const BulletGap = 6;

const BulletLineHeight = 11;

const LabelLineHeight = 11;

const VerticalPadding = 18;

const MinNodeWidth = 120;

const BodyWrap = 44;

const BulletWrap = 44;

const LabelWrap = 24;

const BulletMarker = '▸ ';

const BulletIndent = '   ';

const NodeMetrics: Record<NodeKind, { readonly padding: number; readonly titleWrap: number }> = {
  [NodeKind.Agent]: { padding: 24, titleWrap: 28 },
  [NodeKind.Ask]: { padding: 24, titleWrap: 28 },
  [NodeKind.Database]: { padding: 24, titleWrap: 28 },
  [NodeKind.Decision]: { padding: 44, titleWrap: 28 },
  [NodeKind.Entry]: { padding: 24, titleWrap: 28 },
  [NodeKind.Event]: { padding: 24, titleWrap: 28 },
  [NodeKind.Flow]: { padding: 24, titleWrap: 30 },
  [NodeKind.Ghost]: { padding: 24, titleWrap: 28 },
  [NodeKind.Leaf]: { padding: 24, titleWrap: 28 },
  [NodeKind.Primary]: { padding: 24, titleWrap: 28 },
  [NodeKind.Service]: { padding: 24, titleWrap: 28 },
  [NodeKind.Step]: { padding: 24, titleWrap: 28 },
  [NodeKind.Write]: { padding: 24, titleWrap: 28 },
};

/**
 * Measures the boxes of the flow web's nodes and edge labels, and sets the layout that places them.
 */
export class FlowMeasure {
  public get layout(): LayoutOptions {
    return this.#layout.value;
  }

  readonly #layout = new Lazy(
    (): LayoutOptions => ({
      measureEdgeLabel: label => FlowMeasure.edgeLabelSizeOf(label),
      measureNode: node => {
        const { height, width } = this.node(node);
        return { height, width };
      },
      ranker: LayoutRanker.NetworkSimplex,
      spacing: { edgesep: 14, marginx: 24, marginy: 24, nodesep: 20, ranksep: 40 },
    }),
  );
  readonly #theme: ITheme;

  private constructor(theme: ITheme) {
    this.#theme = theme;
  }

  public static edgeLabelLines(label: string): readonly string[] {
    return FlowMeasure.wrappedText(label, LabelWrap);
  }

  public static of(theme: ITheme): FlowMeasure {
    return new FlowMeasure(theme);
  }

  public static wrappedText(text: string, width: number): readonly string[] {
    return text === ''
      ? []
      : text.split(' ').reduce<readonly string[]>((lines, word) => {
          const last = lines.at(-1);
          return last === undefined || `${last} ${word}`.length > width
            ? [...lines, word]
            : [...lines.slice(0, -1), `${last} ${word}`];
        }, []);
  }

  private static edgeLabelSizeOf(label: string): Size {
    const lines = FlowMeasure.edgeLabelLines(label);
    return lines.length === 0
      ? { height: 0, width: 0 }
      : {
          height: lines.length * LabelLineHeight + 6,
          width: Math.round(FlowMeasure.longestOf(lines) * LabelCharWidth) + 10,
        };
  }

  private static longestOf(lines: readonly string[]): number {
    return Math.max(0, ...lines.map(line => line.length));
  }

  private static wrappedBullets(bullets: readonly NodeBullet[]): readonly NodeBullet[] {
    return bullets.flatMap(bullet =>
      FlowMeasure.wrappedText(bullet.text, BulletWrap).map((text, index) => ({
        status: bullet.status,
        text: `${index === 0 ? BulletMarker : BulletIndent}${text}`,
      })),
    );
  }

  public node(node: GraphNode): MeasuredNode {
    const { padding, titleWrap } = NodeMetrics[node.kind];
    const title = FlowMeasure.wrappedText(node.label, titleWrap);
    const body = FlowMeasure.wrappedText(node.footer ?? '', BodyWrap);
    const bullets = FlowMeasure.wrappedBullets(node.bullets ?? []);
    const { badge } = node;
    const badgeHeight = badge === undefined ? 0 : BadgeHeight;
    const bulletHeight = bullets.length === 0 ? 0 : BulletGap + BulletLineHeight * bullets.length;
    const width = Math.max(
      MinNodeWidth,
      FlowMeasure.longestOf(title) * TitleCharWidth + padding,
      FlowMeasure.longestOf(body) * BodyCharWidth + padding,
      FlowMeasure.longestOf(bullets.map(bullet => bullet.text)) * BulletCharWidth + 28,
      (badge?.length ?? 0) * BadgeCharWidth + 40,
    );
    const height =
      VerticalPadding +
      badgeHeight +
      1 +
      TitleLineHeight * title.length +
      this.#theme.lineHeight * body.length +
      bulletHeight;
    return { body, bullets, height: Math.round(height), title, width: Math.round(width) };
  }
}
