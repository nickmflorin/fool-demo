import { join } from 'node:path';

import type { Result } from '@tooling/lib/errors';

import type { ReviewPreparationError } from './errors.mts';
import type {
  PreparedReviewReader,
  ReviewPreparationEvent,
  ReviewPreparationStop,
  ReviewPreparedPlan,
  ReviewRunCandidate,
  ReviewRunJoinedMember,
  ReviewRunMemberCorpus,
  ReviewRunOutcome,
  ReviewRunPlacement,
  ReviewRunPlanRequest,
  ReviewRunPlans,
  ReviewRunPreparationReadOptions,
  ReviewRunPreparationState,
  ReviewRunSelectedMember,
} from './types.mts';
import type { ReviewCorpusPlan } from '../../../rules/index.mts';
import type { ReviewCorpusPlanUnreadableError } from '../../../rules/selection/reviewing/errors.mts';

import { ReviewProcedureEvent } from '../../../../config/pull-requests/review-procedure-events.mts';
import { ReviewCheckByCorpusKind, ReviewReader } from '../../../../config/review-selection.mts';
import { ReviewCorpusKind } from '../../../../config/rules.mts';
import { Lazy } from '../../../base/index.mts';
import { ReviewCorpusRun } from '../../../rules/index.mts';

import {
  ReviewPreparationOutcomeKind,
  ReviewReaderDirectories,
  ReviewRunDirectory,
  ReviewRunKind,
  ReviewRunMemberDirectoryPrefix,
} from './constants.mts';
import { ReviewBundledCorpora } from './review-bundled-corpora.mts';
import { ReviewCorpusPreparation } from './review-corpus-preparation.mts';
import { ReviewPreparedReaders } from './review-prepared-readers.mts';
import { ReviewRunPreparedReaders } from './review-run-prepared-readers.mts';

/**
 * Prepares the reviews of several pull requests as one run, planning one rules corpus for the main
 * reader and one for the tests reader that the pull requests left to review share. A pull request
 * that stops, or whose focus corpus passes its ceiling, is reported and left out, and a run left
 * with one pull request prepares it as a single review. Where a shared plan passes its ceiling, the
 * run prepares no shared readers and reports the stop.
 *
 * The run shares its corpora because one corpus read for the run costs less than a corpus read for
 * each pull request.
 */
