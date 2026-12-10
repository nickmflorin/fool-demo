import type { Result } from '@tooling/lib/errors';
import type { Subset } from '@tooling/lib/types';

import type {
  ReviewMergeState,
  ReviewModeRequest,
  ReviewPinsReadKind,
  ReviewPreparationDecisionKind,
  ReviewPreparationOutcomeKind,
  ReviewPreparationStopKind,
  ReviewRoundKind,
  ReviewRunKind,
  ReviewSliceKind,
  ReviewViewerReviewState,
} from './constants.mts';
import type { ReviewBundledCorpora } from './review-bundled-corpora.mts';
import type { ReviewCorpusPreparation } from './review-corpus-preparation.mts';
import type { ReviewPins } from './review-pins.mts';
import type { ReviewPreparation } from './review-preparation.mts';
import type { ReviewPreparedReaders } from './review-prepared-readers.mts';
import type { ReviewRound } from './review-round.mts';
import type { AgentId } from '../../../../config/generated/agent-ids.mts';
import type {
  ReviewLensMode,
  ReviewMode,
} from '../../../../config/pull-requests/review-invocation.mts';
import type { ReviewProcedureEvent } from '../../../../config/pull-requests/review-procedure-events.mts';
import type { ReviewReader } from '../../../../config/review-selection.mts';
import type { ReviewCorpusKind } from '../../../../config/rules.mts';
import type {
  LiveSessions,
  LiveSessionsUnreadableError,
  StreamOutcome,
} from '../../../claude/index.mts';
import type { MergeBaseOptions, RevisionRange } from '../../../rebase/types.mts';
import type { ILibraryRule, ReviewCorpusPlan, ReviewRuleSelection } from '../../../rules/index.mts';
import type { ReviewedPaths } from '../../../rules/selection/reviewing/review.mts';
import type { ReviewChunkRange } from '../../../rules/selection/reviewing/types.mts';
import type {
  IOpenPullRequestsClient,
  IPullRequestStreamSurveyGit,
  IPullRequestStreamSurveyRepository,
} from '../../pull-requests/index.mts';
import type { GitHubRepository } from '../../types.mts';
import type { InterdiffOptions, InterdiffRead } from '../base-change/index.mts';
import type {
  ResolvedReviewChecks,
  ReviewCheckChoices,
  ReviewConfigRequest,
  ReviewPresetTable,
  ReviewRunChoices,
} from '../classifications/index.mts';
import type {
  IReviewChangedFilesGit,
  IReviewFileClassifications,
  IReviewRangeClassifications,
  ReviewClassificationEvent,
} from '../file-classification/index.mts';
import type { CommitsSinceInput } from '../re-review/index.mts';
import type { DateTime } from 'luxon';

/**
 * Defines the GitHub repository a review's preparation sends its requests to.
 */
export interface ReviewRepositoryCoordinates {
  readonly owner: string;
  readonly repo: string;
}

/**
 * Defines the pull request a review's preparation reads from GitHub.
 */
export interface ReviewPullRequestCoordinates extends ReviewRepositoryCoordinates {
  readonly pullRequest: number;
}

/**
 * Defines the repository and the two commits whose comparison
 * {@link IReviewPreparationGitHub.getCommitsSince} reads.
 */
export interface ReviewCommitsSinceOptions extends ReviewRepositoryCoordinates {
  readonly base: string;
  readonly head: string;
}

/**
 * Describes the facts of a pull request that a review's preparation reads from GitHub.
 */
export interface ReviewPullRequestSummary {
  readonly author: string;
  readonly baseRef: string;
  readonly baseRepository: string;
  readonly headRef: string;
  /**
   * The repository the head comes from, or `null` where its fork was deleted.
   */
  readonly headRepository: null | string;
  readonly headSha: string;
  readonly isDraft: boolean;
  readonly isOpen: boolean;
  readonly labels: readonly string[];
  /**
   * The merge state GitHub reports for the pull request against its base.
   */
  readonly mergeState: ReviewMergeState;
  readonly number: number;
  readonly title: string;
}

/**
 * Describes a review on the pull request, as GitHub reports it to the viewer.
 */
export interface ReviewViewerReview {
  readonly commitSha: null | string;
  readonly id: number;
  readonly state: ReviewViewerReviewState;
  readonly submittedAt: null | string;
}

