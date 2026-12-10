import type { CompositionRecord } from '../../types.mts';
import type { FeedbackDraft } from '../feedback-draft.mts';
import type { FeedbackItem } from '../feedback-item.mts';
import type { ComposedReviewFileSchema } from '../schemas.mts';
import type { ComposedReviewReportOptions, ReviewComposerOptions, ReviewPart } from './types.mts';
import type { z } from 'zod';

import { CompositionPart, PartStatus } from '../../../../../config/pull-requests/composition.mts';
import { Lazy } from '../../../../base/lazy.mts';
import { ReviewComposition } from '../../composition.mts';
import { AgentProposalRefusal, UnledFeedbackRefusal } from '../errors.mts';
import { FeedbackItems } from '../feedback-items.mts';
import { FeedbackSet } from '../feedback-set.mts';

import { ComposedReview } from './composed-review.mts';

/**
 * Builds the rules, lens and correctness feedback sets from a review's parts and the drafts the
 * developer requested, and composes them into one {@link ComposedReview}, with the composition
 * record that describes how it was made.
 */
export class ReviewComposer {
  readonly #options: ReviewComposerOptions;
  readonly #agentProposalRefusal = new Lazy((): AgentProposalRefusal | null => {
    const { proposals } = FeedbackItems.of([
      ...ReviewComposer.#itemsOf(this.#options.rules),
      ...ReviewComposer.#itemsOf(this.#options.lenses),
    ]);
    return proposals.length === 0 ? null : new AgentProposalRefusal({ items: proposals });
  });
  readonly #composition = new Lazy(
    (): CompositionRecord => this.#recordOf(this.review.needsDecision.length),
  );
  readonly #postedItems = new Lazy((): readonly FeedbackItem[] =>
    this.review.items.map(({ item }) => item),
  );
  readonly #review = new Lazy(
    (): ComposedReview =>
      ComposedReview.of({
        composition: ReviewComposition.of(this.#recordOf(0)),
        correctness: FeedbackSet.of({
          items: this.#correctnessDrafts().map(draft => draft.classified()),
          part: CompositionPart.Defects,
        }),
        lenses: FeedbackSet.of({
          items: ReviewComposer.#itemsOf(this.#options.lenses),
          part: CompositionPart.Lenses,
        }),
        openEarlierFindings: this.#options.openEarlierFindings,
        rules: FeedbackSet.of({
          items: ReviewComposer.#itemsOf(this.#options.rules),
          part: CompositionPart.Rules,
        }),
      }),
  );
  readonly #unledItems = new Lazy((): readonly FeedbackItem[] =>
    this.#options.lead === undefined
      ? [
          ...ReviewComposer.#relatedToLeadOf(this.#options.rules),
          ...ReviewComposer.#relatedToLeadOf(this.#options.lenses),
          ...this.#correctnessDrafts().flatMap(draft =>
            draft.relationToLead === undefined ? [] : [draft.classified()],
          ),
        ]
      : [],
  );

  private constructor(options: ReviewComposerOptions) {
    this.#options = options;
  }

  /**
   * The refusal of every proposal the rules and lens parts carry, or null where they carry none.
   */
  public get agentProposalRefusal(): AgentProposalRefusal | null {
    return this.#agentProposalRefusal.value;
  }

  public get composition(): CompositionRecord {
    return this.#composition.value;
  }

  /**
   * The content of the composed review's items file: the posted items alone where the review has
   * no lead section, and the items beside the lead section otherwise.
   */
  public get postedFile(): z.input<typeof ComposedReviewFileSchema> {
    const items = this.postedItems.map(({ record }) => record);
    return this.#options.lead === undefined ? items : { items, lead: this.#options.lead };
  }

  /**
   * The composed review's items file, as the JSON text it is written in.
   */
  public get postedFileText(): string {
    return `${JSON.stringify(this.postedFile, null, 2)}\n`;
  }

  /**
   * The items the composed review posts, the most serious first.
   */
  public get postedItems(): readonly FeedbackItem[] {
    return this.#postedItems.value;
  }

  public get review(): ComposedReview {
    return this.#review.value;
  }

  /**
   * The items of every part that carry a relation to the lead while the review has no lead section.
   */
  public get unledItems(): readonly FeedbackItem[] {
    return this.#unledItems.value;
  }

  static #itemsOf<Item>(part: ReviewPart<Item>): readonly Item[] {
    switch (part.status) {
      case PartStatus.Failed:
      case PartStatus.Pending:
      case PartStatus.TurnedOff:
        return [];
      case PartStatus.Returned:
        return part.items;
    }
  }

  static #relatedToLeadOf(part: ReviewPart<FeedbackItem>): readonly FeedbackItem[] {
    return ReviewComposer.#itemsOf(part).filter(item => item.relationToLead !== undefined);
  }

  #correctnessDrafts(): FeedbackDraft[] {
    return [
      ...ReviewComposer.#itemsOf(this.#options.correctness),
      ...(this.#options.requested ?? []).map(draft => draft.asRequested),
    ];
  }

  #recordOf(unansweredQuestions: number): CompositionRecord {
    return {
      defectsSource: this.#options.defectsSource,
      parts: {
        [CompositionPart.Defects]: this.#options.correctness.status,
        [CompositionPart.Lenses]: this.#options.lenses.status,
        [CompositionPart.Rules]: this.#options.rules.status,
      },
      unansweredQuestions,
    };
  }

  public static of(options: ReviewComposerOptions): ReviewComposer {
    return new ReviewComposer(options);
  }

  /**
   * Renders the composed review's report, as the JSON text a run of the composition prints, with
   * the count of the open earlier findings that hold its event.
   */
  public reportText({ itemsFile, pullRequest, recorded }: ComposedReviewReportOptions): string {
    return `${JSON.stringify(
      {
        composition: this.composition,
        event: this.review.event,
        isReadyToPost: this.review.isReadyToPost,
        items: this.review.items,
        itemsFile,
        lead: this.#options.lead,
        needsDecision: this.review.needsDecision,
        openEarlierFindings: this.#options.openEarlierFindings.count,
        overruled: this.review.overruled,
        pullRequest,
        recorded,
      },
      null,
      2,
    )}\n`;
  }

  /**
   * Builds the refusal of the items that carry a relation to the lead while the review has no lead
   * section, or null where no item carries one.
   *
   * @param {string} leadInput The input the refusal names as the way to pass the lead section.
   */
  public unledRefusal(leadInput: string): null | UnledFeedbackRefusal {
    return this.unledItems.length === 0
      ? null
      : new UnledFeedbackRefusal({ items: this.unledItems, leadInput });
  }
}
