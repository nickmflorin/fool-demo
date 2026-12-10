import type { AfterPushPolicy } from '@tooling/monorepo/config/pr-workflow';
import type { ReviewConfig, ReviewOverrides } from '@tooling/monorepo/model';
import type {
  FeedbackPoliciesByOrigin,
  StackedPoliciesBySetting,
} from '@tooling/monorepo/model/pr-workflow';

/**
 * Defines what a pull request workflow config file's `afterPush` key holds: the policy each trigger
 * takes once a session pushes to a pull request, and the policies of the `stacked` trigger, which
 * reacts on the pull requests stacked on the pushed branch.
 */
export interface AfterPushConfig {
  readonly ci?: AfterPushPolicy;
  readonly conflicts?: AfterPushPolicy;
  readonly feedback?: Partial<FeedbackPoliciesByOrigin>;
  readonly stacked?: Partial<StackedPoliciesBySetting>;
}

/**
 * Defines the default export of the committed pull request workflow config file.
 */
export interface PrWorkflowConfig {
  readonly afterPush?: AfterPushConfig;
  readonly review: ReviewConfig;
}

/**
 * Defines the default export of a per-machine pull request workflow config file, which carries only
 * the keys it changes.
 */
export interface PrWorkflowOverrides {
  readonly afterPush?: AfterPushConfig;
  readonly review?: ReviewOverrides;
}
