import type {
  FeedbackNote,
  NoticedFeedbackGroup,
  NoticedFeedbackJson,
  NoticedFeedbackOptions,
  NoticedFeedbackReading,
  NoticedFeedbackReadOptions,
  NoticedFeedbackState,
  UnansweredEntry,
} from './types.mts';
import type { LedgeredFeedbackLedger } from '../../pull-requests/types.mts';

import { AfterPushPolicy, FeedbackOrigins } from '../../../../config/pr-workflow.mts';
import { Lazy } from '../../../base/lazy.mts';
import { readLedgeredFeedback } from '../../pull-requests/ledgered-feedback.mts';

import { FeedbackOrigin, NoticedItemIndent } from './constants.mts';
import { UnansweredItems } from './unanswered-items.mts';

/**
 * Groups the unanswered review feedback on a pull request the viewer opened by its origin, each
 * group under the policy the pull request workflow settings give that origin.
 *
 * By product decision, feedback on a pull request another author opened is never noticed, so the
 * model holds no group there.
 */
export class NoticedFeedback {
  readonly #actionableGroups = new Lazy((): readonly NoticedFeedbackGroup[] =>
    this.groups.filter(group => group.policy !== AfterPushPolicy.Never),
  );
  readonly #askGroups = new Lazy((): readonly NoticedFeedbackGroup[] =>
    this.groups.filter(group => group.policy === AfterPushPolicy.Ask),
  );
  readonly #autoGroups = new Lazy((): readonly NoticedFeedbackGroup[] =>
    this.groups.filter(group => group.policy === AfterPushPolicy.Auto),
  );
  readonly #groups = new Lazy((): readonly NoticedFeedbackGroup[] =>
    FeedbackOrigins.flatMap(origin => {
      const group = this.#groupOf(origin);
      return group.entries.length === 0 ? [] : [group];
    }),
  );
  readonly #state: NoticedFeedbackState;
  readonly #itemsByOrigin = new Lazy(() => Map.groupBy(this.#state.items, ({ origin }) => origin));

  private constructor(state: NoticedFeedbackState) {
    this.#state = state;
  }

  /**
   * The groups whose policy is not `never`.
   */
  public get actionableGroups(): readonly NoticedFeedbackGroup[] {
    return this.#actionableGroups.value;
  }

  /**
   * The ids of the items in every group whose policy is not `never`.
   */
  public get actionableIds(): readonly string[] {
    return this.#actionableGroups.value.flatMap(({ entries }) => entries.map(({ id }) => id));
  }

  /**
   * The groups under the `ask` policy.
   */
  public get askGroups(): readonly NoticedFeedbackGroup[] {
    return this.#askGroups.value;
  }

  /**
   * The groups under the `auto` policy.
   */
  public get autoGroups(): readonly NoticedFeedbackGroup[] {
    return this.#autoGroups.value;
  }

  /**
   * One group per origin that holds unanswered feedback, in the order of {@link FeedbackOrigins}.
   */
  public get groups(): readonly NoticedFeedbackGroup[] {
    return this.#groups.value;
  }

  /**
   * The ids of the items in every group, whatever its policy.
   */
  public get ids(): readonly string[] {
    return this.groups.flatMap(({ entries }) => entries.map(({ id }) => id));
  }

  /**
   * Whether any group takes a policy other than `never`.
   */
  public get isActionable(): boolean {
    return this.#actionableGroups.value.length > 0;
  }

  /**
   * The groups, each with the number of its items, beside the pull request's number.
   */
  public get json(): NoticedFeedbackJson {
    return {
      groups: this.groups.map(group => ({ ...group, count: group.entries.length })),
      pullRequest: this.#state.pullRequest,
    };
  }

  /**
   * The lines that list every group: a header naming the group's origin, policy and count, then
   * each of its items' lines indented beneath it.
   */
  public get lines(): readonly string[] {
    return NoticedFeedback.linesOf(this.groups);
  }

  /**
   * The number of the pull request the feedback was read from.
   */
  public get pullRequest(): number {
    return this.#state.pullRequest;
  }

  static #noteEntryOf({ anchor, body, nodeId }: FeedbackNote): UnansweredEntry {
    return {
      id: nodeId,
      line: [nodeId, ...UnansweredItems.placesOf(anchor), body.split('\n', 1).join('')].join(' '),
    };
  }

  #groupOf(origin: FeedbackOrigin): NoticedFeedbackGroup {
    const policy = this.#state.policies[origin];
    switch (origin) {
      case FeedbackOrigin.OwnNotes:
        return {
          entries: this.#state.notes.map(note => NoticedFeedback.#noteEntryOf(note)),
          origin,
          policy,
        };
      case FeedbackOrigin.PeerReview:
      case FeedbackOrigin.SelfReview:
        return {
          entries: UnansweredItems.of(this.#itemsByOrigin.value.get(origin) ?? []).entries,
          origin,
          policy,
        };
    }
  }

  /**
   * Renders the lines that list the given groups: a header per group naming its origin, its policy
   * and its count, then each of its items' lines indented beneath it.
   */
  public static linesOf(groups: readonly NoticedFeedbackGroup[]): readonly string[] {
    return groups.flatMap(({ entries, origin, policy }) => [
      `${origin} (${policy}): ${entries.length}`,
      ...entries.map(({ line }) => `${NoticedItemIndent}${line}`),
    ]);
  }

  /**
   * Builds the noticed feedback from a pull request's feedback inventory as read, keeping its
   * unanswered items and the viewer's own notes, counting each pending comment the ledger cannot
   * attribute as a note.
   */
  public static of({ policies, pullRequest, reading }: NoticedFeedbackOptions): NoticedFeedback {
    if (reading.viewer !== reading.author) {
      return new NoticedFeedback({ items: [], notes: [], policies, pullRequest });
    }
    const unanswered = new Set(reading.inventory.unanswered.ids);
    return new NoticedFeedback({
      items: reading.inventory.items.filter(({ id }) => unanswered.has(id)),
      notes: [...reading.inventory.notes, ...reading.inventory.unattributed],
      policies,
      pullRequest,
    });
  }

  /**
   * Reads a pull request's feedback and groups what is unanswered.
   *
   * A review ledger that cannot be read is reported beside the result, and the feedback is read
   * without it.
   */
  public static read<Failure extends Error, Ledger extends LedgeredFeedbackLedger>({
    coordinates,
    policies,
    readLedger,
    source,
  }: NoticedFeedbackReadOptions<Failure, Ledger>): NoticedFeedbackReading<Failure> {
    const { failure, reading } = readLedgeredFeedback({ coordinates, readLedger, source });
    if (reading.data === undefined) {
      return { failure, noticed: { error: reading.error } };
    }
    return {
      failure,
      noticed: {
        data: NoticedFeedback.of({
          policies,
          pullRequest: coordinates.pullRequest,
          reading: reading.data,
        }),
      },
    };
  }

  /**
   * Builds the noticed feedback without the items the given ids name, dropping any group they
   * leave empty.
   */
  public without(toldIds: readonly string[]): NoticedFeedback {
    const told = new Set(toldIds);
    return new NoticedFeedback({
      ...this.#state,
      items: this.#state.items.filter(({ id }) => !told.has(id)),
      notes: this.#state.notes.filter(({ nodeId }) => !told.has(nodeId)),
    });
  }
}
