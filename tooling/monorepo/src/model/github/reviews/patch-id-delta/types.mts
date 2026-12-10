import type { StoredRoundDiffKind } from './constants.mts';
import type { PatchIds } from './patch-ids.mts';
import type { IReviewGitClient } from '../../client/index.mts';
import type { Hash, RoundId, Sha } from '../ledger/index.mts';

/**
 * Defines the git operations {@link PatchIds} reads a pull request's patch ids through.
 */
export type IPatchIdsGit = Pick<
  IReviewGitClient,
  'getChangedPaths' | 'getMergeBase' | 'getPatchIds'
>;

/**
 * Defines the git patch id of each file a pull request's diff changes, keyed by its path.
 */
export type FilePatchIds = Readonly<Partial<Record<string, Hash>>>;

/**
 * Defines the patch ids of a pull request's diff against the merge base it was read from.
 */
export interface PatchIdsData {
  readonly filePatchIds: FilePatchIds;
  readonly mergeBaseSha: Sha;
  /**
   * The patch id of the whole diff, or null where the diff is empty, because git prints no patch id
   * for an empty diff.
   */
  readonly pullRequestPatchId: Hash | null;
}

/**
 * Defines the git client, base and head a pull request's patch ids are read through.
 */
export interface ReadPatchIdsOptions {
  readonly baseRef: string;
  readonly client: IPatchIdsGit;
  readonly headSha: string;
}

/**
 * Defines the patch ids a ledger stored for a pull request beside the ones read from it now.
 */
export interface PatchIdsPair {
  readonly current: PatchIds;
  readonly stored: PatchIds;
}

/**
 * Defines the kind of a pull request's diff against a stored round, with the stored round's id
 * where the diff is only a rebase of it.
 */
export type StoredRoundDiff =
  | {
      readonly kind: typeof StoredRoundDiffKind.Changed | typeof StoredRoundDiffKind.Unmoved;
      readonly reviewedHeadSha?: never;
      readonly round?: never;
    }
  | {
      readonly kind: typeof StoredRoundDiffKind.Rebased;
      /**
       * The head the stored round's items were anchored at before the rebase.
       */
      readonly reviewedHeadSha: Sha;
      readonly round: RoundId;
    };

/**
 * Defines how a pull request's diff, read now, differs from the round a ledger stored for it.
 */
export interface StoredRoundDelta {
  readonly changedFiles: readonly string[];
  readonly diff: StoredRoundDiff;
  readonly unchangedFiles: readonly string[];
}

/**
 * Defines the pull request's current head, which a stored round's delta is taken at.
 */
export interface StoredRoundDeltaOptions {
  readonly headSha: Sha;
}

/**
 * Defines the head a stored round's diff is classified at, and whether the patch ids show the diff
 * is only a rebase.
 */
export interface StoredRoundDiffOptions extends StoredRoundDeltaOptions {
  readonly isRebaseOnly: boolean;
}
