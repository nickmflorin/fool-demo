export type { TrialMergeErrorConfig } from './errors.mts';
export { TrialMergeError } from './errors.mts';
export { failureOf } from './gh-api-responses.mts';
export { GitClient } from './git-client.mts';
export { GitHubClient } from './github-client.mts';
export type {
  CommitsBehindOptions,
  GitClientAtOptions,
  GitHubClientAtOptions,
  IGitClient,
  IGitHubClient,
  IWriteCooldown,
  RunGh,
  RunGhChecked,
  RunGhCheckedOptions,
  RunGit,
  RunGitBytes,
  RunGitBytesOptions,
  RunGitChecked,
  TrialMerge,
  TrialMergeOptions,
} from './types.mts';
export type { WriteCooldownState } from '@tooling/monorepo/model/github/write-cooldown';
