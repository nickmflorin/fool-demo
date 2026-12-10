import type { Result } from '@tooling/lib/errors';

import type {
  FilePatchIds,
  IPatchIdsGit,
  PatchIdsData,
  ReadPatchIdsOptions,
  StoredRoundDelta,
  StoredRoundDeltaOptions,
  StoredRoundDiff,
  StoredRoundDiffOptions,
} from './types.mts';
import type { RevisionRange } from '../../../rebase/index.mts';
import type { CommandFailure } from '../../client/index.mts';
import type { Hash, Round, Sha } from '../ledger/index.mts';

import { HashSchema, ShaSchema } from '../ledger/index.mts';

import { StoredRoundDiffKind } from './constants.mts';
import { PatchIdReadError } from './errors.mts';
import { PatchIdDelta } from './patch-id-delta.mts';

/**
 * Resolves the git patch ids of a pull request's diff against its merge base, for the whole diff
 * and for each changed file.
 *
 * A rebase onto a moved base changes the head's tree and commit ids but leaves the patch id of the
 * pull request's diff the same, so patch ids tell whether the content changed where comparing trees
 * cannot.
 */
export class PatchIds {
  readonly #data: PatchIdsData;

  private constructor(data: PatchIdsData) {
    this.#data = data;
  }

  public get filePatchIds(): FilePatchIds {
    return this.#data.filePatchIds;
  }

  public get mergeBaseSha(): Sha {
    return this.#data.mergeBaseSha;
  }

  public get pullRequestPatchId(): Hash | null {
    return this.#data.pullRequestPatchId;
  }

  static #diffAgainst(
    stored: Round,
    { headSha, isRebaseOnly }: StoredRoundDiffOptions,
  ): StoredRoundDiff {
    if (!isRebaseOnly) {
      return { kind: StoredRoundDiffKind.Changed };
    }
    return stored.reviewedHeadSha === headSha
      ? { kind: StoredRoundDiffKind.Unmoved }
      : {
          kind: StoredRoundDiffKind.Rebased,
          reviewedHeadSha: stored.reviewedHeadSha,
          round: stored.id,
        };
  }

  static #filePatchIdsOf(
    client: IPatchIdsGit,
    range: RevisionRange,
    sectionIds: readonly (null | string)[],
  ): Result<FilePatchIds, PatchIdReadError> {
    const paths = client.getChangedPaths(range);
    if (paths.error !== undefined) {
      return { error: PatchIds.#readErrorOf(paths.error) };
    }
    if (paths.data.length !== sectionIds.length) {
      const counts = `${sectionIds.length} file diffs for ${paths.data.length} changed paths`;
      return { error: new PatchIdReadError({ detail: `git diff printed ${counts}` }) };
    }
    return paths.data.reduce<Result<FilePatchIds, PatchIdReadError>>(
      (held, path, index) => {
        if (held.error !== undefined) {
          return held;
        }
        const patchId = sectionIds.at(index) ?? null;
        if (patchId === null) {
          return {
            error: new PatchIdReadError({ detail: `git patch-id printed nothing for ${path}` }),
          };
        }
        return { data: { ...held.data, [path]: HashSchema.parse(patchId) } };
      },
      { data: {} },
    );
  }

  static #mergeBaseOf({
    baseRef,
    client,
    headSha,
  }: ReadPatchIdsOptions): Result<Sha, PatchIdReadError> {
    const output = client.getMergeBase({ base: baseRef, head: headSha });
    const detail = `${baseRef} and ${headSha} have no merge base`;
    if (output.error !== undefined) {
      return {
        error:
          output.error.status === 1 && output.error.stdout.trim() === ''
            ? new PatchIdReadError({ cause: output.error, detail })
            : PatchIds.#readErrorOf(output.error),
      };
    }
    const parsed = ShaSchema.safeParse(output.data.trim());
    if (!parsed.success) {
      return { error: new PatchIdReadError({ cause: parsed.error, detail }) };
    }
    return { data: parsed.data };
  }

  static #readErrorOf(error: CommandFailure): PatchIdReadError {
    return new PatchIdReadError({ cause: error, detail: error.detail });
  }

  public static of(data: PatchIdsData): PatchIds {
    return new PatchIds(data);
  }

  public static read({
    baseRef,
    client,
    headSha,
  }: ReadPatchIdsOptions): Result<PatchIds, PatchIdReadError> {
    const mergeBase = PatchIds.#mergeBaseOf({ baseRef, client, headSha });
    if (mergeBase.error !== undefined) {
      return mergeBase;
    }
    const range = { from: mergeBase.data, to: headSha };
    const ids = client.getPatchIds(range);
    if (ids.error !== undefined) {
      return { error: PatchIds.#readErrorOf(ids.error) };
    }
    const files = PatchIds.#filePatchIdsOf(client, range, ids.data.files);
    if (files.error !== undefined) {
      return files;
    }
    return {
      data: PatchIds.of({
        filePatchIds: files.data,
        mergeBaseSha: mergeBase.data,
        pullRequestPatchId: ids.data.whole === null ? null : HashSchema.parse(ids.data.whole),
      }),
    };
  }

  /**
   * Compares these patch ids, read at a head, with a round the ledger stored, reporting every file
   * of the diff as changed and the diff as unmoved where no round was stored.
   */
  public deltaAgainst(
    stored: Round | undefined,
    { headSha }: StoredRoundDeltaOptions,
  ): StoredRoundDelta {
    if (stored === undefined) {
      return {
        changedFiles: Object.keys(this.filePatchIds),
        diff: { kind: StoredRoundDiffKind.Unmoved },
        unchangedFiles: [],
      };
    }
    const delta = PatchIdDelta.between({
      current: this,
      stored: PatchIds.of({
        filePatchIds: stored.filePatchIds,
        mergeBaseSha: stored.mergeBaseSha,
        pullRequestPatchId: stored.prPatchId,
      }),
    });
    return {
      changedFiles: delta.changedFiles,
      diff: PatchIds.#diffAgainst(stored, { headSha, isRebaseOnly: delta.isRebaseOnly }),
      unchangedFiles: delta.unchangedFiles,
    };
  }
}