/**
 * Describes the signed-in viewer and the reviews GitHub reports on the pull request.
 */
export interface ReviewViewerState {
  readonly reviews: readonly ReviewViewerReview[];
  readonly viewer: string;
}

/**
 * Defines the base and the head that {@link IReviewPreparationGit.trialMerge} merges on trial.
 */
export interface ReviewTrialMergeOptions {
  readonly base: string;
  readonly head: string;
}

/**
 * Defines the result of merging a pull request's head into its base on trial.
 */
export interface ReviewTrialMerge {
  readonly clean: boolean;
  /**
   * The paths the trial merge left in conflict.
   */
  readonly paths: readonly string[];
}

/**
 * Defines the git operations a review's preparation asks of a checkout before its corpora are
 * read.
 */
export interface IReviewPreparationGit extends IPullRequestStreamSurveyGit {
  fetchOriginRefs(refspecs: readonly string[]): Result<null, Error>;
  getCommitId(ref: string): Result<string, Error>;
  getInterdiff(options: InterdiffOptions): Result<InterdiffRead, Error>;
  getMergeBase(options: MergeBaseOptions): Result<string, Error>;
  getOriginGitHubRepository(): GitHubRepository | null;
  trialMerge(options: ReviewTrialMergeOptions): Result<ReviewTrialMerge, Error>;
}

/**
 * Defines the GitHub reads a review's preparation makes.
 */
export interface IReviewPreparationGitHub extends IOpenPullRequestsClient {
  getCommitsSince(options: ReviewCommitsSinceOptions): Result<CommitsSinceInput, Error>;
  getPullRequestSummary(
    options: ReviewPullRequestCoordinates,
  ): Result<ReviewPullRequestSummary, Error>;
  getReviewState(options: ReviewPullRequestCoordinates): Result<ReviewViewerState, Error>;
}

/**
 * Defines the parts of the process environment a review's preparation reads.
 */
export interface ReviewPreparationEnvironment {
  /**
   * The home directory the live sessions are read under.
   */
  readonly home: string;
  /**
   * The identifier of the session that runs the preparation.
   */
  readonly sessionId: string;
}

/**
 * Defines what {@link ReviewPreparation.read} takes to prepare a pull request's review.
 */
export interface ReviewPreparationReadOptions {
  readonly environment: ReviewPreparationEnvironment;
  readonly git: IReviewPreparationGit;
  readonly github: IReviewPreparationGitHub;
  /**
   * The mode the invocation asked for, which the pull request's authorship may override.
   */
  readonly mode: ReviewModeRequest;
  readonly now: DateTime<true>;
  /**
   * The number of the pull request to prepare.
   */
  readonly number: number;
  readonly readLiveSessions: (home: string) => Result<LiveSessions, LiveSessionsUnreadableError>;
  readonly repository: IPullRequestStreamSurveyRepository;
  /**
   * The root of the checkout the preparation runs in.
   */
  readonly root: string;
}

/**
 * Defines the stop that ends a review's preparation, with the line that reports it.
 */
export interface ReviewPreparationStop {
  readonly kind: ReviewPreparationStopKind;
  readonly line: string;
}

/**
 * Defines the review procedure events a review's preparation can record: the classification of
 * the round's files, and the findings that make a conditional reference of the `pr-reviewing` skill
 * due.
 */
export type ReviewPreparationEvent =
  | ReviewClassificationEvent
  | Subset<
      ReviewProcedureEvent,
      | typeof ReviewProcedureEvent.CeilingReached
      | typeof ReviewProcedureEvent.CheckoutElsewhere
      | typeof ReviewProcedureEvent.EarlierRound
      | typeof ReviewProcedureEvent.PendingReview
    >;

/**
 * Defines one decision a review's preparation made, with the line that reports it.
 */
export interface ReviewPreparationDecision {
  readonly kind: ReviewPreparationDecisionKind;
  readonly line: string;
}

/**
 * Defines the mode a review's preparation chose, with the line that reports why.
 */
export interface ReviewModeChoice {
  readonly line: string;
  readonly mode: ReviewMode;
}

/**
 * Defines a pull request's review once its preparation is ready.
 */
export interface PreparedReview {
  /**
   * The root of the checkout the review runs from.
   */
  readonly checkout: string;
  readonly mode: ReviewMode;
  readonly pins: ReviewPins;
  readonly pullRequest: ReviewPullRequestSummary;
  readonly round: ReviewRound;
}

