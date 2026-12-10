import { join } from 'node:path';

import { z } from 'zod';
import type { Result } from '@tooling/lib/errors';

import type {
  IReviewWriteJudge,
  LedgerLookup,
  ReviewWriteJudgeOptions,
  ReviewWriteJudgment,
} from './types.mts';
import type { ReviewWriteCall } from '../../tool-calls/index.mts';
import type { GitHubRepository } from '../../types.mts';
import type { LedgerKey, LedgerUnreadable } from '../ledger/index.mts';

import { Paths } from '../../../../config/paths.mts';
import {
  ReviewWriteCapturedNote,
  ReviewWriteWarningNote,
} from '../../../../config/pull-requests/review-write-denials.mts';
import { Lazy } from '../../../base/index.mts';
import { GitHubRepositorySegment } from '../../tool-calls/index.mts';
import { ReviewCaptures } from '../captures.mts';
import { DiskLedgerStore, ReviewLedger } from '../ledger/index.mts';
import { hasReviewerLaunchFor } from '../reviewer-reports/index.mts';
import { WritePayload } from '../write-payload.mts';
import { ReviewWriteVerdict } from '../write-verdict.mts';

import { CaptureWriteError } from './errors.mts';

const NoLedger = {
  isRecorded: false,
  writeState: null,
} as const satisfies LedgerLookup;

/**
 * Judges the writes one tool call makes on a pull request, and words the refusal where any is held.
 *
 * A call that leaves out its owner, its repository or both, such as a GraphQL review mutation,
 * `gh pr comment` without `-R` or a `gh api` route written with `{owner}/{repo}` placeholders, has
 * each missing half filled from the checkout's remote, because `gh` fills each from that remote and
 * so writes to the repository the judge reads.
 *
 * A write on an issue route whose number has no ledger passes only where the session's review
 * procedure records hold no reviewer launch naming that number. GitHub numbers issues and pull
 * requests in one sequence, so a number with no ledger may name an ordinary issue, while a reviewer
 * launch for it proves it names a pull request, whose issue-route write is then judged as one.
 */
export class ReviewWriteJudge implements IReviewWriteJudge {
  static readonly #targetSchema = z
    .object({
      owner: z.string().regex(GitHubRepositorySegment),
      pullNumber: z.number().int().positive(),
      repo: z.string().regex(GitHubRepositorySegment),
    })
    .transform(
      ({ owner, pullNumber, repo }): LedgerKey => ({
        owner,
        pullRequest: pullNumber,
        repository: repo,
      }),
    );
  readonly #options: ReviewWriteJudgeOptions;
  readonly #captures = new Lazy(() =>
    ReviewCaptures.at(this.#options.capturesDirectory, { sessionId: this.#options.sessionId }),
  );
  readonly #dataDirectory = new Lazy((): string =>
    join(this.#options.checkoutRoot, Paths.store.data.path),
  );
  readonly #judgments = new Lazy((): readonly ReviewWriteJudgment[] =>
    this.#options.calls.flatMap(call =>
      this.#judgmentsOf(call.locatedIn(this.#options.defaultRepository)),
    ),
  );
  readonly #reason = new Lazy((): null | string => {
    const reasons = new Set(
      this.#judgments.value.map(({ capture, reason }) =>
        capture === null ? reason : `${reason}${ReviewWriteCapturedNote}`,
      ),
    );
    if (reasons.size === 0) {
      return null;
    }
    const reason = [...reasons].join(' ');
    return this.#options.isDeny ? reason : `${reason}${ReviewWriteWarningNote}`;
  });
  readonly #toolInputKey = new Lazy(
    (): LedgerKey | null =>
      ReviewWriteJudge.#targetSchema.safeParse(this.#options.toolInput).data ?? null,
  );

  private constructor(options: ReviewWriteJudgeOptions) {
    this.#options = options;
  }

  public get reason(): null | string {
    return this.#reason.value;
  }

  #hasNoLedger(key: LedgerKey): boolean {
    return !DiskLedgerStore.keysIn(this.#dataDirectory.value, key).some(
      stored => stored.pullRequest === key.pullRequest,
    );
  }

  #judgmentsOf(call: ReviewWriteCall): readonly ReviewWriteJudgment[] {
    if (
      call.numberMayBeIssue &&
      call.ledgerKey !== null &&
      this.#hasNoLedger(call.ledgerKey) &&
      !hasReviewerLaunchFor({
        pullRequest: call.ledgerKey.pullRequest,
        records: this.#options.reviewRecords,
      })
    ) {
      return [];
    }
    const writePayload = WritePayload.of(call.payloadInputs);
    const { data, error } = this.#lookupOf(call, writePayload.hash);
    const { isRecorded, writeState } = error ? NoLedger : data;
    const pullRequest = call.pullRequest ?? this.#toolInputKey.value?.pullRequest ?? null;
    const { capturesCall, refusalText } = ReviewWriteVerdict.of({
      holdingCapture: this.#options.holdingCapture,
      isCommand: writePayload.isCommand,
      isRecorded,
      pullRequest,
      writeClass: call.writeClass,
      writeState,
    });
    if (refusalText === null) {
      return [];
    }
    return [
      {
        capture:
          this.#options.isDeny && capturesCall && call.capturedCall !== null
            ? { ...call.capturedCall, pullRequest }
            : null,
        reason: error ? error.message : refusalText,
      },
    ];
  }

  #lookupOf(call: ReviewWriteCall, hash: string): Result<LedgerLookup, LedgerUnreadable> {
    const key = call.ledgerKey ?? this.#toolInputKey.value;
    if (key === null) {
      return this.#repositoryLookupOf(call.gitHubRepository, hash);
    }
    const { data, error } = ReviewLedger.readFor({ checkoutRoot: this.#options.checkoutRoot, key });
    if (error) {
      return { error };
    }
    return {
      data: { isRecorded: data.recordsPayload(hash), writeState: data.writeStateOf(hash) },
    };
  }

  #repositoryLookupOf(
    gitHubRepository: GitHubRepository | null,
    hash: string,
  ): Result<LedgerLookup, LedgerUnreadable> {
    if (gitHubRepository === null) {
      return { data: NoLedger };
    }
    const { data, error } = ReviewLedger.recordingFor({
      checkoutRoot: this.#options.checkoutRoot,
      hash,
      repository: gitHubRepository,
    });
    if (error) {
      return { error };
    }
    if (data === null) {
      return { data: NoLedger };
    }
    return { data: { isRecorded: true, writeState: data.writeStateOf(hash) } };
  }

  public static of(options: ReviewWriteJudgeOptions): ReviewWriteJudge {
    return new ReviewWriteJudge(options);
  }

  public recordCaptures(): Result<number, CaptureWriteError> {
    const captures = this.#judgments.value.flatMap(({ capture }) => capture ?? []);
    try {
      captures.forEach(capture => this.#captures.value.record(capture));
    } catch (cause) {
      return {
        error: new CaptureWriteError({ cause, directory: this.#options.capturesDirectory }),
      };
    }
    return { data: captures.length };
  }
}
