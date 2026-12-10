import { FixAttemptsBeforeAsk } from '../../config/local-verifying.mts';

import { FailureReason, FailureRoute } from './types.mts';

/**
 * Defines the pattern of a path under a `__mocks__` directory.
 *
 * Vitest loads such a file through `vi.mock`, with no import edge to follow.
 */
export const MockFile = /(^|\/)__mocks__\//;

/**
 * Defines the text each reason a mechanical failure stopped the loop is printed as.
 */
export const FailureReasonLabels = {
  [FailureReason.Failed]: 'failed',
  [FailureReason.FixedTwice]: `still failing after ${FixAttemptsBeforeAsk} fixer runs`,
  [FailureReason.FixerLeft]: 'the fixer left findings to resolve by hand',
} as const satisfies Record<FailureReason, string>;

/**
 * Defines the text naming who a mechanical failure is handed to, for every route but the fixer's.
 */
export const FailureRouteLabels = {
  [FailureRoute.Session]: 'for the session',
  [FailureRoute.Verifier]: 'for the local-verifier',
} as const satisfies Record<Exclude<FailureRoute, typeof FailureRoute.Fixer>, string>;
