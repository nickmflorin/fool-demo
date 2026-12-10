import type {
  FindingSeverity,
  FlowClaimFindingKind,
  FlowRegionSubject,
  FlowWebRegion,
} from '../../../../config/documentation/diagrams/flow-regions.mts';
import type { IRepository } from '../../../repository/types.mts';

/**
 * Defines the ids of the flows and clusters the flow web declares.
 */
export interface FlowRegionSubjects {
  readonly clusterIds: readonly string[];
  readonly flowIds: readonly string[];
}

/**
 * Defines one region a page claims: what it names, the line it sits on and the heading it falls
 * under.
 */
export interface FlowRegionClaim {
  readonly anchor: string;
  readonly heading: string;
  readonly id: string;
  readonly line: number;
  readonly path: string;
  readonly subject: FlowRegionSubject | FlowWebRegion;
}

/**
 * Defines the data of one claim finding: the subject and id it is about, its kind and the paths it
 * concerns.
 */
export interface FlowClaimFindingData {
  readonly id: string;
  readonly kind: FlowClaimFindingKind;
  readonly paths: readonly string[];
  readonly subject: FlowRegionSubject;
}

/**
 * Defines one problem in the claims pages make on the flow web, as a consumer reads it.
 */
export interface IFlowClaimFinding {
  readonly kind: FlowClaimFindingKind;
  readonly line: string;
  readonly severity: FindingSeverity;
}

/**
 * Defines the regions pages claim on the flow web, the findings about those claims and the lookup
 * of one claim.
 */
export interface IFlowRegions {
  claimOf(subject: FlowRegionClaim['subject'], id: string): FlowRegionClaim | null;
  readonly claims: readonly FlowRegionClaim[];
  readonly findings: readonly IFlowClaimFinding[];
  readonly pages: readonly string[];
}

/**
 * Defines the part of a repository that finding region claims reads: path resolution and the
 * tracked paths.
 */
export type FlowRegionsCheckout = Pick<IRepository, 'resolve' | 'trackedPaths'>;