/**
 * Defines the end of a review's preparation: the review it made ready, or the stop that ended it.
 */
export type ReviewPreparationOutcome =
  | {
      readonly kind: typeof ReviewPreparationOutcomeKind.Ready;
      readonly review: PreparedReview;
      readonly stop?: never;
    }
  | {
      readonly kind: typeof ReviewPreparationOutcomeKind.Stopped;
      readonly review?: never;
      readonly stop: ReviewPreparationStop;
    };

/**
 * Defines the state a {@link ReviewPreparation} is built over.
 */
export interface ReviewPreparationState {
  readonly decisions: readonly ReviewPreparationDecision[];
  readonly outcome: ReviewPreparationOutcome;
}

/**
 * Defines the inputs every step of a review's preparation reads once the pull request is known.
 */
export interface ReviewPreparationContext {
  readonly coordinates: ReviewPullRequestCoordinates;
  readonly options: ReviewPreparationReadOptions;
  readonly pullRequest: ReviewPullRequestSummary;
  readonly viewerState: ReviewViewerState;
}

/**
 * Defines the part of a {@link ReviewPreparationContext} that names who opened the pull request
 * and who reviews it.
 */
export type ReviewPreparationParticipants = Pick<
  ReviewPreparationContext,
  'pullRequest' | 'viewerState'
>;

/**
 * Defines a review's preparation once its mode and the session holding the pull request are
 * resolved.
 */
export interface ReviewPreparationStep extends ReviewPreparationContext {
  readonly decisions: readonly ReviewPreparationDecision[];
  readonly holder: StreamOutcome;
  readonly mode: ReviewMode;
}

/**
 * Defines a review's preparation once its head and base are pinned.
 */
export interface ReviewPreparationPinnedStep extends ReviewPreparationStep {
  readonly pins: ReviewPins;
}

/**
 * Defines a review's preparation once its round is resolved.
 */
export interface ReviewPreparationRoundStep extends ReviewPreparationPinnedStep {
  readonly round: ReviewRound;
}

/**
 * Defines the commits and the refs a {@link ReviewPins} is built over.
 */
export interface ReviewPinsInput {
  readonly baseRef: string;
  readonly baseTip: string;
  readonly head: string;
  readonly mergeBase: string;
  readonly number: number;
}

/**
 * Defines what {@link ReviewPins.read} takes to fetch and pin a pull request's head.
 */
export interface ReviewPinsReadOptions {
  /**
   * The name of the pull request's base branch.
   */
  readonly base: string;
  readonly git: IReviewPreparationGit;
  /**
   * The head commit GitHub reported, which the fetched head must match.
   */
  readonly head: string;
  readonly number: number;
}

/**
 * Defines the result of pinning a pull request's head: the pins, or the commit the head moved to
 * after GitHub reported it.
 */
export type ReviewPinsRead =
  | {
      readonly fetched: string;
      readonly kind: typeof ReviewPinsReadKind.Moved;
      readonly pins?: never;
    }
  | {
      readonly fetched?: never;
      readonly kind: typeof ReviewPinsReadKind.Pinned;
      readonly pins: ReviewPins;
    };

/**
 * Defines the facts a {@link ReviewRound} is resolved from, which differ by the kind of round.
 */
export type ReviewRoundFacts =
  | {
      readonly commits: number;
      readonly kind: typeof ReviewRoundKind.FollowUp;
      readonly lastReviewed: string;
      readonly paths?: never;
      readonly unformed?: never;
    }
  | {
      readonly commits?: never;
      readonly kind: typeof ReviewRoundKind.First;
      readonly lastReviewed?: never;
      readonly paths?: never;
      readonly unformed?: never;
    }
  | {
      readonly commits?: never;
      readonly kind: typeof ReviewRoundKind.Rewritten;
      readonly lastReviewed: string;
      readonly paths: readonly string[];
      readonly unformed?: never;
    }
  | {
      readonly commits?: never;
      readonly kind: typeof ReviewRoundKind.Unformed;
      readonly lastReviewed: string;
      readonly paths?: never;
      readonly unformed: string;
    };

/**
 * Defines what a {@link ReviewRound} is built over.
 */
export interface ReviewRoundOptions {
  readonly facts: ReviewRoundFacts;
  readonly pins: ReviewPins;
}

