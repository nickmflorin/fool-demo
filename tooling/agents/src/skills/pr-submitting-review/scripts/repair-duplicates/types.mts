import type { IGitClient, IGitHubClient } from '@tooling/github/client';
import type {
  DuplicatePostFinding,
  DuplicateRepairCommentRoute,
  DuplicateRepairReport,
  DuplicateRepairReviewRoute,
  GitHubRepository,
} from '@tooling/monorepo/model';

/**
 * Defines the arguments the `repair-duplicates` command parses: the pull request, whether the run
 * is a dry run, and the repository, which is null where `--repository` is not given.
 */
export interface RepairDuplicatesArguments {
  /**
   * Whether `--dry-run` asks the command to print what it would do and change nothing.
   */
  readonly isDryRun: boolean;
  readonly pullRequest: number;
  readonly repository: GitHubRepository | null;
}

export interface RepairDuplicatesReportOptions {
  readonly findings: readonly DuplicatePostFinding[];
  readonly report: DuplicateRepairReport;
}

/**
 * Defines what the `repair-duplicates` command runs against: the checkout, the git and GitHub
 * clients it reads through, and the routes it repairs through.
 */
export interface RepairDuplicatesEnvironment {
  readonly checkoutRoot: string;
  readonly commentRoute: DuplicateRepairCommentRoute;
  readonly git: Pick<IGitClient, 'getOriginUrl'>;
  readonly github: Pick<IGitHubClient, 'getPullRequestFeedback' | 'getReviewState'>;
  readonly reviewRoute: DuplicateRepairReviewRoute;
}
