import type { Result } from '@tooling/lib/errors';

import type {
  BaseTips,
  MovedHeadFacts,
  ReadReviewDelta,
  ReviewBaseChangeChoice,
  ReviewBaseChangeDecision,
  ReviewBaseChangeInputs,
  ReviewDelta,
  WholeDeltaOptions,
} from './types.mts';

import { ReviewBaseChangeRestartShare } from '../../../../config/review-base-change.mts';
import { Lazy } from '../../../base/index.mts';

import {
  ReviewBaseChangeDeltaKind,
  ReviewBaseChangeStage,
  ReviewBaseChangeVerdict,
} from './constants.mts';
import { ReviewBaseChangeError } from './errors.mts';

/**
 * Decides what a running review does when its pull request's head or base moved before the review
 * posted.
 *
 * GitHub anchors a review comment to a commit of the pull request, so a review pinned to a head
 * that a force-push removed cannot post until its anchors move to the new head.
 */
export class ReviewBaseChange {
  readonly #decision = new Lazy(() => this.#decide());
  readonly #inputs: ReviewBaseChangeInputs;
  readonly #files = new Lazy(() => new Set(this.#inputs.files));
  readonly #json = new Lazy(() => this.#rendered(decision => JSON.stringify(decision, null, 2)));
  readonly #text = new Lazy(() => this.#rendered(decision => this.#textOf(decision)));

  private constructor(inputs: ReviewBaseChangeInputs) {
    this.#inputs = inputs;
  }

  /**
   * The verdict on the moved head or base, or the error raised where git could not answer.
   */
  public get decision(): Result<ReviewBaseChangeDecision, ReviewBaseChangeError> {
    return this.#decision.value;
  }

  /**
   * The decision as JSON indented by two spaces, as the `pr-reviewing:base-change` command prints
   * it with `--json`, or the error raised where git could not answer.
   */
  public get json(): Result<string, ReviewBaseChangeError> {
    return this.#json.value;
  }

  /**
   * The point the review had reached, judged by the readers it launched and those that reported.
   */
  public get stage(): ReviewBaseChangeStage {
    if (this.#inputs.launched === 0) {
      return ReviewBaseChangeStage.Preparing;
    }
    return this.#inputs.reported < this.#inputs.launched
      ? ReviewBaseChangeStage.Reading
      : ReviewBaseChangeStage.Merged;
  }

  /**
   * The decision as plain text lines, as the `pr-reviewing:base-change` command prints it, or the
   * error raised where git could not answer.
   */
  public get text(): Result<string, ReviewBaseChangeError> {
    return this.#text.value;
  }

