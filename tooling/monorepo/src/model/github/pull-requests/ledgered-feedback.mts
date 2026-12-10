import type {
  LedgeredFeedback,
  LedgeredFeedbackLedger,
  LedgeredFeedbackOptions,
} from './types.mts';

import { FeedbackInventory } from '../reviews/feedback/index.mts';

/**
 * Reads a pull request's feedback inventory against its review ledger, and returns the ledger and
 * the failure to read it, or null, beside the reading.
 */
export const readLedgeredFeedback = <Failure extends Error, Ledger extends LedgeredFeedbackLedger>({
  coordinates,
  readLedger,
  source,
}: LedgeredFeedbackOptions<Failure, Ledger>): LedgeredFeedback<Failure, Ledger> => {
  const { failure, ledger } = readLedger({
    owner: coordinates.owner,
    pullRequest: coordinates.pullRequest,
    repository: coordinates.repo,
  });
  return {
    failure,
    ledger,
    reading: FeedbackInventory.read({
      claimedCommentIds: ledger.reviewClaimedCommentIds,
      coordinates,
      ledgerAvailability: ledger.availability,
      source,
    }),
  };
};
