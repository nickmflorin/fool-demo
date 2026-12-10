import type { Outcome } from './outcome.mts';
import type { FeedbackDraftRecord, FeedbackItem } from '../feedback/index.mts';

import { Lazy } from '../../../base/lazy.mts';
import {
  CheckedFeedbackDraftSchema,
  FeedbackDraft,
  FeedbackDraftSchema,
  FeedbackItems,
  FeedbackKind,
  FeedbackVerdict,
} from '../feedback/index.mts';

import { GateSource, OutcomeByReviewEvent } from './constants.mts';

type Unattributed<Draft> = Draft extends unknown ? Omit<Draft, 'sources' | 'verdict'> : never;

/**
 * Defines a feedback draft as the model emits it, before the gate fills in its own `sources` and
 * verdict.
 */
export type GateDraft = Unattributed<FeedbackDraftRecord>;

const completed = (draft: GateDraft) => {
  switch (draft.kind) {
    case FeedbackKind.Finding:
    case FeedbackKind.Question:
      return { ...draft, sources: [GateSource], verdict: FeedbackVerdict.Unrefuted };
    case FeedbackKind.Note:
      return { ...draft, sources: [GateSource] };
  }
};

/**
 * Resolves the model's drafts into feedback items attributed to the gate, and the outcome those
 * items reach.
 *
 * Each draft is parsed through {@link CheckedFeedbackDraftSchema}. A draft that schema refuses is
 * left out of the items and its issue messages are reported as refusals, while a structurally
 * invalid draft throws.
 */
export class GateFindings {
  readonly #drafts: readonly GateDraft[];
  readonly #outcome = new Lazy(
    (): Outcome => OutcomeByReviewEvent[FeedbackItems.of(this.items).reviewEvent],
  );
  readonly #resolved = new Lazy(() =>
    this.#drafts.reduce<{
      readonly items: readonly FeedbackItem[];
      readonly refusals: readonly string[];
    }>(
      ({ items, refusals }, draft) => {
        const checked = CheckedFeedbackDraftSchema.safeParse(
          FeedbackDraftSchema.parse(completed(draft)),
        );
        return checked.success
          ? { items: [...items, FeedbackDraft.of(checked.data).classified()], refusals }
          : {
              items,
              refusals: [...refusals, ...checked.error.issues.map(({ message }) => message)],
            };
      },
      { items: [], refusals: [] },
    ),
  );

  private constructor(drafts: readonly GateDraft[]) {
    this.#drafts = drafts;
  }

  public get items(): readonly FeedbackItem[] {
    return this.#resolved.value.items;
  }

  public get outcome(): Outcome {
    return this.#outcome.value;
  }

  /**
   * The issue messages of the drafts the checked schema refused, in draft order.
   */
  public get refusals(): readonly string[] {
    return this.#resolved.value.refusals;
  }

  public static of(drafts: readonly GateDraft[]): GateFindings {
    return new GateFindings(drafts);
  }
}
