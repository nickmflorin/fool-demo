import type { Result } from '@tooling/lib/errors';

import type {
  CodeReviewChoice,
  IReviewInvocation,
  ResolvedReviewEvent,
  ResolvedReviewSelection,
  ReviewedPullRequestFacts,
  ReviewInvocationFlags,
  ReviewInvocationInput,
} from './types.mts';
import type { AgentEffort, AgentModel } from '../../../../config/agents.mts';
import type { FeedbackSeverity } from '../../../../config/pull-requests/feedback/rating.mts';
import type {
  ReviewArgumentKey,
  ReviewLensMode,
  ReviewOnlyExpansion,
  ReviewOnlyPart,
} from '../../../../config/pull-requests/review-invocation.mts';

import { isAgentEffort } from '../../../../config/agents.mts';
import {
  CodeReviewSource,
  isCodeReviewKeyword,
  RefuteAllValue,
  ReviewArguments,
  ReviewClaimDefaults,
  ReviewEventFlag,
  ReviewMode,
  ReviewOnlyExpansions,
  ReviewPost,
  ReviewSettingDefaults,
  ReviewSteering,
  ReviewSteeringPresets,
} from '../../../../config/pull-requests/review-invocation.mts';
import { Lazy } from '../../../base/index.mts';
import { findingsOf } from '../../../rules/review-engine.mts';

import { OnlyConflictChecks, ReviewEventSource, ReviewInvocationFailure } from './constants.mts';
import { ReviewInvocationError } from './errors.mts';

/**
 * Resolves the settings a review runs with from the flags it was invoked with and the facts of the
 * pull request it reviews, refusing flags that cannot run on that pull request.
 */
