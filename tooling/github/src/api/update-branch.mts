import { GhPullRequestSubcommand } from '@tooling/monorepo/config/pull-requests/gh-invocations';

import type { GhPullRequestTarget } from './gh-pull-request-invocations.mts';

import { ghPullRequestInvocationsIn } from './gh-pull-request-invocations.mts';

/**
 * Defines what a write to a pull request's branch or state acts on, a branch update, a comment, a
 * label change, a merge or marking a draft ready among them: a pull request named by number, or a
 * branch named outright.
 */
export type PullRequestWriteTarget = GhPullRequestTarget;

interface PullRequestBranchUpdatesOptions {
  readonly cwd: string;
}

/**
 * Reads what the `gh pr update-branch` calls in a shell command move, one target per call that
 * names one or runs on a checked-out branch.
 *
 * A pull request number given with no `-R` and no URL keeps the `{owner}` and `{repo}`
 * placeholders, which `gh api` substitutes from the working directory's repository.
 */
export const pullRequestBranchUpdatesIn = (
  command: string,
  { cwd }: PullRequestBranchUpdatesOptions,
): readonly PullRequestWriteTarget[] =>
  ghPullRequestInvocationsIn(command, {
    cwd,
    subcommands: [GhPullRequestSubcommand.UpdateBranch],
  }).flatMap(({ target }) => target ?? []);