export class ReviewRunPreparation {
  readonly #state: ReviewRunPreparationState;
  readonly #plans = new Lazy((): readonly ReviewPreparedPlan[] => {
    switch (this.#state.outcome.kind) {
      case ReviewRunKind.Alone:
      case ReviewRunKind.Empty:
      case ReviewRunKind.JoinedStopped:
        return [];
      case ReviewRunKind.Joined: {
        const { plans } = this.#state.outcome;
        return Object.values(ReviewReader).flatMap(reader => {
          const plan = plans[reader];
          return plan === null
            ? []
            : [
                {
                  directory: join(
                    this.#state.directory,
                    ReviewRunDirectory,
                    ReviewReaderDirectories[reader],
                  ),
                  plan,
                },
              ];
        });
      }
    }
  });
  readonly #readers = new Lazy((): readonly PreparedReviewReader[] => {
    switch (this.#state.outcome.kind) {
      case ReviewRunKind.Alone:
      case ReviewRunKind.Empty:
      case ReviewRunKind.JoinedStopped:
        return [];
      case ReviewRunKind.Joined:
        return ReviewRunPreparedReaders.of({
          directory: this.#state.directory,
          joined: this.#state.outcome.joined,
          plans: this.#state.outcome.plans,
          selection: this.#state.selection,
        }).readers;
    }
  });
  readonly #summary = new Lazy((): string =>
    [
      ...this.#state.members.flatMap(({ corpus, number }) => [
        `=== pull request #${number} ===`,
        ...this.#state.choices.summaryLinesOf(number),
        corpus.summary,
      ]),
      '=== run ===',
      ...this.#runLines,
      ...this.#readers.value.flatMap(({ agent, name, prompt }) => [
        '',
        `=== reader ${name} (${agent}) ===`,
        prompt,
      ]),
      '',
    ].join('\n'),
  );

  private constructor(state: ReviewRunPreparationState) {
    this.#state = state;
  }

  /**
   * The review procedure events of each pull request's corpus preparation, with a ceiling reached
   * where the run's joined plan stopped.
   */
  public get events(): readonly ReviewPreparationEvent[] {
    return [...this.#state.members.flatMap(({ corpus }) => corpus.events), ...this.#excessEvents];
  }

  public get readers(): readonly PreparedReviewReader[] {
    return this.#readers.value;
  }

  public get summary(): string {
    return this.#summary.value;
  }

  get #excessEvents(): readonly ReviewPreparationEvent[] {
    switch (this.#state.outcome.kind) {
      case ReviewRunKind.Alone:
      case ReviewRunKind.Empty:
      case ReviewRunKind.Joined:
        return [];
      case ReviewRunKind.JoinedStopped:
        return [ReviewProcedureEvent.CeilingReached];
    }
  }

  get #runLines(): readonly string[] {
    switch (this.#state.outcome.kind) {
      case ReviewRunKind.Alone:
        return [
          `run: only #${this.#state.outcome.number} is left to review, so its review is ` +
            'prepared alone, as prepare-review prepares it',
        ];
      case ReviewRunKind.Empty:
        return ['run: no pull request is left to review'];
      case ReviewRunKind.Joined:
        return [this.#joinedLineOf(this.#state.outcome.joined)];
      case ReviewRunKind.JoinedStopped:
        return [this.#joinedLineOf(this.#state.outcome.joined), this.#state.outcome.stop.line];
    }
  }

  static #aloneMemberOf({ candidate, kind, member }: ReviewRunPlacement): ReviewRunMemberCorpus {
    switch (kind) {
      case ReviewPreparationOutcomeKind.Ready:
        return {
          corpus: ReviewCorpusPreparation.ofSelection({
            context: candidate.context,
            kind: ReviewPreparationOutcomeKind.Ready,
            step: candidate.step,
          }),
          directory: candidate.directory,
          number: candidate.number,
        };
      case ReviewPreparationOutcomeKind.Stopped:
        return member;
    }
  }

  static #candidatesOf({ candidate, kind }: ReviewRunPlacement): readonly ReviewRunCandidate[] {
    switch (kind) {
      case ReviewPreparationOutcomeKind.Ready:
        return [candidate];
      case ReviewPreparationOutcomeKind.Stopped:
        return [];
    }
  }

  static #joinedMemberOf({ candidate, kind, member }: ReviewRunPlacement): ReviewRunMemberCorpus {
    switch (kind) {
      case ReviewPreparationOutcomeKind.Ready:
        return {
          corpus: ReviewCorpusPreparation.of({
            ...candidate.context,
            outcome: {
              bundled: candidate.focus,
              kind: ReviewPreparationOutcomeKind.Ready,
              readers: [],
            },
          }),
          directory: candidate.directory,
          number: candidate.number,
        };
      case ReviewPreparationOutcomeKind.Stopped:
        return member;
    }
  }

  static #joinedOf(candidates: readonly ReviewRunCandidate[]): readonly ReviewRunJoinedMember[] {
    return candidates.map(({ directory, focus, number, step }) => ({
      directory,
      number,
      readers: ReviewPreparedReaders.of({
        checks: step.checks,
        classifications: step.classified.classifications,
        corpora: focus.corpora,
        directory,
        review: step.review,
        selection: step.options.selection,
      }),
      step,
    }));
  }

  static #joinedOutcomeOf(
    joined: readonly ReviewRunJoinedMember[],
    plans: ReviewRunPlans,
  ): Extract<ReviewRunOutcome, { readonly joined: readonly ReviewRunJoinedMember[] }> {
    const excess = Object.values(plans)
      .flatMap(plan => plan?.excess ?? [])
      .at(0);
    return excess === undefined
      ? { joined, kind: ReviewRunKind.Joined, plans }
      : { joined, kind: ReviewRunKind.JoinedStopped, stop: ReviewBundledCorpora.stopOf(excess) };
  }

  static #placementOf({
    directory,
    number,
    selection,
  }: ReviewRunSelectedMember): ReviewRunPlacement {
    switch (selection.kind) {
      case ReviewPreparationOutcomeKind.Ready: {
        const focus = ReviewBundledCorpora.focusOf(selection.step);
        if (focus.stop !== null) {
          return ReviewRunPreparation.#stoppedPlacementOf(
            { directory, number },
            {
              context: {
                ...selection.context,
                events: [...selection.context.events, ReviewProcedureEvent.CeilingReached],
              },
              kind: ReviewPreparationOutcomeKind.Stopped,
              stop: focus.stop,
            },
          );
        }
        return {
          candidate: { context: selection.context, directory, focus, number, step: selection.step },
          kind: ReviewPreparationOutcomeKind.Ready,
        };
      }
      case ReviewPreparationOutcomeKind.Stopped:
        return ReviewRunPreparation.#stoppedPlacementOf({ directory, number }, selection);
    }
  }

  static #planOf(
    { step: library }: ReviewRunCandidate,
    { joined, reader }: ReviewRunPlanRequest,
  ): null | ReviewCorpusPlan {
    const run = ReviewCorpusRun.classified({
      library: library.entries,
      members: joined.flatMap(({ number, step }) =>
        step.checks[ReviewCheckByCorpusKind[ReviewCorpusKind.Rules]].run
          ? [
              {
                classifications: step.classified.classifications,
                diff: step.classified.diffForCorpus({ corpus: ReviewCorpusKind.Rules, reader }),
                number,
              },
            ]
          : [],
      ),
      reader,
      root: library.libraryRoot,
      selection: library.selection.selection,
    });
    return run === null ? null : run.plan;
  }

  static #plansOf(
    first: ReviewRunCandidate,
    joined: readonly ReviewRunJoinedMember[],
  ): ReviewRunPlans {
    return {
      [ReviewReader.Main]: ReviewRunPreparation.#planOf(first, {
        joined,
        reader: ReviewReader.Main,
      }),
      [ReviewReader.Tests]: ReviewRunPreparation.#planOf(first, {
        joined,
        reader: ReviewReader.Tests,
      }),
    };
  }

  static #stoppedPlacementOf(
    { directory, number }: Pick<ReviewRunSelectedMember, 'directory' | 'number'>,
    selection: Extract<
      ReviewRunSelectedMember['selection'],
      { readonly stop: ReviewPreparationStop }
    >,
  ): ReviewRunPlacement {
    return {
      kind: ReviewPreparationOutcomeKind.Stopped,
      member: { corpus: ReviewCorpusPreparation.ofSelection(selection), directory, number },
    };
  }

  #joinedLineOf(joined: readonly ReviewRunJoinedMember[]): string {
    return [
      `run: ${joined.map(({ number }) => `#${number}`).join(', ')} are reviewed together,`,
      `with one rules corpus planned under ${join(this.#state.directory, ReviewRunDirectory)}`,
    ].join(' ');
  }

  /**
   * Selects the corpus of each member pull request under a directory of its own and prepares the
   * run: empty where no pull request is left to review, alone where one is, and joined, with plans
   * shared across the members, where several are.
   */
  public static async read({
    choices,
    members,
    ...options
  }: ReviewRunPreparationReadOptions): Promise<
    Result<ReviewRunPreparation, ReviewPreparationError>
  > {
    const read = await Promise.all(
      members.map(async ({ number, preparation }) => {
        const memberDirectory = join(
          options.directory,
          `${ReviewRunMemberDirectoryPrefix}${number}`,
        );
        return {
          directory: memberDirectory,
          number,
          selected: await ReviewCorpusPreparation.select({
            ...options,
            choices: choices.choicesOf(number),
            directory: memberDirectory,
            preparation,
          }),
        };
      }),
    );
    const selected = read.reduce<
      Result<readonly ReviewRunSelectedMember[], ReviewPreparationError>
    >(
      (outcome, member) => {
        if (outcome.error !== undefined) {
          return outcome;
        }
        if (member.selected.error !== undefined) {
          return { error: member.selected.error };
        }
        return {
          data: [
            ...outcome.data,
            { directory: member.directory, number: member.number, selection: member.selected.data },
          ],
        };
      },
      { data: [] },
    );
    if (selected.error !== undefined) {
      return selected;
    }
    const placements = selected.data.map(member => ReviewRunPreparation.#placementOf(member));
    const candidates = placements.flatMap(placement =>
      ReviewRunPreparation.#candidatesOf(placement),
    );
    const first = candidates.at(0);
    if (first === undefined) {
      return {
        data: new ReviewRunPreparation({
          choices,
          directory: options.directory,
          members: placements.map(placement => ReviewRunPreparation.#aloneMemberOf(placement)),
          outcome: { kind: ReviewRunKind.Empty },
          selection: options.selection,
        }),
      };
    }
    if (candidates.length === 1) {
      return {
        data: new ReviewRunPreparation({
          choices,
          directory: options.directory,
          members: placements.map(placement => ReviewRunPreparation.#aloneMemberOf(placement)),
          outcome: { kind: ReviewRunKind.Alone, number: first.number },
          selection: options.selection,
        }),
      };
    }
    const joined = ReviewRunPreparation.#joinedOf(candidates);
    return {
      data: new ReviewRunPreparation({
        choices,
        directory: options.directory,
        members: placements.map(placement => ReviewRunPreparation.#joinedMemberOf(placement)),
        outcome: ReviewRunPreparation.#joinedOutcomeOf(
          joined,
          ReviewRunPreparation.#plansOf(first, joined),
        ),
        selection: options.selection,
      }),
    };
  }

  /**
   * Writes each member's corpus to the member's directory, and each shared plan to its reader's
   * directory under the run's, stopping at the first plan whose write is refused and failing with
   * its error.
   */
  public writeTo(): Result<null, ReviewCorpusPlanUnreadableError> {
    for (const { corpus, directory } of this.#state.members) {
      const written = corpus.writeTo(directory);
      if (written.error !== undefined) {
        return written;
      }
    }
    for (const { directory, plan } of this.#plans.value) {
      const written = plan.writeTo(directory);
      if (written.error !== undefined) {
        return written;
      }
    }
    return { data: null };
  }
}
