import type { IGitClient, IGitHubClient } from '@tooling/github/client';
import type {
  LedgerKey,
  LedgerUnreadable,
  ReviewLedger,
} from '@tooling/monorepo/model/github/reviews/ledger';
import type { IPrWorkflowSettings } from '@tooling/monorepo/model/pr-workflow';

/**
 * Defines the clients, the ledger reader and the pull request workflow settings the
 * noticed-feedback command reads through.
 */
export interface NoticedFeedbackEnvironment {
  readonly git: Pick<IGitClient, 'getOriginUrl'>;
  readonly github: Pick<IGitHubClient, 'getPullRequestFeedback' | 'getReviewThreads'>;
  readonly readLedger: (key: LedgerKey) => {
    readonly failure: LedgerUnreadable | null;
    readonly ledger: Pick<ReviewLedger, 'availability' | 'reviewClaimedCommentIds'>;
  };
  readonly settings: Pick<IPrWorkflowSettings, 'feedbackPolicies'>;
}