/**
 * Defines what {@link ReviewRound.read} takes to resolve the round a pinned head is due.
 */
export interface ReviewRoundReadOptions {
  readonly coordinates: ReviewRepositoryCoordinates;
  readonly git: IReviewPreparationGit;
  readonly github: IReviewPreparationGitHub;
  readonly pins: ReviewPins;
  readonly reviews: readonly ReviewViewerReview[];
}

/**
 * Defines what resolving a rewritten round takes beyond a {@link ReviewRoundReadOptions}.
 */
export interface ReviewRewrittenRoundReadOptions extends ReviewRoundReadOptions {
  /**
   * The commit the latest submitted review was left on.
   */
  readonly lastReviewed: string;
}

/**
 * Defines the result of resolving a review's round: the round, or the commit since which a rebase
 * alone changed no file's patch.
 */
export type ReviewRoundRead =
  | { readonly rebasedSince: string; readonly round?: never }
  | { readonly rebasedSince?: never; readonly round: ReviewRound };

/**
 * Defines the state of each review check that a reader's prompt reports.
 */
export interface ReviewPromptChecks {
  readonly correctness: boolean;
  readonly lenses: ReviewLensMode;
  readonly refutation: boolean;
  readonly rules: boolean;
}

/**
 * Defines the lists of test files a reader's prompt carries.
 */
export interface ReviewPromptFileLists {
  readonly correctnessTests: readonly string[];
  readonly lensesTests: readonly string[];
  readonly rulesTests: readonly string[];
}

/**
 * Defines what a {@link ReviewReaderPrompts} composes each reader's prompt from.
 */
export interface ReviewReaderPromptsOptions {
  /**
   * The path of the file listing the changed files the review reads, which a prompt names in place
   * of the list.
   */
  readonly changedFilesPath: string;
  readonly checks: ReviewPromptChecks;
  readonly files: ReviewPromptFileLists;
  /**
   * The selection options the invocation named, each an entry of the prompt's options line.
   */
  readonly options: readonly string[];
  readonly review: PreparedReview;
}

/**
 * Defines a notes file a lead reader's prompt names, with the count of notes it holds.
 */
export interface ReviewNotesFile {
  readonly count: number;
  readonly path: string;
}

/**
 * Defines the corpus the lead reader's prompt names, with the name the lead is dispatched under.
 */
export interface LeadPromptCorpus {
  readonly directory: string;
  readonly focus: null | ReviewChunkRange;
  readonly notes: null | ReviewNotesFile;
  readonly reader: string;
  readonly rules: null | ReviewChunkRange;
}

/**
 * Defines the corpus the tests reader's prompt names.
 */
export interface TestsPromptCorpus {
  readonly directory: string;
  readonly focusFiles: readonly string[];
  readonly rules: null | ReviewChunkRange;
}

/**
 * Defines the paths of a commit that {@link IReviewCorpusGit.exportPaths} writes under a
 * directory.
 */
export interface ReviewPathsExportOptions {
  readonly commit: string;
  readonly directory: string;
  readonly paths: readonly string[];
}

/**
 * Defines the git operations a review's preparation asks of a checkout while it prepares the
 * corpora.
 */
export interface IReviewCorpusGit extends IReviewChangedFilesGit {
  exportPaths(options: ReviewPathsExportOptions): Result<null, Error>;
  getChangedPaths(range: RevisionRange): Result<readonly string[], Error>;
}

/**
 * Defines the rule selection an invocation named, where a list left out was not named.
 */
export interface ReviewSelectionLists {
  readonly exclude?: readonly string[];
  readonly include?: readonly string[];
  readonly presets?: readonly string[];
}

/**
 * Defines what {@link ReviewCorpusPreparation.read} takes to prepare the corpora and the readers
 * of a review.
 */
export interface ReviewCorpusPreparationReadOptions {
  readonly choices: ReviewCheckChoices;
  readonly config: ReviewConfigRequest;
  /**
   * The directory the review's corpora and files are prepared under.
   */
  readonly directory: string;
  /**
   * The choice to go on past an unresolved check setting rather than stop.
   */
  readonly fallBack: boolean;
  readonly git: IReviewCorpusGit;
  readonly preparation: ReviewPreparation;
  readonly selection: ReviewSelectionLists;
}

/**
 * Defines a file a review's preparation writes, by its path under the output directory.
 */
