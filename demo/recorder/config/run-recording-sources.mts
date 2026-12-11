import { CheckTool } from '@tooling/monorepo/config/checks';
import { PullRequestOperation } from '@tooling/monorepo/config/pull-requests/orchestration';

import { RunCheckName, RunStage } from './run-recording.mts';

/**
 * Defines the stage each operation of the status board is drawn at.
 */
export const OperationRunStages: Readonly<Record<PullRequestOperation, RunStage>> = Object.freeze({
  [PullRequestOperation.Address]: RunStage.Address,
  [PullRequestOperation.FixCi]: RunStage.Ci,
  [PullRequestOperation.Implement]: RunStage.Open,
  [PullRequestOperation.Land]: RunStage.Land,
  [PullRequestOperation.Rebase]: RunStage.Rebase,
  [PullRequestOperation.ReReview]: RunStage.Review,
  [PullRequestOperation.Restack]: RunStage.Rebase,
  [PullRequestOperation.Review]: RunStage.Review,
  [PullRequestOperation.Verify]: RunStage.Ci,
});

/**
 * Defines the recorded name of each check the check runner runs.
 */
export const CheckToolRunNames: Readonly<Record<CheckTool, RunCheckName>> = Object.freeze({
  [CheckTool.Cspell]: RunCheckName.Spelling,
  [CheckTool.Eslint]: RunCheckName.Lint,
  [CheckTool.EslintTyped]: RunCheckName.Lint,
  [CheckTool.Jsdoc]: RunCheckName.Lint,
  [CheckTool.Prettier]: RunCheckName.Format,
  [CheckTool.RuleCards]: RunCheckName.Rules,
  [CheckTool.RuleDiff]: RunCheckName.Rules,
  [CheckTool.Test]: RunCheckName.Tests,
  [CheckTool.Typecheck]: RunCheckName.Types,
  [CheckTool.Validators]: RunCheckName.Rules,
});
