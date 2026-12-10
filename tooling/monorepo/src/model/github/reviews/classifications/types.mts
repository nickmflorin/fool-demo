import type { Result } from '@tooling/lib/errors';

import type {
  LensesMode,
  RefutationSetting,
  ReviewCheck,
  ReviewCheckCellKind,
  ReviewCheckChoiceFlags,
  ReviewSettingAsk,
  TestScope,
} from './constants.mts';
import type { ReviewChecksSettings } from './review-checks-settings.mts';
import type {
  CorrectnessEffortsSchema,
  ResolvedReviewChecksSchema,
  ReviewCheckRowSchema,
  ReviewChecksConfigSchema,
  ReviewConfigSchema,
  ReviewOverridesSchema,
  ReviewParallelConfigSchema,
  ReviewPresetSchema,
  TestTriggerSchema,
} from './schemas.mts';
import type {
  ClassificationBand,
  ClassificationMode,
} from '../../../../config/classifications.mts';
import type { FeedbackSeverity } from '../../../../config/pull-requests/feedback/rating.mts';
import type { z } from 'zod';

export type ReviewPreset = z.infer<typeof ReviewPresetSchema>;

/**
 * Defines the presets a selection may name, keyed by preset name.
 */
export type ReviewPresetTable = Readonly<Partial<Record<string, ReviewPreset>>>;

export type TestTrigger = z.infer<typeof TestTriggerSchema>;

export type ReviewChecksConfig = z.infer<typeof ReviewChecksConfigSchema>;

export type ReviewCheckRow = z.infer<typeof ReviewCheckRowSchema>;

export type CorrectnessEfforts = z.infer<typeof CorrectnessEffortsSchema>;

export type ResolvedReviewChecks = z.infer<typeof ResolvedReviewChecksSchema>;

export type ReviewConfig = Omit<z.infer<typeof ReviewConfigSchema>, 'presets'> & {
  readonly presets: ReviewPresetTable;
};

export type ReviewOverrides = z.infer<typeof ReviewOverridesSchema>;

export type ReviewParallelConfig = z.infer<typeof ReviewParallelConfigSchema>;

/**
 * Defines a notice raised while loading review presets that does not stop the load.
 */
export interface ReviewConfigWarning {
  /**
   * The underlying error behind the notice, where there is one.
   */
  readonly cause?: unknown;
  /**
   * The text of the notice.
   */
  readonly message: string;
}

/**
 * Defines the review config a load produced, with the notices raised beside it.
 */
export interface LoadedReviewPresets {
  /**
   * The check settings of the committed config and of the config the local overrides leave.
   */
  readonly checks: ReviewChecksSettings;
  /**
   * The committed config with the local overrides laid over it.
   */
  readonly config: ReviewConfig;
  /**
   * The notices raised while loading.
   */
  readonly warnings: readonly ReviewConfigWarning[];
}

/**
 * Defines the function that imports a review config module from its path.
 */
export type ReviewConfigImporter = (path: string) => Promise<unknown>;

/**
 * Defines the paths and the importer a review config load takes.
 */
export interface ReviewConfigLoadOptions {
  /**
   * The path of the committed review config module.
   */
  readonly committedPath: string;
  /**
   * The importer that loads a module from a path.
   */
  readonly importModule: ReviewConfigImporter;
  /**
   * Whether the caller named the local path itself rather than taking the default.
   *
   * A named file that is missing raises a warning, because it is a mistake, where the default local
   * path is routinely absent.
   */
  readonly localNamedExplicitly: boolean;
  /**
   * The path of the local review config module, which overrides or adds presets.
   */
  readonly localPath: string;
}

/**
 * Defines a source of the local review config that names its path outright.
 */
export interface ReviewLocalConfigPath extends Pick<
  ReviewConfigLoadOptions,
  'localNamedExplicitly' | 'localPath'
> {
  readonly environment?: never;
  readonly mainCheckoutRoot?: never;
}

/**
 * Defines a source of the local review config that leaves its path to the environment and the main
 * checkout.
 */
export interface ReviewCheckoutLocalConfig {
  /**
   * The environment, whose {@link LocalPrWorkflowConfigEnvironmentVariable} names the local review
   * config in place of the default path.
   */
  readonly environment: Readonly<Partial<Record<string, string>>>;
  readonly localNamedExplicitly?: never;
  readonly localPath?: never;
  /**
   * The root of the main checkout, or null where this checkout is the main one.
   */
  readonly mainCheckoutRoot: null | string;
}

/**
 * Defines how a review config load locates the local review config.
 */
export type ReviewLocalConfigSource = ReviewCheckoutLocalConfig | ReviewLocalConfigPath;

/**
 * Defines what a caller supplies to load a checkout's review config.
 */
export type ReviewConfigRequest = Pick<ReviewConfigLoadOptions, 'importModule'> &
  ReviewLocalConfigSource;

/**
 * Defines a deferred load of the review presets.
 */
export type ReviewPresetsLoad<Failure extends Error> = () => Promise<
  Result<LoadedReviewPresets, Failure>
>;

/**
 * Widens a setting's value with the two ways a source leaves it unsettled: absent, or left to be
 * chosen for each review.
 */
export type Settable<Value> = typeof ReviewSettingAsk | undefined | Value;

/**
 * Defines the shape of the review check settings, with the value each kind of setting holds left to
 * the type parameters.
 */
export interface CheckGrid<Run, Tests, Mode, Refutation> {
  readonly correctness: { readonly run: Run; readonly tests: Tests };
  readonly lenses: { readonly mode: Mode; readonly run: Run; readonly tests: Tests };
  readonly refutation: Refutation;
  readonly rules: { readonly run: Run; readonly tests: Tests };
}

