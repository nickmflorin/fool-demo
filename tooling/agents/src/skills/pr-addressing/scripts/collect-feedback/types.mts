import type { IGitClient, IGitHubClient } from '@tooling/github/client';
import type {
  LedgerKey,
  LedgerUnreadable,
  ReviewLedger,
} from '@tooling/monorepo/model/github/reviews/ledger';

/**
 * Defines the git client, the GitHub client and the review ledger reader that {@link main} collects
 * a pull request's feedback through, where the ledger reader answers with the ledger, or the
 * unreadable stand-in, beside the read's failure. The ledger gives its availability, the path its
 * corrupt file was moved to and the claimed comment ids.
 */
export interface CollectFeedbackEnvironment {
  readonly git: Pick<IGitClient, 'getOriginUrl'>;
  readonly github: Pick<IGitHubClient, 'getPullRequestFeedback' | 'getReviewThreads'>;
  readonly readLedger: (key: LedgerKey) => {
    readonly failure: LedgerUnreadable | null;
    readonly ledger: Pick<
      ReviewLedger,
      'availability' | 'quarantinedPath' | 'reviewClaimedCommentIds'
    >;
  };
}