export class ReviewInvocation implements IReviewInvocation {
  readonly #input: ReviewInvocationInput;
  readonly #expansion = new Lazy(
    (): ReviewOnlyExpansion =>
      this.#input.flags.only === undefined ? {} : ReviewOnlyExpansions[this.#input.flags.only],
  );
  readonly #codeReview = new Lazy((): CodeReviewChoice => {
    if (this.#input.flags.codeReview !== undefined) {
      return ReviewInvocation.#codeReviewChoiceOf(this.#input.flags.codeReview);
    }
    switch (this.#expansion.value.codeReview) {
      case CodeReviewSource.Off:
        return { kind: CodeReviewSource.Off };
      case undefined:
        return { kind: CodeReviewSource.Level, level: ReviewSettingDefaults.codeReviewLevel };
    }
  });
  readonly #echo = new Lazy((): string =>
    ReviewArguments.flatMap(({ key }) => this.#tokensOf(key)).join(' '),
  );
  readonly #event = new Lazy((): ResolvedReviewEvent => {
    if (this.#input.flags.event !== undefined) {
      return { event: this.#input.flags.event, kind: ReviewEventSource.Set };
    }
    return this.#input.pullRequest.isViewersOwn
      ? { event: ReviewEventFlag.Comment, kind: ReviewEventSource.Set }
      : { kind: ReviewEventSource.Derived };
  });
  readonly #mode = new Lazy(
    (): ReviewMode =>
      this.#input.flags.mode ??
      (this.#input.pullRequest.isViewersOwn ? ReviewMode.Self : ReviewMode.Peer),
  );
  readonly #post = new Lazy((): ReviewPost => {
    if (this.#input.flags.post !== undefined) {
      return this.#input.flags.post;
    }
    return this.isNarrowed
      ? ReviewPost.None
      : ReviewInvocation.#defaultPostOf(this.mode, this.#input.pullRequest);
  });
  readonly #selection = new Lazy((): ResolvedReviewSelection => {
    const steeringPresets = this.steering === null ? [] : ReviewSteeringPresets[this.steering];
    return {
      exclude: this.#input.flags.exclude ?? [],
      include: this.#input.flags.include ?? [],
      presets: [...new Set([...steeringPresets, ...(this.#input.flags.presets ?? [])])],
    };
  });
  readonly #steering = new Lazy((): null | ReviewSteering => {
    if (
      this.#input.flags.only !== undefined ||
      (this.#input.flags.presets ?? []).length > 0 ||
      (this.#input.flags.include ?? []).length > 0 ||
      (this.#input.flags.exclude ?? []).length > 0
    ) {
      return null;
    }
    if (this.#input.pullRequest.isBotAuthor) {
      return ReviewSteering.BotAuthor;
    }
    return this.#input.pullRequest.touchesExecutableCode ? null : ReviewSteering.NoExecutableCode;
  });

  private constructor(input: ReviewInvocationInput) {
    this.#input = input;
  }

  public get address(): boolean {
    return this.#input.flags.noAddress !== true;
  }

  public get claim(): boolean {
    return this.#input.flags.claim ?? ReviewClaimDefaults[this.mode][this.post];
  }

  public get codeReview(): CodeReviewChoice {
    return this.#codeReview.value;
  }

  public get despiteConflicts(): boolean {
    return this.#input.flags.despiteConflicts === true;
  }

  public get echo(): string {
    return this.#echo.value;
  }

  public get effort(): AgentEffort | null {
    return this.#input.flags.effort ?? null;
  }

  public get event(): ResolvedReviewEvent {
    return this.#event.value;
  }

  public get floor(): FeedbackSeverity | null {
    return this.#input.flags.floor ?? null;
  }

  public get full(): boolean {
    return this.#input.flags.full === true;
  }

  public get isNarrowed(): boolean {
    return this.#input.flags.only !== undefined;
  }

  public get lenses(): ReviewLensMode {
    return this.#input.flags.lenses ?? this.#expansion.value.lenses ?? ReviewSettingDefaults.lenses;
  }

  public get lookAt(): readonly string[] {
    return this.#input.flags.lookAt ?? [];
  }

  public get mode(): ReviewMode {
    return this.#mode.value;
  }

  public get model(): AgentModel | null {
    return this.#input.flags.model ?? null;
  }

  public get only(): null | ReviewOnlyPart {
    return this.#input.flags.only ?? null;
  }

  public get post(): ReviewPost {
    return this.#post.value;
  }

  public get refute(): boolean {
    return this.#input.flags.refute === true;
  }

  public get reReview(): boolean {
    return this.#input.flags.reReview === true;
  }

  public get ruleChunks(): boolean {
    return this.#expansion.value.ruleChunks ?? true;
  }

  public get selection(): ResolvedReviewSelection {
    return this.#selection.value;
  }

  public get steering(): null | ReviewSteering {
    return this.#steering.value;
  }

  public get target(): string {
    return this.#input.flags.target;
  }

  public get verify(): boolean | null {
    return this.#input.flags.verify ?? null;
  }

  static #codeReviewChoiceOf(value: string): CodeReviewChoice {
    if (isAgentEffort(value)) {
      return { kind: CodeReviewSource.Level, level: value };
    }
    return isCodeReviewKeyword(value)
      ? { kind: value }
      : { kind: CodeReviewSource.Skill, skill: value };
  }

  static #codeReviewValueOf(choice: CodeReviewChoice): string {
    switch (choice.kind) {
      case CodeReviewSource.Captured:
      case CodeReviewSource.Off:
        return choice.kind;
      case CodeReviewSource.Level:
        return choice.level;
      case CodeReviewSource.Skill:
        return choice.skill;
    }
  }

  static #defaultPostOf(mode: ReviewMode, pullRequest: ReviewedPullRequestFacts): ReviewPost {
    if (pullRequest.isDraft) {
      return ReviewPost.Pending;
    }
    switch (mode) {
      case ReviewMode.Peer:
        return ReviewPost.Submit;
      case ReviewMode.Self:
        return pullRequest.isViewersOwn ? ReviewPost.Submit : ReviewPost.Pending;
    }
  }

  static #eventRefusalOf({
    flags,
    pullRequest,
  }: ReviewInvocationInput): null | ReviewInvocationError {
    if (flags.event === undefined) {
      return null;
    }
    return ReviewInvocation.#isEventAllowed(flags.event, pullRequest)
      ? null
      : new ReviewInvocationError({
          failure: pullRequest.isViewersOwn
            ? ReviewInvocationFailure.VerdictOnOwn
            : ReviewInvocationFailure.CommentOnPeer,
          flags: [`--event=${flags.event}`],
        });
  }

  static #isEventAllowed(event: ReviewEventFlag, pullRequest: ReviewedPullRequestFacts): boolean {
    switch (event) {
      case ReviewEventFlag.Approve:
      case ReviewEventFlag.RequestChanges:
        return !pullRequest.isViewersOwn;
      case ReviewEventFlag.Comment:
        return pullRequest.isViewersOwn;
    }
  }

  static #isPostAllowed(post: ReviewPost, pullRequest: ReviewedPullRequestFacts): boolean {
    switch (post) {
      case ReviewPost.None:
      case ReviewPost.Pending:
        return true;
      case ReviewPost.Submit:
        return !pullRequest.isDraft;
    }
  }

  static #listToken(flag: string, values: readonly string[]): readonly string[] {
    return values.length === 0 ? [] : [`${flag}=${values.join(',')}`];
  }

  static #onlyConflictOf(flags: ReviewInvocationFlags): null | ReviewInvocationError {
    if (flags.only === undefined) {
      return null;
    }
    const conflicting = findingsOf(OnlyConflictChecks, {
      expansion: ReviewOnlyExpansions[flags.only],
      flags,
    });
    return conflicting.length === 0
      ? null
      : new ReviewInvocationError({
          failure: ReviewInvocationFailure.OnlyConflict,
          flags: [`--only=${flags.only}`, ...conflicting],
        });
  }

  static #optionalToken(flag: string, value: null | string): readonly string[] {
    return value === null ? [] : [`${flag}=${value}`];
  }

  static #postRefusalOf({
    flags,
    pullRequest,
  }: ReviewInvocationInput): null | ReviewInvocationError {
    if (flags.post === undefined) {
      return null;
    }
    return ReviewInvocation.#isPostAllowed(flags.post, pullRequest)
      ? null
      : new ReviewInvocationError({
          failure: ReviewInvocationFailure.SubmitOnDraft,
          flags: [`--post=${flags.post}`],
        });
  }

  static #switchToken(flag: string, isOn: boolean): readonly string[] {
    return isOn ? [flag] : [];
  }

  #tokensOf(key: ReviewArgumentKey): readonly string[] {
    switch (key) {
      case 'claim':
        return [this.claim ? '--claim' : '--no-claim'];
      case 'codeReview':
        return [`--code-review=${ReviewInvocation.#codeReviewValueOf(this.codeReview)}`];
      case 'despiteConflicts':
        return ReviewInvocation.#switchToken('--despite-conflicts', this.despiteConflicts);
      case 'effort':
        return ReviewInvocation.#optionalToken('--effort', this.effort);
      case 'event':
        return [`--event=${this.event.event ?? this.event.kind}`];
      case 'exclude':
        return ReviewInvocation.#listToken('--exclude', this.selection.exclude);
      case 'floor':
        return ReviewInvocation.#optionalToken('--floor', this.floor);
      case 'full':
        return ReviewInvocation.#switchToken('--full', this.full);
      case 'include':
        return ReviewInvocation.#listToken('--include', this.selection.include);
      case 'lenses':
        return [`--lenses=${this.lenses}`];
      case 'lookAt':
        return this.lookAt.map(reference => `--look-at=${JSON.stringify(reference)}`);
      case 'mode':
        return [`--${this.mode}`];
      case 'model':
        return ReviewInvocation.#optionalToken('--model', this.model);
      case 'noAddress':
        return ReviewInvocation.#switchToken('--no-address', !this.address);
      case 'only':
        return ReviewInvocation.#optionalToken('--only', this.only);
      case 'post':
        return [`--post=${this.post}`];
      case 'preset':
        return ReviewInvocation.#listToken('--preset', this.selection.presets);
      case 'refute':
        return [this.refute ? `--refute=${RefuteAllValue}` : '--no-refute'];
      case 'reReview':
        return ReviewInvocation.#switchToken('--re-review', this.reReview);
      case 'target':
        return [this.target];
      case 'verify':
        return this.#verifyTokens();
    }
  }

  #verifyTokens(): readonly string[] {
    if (this.verify === null) {
      return [];
    }
    return [this.verify ? '--verify' : '--no-verify'];
  }

  public static resolve(
    input: ReviewInvocationInput,
  ): Result<ReviewInvocation, ReviewInvocationError> {
    const refusal =
      ReviewInvocation.#onlyConflictOf(input.flags) ??
      ReviewInvocation.#postRefusalOf(input) ??
      ReviewInvocation.#eventRefusalOf(input);
    return refusal === null ? { data: new ReviewInvocation(input) } : { error: refusal };
  }
}
