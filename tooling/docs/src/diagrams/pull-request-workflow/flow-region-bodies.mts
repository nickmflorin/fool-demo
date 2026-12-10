import { posix } from 'node:path';

import {
  flowRegionNameOf,
  FlowRegionSubject,
  FlowWebRegion,
} from '@tooling/monorepo/config/documentation/diagrams/flow-regions';
import type { FlowRegionClaim } from '@tooling/monorepo/model';
import { Lazy } from '@tooling/monorepo/model/base';

import type {
  ClusterMap,
  FlowClusterShape,
  FlowEventLine,
  FlowReference,
  FlowRegionBodiesOptions,
  FlowRegionBody,
  LeanFlow,
  ResolvedFlow,
} from './types.mts';
import type { IGraph, MermaidEmitOptions } from '../../diagram-engine/index.mts';

import { BuildState, MermaidEmitter, MermaidStyle } from '../../diagram-engine/index.mts';

import {
  EventNoticedByText,
  FlowClustersTableColumns,
  FlowNoteSeparator,
  FlowRegionLine,
  FlowRegionLines,
  FlowTitleSuffixes,
  LegendEdgeTableColumns,
  MarkdownTableRule,
  MermaidFenceClosing,
  MermaidFenceOpening,
  MermaidIdKind,
  NoOwner,
  RegionBlockSeparator,
  RegionEventSeparator,
  RegionLinkSeparator,
} from './constants.mts';
import { LeanFlows } from './lean-flows.mts';

/**
 * Renders the generated body of each region a page claims, as markdown holding a Mermaid fence,
 * lines of links and tables.
 */
export class FlowRegionBodies {
  public get all(): readonly FlowRegionBody[] {
    return this.#all.value;
  }

  public get byPage(): ReadonlyMap<string, readonly FlowRegionBody[]> {
    return this.#byPage.value;
  }

