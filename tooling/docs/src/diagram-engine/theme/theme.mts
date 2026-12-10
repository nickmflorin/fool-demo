import type { BuildState, ClusterTone, EdgeKind, NodeKind, NodeStatus } from '../constants.mts';
import type {
  BuildStateLook,
  EdgeStyle,
  ITheme,
  NodeStyle,
  Palette,
  StatusOutline,
  ThemeData,
} from './types.mts';

import { OverviewThemeData } from './overview.mts';

/**
 * Resolves the palette, the node, edge and status styles, the build state looks and the type tokens
 * a diagram is drawn with.
 */
export class Theme implements ITheme {
  public static readonly overview = new Theme(OverviewThemeData);

  public get bodySize(): number {
    return this.#data.tokens.bodySize;
  }

  public get fontFamily(): string {
    return this.#data.tokens.fontFamily;
  }

  public get ink(): string {
    return this.#data.tokens.ink;
  }

  public get legendBorder(): string {
    return this.#data.tokens.legendBorder;
  }

  public get lineHeight(): number {
    return this.#data.tokens.lineHeight;
  }

  public get muted(): string {
    return this.#data.tokens.muted;
  }

  public get outline(): string {
    return this.#data.tokens.outline;
  }

  public get paper(): string {
    return this.#data.tokens.paper;
  }

  public get titleSize(): number {
    return this.#data.tokens.titleSize;
  }

  readonly #data: ThemeData;

  private constructor(data: ThemeData) {
    this.#data = data;
  }

  public cluster(tone: ClusterTone): Palette {
    return this.#data.clusters[tone];
  }

  public edge(kind: EdgeKind): EdgeStyle {
    return this.#data.edges[kind];
  }

  public node(kind: NodeKind): NodeStyle {
    return this.#data.nodes[kind];
  }

  public state(state: BuildState): BuildStateLook | null {
    return this.#data.states[state];
  }

  public status(status: NodeStatus): null | StatusOutline {
    return this.#data.statuses[status];
  }
}