/**
 * Defines the review check settings one source supplies, any of which the source may leave
 * unsettled.
 */
export type CheckLayer = CheckGrid<
  Settable<boolean>,
  Settable<TestScope>,
  Settable<LensesMode>,
  Settable<boolean>
> & { readonly correctness: { readonly effort?: CorrectnessEfforts } };

/**
 * Defines one setting of the review checks, named by the check it belongs to.
 */
export type ReviewCheckCell =
  | { readonly cell: typeof ReviewCheckCellKind.Mode; readonly check: typeof ReviewCheck.Lenses }
  | {
      readonly cell: typeof ReviewCheckCellKind.Run | typeof ReviewCheckCellKind.Tests;
      readonly check: ReviewCheck;
    }
  | { readonly cell: typeof ReviewCheckCellKind.Value; readonly check: typeof RefutationSetting };

/**
 * Defines a review's resolved checks, with the settings that took their fallback value.
 */
export interface ReviewCheckGrid {
  readonly checks: ResolvedReviewChecks;
  /**
   * The settings the config left to be chosen that took their fallback value.
   */
  readonly fellBack: readonly ReviewCheckCell[];
}

/**
 * Defines the committed and the effective check settings a {@link ReviewChecksSettings} is
 * constructed from.
 */
export interface ReviewChecksLayers {
  readonly committed: CheckLayer;
  /**
   * The check settings of the committed config with a machine's local overrides laid over it.
   */
  readonly effective: CheckLayer;
}

/**
 * Defines the committed and the effective review configs the check settings are resolved from.
 */
export interface ReviewConfigPair {
  readonly committed: ReviewConfig;
  /**
   * The committed config with a machine's local overrides laid over it.
   */
  readonly effective: ReviewConfig;
}

/**
 * Defines the review check settings chosen for one review.
 */
export interface ReviewCheckChoices {
  readonly mode?: LensesMode;
  readonly refutation?: boolean;
  readonly run?: Partial<Record<ReviewCheck, boolean>>;
  readonly tests?: Partial<Record<ReviewCheck, TestScope>>;
}

/**
 * Defines a check option one pull request of a run may set over the run's own value.
 */
export type ReviewCheckChoiceFlag = (typeof ReviewCheckChoiceFlags)[number];

/**
 * Defines the choices a {@link ReviewRunChoices} is built from.
 */
export interface ReviewRunChoicesSource {
  /**
   * The run's own check choices, which a pull request takes for every option it does not set.
   */
  readonly defaults: ReviewCheckChoices;
  /**
   * The check options each pull request sets over the run's, keyed by pull request number.
   */
  readonly overrides?: ReadonlyMap<number, ReviewCheckChoices>;
}

/**
 * Defines the lists and preset names a caller supplies to resolve a selection, with the table the
 * preset names are looked up in.
 */
export interface ReviewSelectionInput {
  readonly exclude?: readonly string[];
  readonly include?: readonly string[];
  readonly presets?: readonly string[];
  readonly presetTable?: ReviewPresetTable;
}

/**
 * Defines one node of the classification tree as a consumer reads it.
 */
export interface IClassification<Code extends string = string> {
  /**
   * The classifications above this one, the parent first.
   */
  readonly ancestors: readonly IClassification<Code>[];
  readonly band: ClassificationBand;
  readonly code: Code;
  readonly floor: FeedbackSeverity | null;
  /**
   * Whether feedback tagged with the classification is kept off the committed-rule floor, as set on
   * the classification or inherited from its parent.
   */
  readonly holdsAgainstRuleFloor: boolean;
  readonly isDefaultExcluded: boolean;
  /**
   * Checks whether this classification lies strictly below the one with the given code, so a
   * classification never matches itself.
   */
  isDescendantOf(ancestor: Code): boolean;
  /**
   * Checks whether this classification is the one with the given code or lies below it.
   */
  isMatchedBy(selector: Code): boolean;
  readonly mode: ClassificationMode;
  readonly parent: IClassification<Code> | null;
  readonly root: IClassification<Code>;
  readonly segments: readonly string[];
}

/**
 * Defines what a feedback item offers for resolving the band that bounds its severity.
 */
export interface ClassificationBandSource {
  /**
   * The band a lens or a rule states explicitly, which no band from the tree narrows.
   */
  readonly declared?: ClassificationBand;
  /**
   * The tags of the rule the item cites, whose bands apply together when the item names no tag of
   * its own.
   */
  readonly ruleTags?: readonly string[];
  /**
   * The classification tag the item is attributed to.
   */
  readonly tag?: string;
}

/**
 * Defines the registry of classifications a rule's tags are checked against, and the order of the
 * severity rungs.
 */
export interface IClassificationRegistry<Code extends string = string> {
  bandFor(source: ClassificationBandSource): ClassificationBand | null;
  readonly classifications: readonly IClassification<Code>[];
  readonly codes: readonly Code[];
  /**
   * Compares two rungs by their place on the severity ladder, returning a negative number when
   * `lower` sits below `upper`, zero when they are the same rung and a positive number otherwise.
   */
  compareRungs(lower: FeedbackSeverity, upper: FeedbackSeverity): number;
  /**
   * Looks up the classification with the given code, or null when the registry holds none.
   */
  find(tag: string): IClassification<Code> | null;
  /**
   * Looks up the classification with the given code, throwing when the registry holds none.
   */
  get(code: Code): IClassification<Code>;
  has(tag: string): tag is Code;
  isRung(value: string): value is FeedbackSeverity;
  readonly roots: readonly IClassification<Code>[];
}