  readonly #options: FlowRegionBodiesOptions;
  readonly #all = new Lazy((): readonly FlowRegionBody[] =>
    this.#options.regions.claims.flatMap(claim => this.bodiesOf(claim)),
  );
  readonly #byPage = new Lazy(
    (): ReadonlyMap<string, readonly FlowRegionBody[]> =>
      Map.groupBy(this.#all.value, region => region.path),
  );
  readonly #clusterMapById = new Lazy(
    () =>
      new Map<string, ClusterMap>(
        this.#options.clusters.all.map(clusterMap => [clusterMap.cluster.id, clusterMap]),
      ),
  );
  readonly #leanFlowById = new Lazy(
    () => new Map<string, LeanFlow>(this.#options.flows.all.map(lean => [lean.flow.id, lean])),
  );
  readonly #style = new Lazy(() => MermaidStyle.of(this.#options.theme));

  private constructor(options: FlowRegionBodiesOptions) {
    this.#options = options;
  }

  public static of(options: FlowRegionBodiesOptions): FlowRegionBodies {
    return new FlowRegionBodies(options);
  }

  private static blocksOf(fence: string, items: readonly string[]): string {
    return [fence, ...(items.length === 0 ? [] : [items.join('\n')])].join(RegionBlockSeparator);
  }

  private static hrefOf(claim: FlowRegionClaim, page: string): string {
    if (claim.path === page) {
      return `#${claim.anchor}`;
    }
    const relative = posix.relative(posix.dirname(page), claim.path);
    return claim.anchor === '' ? relative : `${relative}#${claim.anchor}`;
  }

  private static lineOf(line: FlowRegionLine, text: string): string {
    return `- **${FlowRegionLines[line].name}**: ${text}`;
  }

  private static tableOf(columns: readonly string[], rows: readonly (readonly string[])[]): string {
    return [
      FlowRegionBodies.tableRowOf(columns),
      FlowRegionBodies.tableRowOf(columns.map(() => MarkdownTableRule)),
      ...rows.map(row => FlowRegionBodies.tableRowOf(row)),
    ].join('\n');
  }

  private static tableRowOf(cells: readonly string[]): string {
    return `| ${cells.join(' | ')} |`;
  }

  private bodiesOf(claim: FlowRegionClaim): readonly FlowRegionBody[] {
    switch (claim.subject) {
      case FlowRegionSubject.Cluster: {
        const clusterMap = this.#clusterMapById.value.get(claim.id);
        return clusterMap === undefined
          ? []
          : [
              {
                body: this.clusterBodyOf(clusterMap, claim.path),
                name: flowRegionNameOf(claim.subject, claim.id),
                path: claim.path,
              },
            ];
      }
      case FlowRegionSubject.Flow: {
        const lean = this.#leanFlowById.value.get(claim.id);
        return lean === undefined
          ? []
          : [
              {
                body: this.flowBodyOf(lean, claim.path),
                name: flowRegionNameOf(claim.subject, claim.id),
                path: claim.path,
              },
            ];
      }
      case FlowWebRegion.Clusters:
        return [{ body: this.clustersTableOf(claim.path), name: claim.subject, path: claim.path }];
      case FlowWebRegion.Legend:
        return [{ body: this.legendBodyOf(), name: claim.subject, path: claim.path }];
    }
  }

  private clusterBodyOf(clusterMap: ClusterMap, page: string): string {
    const className = LeanFlows.mermaidIdOf(MermaidIdKind.ClusterClass, clusterMap.cluster.id);
    return FlowRegionBodies.blocksOf(
      this.fenceOf(clusterMap.graph, {
        nodePalettes: new Map(
          Array.from(clusterMap.nodePalettes, ([id, palette]) => [
            id,
            { name: className, palette },
          ]),
        ),
      }),
      [
        ...clusterMap.flows.map(
          flow =>
            `- ${this.flowLinkOf(flow, page)}` +
            (flow.owner === NoOwner ? '' : `: \`${flow.owner}\``),
        ),
        ...this.touchesLineOf(clusterMap.touches, page),
        ...this.legendLineOf(page),
      ],
    );
  }

  private clustersTableOf(page: string): string {
    return FlowRegionBodies.tableOf(
      FlowClustersTableColumns,
      this.#options.clusters.rows.map(row => [
        this.targetOf(FlowRegionSubject.Cluster, row.cluster, page),
        row.flows.map(flow => this.flowLinkOf(flow, page)).join(RegionLinkSeparator),
        row.entries.join(RegionLinkSeparator),
      ]),
    );
  }

  private eventsLineOf(events: readonly FlowEventLine[], page: string): readonly string[] {
    return events.length === 0
      ? []
      : [
          FlowRegionBodies.lineOf(
            FlowRegionLine.Events,
            events.map(line => this.eventTextOf(line, page)).join(RegionEventSeparator),
          ),
        ];
  }

  private eventTextOf({ event, noticedBy }: FlowEventLine, page: string): string {
    return noticedBy.length === 0
      ? event.node.label
      : `${event.node.label}: ${EventNoticedByText} ${noticedBy
          .map(reference => this.referenceTextOf(reference, page))
          .join(RegionLinkSeparator)}`;
  }

  private fenceOf(graph: IGraph, options: Omit<MermaidEmitOptions, 'style'>): string {
    return [
      MermaidFenceOpening,
      MermaidEmitter.of({ ...options, style: this.#style.value }).emit(graph),
      MermaidFenceClosing,
    ].join('\n');
  }

  private flowBodyOf(lean: LeanFlow, page: string): string {
    return FlowRegionBodies.blocksOf(this.fenceOf(lean.graph, { frames: lean.frames }), [
      ...this.flowsLineOf(FlowRegionLine.ContinuesIn, lean.continuesIn, page),
      ...this.flowsLineOf(FlowRegionLine.ReachedFrom, lean.reachedFrom, page),
      ...this.flowsLineOf(FlowRegionLine.Uses, lean.uses, page),
      ...this.eventsLineOf(lean.events, page),
      ...this.legendLineOf(page),
    ]);
  }

  private flowLinkOf(flow: ResolvedFlow, page: string): string {
    return `${this.targetOf(FlowRegionSubject.Flow, flow, page)}${FlowTitleSuffixes[flow.state]}`;
  }

  private flowsLineOf(
    line: FlowRegionLine,
    flows: readonly ResolvedFlow[],
    page: string,
  ): readonly string[] {
    return flows.length === 0
      ? []
      : [
          FlowRegionBodies.lineOf(
            line,
            flows.map(flow => this.flowLinkOf(flow, page)).join(RegionLinkSeparator),
          ),
        ];
  }

  private legendBodyOf(): string {
    return FlowRegionBodies.blocksOf(this.fenceOf(this.#options.legend.graph, {}), [
      FlowRegionBodies.tableOf(
        LegendEdgeTableColumns,
        this.#options.legend.edgeRows.map(({ kind, name }) => [
          `\`${this.#style.value.edgeOf(kind, BuildState.Built).arrow}\``,
          name,
        ]),
      ),
    ]);
  }

  private legendLineOf(page: string): readonly string[] {
    const claim = this.#options.regions.claimOf(FlowWebRegion.Legend, FlowWebRegion.Legend);
    return claim === null
      ? []
      : [
          FlowRegionBodies.lineOf(
            FlowRegionLine.Legend,
            `[${claim.heading}](${FlowRegionBodies.hrefOf(claim, page)})`,
          ),
        ];
  }

  private referenceTextOf({ flow, note }: FlowReference, page: string): string {
    return `${this.flowLinkOf(flow, page)}${note === '' ? '' : `${FlowNoteSeparator}${note}`}`;
  }

  private targetOf(
    subject: FlowRegionSubject,
    { id, label }: FlowClusterShape | ResolvedFlow,
    page: string,
  ): string {
    const claim = this.#options.regions.claimOf(subject, id);
    return claim === null ? label : `[${label}](${FlowRegionBodies.hrefOf(claim, page)})`;
  }

  private touchesLineOf(touches: readonly FlowClusterShape[], page: string): readonly string[] {
    return touches.length === 0
      ? []
      : [
          FlowRegionBodies.lineOf(
            FlowRegionLine.Touches,
            touches
              .map(cluster => this.targetOf(FlowRegionSubject.Cluster, cluster, page))
              .join(RegionLinkSeparator),
          ),
        ];
  }
}