export interface ReviewPreparationFile {
  readonly path: string;
  readonly text: string;
}

/**
 * Defines a reader a review dispatches as an agent.
 */
export interface PreparedReviewReader {
  readonly agent: AgentId;
  readonly name: string;
  readonly prompt: string;
}

/**
 * Defines the corpus kinds a review bundles for each reader.
 */
export type ReviewBundledCorpusKind = Subset<
  ReviewCorpusKind,
  typeof ReviewCorpusKind.Focus | typeof ReviewCorpusKind.Rules
>;

/**
 * Defines a reader's planned corpus of each bundled kind, `null` where none is planned.
 */
export type ReviewReaderCorpora = Record<ReviewBundledCorpusKind, null | ReviewCorpusPlan>;

/**
 * Defines the bundled corpora of each reader of a review.
 */
export type ReviewCorpora = Record<ReviewReader, ReviewReaderCorpora>;

/**
 * Defines the end of a review's corpus preparation: the bundled corpora with the readers to
 * dispatch, or the stop that ended it.
 */
export type ReviewCorpusOutcome =
  | {
      readonly bundled: ReviewBundledCorpora;
      readonly kind: typeof ReviewPreparationOutcomeKind.Ready;
      readonly readers: readonly PreparedReviewReader[];
      readonly stop?: never;
    }
  | {
      readonly bundled?: never;
      readonly kind: typeof ReviewPreparationOutcomeKind.Stopped;
      readonly readers?: never;
      readonly stop: ReviewPreparationStop;
    };

/**
 * Defines the state a {@link ReviewCorpusPreparation} is built over.
 */
export interface ReviewCorpusPreparationState {
  /**
   * The lines that summarize how the round's files were classified.
   */
  readonly classificationLines: readonly string[];
  readonly decisions: readonly ReviewPreparationDecision[];
  readonly events: readonly ReviewPreparationEvent[];
  /**
   * The files the preparation writes, apart from the files of its corpus plans.
   */
  readonly files: readonly ReviewPreparationFile[];
  readonly outcome: ReviewCorpusOutcome;
}

/**
 * Defines a ready review at the start of its corpus preparation.
 */
export interface ReviewCorpusStep {
  readonly decisions: readonly ReviewPreparationDecision[];
  readonly options: ReviewCorpusPreparationReadOptions;
  readonly review: PreparedReview;
}

/**
 * Defines a review's corpus preparation once it knows where the rule library and the review
 * config are read from.
 */
export interface ReviewCorpusSourcedStep extends ReviewCorpusStep {
  /**
   * The directory the review config is loaded from.
   */
  readonly configRoot: string;
  /**
   * The paths exported from the head into the library root.
   */
  readonly exportedPaths: readonly string[];
  /**
   * The directory the head's rule library is exported into.
   */
  readonly libraryRoot: string;
}

/**
 * Defines a review's corpus preparation once the round's files are classified.
 */
export interface ReviewCorpusClassifiedStep extends ReviewCorpusSourcedStep {
  readonly checks: ResolvedReviewChecks;
  readonly classified: IReviewRangeClassifications;
  readonly files: readonly ReviewPreparationFile[];
  /**
   * The presets the rule selection resolves against, none where the invocation names no preset.
   */
  readonly presetTable: ReviewPresetTable;
}

/**
 * Defines a review's corpus preparation once its rule selection is resolved.
 */
export interface ReviewCorpusSelectedStep extends ReviewCorpusClassifiedStep {
  /**
   * The committed rules of the head's library and the local rules of the checkout.
   */
  readonly entries: readonly ILibraryRule[];
  readonly selection: ReviewRuleSelection;
}

/**
 * Defines what a corpus preparation reports and writes besides its outcome, whether it stops or
 * goes on.
 */
export type ReviewCorpusStopContext = Omit<ReviewCorpusPreparationState, 'outcome'>;

/**
 * Defines the end of a review's corpus preparation up to its rule selection: the selected step, or
 * the stop that ended it first, each with what the preparation reports and writes so far.
 */
export type ReviewCorpusSelection =
  | {
      readonly context: ReviewCorpusStopContext;
      readonly kind: typeof ReviewPreparationOutcomeKind.Ready;
      readonly step: ReviewCorpusSelectedStep;
      readonly stop?: never;
    }
  | {
      readonly context: ReviewCorpusStopContext;
      readonly kind: typeof ReviewPreparationOutcomeKind.Stopped;
      readonly step?: never;
      readonly stop: ReviewPreparationStop;
    };

