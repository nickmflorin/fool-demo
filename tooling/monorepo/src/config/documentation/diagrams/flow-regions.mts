import { Paths } from '../../paths.mts';

/**
 * Defines the kinds of subject a page region draws: a single flow or a whole cluster of flows.
 */
export const FlowRegionSubject = Object.freeze({ Cluster: 'cluster', Flow: 'flow' } as const);

export type FlowRegionSubject = (typeof FlowRegionSubject)[keyof typeof FlowRegionSubject];

/**
 * Defines the regions of the flow web that are neither one flow nor one cluster, each named as its
 * marker on a page names it.
 */
export const FlowWebRegion = Object.freeze({
  Clusters: 'flow-web clusters',
  Legend: 'flow-web legend',
} as const);

export type FlowWebRegion = (typeof FlowWebRegion)[keyof typeof FlowWebRegion];

/**
 * Defines the problems the claims pages make on the flow web's flows and clusters can have.
 */
export const FlowClaimFindingKind = Object.freeze({
  ClaimedTwice: 'claimed-twice',
  Unclaimed: 'unclaimed',
  UnknownId: 'unknown-id',
} as const);

export type FlowClaimFindingKind = (typeof FlowClaimFindingKind)[keyof typeof FlowClaimFindingKind];

/**
 * Defines the two severities a finding carries: an error and a warning.
 */
export const FindingSeverity = Object.freeze({ Error: 'error', Warning: 'warning' } as const);

export type FindingSeverity = (typeof FindingSeverity)[keyof typeof FindingSeverity];

/**
 * Defines the severity each kind of claim finding carries.
 */
export const FlowClaimFindingSeverities = {
  [FlowClaimFindingKind.ClaimedTwice]: FindingSeverity.Error,
  [FlowClaimFindingKind.Unclaimed]: FindingSeverity.Error,
  [FlowClaimFindingKind.UnknownId]: FindingSeverity.Error,
} as const satisfies Record<FlowClaimFindingKind, FindingSeverity>;

/**
 * Defines the pattern a page line matches to open a generated region: a comment naming a flow or a
 * cluster with its id, or naming a flow web region.
 */
export const FlowRegionMarkerPattern = new RegExp(
  '^<!-- generated: (?:' +
    `(${FlowRegionSubject.Flow}|${FlowRegionSubject.Cluster}) (\\S+)` +
    `|(${FlowWebRegion.Clusters}|${FlowWebRegion.Legend})) -->$`,
);

/**
 * Defines the directory whose markdown pages may claim a flow web region.
 */
export const FlowRegionPagesRoot = Paths.docs.references.workflows.path;

/**
 * Builds the name a flow or cluster region is known by, from its subject and its id.
 */
export const flowRegionNameOf = (subject: FlowRegionSubject, id: string): string =>
  `${subject} ${id}`;
