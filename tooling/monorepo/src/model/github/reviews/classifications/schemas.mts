import { z } from 'zod';

import { DeletedTestTriggerName } from '../../../../config/review-selection.mts';

import {
  CorrectnessEffort,
  LensesMode,
  ReviewedFileContent,
  ReviewParallelMode,
  ReviewSettingAsk,
  TestScope,
} from './constants.mts';

const CodeListSchema = z.array(z.string()).readonly();

/**
 * Defines a named group of include and exclude codes, which may also name further presets.
 */
export const ReviewPresetSchema = z.strictObject({
  exclude: CodeListSchema.optional(),
  include: CodeListSchema.optional(),
  presets: CodeListSchema.optional(),
});

const PresetTableSchema = z.record(z.string(), ReviewPresetSchema);

const GlobListSchema = z.array(z.string()).readonly();

const AddedLinePatternsSchema = z.array(z.instanceof(RegExp)).readonly();

/**
 * Defines a condition on a changed test file, over its path, its added lines or both.
 */
export const TestTriggerSchema = z.union(
  [
    z.strictObject({
      addedLines: AddedLinePatternsSchema,
      paths: GlobListSchema,
    }),
    z.strictObject({
      addedLines: AddedLinePatternsSchema,
      paths: z.never().optional(),
    }),
    z.strictObject({
      addedLines: z.never().optional(),
      paths: GlobListSchema,
    }),
  ],
  { errorMap: () => ({ message: 'A trigger declares paths, addedLines or both.' }) },
);

const AskSchema = z.literal(ReviewSettingAsk);

/**
 * Defines whether a check runs, as a review config declares it.
 *
 * A config never turns a check off: it runs the check or leaves the choice to each review, so a
 * check is left out only by a decision made for one review.
 */
const RunSettingSchema = z.union([z.literal(true), AskSchema]);

const TestScopeSettingSchema = z.union([z.nativeEnum(TestScope), AskSchema]);

const LensesModeSettingSchema = z.union([z.nativeEnum(LensesMode), AskSchema]);

const RefutationSettingSchema = z.union([z.boolean(), AskSchema]);

/**
 * Defines the settings of one check, as a review config declares them.
 */
export const ReviewCheckRowSchema = z.strictObject({
  run: RunSettingSchema,
  tests: TestScopeSettingSchema,
});

const LensesRowSchema = ReviewCheckRowSchema.extend({ mode: LensesModeSettingSchema });

const CorrectnessEffortSchema = z.nativeEnum(CorrectnessEffort);

/**
 * Defines the correctness effort for each kind of production file content, as a review config
 * declares it and the files a review writes store it.
 */
export const CorrectnessEffortsSchema = z.strictObject({
  [ReviewedFileContent.Code]: CorrectnessEffortSchema,
  [ReviewedFileContent.Prose]: CorrectnessEffortSchema,
});

const CorrectnessRowSchema = ReviewCheckRowSchema.extend({ effort: CorrectnessEffortsSchema });

/**
 * Defines the review checks, as a review config declares them.
 */
export const ReviewChecksConfigSchema = z.strictObject({
  correctness: CorrectnessRowSchema,
  lenses: LensesRowSchema,
  rules: ReviewCheckRowSchema,
});

/**
 * Defines how reviews of several pull requests run at once and the caps they run under, as a
 * review config declares them.
 */
export const ReviewParallelConfigSchema = z.strictObject({
  maxSessions: z.number().int().positive(),
  maxSubagents: z.number().int().positive(),
  mode: z.nativeEnum(ReviewParallelMode),
});

const ResolvedReviewCheckRowSchema = z.strictObject({
  run: z.boolean(),
  tests: z.nativeEnum(TestScope),
});

/**
 * Defines the review checks with every setting chosen, as the files a review writes store them.
 */
export const ResolvedReviewChecksSchema = z.strictObject({
  correctness: ResolvedReviewCheckRowSchema.extend({ effort: CorrectnessEffortsSchema }),
  lenses: ResolvedReviewCheckRowSchema.extend({ mode: z.nativeEnum(LensesMode) }),
  refutation: z.boolean(),
  rules: ResolvedReviewCheckRowSchema,
});

/**
 * Defines a whole review config, as the committed module declares it and as a local file's
 * overrides leave it.
 */
export const ReviewConfigSchema = z.strictObject({
  checks: ReviewChecksConfigSchema,
  files: z.strictObject({
    deleted: z.strictObject({ reviewed: GlobListSchema }),
    formattingOnly: z.strictObject({ exclude: GlobListSchema }),
    prose: GlobListSchema,
    tests: z.strictObject({
      match: GlobListSchema,
      triggers: z
        .record(z.string(), TestTriggerSchema)
        .refine(triggers => Object.hasOwn(triggers, DeletedTestTriggerName), {
          message: `The triggers must declare '${DeletedTestTriggerName}' for deleted test files.`,
        }),
    }),
    unreviewable: GlobListSchema,
  }),
  parallel: ReviewParallelConfigSchema,
  presets: PresetTableSchema,
  refutation: RefutationSettingSchema,
});

/**
 * Defines the part of a review config a machine-local file may override.
 *
 * Every `files` key stays committed-only, so every machine reviews the same files for the same
 * reasons.
 */
export const ReviewOverridesSchema = z.strictObject({
  checks: z
    .strictObject({
      correctness: CorrectnessRowSchema.extend({ effort: CorrectnessEffortsSchema.partial() })
        .partial()
        .optional(),
      lenses: LensesRowSchema.partial().optional(),
      rules: ReviewCheckRowSchema.partial().optional(),
    })
    .optional(),
  parallel: ReviewParallelConfigSchema.partial().optional(),
  presets: PresetTableSchema.optional(),
  refutation: RefutationSettingSchema.optional(),
});

export const ReviewConfigModuleSchema = z.object({
  default: z.object({ review: ReviewConfigSchema }),
});

export const ReviewOverridesModuleSchema = z.object({
  default: z.object({ review: ReviewOverridesSchema.optional() }),
});