/**
 * Defines how the slice readers of one corpus plan are placed and prompted.
 */
export interface ReviewSliceReadersOptions {
  readonly directory: string;
  readonly kind: ReviewSliceKind;
  /**
   * The name of the plan's lead reader, which is never dispatched as a slice reader.
   */
  readonly lead: string;
}

/**
 * Defines what a {@link ReviewPreparedReaders} resolves a review's readers from.
 */
export interface ReviewPreparedReadersSource {
  readonly checks: ResolvedReviewChecks;
  readonly classifications: IReviewFileClassifications;
  readonly corpora: ReviewCorpora;
  readonly directory: string;
  readonly review: PreparedReview;
  readonly selection: ReviewSelectionLists;
}

/**
 * Defines a corpus plan with the reader directory it is written under.
 */
export interface ReviewPreparedPlan {
  readonly directory: string;
  readonly plan: ReviewCorpusPlan;
}

/**
 * Defines the reader and the corpus kind a corpus plan is made for.
 */
export interface ReviewCorpusPlanRequest {
  readonly corpus: ReviewBundledCorpusKind;
  readonly reader: ReviewReader;
}

/**
 * Defines the library entries and the rule selection that a review's rules are resolved to.
 */
export type ReviewSelectedRules = Pick<ReviewCorpusSelectedStep, 'entries' | 'selection'>;

/**
 * Defines what {@link ReviewCorpusPreparation.selectedRulesOf} takes to resolve the rule selection
 * of a review's reviewed paths.
 */
export interface ReviewCorpusPreparationSelectedRulesOfOptions {
  readonly checkout: string;
  readonly libraryRoot: string;
  readonly presetTable: ReviewPresetTable;
  readonly reviewedPaths: ReviewedPaths;
  readonly selection: ReviewSelectionLists;
}

/**
 * Defines the fields that planning a review's corpus needs, so that a caller without a
 * {@link ReviewPreparation} can build one.
 */
export type ReviewCorpusPlanStep = Pick<
  ReviewCorpusSelectedStep,
  'checks' | 'classified' | 'entries' | 'libraryRoot' | 'selection'
>;

/**
 * Defines the question whether the rules plan still fits the reader ceiling once the given paths
 * are cut from the review.
 */
export type ReviewRulesFit = (cutPaths: readonly string[]) => boolean;

/**
 * Defines the corpus a slice reader's prompt names, for the one pull request the reader serves.
 */
export interface SlicePromptCorpus {
  readonly directory: string;
  readonly kind: ReviewSliceKind;
  readonly reader: string;
  readonly rules: null | ReviewChunkRange;
}

/**
 * Defines a pull request of a run, with its review's preparation.
 */
export interface ReviewRunMember {
  readonly number: number;
  readonly preparation: ReviewPreparation;
}

/**
 * Defines what {@link ReviewRunPreparation.read} takes to prepare the reviews of a run.
 */
export interface ReviewRunPreparationReadOptions extends Omit<
  ReviewCorpusPreparationReadOptions,
  'choices' | 'directory' | 'preparation'
> {
  readonly choices: ReviewRunChoices;
  /**
   * The output directory of the run, which holds each pull request's directory and the run's own.
   */
  readonly directory: string;
  readonly members: readonly ReviewRunMember[];
}

/**
 * Defines a pull request of a run once its corpus preparation has reached its rule selection or
 * stopped.
 */
export interface ReviewRunSelectedMember {
  readonly directory: string;
  readonly number: number;
  readonly selection: ReviewCorpusSelection;
}

/**
 * Defines a pull request of a run with the corpus preparation written to its directory.
 */
export interface ReviewRunMemberCorpus {
  readonly corpus: ReviewCorpusPreparation;
  readonly directory: string;
  readonly number: number;
}

/**
 * Defines a pull request of a run that is left to review, with its focus corpora planned.
 */
export interface ReviewRunCandidate {
  readonly context: ReviewCorpusStopContext;
  readonly directory: string;
  readonly focus: ReviewBundledCorpora;
  readonly number: number;
  readonly step: ReviewCorpusSelectedStep;
}

