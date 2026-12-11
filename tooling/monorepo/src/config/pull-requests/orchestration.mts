import { StreamScope } from '../../model/github/pull-requests/constants.mts';
import { OperationKind } from '../../model/github/pull-requests/operations/constants.mts';
import { WriterStallMinutes } from '../sessions.mts';

/**
 * Defines the operations an orchestrating session runs on a pull request, and the one that
 * implements an issue on the branch its pull request is opened from.
 */
export const PullRequestOperation = Object.freeze({
  Address: 'address',
  FixCi: 'fix-ci',
  // <--- DEMO ONLY ---> implement: an issue-implementing unit on the status board, for unattended runs
  Implement: 'implement',
  Land: 'land',
  Rebase: 'rebase',
  ReReview: 're-review',
  Restack: 'restack',
  Review: 'review',
  Verify: 'verify',
} as const);

export type PullRequestOperation = (typeof PullRequestOperation)[keyof typeof PullRequestOperation];

/**
 * Defines which of the {@link PullRequestOperation} members read a pull request and which write to
 * its branch.
 */
export const PullRequestOperationKinds = {
  [PullRequestOperation.Address]: OperationKind.Writing,
  [PullRequestOperation.FixCi]: OperationKind.Writing,
  // <--- DEMO ONLY ---> implement: an issue-implementing unit on the status board, for unattended runs
  [PullRequestOperation.Implement]: OperationKind.Writing,
  [PullRequestOperation.Land]: OperationKind.Writing,
  [PullRequestOperation.Rebase]: OperationKind.Writing,
  [PullRequestOperation.ReReview]: OperationKind.Reading,
  [PullRequestOperation.Restack]: OperationKind.Writing,
  [PullRequestOperation.Review]: OperationKind.Reading,
  [PullRequestOperation.Verify]: OperationKind.Writing,
} as const satisfies Record<PullRequestOperation, OperationKind>;

/**
 * Defines how much of a named pull request's stream each {@link PullRequestOperation} acts on.
 */
export const PullRequestOperationStreamScopes = {
  [PullRequestOperation.Address]: StreamScope.Named,
  [PullRequestOperation.FixCi]: StreamScope.Named,
  // <--- DEMO ONLY ---> implement: an issue-implementing unit on the status board, for unattended runs
  [PullRequestOperation.Implement]: StreamScope.Named,
  [PullRequestOperation.Land]: StreamScope.Whole,
  [PullRequestOperation.Rebase]: StreamScope.Whole,
  [PullRequestOperation.ReReview]: StreamScope.Named,
  [PullRequestOperation.Restack]: StreamScope.Whole,
  [PullRequestOperation.Review]: StreamScope.Named,
  [PullRequestOperation.Verify]: StreamScope.Named,
} as const satisfies Record<PullRequestOperation, StreamScope>;

/**
 * Defines the operations on the same pull request that each {@link PullRequestOperation} waits on.
 */
export const PullRequestOperationPrerequisites = {
  [PullRequestOperation.Address]: [
    PullRequestOperation.Rebase,
    PullRequestOperation.Review,
    PullRequestOperation.ReReview,
  ],
  [PullRequestOperation.FixCi]: [],
  // <--- DEMO ONLY ---> implement: an issue-implementing unit on the status board, for unattended runs
  [PullRequestOperation.Implement]: [],
  [PullRequestOperation.Land]: [PullRequestOperation.Address, PullRequestOperation.FixCi],
  [PullRequestOperation.Rebase]: [],
  [PullRequestOperation.ReReview]: [],
  [PullRequestOperation.Restack]: [],
  [PullRequestOperation.Review]: [],
  [PullRequestOperation.Verify]: [],
} as const satisfies Record<PullRequestOperation, readonly PullRequestOperation[]>;

/**
 * Defines the operations on a pull request that the units of the pull requests above it in its
 * stack wait on.
 */
export const PullRequestStackWaitOperations = Object.freeze([
  PullRequestOperation.Rebase,
  PullRequestOperation.Restack,
] as const satisfies readonly PullRequestOperation[]);

/**
 * Defines the minutes of silence after which a running unit of each {@link OperationKind} counts as
 * stalled, or null where a unit of that kind never does.
 */
export const OperationStallMinutes = {
  [OperationKind.Reading]: null,
  [OperationKind.Writing]: WriterStallMinutes,
} as const satisfies Record<OperationKind, null | number>;

/**
 * Defines the steps each {@link PullRequestOperation} passes through, in order, from queued to
 * done.
 */
export const PullRequestOperationSteps = {
  [PullRequestOperation.Address]: ['queued', 'triaging', 'fixing', 'replying', 'done'],
  [PullRequestOperation.FixCi]: ['queued', 'diagnosing', 'fixing', 'watching', 'done'],
  // <--- DEMO ONLY ---> implement: an issue-implementing unit on the status board, for unattended runs
  [PullRequestOperation.Implement]: ['queued', 'reading', 'writing', 'pushing', 'done'],
  [PullRequestOperation.Land]: ['queued', 'settling', 'watching', 'merging', 'done'],
  [PullRequestOperation.Rebase]: ['queued', 'rebasing', 'resolving', 'pushing', 'done'],
  [PullRequestOperation.ReReview]: ['queued', 'preparing', 'reading', 'posting', 'done'],
  [PullRequestOperation.Restack]: ['queued', 'rebasing', 'resolving', 'pushing', 'done'],
  [PullRequestOperation.Review]: ['queued', 'preparing', 'reading', 'posting', 'done'],
  [PullRequestOperation.Verify]: ['queued', 'planning', 'checking', 'fixing', 'done'],
} as const satisfies Record<PullRequestOperation, readonly ['queued', ...string[], 'done']>;

/**
 * Defines the segments of the directory, under the store, that holds each orchestrating session's
 * pull request status file.
 */
export const PullRequestStatusDirectoryNames = Object.freeze([
  'statusline',
  'pull-requests',
] as const);
