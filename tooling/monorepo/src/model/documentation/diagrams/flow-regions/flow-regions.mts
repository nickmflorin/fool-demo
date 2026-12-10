import { readFileSync } from 'node:fs';

import { headingAnchorsOf, withoutFencedLines } from '@tooling/lib/markdown';

import type {
  FlowClaimFindingData,
  FlowRegionClaim,
  FlowRegionsCheckout,
  FlowRegionSubjects,
  IFlowClaimFinding,
  IFlowRegions,
} from './types.mts';

import {
  FlowClaimFindingKind,
  FlowRegionMarkerPattern,
  FlowRegionPagesRoot,
  FlowRegionSubject,
  FlowWebRegion,
} from '../../../../config/documentation/diagrams/flow-regions.mts';
import { Lazy } from '../../../base/index.mts';

import { FlowClaimFinding } from './finding.mts';

const MarkdownExtension = '.md';

/**
 * Finds the flow web regions the markdown pages claim, and the findings about those claims against
 * the flows and clusters the web declares.
 */
export class FlowRegions implements IFlowRegions {
  readonly #checkout: FlowRegionsCheckout;
  readonly #claims = new Lazy((): readonly FlowRegionClaim[] =>
    this.#checkout.trackedPaths
      .filter(
        path => path.startsWith(`${FlowRegionPagesRoot}/`) && path.endsWith(MarkdownExtension),
      )
      .toSorted()
      .flatMap(path => this.claimsAt(path)),
  );
  readonly #subjects: FlowRegionSubjects;
  readonly #findings = new Lazy((): readonly IFlowClaimFinding[] =>
    [
      ...this.findingsOf(FlowRegionSubject.Flow, this.#subjects.flowIds),
      ...this.findingsOf(FlowRegionSubject.Cluster, this.#subjects.clusterIds),
    ].map(data => FlowClaimFinding.of(data)),
  );
  readonly #pages = new Lazy((): readonly string[] => [
    ...new Set(this.#claims.value.map(claim => claim.path)),
  ]);

  private constructor(checkout: FlowRegionsCheckout, subjects: FlowRegionSubjects) {
    this.#checkout = checkout;
    this.#subjects = subjects;
  }

  public get claims(): readonly FlowRegionClaim[] {
    return this.#claims.value;
  }

  public get findings(): readonly IFlowClaimFinding[] {
    return this.#findings.value;
  }

  public get pages(): readonly string[] {
    return this.#pages.value;
  }

  private claimsAt(path: string): readonly FlowRegionClaim[] {
    const text = readFileSync(this.#checkout.resolve(path), 'utf8');
    const anchors = headingAnchorsOf(text);
    return withoutFencedLines(text, { fill: 'empty' })
      .split('\n')
      .flatMap((line, index): FlowRegionClaim[] => {
        const match = FlowRegionMarkerPattern.exec(line);
        if (match === null) {
          return [];
        }
        const heading = anchors.findLast(anchor => anchor.line < index);
        const place = {
          anchor: heading?.slug ?? '',
          heading: heading?.text ?? '',
          line: index,
          path,
        };
        const kind = match.at(1);
        const id = match.at(2);
        if (
          id !== undefined &&
          (kind === FlowRegionSubject.Flow || kind === FlowRegionSubject.Cluster)
        ) {
          return [{ ...place, id, subject: kind }];
        }
        return Object.values(FlowWebRegion)
          .filter(region => region === match.at(3))
          .map(region => ({ ...place, id: region, subject: region }));
      });
  }

  private findingsOf(
    subject: FlowRegionSubject,
    declaredIds: readonly string[],
  ): readonly FlowClaimFindingData[] {
    const claimed = Map.groupBy(
      this.#claims.value.filter(claim => claim.subject === subject),
      claim => claim.id,
    );
    const declared = new Set(declaredIds);
    return [
      ...declaredIds.flatMap((id): FlowClaimFindingData[] =>
        claimed.has(id)
          ? []
          : [{ id, kind: FlowClaimFindingKind.Unclaimed, paths: [FlowRegionPagesRoot], subject }],
      ),
      ...Array.from(claimed).flatMap(([id, claims]): FlowClaimFindingData[] => {
        const paths = claims.map(claim => claim.path);
        if (!declared.has(id)) {
          return [{ id, kind: FlowClaimFindingKind.UnknownId, paths, subject }];
        }
        return claims.length > 1
          ? [{ id, kind: FlowClaimFindingKind.ClaimedTwice, paths, subject }]
          : [];
      }),
    ];
  }

  public static at(checkout: FlowRegionsCheckout, subjects: FlowRegionSubjects): FlowRegions {
    return new FlowRegions(checkout, subjects);
  }

  public claimOf(subject: FlowRegionClaim['subject'], id: string): FlowRegionClaim | null {
    const matches = this.#claims.value.filter(
      claim => claim.subject === subject && claim.id === id,
    );
    const only = matches.length === 1 ? matches : [];
    return only.at(0) ?? null;
  }
}