/**
 * Defines where a pull request of a run is placed: among those left to review, or among those
 * reported as stopped.
 */
export type ReviewRunPlacement =
  | {
      readonly candidate: ReviewRunCandidate;
      readonly kind: typeof ReviewPreparationOutcomeKind.Ready;
      readonly member?: never;
    }
  | {
      readonly candidate?: never;
      readonly kind: typeof ReviewPreparationOutcomeKind.Stopped;
      readonly member: ReviewRunMemberCorpus;
    };

/**
 * Defines a pull request reviewed together with the others of its run, with the readers its own
 * review resolves.
 */
export interface ReviewRunJoinedMember {
  readonly directory: string;
  readonly number: number;
  readonly readers: ReviewPreparedReaders;
  readonly step: ReviewCorpusSelectedStep;
}

/**
 * Defines the rules corpus a run plans for each reader, `null` where none is planned.
 */
export type ReviewRunPlans = Record<ReviewReader, null | ReviewCorpusPlan>;

/**
 * Defines the pull requests and the reader a run's rules corpus is planned for.
 */
export interface ReviewRunPlanRequest {
  readonly joined: readonly ReviewRunJoinedMember[];
  readonly reader: ReviewReader;
}

/**
 * Defines the end of a run's preparation, which turns on how many of its pull requests are left to
 * review and, where two or more are, on whether their shared plan passed a ceiling.
 */
export type ReviewRunOutcome =
  | {
      readonly joined: readonly ReviewRunJoinedMember[];
      readonly kind: typeof ReviewRunKind.Joined;
      readonly number?: never;
      readonly plans: ReviewRunPlans;
      readonly stop?: never;
    }
  | {
      readonly joined: readonly ReviewRunJoinedMember[];
      readonly kind: typeof ReviewRunKind.JoinedStopped;
      readonly number?: never;
      readonly plans?: never;
      readonly stop: ReviewPreparationStop;
    }
  | {
      readonly joined?: never;
      readonly kind: typeof ReviewRunKind.Alone;
      readonly number: number;
      readonly plans?: never;
      readonly stop?: never;
    }
  | {
      readonly joined?: never;
      readonly kind: typeof ReviewRunKind.Empty;
      readonly number?: never;
      readonly plans?: never;
      readonly stop?: never;
    };

/**
 * Defines the state a {@link ReviewRunPreparation} is built over.
 */
export interface ReviewRunPreparationState {
  readonly choices: ReviewRunChoices;
  readonly directory: string;
  readonly members: readonly ReviewRunMemberCorpus[];
  readonly outcome: ReviewRunOutcome;
  readonly selection: ReviewSelectionLists;
}

/**
 * Defines what a {@link ReviewRunPreparedReaders} resolves a run's readers from.
 */
export interface ReviewRunPreparedReadersSource {
  readonly directory: string;
  readonly joined: readonly ReviewRunJoinedMember[];
  readonly plans: ReviewRunPlans;
  readonly selection: ReviewSelectionLists;
}

/**
 * Defines how the slice readers of a run's corpus plan are placed and prompted.
 */
export interface ReviewRunSliceReadersOptions extends Omit<ReviewSliceReadersOptions, 'lead'> {
  /**
   * The names of the plan's lead readers, none of which is dispatched as a slice reader.
   */
  readonly leads: ReadonlySet<string>;
}

/**
 * Defines a pull request a run's shared reader serves, with the readers its own review resolves.
 */
export interface ReviewRunPromptMember {
  readonly number: number;
  readonly readers: ReviewPreparedReaders;
}

/**
 * Defines what a {@link ReviewRunReaderPrompts} composes a shared reader's prompt from.
 */
export interface ReviewRunReaderPromptsOptions {
  readonly members: readonly ReviewRunPromptMember[];
  /**
   * The selection options the invocation named, each an entry of the prompt's options line.
   */
  readonly options: readonly string[];
}

/**
 * Defines the corpus a run's slice reader's prompt names, with the pull requests the reader serves.
 */
export interface ReviewRunSlicePromptCorpus extends SlicePromptCorpus {
  readonly pullRequests: readonly number[];
}

/**
 * Defines the corpus a run's tests reader's prompt names, with the pull requests the reader serves.
 */
export interface ReviewRunTestsPromptCorpus extends Omit<TestsPromptCorpus, 'focusFiles'> {
  readonly pullRequests: readonly number[];
}