  /**
   * Describes how the base moved under a head that did not, as the clause a reason carries.
   */
  #baseMovement(tips: BaseTips): Result<string, ReviewBaseChangeError> {
    const ancestry = this.#inputs.git.isAncestor({
      ancestor: this.#inputs.pinnedBaseTip,
      descendant: tips.baseTip,
    });
    if (ancestry.error !== undefined) {
      return {
        error: new ReviewBaseChangeError({
          cause: ancestry.error,
          detail:
            `git could not tell whether ${this.#inputs.pinnedBaseTip} is an ancestor of ` +
            tips.baseTip,
        }),
      };
    }
    if (!ancestry.data) {
      return {
        data:
          `${this.#inputs.base} was rewritten and no longer holds ${this.#inputs.pinnedBaseTip}, ` +
          `so its tip moved to ${tips.baseTip}`,
      };
    }
    if (tips.newBase !== this.#inputs.pinnedBase) {
      return {
        data:
          `the pull request now sits on another merge base with ${this.#inputs.base}, ` +
          `${tips.newBase} in place of ${this.#inputs.pinnedBase}`,
      };
    }
    return {
      data:
        `${this.#inputs.base} gained commits, its tip moving from ` +
        `${this.#inputs.pinnedBaseTip} to ${tips.baseTip}`,
    };
  }

  /**
   * Chooses the verdict for a head that moved after the readers launched.
   */
  #choiceOf(delta: ReviewDelta, stale: readonly string[]): ReviewBaseChangeChoice {
    switch (delta.kind) {
      case ReviewBaseChangeDeltaKind.Commits:
      case ReviewBaseChangeDeltaKind.Interdiff:
        return this.#readDeltaChoice(delta, stale);
      case ReviewBaseChangeDeltaKind.Whole:
        return {
          reason:
            `The history was rewritten and no interdiff could be formed (${delta.unformed}), so ` +
            'every reviewed file counts as changed and the readers in flight stop.',
          verdict: ReviewBaseChangeVerdict.StopAndRepoint,
        };
    }
  }

  #decide(): Result<ReviewBaseChangeDecision, ReviewBaseChangeError> {
    const mergeBase = this.#inputs.git.getMergeBase({
      base: this.#inputs.base,
      head: this.#inputs.head,
    });
    if (mergeBase.error !== undefined) {
      return {
        error: new ReviewBaseChangeError({
          cause: mergeBase.error,
          detail: `${this.#inputs.head} shares no merge base with ${this.#inputs.base}`,
        }),
      };
    }
    const baseTip = this.#inputs.git.getCommitId(this.#inputs.base);
    if (baseTip.error !== undefined) {
      return {
        error: new ReviewBaseChangeError({
          cause: baseTip.error,
          detail: `${this.#inputs.base} does not resolve to a commit`,
        }),
      };
    }
    const tips = { baseTip: baseTip.data, newBase: mergeBase.data };
    if (this.#inputs.head === this.#inputs.pinnedHead) {
      return this.#pinnedHeadDecision(tips);
    }
    switch (this.stage) {
      case ReviewBaseChangeStage.Merged:
      case ReviewBaseChangeStage.Reading: {
        const facts = this.#movedHeadFacts(tips);
        if (facts.error !== undefined) {
          return facts;
        }
        return { data: this.#movedHeadDecision(facts.data) };
      }
      case ReviewBaseChangeStage.Preparing:
        return {
          data: {
            ...this.#unmoved(tips),
            reason:
              `The head moved from ${this.#inputs.pinnedHead} to ${this.#inputs.head} before any ` +
              'reader launched, so the review pins the new head and starts over.',
            verdict: ReviewBaseChangeVerdict.Restart,
          },
        };
    }
  }

  #indented(paths: readonly string[]): string[] {
    return paths.map(path => `  ${path}`);
  }

  #inReview(paths: readonly string[]): string[] {
    return paths.filter(path => this.#files.value.has(path)).toSorted();
  }

  /**
   * Forms the delta of a rewritten head from an interdiff, counting every reviewed file as changed
   * where none can be formed.
   */
  #interdiffDelta(
    newBase: string,
  ): Exclude<ReviewDelta, { kind: typeof ReviewBaseChangeDeltaKind.Commits }> {
    const interdiff = this.#inputs.git.getInterdiff({
      after: { base: newBase, head: this.#inputs.head },
      before: { base: this.#inputs.pinnedBase, head: this.#inputs.pinnedHead },
    });
    if (interdiff.error !== undefined) {
      return this.#wholeDelta({ newBase, unformed: interdiff.error.message });
    }
    if (!interdiff.data.paired) {
      return this.#wholeDelta({
        newBase,
        unformed: 'range-diff left the pinned change and the new one unpaired',
      });
    }
    const paths = interdiff.data.paths.toSorted();
    return {
      kind: ReviewBaseChangeDeltaKind.Interdiff,
      paths,
      range: paths.length === 0 ? null : `${newBase}...${this.#inputs.head} -- ${paths.join(' ')}`,
    };
  }

  #movedHeadDecision({
    baseTip,
    delta,
    newBase,
    remap,
    rewritten,
  }: MovedHeadFacts): ReviewBaseChangeDecision {
    const deltaInReview = this.#inReview(delta.paths);
    return {
      baseOverlap: [],
      baseTip,
      delta: delta.paths,
      deltaInReview,
      deltaKind: delta.kind,
      newBase,
      range: delta.range,
      remap,
      rewritten,
      stage: this.stage,
      ...this.#choiceOf(delta, deltaInReview),
    };
  }

  /**
   * Gathers what changed between the pinned head and the head that moved.
   */
  #movedHeadFacts(tips: BaseTips): Result<MovedHeadFacts, ReviewBaseChangeError> {
    const ancestry = this.#inputs.git.isAncestor({
      ancestor: this.#inputs.pinnedHead,
      descendant: this.#inputs.head,
    });
    if (ancestry.error !== undefined) {
      return {
        error: new ReviewBaseChangeError({
          cause: ancestry.error,
          detail:
            `git could not tell whether ${this.#inputs.pinnedHead} is an ancestor of ` +
            this.#inputs.head,
        }),
      };
    }
    const moved = this.#inputs.git.getChangedPaths({
      from: this.#inputs.pinnedHead,
      to: this.#inputs.head,
    });
    if (moved.error !== undefined) {
      return {
        error: new ReviewBaseChangeError({
          cause: moved.error,
          detail: `git could not compare ${this.#inputs.pinnedHead} with ${this.#inputs.head}`,
        }),
      };
    }
    const remap = this.#inReview(moved.data);
    if (ancestry.data) {
      return {
        data: {
          ...tips,
          delta: {
            kind: ReviewBaseChangeDeltaKind.Commits,
            paths: moved.data.toSorted(),
            range: `${this.#inputs.pinnedHead}...${this.#inputs.head}`,
          },
          remap,
          rewritten: false,
        },
      };
    }
    return {
      data: { ...tips, delta: this.#interdiffDelta(tips.newBase), remap, rewritten: true },
    };
  }

  /**
   * Decides a review whose head did not move, where only the base may have.
   */
  #pinnedHeadDecision(tips: BaseTips): Result<ReviewBaseChangeDecision, ReviewBaseChangeError> {
    if (tips.newBase === this.#inputs.pinnedBase && tips.baseTip === this.#inputs.pinnedBaseTip) {
      return {
        data: {
          ...this.#unmoved(tips),
          reason:
            `The head is still ${this.#inputs.pinnedHead}, its merge base with ` +
            `${this.#inputs.base} is still ${this.#inputs.pinnedBase} and ${this.#inputs.base} ` +
            `is still at ${this.#inputs.pinnedBaseTip}, so the review goes on as pinned.`,
          verdict: ReviewBaseChangeVerdict.Unchanged,
        },
      };
    }
    const moved = this.#inputs.git.getChangedPaths({
      from: this.#inputs.pinnedBaseTip,
      to: tips.baseTip,
    });
    if (moved.error !== undefined) {
      return {
        error: new ReviewBaseChangeError({
          cause: moved.error,
          detail: `git could not compare ${this.#inputs.pinnedBaseTip} with ${tips.baseTip}`,
        }),
      };
    }
    const movement = this.#baseMovement(tips);
    if (movement.error !== undefined) {
      return movement;
    }
    const baseOverlap = this.#inReview(moved.data);
    return {
      data: {
        ...this.#unmoved(tips),
        baseOverlap,
        reason:
          `The head is still ${this.#inputs.pinnedHead} but ${movement.data}, so the review's ` +
          'own diff is untouched and it goes on and posts as pinned, with ' +
          `${baseOverlap.length} reviewed file(s) changed on the base.`,
        verdict: ReviewBaseChangeVerdict.ContinuePinned,
      },
    };
  }

  /**
   * Chooses between finishing as pinned and stopping the readers in flight, for a delta formed
   * from the history.
   */
  #readDeltaChoice(delta: ReadReviewDelta, stale: readonly string[]): ReviewBaseChangeChoice {
    if (delta.paths.length === 0) {
      return {
        reason:
          `The ${delta.kind} delta changes no file's patch, so nothing needs reading again: the ` +
          'review finishes as pinned and its anchors move to the new head.',
        verdict: ReviewBaseChangeVerdict.FinishThenRepoint,
      };
    }
    if (this.#inputs.reported > 0) {
      return {
        reason:
          `${this.#inputs.reported} of ${this.#inputs.launched} readers have reported, so ` +
          'stopping would throw away ' +
          `finished reading: the review finishes as pinned, then reads the ${delta.paths.length} ` +
          'delta file(s) at the new head.',
        verdict: ReviewBaseChangeVerdict.FinishThenRepoint,
      };
    }
    const share = this.#inputs.files.length === 0 ? 0 : stale.length / this.#inputs.files.length;
    if (share >= ReviewBaseChangeRestartShare) {
      return {
        reason:
          `No reader has reported and ${stale.length} of ${this.#inputs.files.length} reviewed ` +
          `files are out of date, at least ${ReviewBaseChangeRestartShare * 100}% of what the ` +
          'readers are reading, so the readers in flight stop and the review goes on from the ' +
          'new head.',
        verdict: ReviewBaseChangeVerdict.StopAndRepoint,
      };
    }
    return {
      reason:
        `Only ${stale.length} of ${this.#inputs.files.length} reviewed files are out of date, ` +
        'under ' +
        `${ReviewBaseChangeRestartShare * 100}% of what the readers are reading, so stopping ` +
        'would throw away more than it saves: the review finishes as pinned, then reads the ' +
        'delta at the new head.',
      verdict: ReviewBaseChangeVerdict.FinishThenRepoint,
    };
  }

  #rendered(
    format: (decision: ReviewBaseChangeDecision) => string,
  ): Result<string, ReviewBaseChangeError> {
    const { decision } = this;
    if (decision.error !== undefined) {
      return decision;
    }
    return { data: format(decision.data) };
  }

  #textOf(decision: ReviewBaseChangeDecision): string {
    return [
      `verdict: ${decision.verdict}`,
      `stage: ${decision.stage} (${this.#inputs.reported} of ${this.#inputs.launched} readers ` +
        'reported)',
      `rewritten: ${decision.rewritten ? 'yes' : 'no'}`,
      `delta (${decision.deltaKind}): ${decision.delta.length} file(s), ` +
        `${decision.deltaInReview.length} in the review`,
      ...this.#indented(decision.delta),
      `remap: ${decision.remap.length} file(s)`,
      ...this.#indented(decision.remap),
      `base overlap: ${decision.baseOverlap.length} file(s)`,
      ...this.#indented(decision.baseOverlap),
      `new base: ${decision.newBase}`,
      `base tip: ${decision.baseTip}`,
      `range: ${decision.range ?? 'none'}`,
      `reason: ${decision.reason}`,
    ].join('\n');
  }

  /**
   * Builds the facts of a decision whose head did not move, leaving the verdict to the caller.
   */
  #unmoved({ baseTip, newBase }: BaseTips): Omit<ReviewBaseChangeDecision, 'reason' | 'verdict'> {
    return {
      baseOverlap: [],
      baseTip,
      delta: [],
      deltaInReview: [],
      deltaKind: ReviewBaseChangeDeltaKind.None,
      newBase,
      range: null,
      remap: [],
      rewritten: false,
      stage: this.stage,
    };
  }

  /**
   * Builds the delta that counts every reviewed file as changed.
   */
  #wholeDelta({
    newBase,
    unformed,
  }: WholeDeltaOptions): Extract<ReviewDelta, { kind: typeof ReviewBaseChangeDeltaKind.Whole }> {
    return {
      kind: ReviewBaseChangeDeltaKind.Whole,
      paths: this.#inputs.files.toSorted(),
      range: `${newBase}...${this.#inputs.head}`,
      unformed,
    };
  }

  public static of(inputs: ReviewBaseChangeInputs): ReviewBaseChange {
    return new ReviewBaseChange(inputs);
  }
}
