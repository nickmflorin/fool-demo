import type { Result } from '@tooling/lib/errors';

import type { ChangedFileStatusEntry, ReviewFileClassifierOptions } from './classifications.mts';
import type { LinguistGeneratedOptions } from '../../../../regeneration/index.mts';
import type { PullRequestFile } from '../../../pull-requests/types.mts';
import type { ResolvedReviewChecks } from '../../classifications/index.mts';

/**
 * Defines what a pull request's changed file is built from, beside the file GitHub lists.
 */
export interface PullRequestChangedFileOptions {
  /**
   * The file's entry as GitHub lists it, with GitHub's status mapped to the status a review names.
   */
  readonly entry: ChangedFileStatusEntry;
  /**
   * The paths the working tree's `.gitattributes` marks `linguist-generated`.
   */
  readonly linguistGenerated: ReadonlySet<string>;
  /**
   * The file's text at the head commit, or null where it was not read.
   */
  readonly text: null | string;
}

/**
 * Defines the git operations that classifying a pull request's listed files reads through.
 */
export interface IReviewFileClassificationsGit {
  /**
   * Reads the text of a blob from the checkout, or null where the checkout lacks the blob.
   */
  findBlobText(id: string): null | string;
  /**
   * Reads which of the given paths the working tree's `.gitattributes` marks `linguist-generated`.
   */
  getLinguistGeneratedPaths(
    options: Omit<LinguistGeneratedOptions, 'ref'>,
  ): Result<ReadonlySet<string>, Error>;
}

/**
 * Defines the blobs to read from a repository on GitHub.
 */
export interface RepositoryBlobsOptions {
  readonly ids: readonly string[];
  /**
   * The repository as `owner/name`, or null for the repository the checkout's remote names.
   */
  readonly repo: null | string;
}

/**
 * Defines the GitHub reads that classifying a pull request's listed files falls back on.
 */
export interface IReviewFileClassificationsGitHub {
  /**
   * Reads the text of each given blob that GitHub returns in full, keyed by blob id. A blob GitHub
   * truncates, reports as binary or does not return, as where its read fails, is absent.
   */
  findBlobTexts(options: RepositoryBlobsOptions): ReadonlyMap<string, string>;
}

/**
 * Defines what the file classifications of a pull request are computed from, out of the files
 * GitHub lists as its changes.
 */
export interface ReviewFileClassificationsPullRequestSource extends ReviewFileClassifierOptions {
  readonly checks: ResolvedReviewChecks;
  readonly files: readonly PullRequestFile[];
  /**
   * The git that reads the working tree's generated marks and the head blobs the checkout holds.
   */
  readonly git: IReviewFileClassificationsGit;
  /**
   * The GitHub reads that supply each head blob the checkout lacks, as where it does not hold the
   * head commit.
   */
  readonly github: IReviewFileClassificationsGitHub;
  /**
   * The repository the head blobs are read from on GitHub, as `owner/name`, or null for the
   * repository the checkout's remote names.
   */
  readonly repo: null | string;
}
