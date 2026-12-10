import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { Result } from '@tooling/lib/errors';

import type {
  PreparedReviewReader,
  ReviewCorpusClassifiedStep,
  ReviewCorpusOutcome,
  ReviewCorpusPreparationReadOptions,
  ReviewCorpusPreparationSelectedRulesOfOptions,
  ReviewCorpusPreparationState,
  ReviewCorpusSelectedStep,
  ReviewCorpusSelection,
  ReviewCorpusSourcedStep,
  ReviewCorpusStep,
  ReviewCorpusStopContext,
  ReviewPreparationDecision,
  ReviewPreparationEvent,
  ReviewPreparationFile,
  ReviewPreparationStop,
  ReviewPreparedPlan,
  ReviewSelectedRules,
} from './types.mts';
import type { ReviewCorpusPlanUnreadableError } from '../../../rules/selection/reviewing/errors.mts';
import type { LoadedReviewPresets } from '../classifications/index.mts';

import { CommittedPrWorkflowConfigFile } from '../../../../config/pr-workflow.mts';
import { ReviewBundlerSourcePrefixes } from '../../../../config/pull-requests/review-preparation.mts';
import { ReviewProcedureEvent } from '../../../../config/pull-requests/review-procedure-events.mts';
import { RuleCorpus } from '../../../../config/rules.mts';
import { Lazy } from '../../../base/index.mts';
import { libraryEntries, ReviewRuleSelection, RuleTrees } from '../../../rules/index.mts';
import { shortShaOf } from '../../pull-requests/index.mts';
import { ReviewConfigFile } from '../classifications/index.mts';
import { ReviewRangeClassifications } from '../file-classification/index.mts';

import {
  ReviewHeadExportDirectory,
  ReviewPreparationDecisionKind,
  ReviewPreparationOutcomeKind,
  ReviewPreparationStopKind,
  ReviewSelectionFileName,
} from './constants.mts';
import { ReviewPreparationError } from './errors.mts';
import { ReviewBundledCorpora } from './review-bundled-corpora.mts';
import { ReviewPreparedReaders } from './review-prepared-readers.mts';

const BundlerStandInRefusal =
  "so this checkout's bundler cannot stand in for the head's; build a detached worktree at";

interface ReadHeadConfiguredOptions {
  readonly corpusDecisions: readonly ReviewPreparationDecision[];
  readonly libraryRoot: string;
}

/**
 * Prepares the rule corpora and the readers of a review that a {@link ReviewPreparation} made
 * ready, or carries the stop that ends the preparation first. In a run, it holds one pull request's
 * own part of them.
 *
 * The rules and the review config are read from the source each one can be trusted from:
 *
 * 1. The committed rules and the review config come from the pull request's head, because the
 *    review judges the head's own rule library.
 * 2. A fork's review config comes from this checkout instead, because a fork's code is never
 *    imported or run.
 * 3. A head that carries no committed review config has this checkout's read in its place.
 * 4. The local rules come from this checkout, because a gitignored rule is in no commit.
 */
