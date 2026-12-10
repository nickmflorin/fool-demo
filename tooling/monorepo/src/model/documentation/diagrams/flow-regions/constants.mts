import type { FlowClaimFindingData } from './types.mts';

import { FlowClaimFindingKind } from '../../../../config/documentation/diagrams/flow-regions.mts';

/**
 * Defines, for each kind of claim finding, the line that reports it.
 */
export const FlowClaimFindingMessages: Readonly<
  Record<FlowClaimFindingKind, (data: FlowClaimFindingData) => string>
> = Object.freeze({
  [FlowClaimFindingKind.ClaimedTwice]: data =>
    `${data.subject} ${data.id}: claimed more than once, on ${data.paths.join(', ')}`,
  [FlowClaimFindingKind.Unclaimed]: data =>
    `${data.subject} ${data.id}: claimed by no page under ${data.paths.join(', ')}`,
  [FlowClaimFindingKind.UnknownId]: data =>
    `${data.subject} ${data.id}: claimed on ${data.paths.join(', ')}, but not declared`,
});
