import type { Subset } from '@tooling/lib/types';

import type { MergeGateInput, MergeHold } from './types.mts';
import type { MergeHoldKind } from '../../../config/pull-requests/landing.mts';
import type { IFeedbackInventory } from '../reviews/feedback/types.mts';

import {
  FeedbackHoldKinds,
  MergeHoldKinds,
  MergeHolds,
  RequiredCheckName,
} from '../../../config/pull-requests/landing.mts';
import { Lazy } from '../../base/lazy.mts';

import { CheckVerdict, MergeableState } from './constants.mts';

const ReviewRequiredDecision = 'REVIEW_REQUIRED';

export class MergeGate {
  readonly #holds: Lazy<readonly MergeHold[]>;
  private readonly input: MergeGateInput;

  private constructor(input: MergeGateInput) {
    this.input = input;
    this.#holds = new Lazy(() =>
      MergeHoldKinds.flatMap(kind => MergeGate.#holdsOf(kind, this.detailOf(kind))),
    );
  }

  public get holds(): readonly MergeHold[] {
    return this.#holds.value;
  }

  public get isReady(): boolean {
    return this.holds.length === 0;
  }

  public get lines(): readonly string[] {
    return [
      this.isReady ? 'ready' : 'held',
      `head ${this.input.status.headSha}`,
      ...this.holds.map(hold => hold.line),
    ];
  }

  private get mergeableDetails(): Record<
    Subset<MergeHoldKind, 'conflicting' | 'mergeability-unknown'>,
    null | string
  > {
    const { mergeable } = this.input.status;
    switch (mergeable) {
      case MergeableState.Conflicting:
        return { conflicting: `mergeable=${mergeable}`, 'mergeability-unknown': null };
      case MergeableState.Mergeable:
        return { conflicting: null, 'mergeability-unknown': null };
      case MergeableState.Unknown:
        return { conflicting: null, 'mergeability-unknown': `mergeable=${mergeable}` };
    }
  }

  private get otherCheckDetails(): Record<
    Extract<MergeHoldKind, `check-${string}`>,
    null | string
  > {
    const { checks } = this.input.status;
    switch (checks.required) {
      case CheckVerdict.Failure:
      case CheckVerdict.Missing:
      case CheckVerdict.Pending:
        return { 'check-failing': null, 'check-pending': null };
      case CheckVerdict.Success:
        return {
          'check-failing': this.joinedOrNull(checks.notPassed),
          'check-pending': this.joinedOrNull(checks.pending),
        };
    }
  }

  private get requiredCheckDetails(): Record<
    Extract<MergeHoldKind, `ci-${string}`>,
    null | string
  > {
    const { checks } = this.input.status;
    switch (checks.required) {
      case CheckVerdict.Failure:
        return {
          'ci-failing': this.namesOr(checks.notPassed),
          'ci-missing': null,
          'ci-pending': null,
        };
      case CheckVerdict.Missing:
        return { 'ci-failing': null, 'ci-missing': RequiredCheckName, 'ci-pending': null };
      case CheckVerdict.Pending:
        return {
          'ci-failing': null,
          'ci-missing': null,
          'ci-pending': this.namesOr(checks.pending),
        };
      case CheckVerdict.Success:
        return { 'ci-failing': null, 'ci-missing': null, 'ci-pending': null };
    }
  }

  static #feedbackDetailOf(
    kind: (typeof FeedbackHoldKinds)[number],
    { awaitingReply, ownPendingComments, unrepliedOwn }: MergeGateInput['feedback'],
  ): null | string {
    switch (kind) {
      case 'pending-notes':
        return ownPendingComments.length === 0 ? null : `${ownPendingComments.length} comments`;
      case 'unanswered-feedback': {
        const counted = new Set(unrepliedOwn.map(({ id }) => id));
        const awaiting = awaitingReply.flatMap(({ id }) => (counted.has(id) ? [] : [id]));
        return awaiting.length === 0 ? null : `${awaiting.length} items: ${awaiting.join(', ')}`;
      }
      case 'unreplied-own-threads':
        return unrepliedOwn.length === 0 ? null : `${unrepliedOwn.length} threads`;
    }
  }

  static #holdsOf(kind: MergeHoldKind, detail: null | string): readonly MergeHold[] {
    if (detail === null) {
      return [];
    }
    const { clearedBy, step } = MergeHolds[kind];
    return [{ detail, kind, line: `${kind} (${detail}): ${clearedBy}; next: ${step}` }];
  }

  private detailOf(kind: MergeHoldKind): null | string {
    switch (kind) {
      case 'base-ci-failing':
        return this.input.baseCi !== null &&
          this.input.baseCi.isCompleted &&
          !this.input.baseCi.isSuccess
          ? this.input.baseCi.line
          : null;
      case 'changes-requested':
        return this.input.status.changesRequestedBy.length === 0
          ? null
          : this.input.status.changesRequestedBy.join(', ');
      case 'check-failing':
        return this.otherCheckDetails['check-failing'];
      case 'check-pending':
        return this.otherCheckDetails['check-pending'];
      case 'ci-failing':
        return this.requiredCheckDetails['ci-failing'];
      case 'ci-missing':
        return this.requiredCheckDetails['ci-missing'];
      case 'ci-pending':
        return this.requiredCheckDetails['ci-pending'];
      case 'conflicting':
        return this.mergeableDetails.conflicting;
      case 'draft':
        return this.input.status.isDraft ? 'draft' : null;
      case 'mergeability-unknown':
        return this.mergeableDetails['mergeability-unknown'];
      case 'not-open':
        return this.input.status.isOpen ? null : `state=${this.input.status.state}`;
      case 'pending-notes':
      case 'unanswered-feedback':
      case 'unreplied-own-threads':
        return MergeGate.#feedbackDetailOf(kind, this.input.feedback);
      case 'review-required':
        return this.input.status.reviewDecision === ReviewRequiredDecision && !this.input.admin
          ? ReviewRequiredDecision
          : null;
      case 'waiting-on':
        return this.input.after !== null && this.input.after.isOpen && !this.input.after.isDraft
          ? `#${this.input.after.number}`
          : null;
    }
  }

  private joinedOrNull(names: readonly string[]): null | string {
    return names.length === 0 ? null : names.join(', ');
  }

  private namesOr(names: readonly string[]): string {
    return names.length === 0 ? RequiredCheckName : names.join(', ');
  }

  /**
   * Derives the holds that a pull request's review feedback alone places on its merge.
   */
  public static feedbackHoldsOf(feedback: IFeedbackInventory): readonly MergeHold[] {
    return FeedbackHoldKinds.flatMap(kind =>
      MergeGate.#holdsOf(kind, MergeGate.#feedbackDetailOf(kind, feedback)),
    );
  }

  public static of(input: MergeGateInput): MergeGate {
    return new MergeGate(input);
  }
}