export class ReviewCorpusPreparation {
  readonly #state: ReviewCorpusPreparationState;
  readonly #plans = new Lazy((): readonly ReviewPreparedPlan[] => {
    switch (this.#state.outcome.kind) {
      case ReviewPreparationOutcomeKind.Ready:
        return this.#state.outcome.bundled.plans;
      case ReviewPreparationOutcomeKind.Stopped:
        return [];
    }
  });
  readonly #files = new Lazy((): readonly ReviewPreparationFile[] => [
    ...this.#state.files,
    ...this.#plans.value.flatMap(({ directory, plan }) =>
      plan.writtenFiles.map(({ name, text }) => ({ path: join(directory, name), text })),
    ),
  ]);
  readonly #summary = new Lazy((): string =>
    [
      ...this.#state.decisions.map(({ line }) => line),
      ...this.#stopLines,
      ...this.#state.classificationLines,
      ...this.readers.flatMap(({ agent, name, prompt }) => [
        '',
        `=== reader ${name} (${agent}) ===`,
        prompt,
      ]),
      '',
    ].join('\n'),
  );

  private constructor(state: ReviewCorpusPreparationState) {
    this.#state = state;
  }

  public get decisions(): readonly ReviewPreparationDecision[] {
    return this.#state.decisions;
  }

  /**
   * The review procedure events of the {@link ReviewPreparation} it continues, with those the
   * corpus preparation adds: the classification of the round's files where it was reached, a stop
   * where the round changes a bundler source that this checkout's sources do not match,
   * and a stop on a corpus past its ceiling.
   */
  public get events(): readonly ReviewPreparationEvent[] {
    return this.#state.events;
  }

  public get files(): readonly ReviewPreparationFile[] {
    return this.#files.value;
  }

  public get outcome(): ReviewCorpusOutcome {
    return this.#state.outcome;
  }

  public get readers(): readonly PreparedReviewReader[] {
    switch (this.#state.outcome.kind) {
      case ReviewPreparationOutcomeKind.Ready:
        return this.#state.outcome.readers;
      case ReviewPreparationOutcomeKind.Stopped:
        return [];
    }
  }

  public get summary(): string {
    return this.#summary.value;
  }

  get #stopLines(): readonly string[] {
    switch (this.#state.outcome.kind) {
      case ReviewPreparationOutcomeKind.Ready:
        return [];
      case ReviewPreparationOutcomeKind.Stopped:
        return [this.#state.outcome.stop.line];
    }
  }

  private static bundlerPathsIn(paths: readonly string[]): readonly string[] {
    return paths.filter(path =>
      ReviewBundlerSourcePrefixes.some(prefix => path.startsWith(prefix)),
    );
  }

  private static changedPathsOf({
    options,
    review,
  }: ReviewCorpusStep): Result<readonly string[], Error> {
    return review.round.scope === null
      ? options.git.getChangedPaths(review.round.revisionRange)
      : { data: review.round.scope };
  }

  private static failed(cause: Error, detail: string): { readonly error: ReviewPreparationError } {
    return { error: new ReviewPreparationError({ cause, detail }) };
  }

  private static haltedAt(
    context: ReviewCorpusStopContext,
    stop: ReviewPreparationStop,
  ): Extract<ReviewCorpusSelection, { kind: typeof ReviewPreparationOutcomeKind.Stopped }> {
    return { context, kind: ReviewPreparationOutcomeKind.Stopped, stop };
  }

  private static haltedOnBundler(
    step: ReviewCorpusStep,
    cause: string,
  ): Result<ReviewCorpusSelection, ReviewPreparationError> {
    const { head } = step.review.pins;
    return {
      data: ReviewCorpusPreparation.haltedAt(
        {
          classificationLines: [],
          decisions: step.decisions,
          events: [...step.options.preparation.events, ReviewProcedureEvent.CheckoutElsewhere],
          files: [],
        },
        {
          kind: ReviewPreparationStopKind.BundlerChanged,
          line: `stop: ${cause}, ${BundlerStandInRefusal} ${head} and classify and bundle there`,
        },
      ),
    };
  }

  private static readBundled(
    step: ReviewCorpusSelectedStep,
    context: ReviewCorpusStopContext,
  ): ReviewCorpusPreparation {
    const bundled = ReviewBundledCorpora.of(step);
    if (bundled.stop !== null) {
      return ReviewCorpusPreparation.stoppedAt(
        { ...context, events: [...context.events, ReviewProcedureEvent.CeilingReached] },
        bundled.stop,
      );
    }
    return ReviewCorpusPreparation.of({
      ...context,
      outcome: {
        bundled,
        kind: ReviewPreparationOutcomeKind.Ready,
        readers: ReviewPreparedReaders.of({
          checks: step.checks,
          classifications: step.classified.classifications,
          corpora: bundled.corpora,
          directory: step.options.directory,
          review: step.review,
          selection: step.options.selection,
        }).readers,
      },
    });
  }

  private static readClassified(
    step: ReviewCorpusSourcedStep,
    loaded: LoadedReviewPresets,
  ): Result<ReviewCorpusSelection, ReviewPreparationError> {
    if (!step.options.fallBack) {
      const unresolved = loaded.checks.unresolvedDetailFor(step.options.choices);
      if (unresolved !== null) {
        return {
          data: ReviewCorpusPreparation.haltedAt(
            {
              classificationLines: [],
              decisions: step.decisions,
              events: step.options.preparation.events,
              files: [],
            },
            { kind: ReviewPreparationStopKind.UnresolvedSettings, line: `stop: ${unresolved}` },
          ),
        };
      }
    }
    const checks = loaded.checks.fallbackFor(step.options.choices);
    const classified = ReviewRangeClassifications.between({
      checks,
      config: loaded.config,
      delta: step.review.round.scope === null ? undefined : new Set(step.review.round.scope),
      git: step.options.git,
      range: step.review.round.revisionRange,
    });
    if (classified.error !== undefined) {
      return ReviewCorpusPreparation.failed(
        classified.error,
        `git could not classify the files ${step.review.round.range} changes`,
      );
    }
    return ReviewCorpusPreparation.readSelected({
      ...step,
      checks,
      classified: classified.data,
      decisions: [
        ...step.decisions,
        ...loaded.checks.fellBackLinesFor(step.options.choices).map(line => ({
          kind: ReviewPreparationDecisionKind.Checks,
          line,
        })),
      ],
      files: [
        ...classified.data.classificationFiles,
        loaded.checks.gridFileFor(step.options.choices),
      ].map(({ name, text }) => ({ path: name, text })),
      presetTable:
        step.options.selection.presets === undefined
          ? ReviewConfigFile.none.config.presets
          : loaded.config.presets,
    });
  }

  private static async readExported(
    step: ReviewCorpusSourcedStep,
  ): Promise<Result<ReviewCorpusSelection, ReviewPreparationError>> {
    const exported = step.options.git.exportPaths({
      commit: step.review.pins.head,
      directory: step.libraryRoot,
      paths: step.exportedPaths,
    });
    if (exported.error !== undefined) {
      return ReviewCorpusPreparation.failed(
        exported.error,
        `git could not export ${step.exportedPaths.join(', ')} at ${step.review.pins.head}`,
      );
    }
    const loaded = await ReviewConfigFile.load({
      ...ReviewConfigFile.localConfigOf(step.options.config, step.review.checkout),
      committedPath: join(step.configRoot, CommittedPrWorkflowConfigFile),
      importModule: step.options.config.importModule,
    });
    if (loaded.error !== undefined) {
      return ReviewCorpusPreparation.failed(loaded.error, 'the review config could not be loaded');
    }
    return ReviewCorpusPreparation.readClassified(
      {
        ...step,
        decisions: [
          ...step.decisions,
          {
            kind: ReviewPreparationDecisionKind.Corpus,
            line:
              `corpus: the head's rule library is read from ` +
              `${shortShaOf(step.review.pins.head)} into ${step.libraryRoot}, and ` +
              "this checkout's bundler bundles it",
          },
          ...loaded.data.warnings.map(({ message }) => ({
            kind: ReviewPreparationDecisionKind.Config,
            line: `config: ${message}`,
          })),
        ],
      },
      loaded.data,
    );
  }

  private static readHeadConfigured(
    step: ReviewCorpusStep,
    { corpusDecisions, libraryRoot }: ReadHeadConfiguredOptions,
  ): Promise<Result<ReviewCorpusSelection, ReviewPreparationError>> {
    if (
      step.options.git.getFileTextAt({
        path: CommittedPrWorkflowConfigFile,
        ref: step.review.pins.head,
      }) === null
    ) {
      return ReviewCorpusPreparation.readExported({
        ...step,
        configRoot: step.review.checkout,
        decisions: [
          ...step.decisions,
          {
            kind: ReviewPreparationDecisionKind.Config,
            line:
              `config: the head carries no ${CommittedPrWorkflowConfigFile}, so this ` +
              "checkout's is used",
          },
          ...corpusDecisions,
        ],
        exportedPaths: [RuleTrees.rules.dir, RuleTrees.wiki.dir],
        libraryRoot,
      });
    }
    return ReviewCorpusPreparation.readExported({
      ...step,
      configRoot: libraryRoot,
      decisions: [
        ...step.decisions,
        {
          kind: ReviewPreparationDecisionKind.Config,
          line: `config: the head's pr-workflow.config.mts, read from ${libraryRoot}`,
        },
        ...corpusDecisions,
      ],
      exportedPaths: [RuleTrees.rules.dir, RuleTrees.wiki.dir, CommittedPrWorkflowConfigFile],
      libraryRoot,
    });
  }

  private static readSelected(
    step: ReviewCorpusClassifiedStep,
  ): Result<ReviewCorpusSelection, ReviewPreparationError> {
    const { classifications } = step.classified;
    const context: ReviewCorpusStopContext = {
      classificationLines: classifications.summaryLines,
      decisions: step.decisions,
      events: [...step.options.preparation.events, classifications.readersDueEvent],
      files: step.files,
    };
    const due = classifications.readersDue();
    if (!due.main && !due.tests) {
      return {
        data: ReviewCorpusPreparation.haltedAt(context, {
          kind: ReviewPreparationStopKind.NothingReviewable,
          line: 'stop: no check that is on has a file to read, so nothing in the round is reviewed',
        }),
      };
    }
    const selected = ReviewCorpusPreparation.selectedRulesOf({
      checkout: step.review.checkout,
      libraryRoot: step.libraryRoot,
      presetTable: step.presetTable,
      reviewedPaths: classifications.reviewedPaths,
      selection: step.options.selection,
    });
    if (selected.error !== undefined) {
      return selected;
    }
    return {
      data: {
        context: {
          ...context,
          files: [
            ...step.files,
            { path: ReviewSelectionFileName, text: selected.data.selection.provenanceText },
          ],
        },
        kind: ReviewPreparationOutcomeKind.Ready,
        step: { ...step, ...selected.data },
      },
    };
  }

  private static async readSourced(
    step: ReviewCorpusStep,
  ): Promise<Result<ReviewCorpusSelection, ReviewPreparationError>> {
    const changed = ReviewCorpusPreparation.changedPathsOf(step);
    if (changed.error !== undefined) {
      return ReviewCorpusPreparation.failed(
        changed.error,
        `git could not list the files ${step.review.round.range} changes`,
      );
    }
    const bundlerPaths = ReviewCorpusPreparation.bundlerPathsIn(changed.data);
    const libraryRoot = join(
      step.options.directory,
      ReviewHeadExportDirectory,
      step.review.pins.head,
    );
    const libraryPaths = [RuleTrees.rules.dir, RuleTrees.wiki.dir];
    if (step.review.pullRequest.headRepository !== step.review.pullRequest.baseRepository) {
      return ReviewCorpusPreparation.readExported({
        ...step,
        configRoot: step.review.checkout,
        decisions: [
          ...step.decisions,
          {
            kind: ReviewPreparationDecisionKind.Config,
            line:
              "config: the head comes from a fork, so this checkout's pr-workflow.config.mts is " +
              "used and the head's is never imported",
          },
          ...(bundlerPaths.length === 0
            ? []
            : [
                {
                  kind: ReviewPreparationDecisionKind.Corpus,
                  line:
                    `corpus: the head changes the bundler (${bundlerPaths.join(', ')}), and a ` +
                    "fork's scripts never run, so this checkout's bundler bundles it",
                },
              ]),
        ],
        exportedPaths: libraryPaths,
        libraryRoot,
      });
    }
    if (bundlerPaths.length === 0) {
      return ReviewCorpusPreparation.readHeadConfigured(step, { corpusDecisions: [], libraryRoot });
    }
    const sourcesApart = step.options.git.getChangedPaths({
      from: 'HEAD',
      to: step.review.pins.head,
    });
    if (sourcesApart.error !== undefined) {
      return ReviewCorpusPreparation.failed(
        sourcesApart.error,
        `git could not compare this checkout's HEAD with ${step.review.pins.head}`,
      );
    }
    const differing = ReviewCorpusPreparation.bundlerPathsIn(sourcesApart.data);
    if (differing.length === 0) {
      return ReviewCorpusPreparation.readHeadConfigured(step, {
        corpusDecisions: [
          {
            kind: ReviewPreparationDecisionKind.Corpus,
            line:
              `corpus: the round changes the bundler (${bundlerPaths.join(', ')}), and this ` +
              "checkout's bundler sources match the head's, so this checkout's bundler bundles it",
          },
        ],
        libraryRoot,
      });
    }
    return ReviewCorpusPreparation.haltedOnBundler(
      step,
      `this checkout's bundler sources differ from the head's (${differing.join(', ')})`,
    );
  }

  private static stoppedAt(
    context: ReviewCorpusStopContext,
    stop: ReviewPreparationStop,
  ): ReviewCorpusPreparation {
    return ReviewCorpusPreparation.of({
      ...context,
      outcome: { kind: ReviewPreparationOutcomeKind.Stopped, stop },
    });
  }

  public static of(state: ReviewCorpusPreparationState): ReviewCorpusPreparation {
    return new ReviewCorpusPreparation(state);
  }

  /**
   * Bundles the corpora and resolves the readers of a review whose rule selection is resolved, or
   * carries the stop its selection ended on.
   */
  public static ofSelection(selection: ReviewCorpusSelection): ReviewCorpusPreparation {
    switch (selection.kind) {
      case ReviewPreparationOutcomeKind.Ready:
        return ReviewCorpusPreparation.readBundled(selection.step, selection.context);
      case ReviewPreparationOutcomeKind.Stopped:
        return ReviewCorpusPreparation.stoppedAt(selection.context, selection.stop);
    }
  }

  public static async read(
    options: ReviewCorpusPreparationReadOptions,
  ): Promise<Result<ReviewCorpusPreparation, ReviewPreparationError>> {
    const selected = await ReviewCorpusPreparation.select(options);
    if (selected.error !== undefined) {
      return selected;
    }
    return { data: ReviewCorpusPreparation.ofSelection(selected.data) };
  }

  /**
   * Resolves a review's corpus preparation up to its rule selection, or the stop that ends it
   * first, without bundling any corpus.
   */
  public static async select(
    options: ReviewCorpusPreparationReadOptions,
  ): Promise<Result<ReviewCorpusSelection, ReviewPreparationError>> {
    switch (options.preparation.outcome.kind) {
      case ReviewPreparationOutcomeKind.Ready:
        return ReviewCorpusPreparation.readSourced({
          decisions: options.preparation.decisions,
          options,
          review: options.preparation.outcome.review,
        });
      case ReviewPreparationOutcomeKind.Stopped:
        return {
          data: ReviewCorpusPreparation.haltedAt(
            {
              classificationLines: [],
              decisions: options.preparation.decisions,
              events: options.preparation.events,
              files: [],
            },
            options.preparation.outcome.stop,
          ),
        };
    }
  }

  /**
   * Derives the library entries of the head's committed rules and the checkout's local rules, and
   * resolves the rule selection over them for the reviewed paths, or the error that ends the
   * preparation where the selection does not resolve.
   */
  public static selectedRulesOf({
    checkout,
    libraryRoot,
    presetTable,
    reviewedPaths,
    selection,
  }: ReviewCorpusPreparationSelectedRulesOfOptions): Result<
    ReviewSelectedRules,
    ReviewPreparationError
  > {
    const entries = [
      ...libraryEntries(libraryRoot, { corpora: [RuleCorpus.Committed] }),
      ...libraryEntries(checkout, { corpora: [RuleCorpus.Local] }),
    ];
    const resolved = ReviewRuleSelection.resolve({
      entries,
      input: { ...selection, presetTable },
      paths: reviewedPaths,
    });
    if (resolved.error !== undefined) {
      return ReviewCorpusPreparation.failed(resolved.error, 'the rule selection did not resolve');
    }
    return { data: { entries, selection: resolved.data } };
  }

  /**
   * Writes the preparation's own files under a directory, then each corpus plan to its reader's
   * directory there, stopping at the first plan whose write is refused and failing with its error.
   */
  public writeTo(directory: string): Result<null, ReviewCorpusPlanUnreadableError> {
    for (const { path, text } of this.#state.files) {
      const target = join(directory, path);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, text);
    }
    for (const { directory: reader, plan } of this.#plans.value) {
      const written = plan.writeTo(join(directory, reader));
      if (written.error !== undefined) {
        return written;
      }
    }
    return { data: null };
  }
}
