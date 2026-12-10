import { z } from 'zod';

import type { ReviewCorpusReaderName } from './selection/reviewing/types.mts';
import type { SeverityDeclaration } from './types.mts';

import { AgentModel } from '../../config/agents.mts';
import {
  ReviewCorpusKind,
  ReviewCorpusLeadReader,
  ReviewCorpusSlicePrefix,
  ReviewCorpusTestsReader,
  ReviewCorpusTestsSlicePrefix,
  ReviewedFileKind,
  RuleFrontMatterKey,
  RuleSeverityBandKey,
  SeverityKind,
} from '../../config/rules.mts';

const SeverityBandSchema = z.object({
  [RuleSeverityBandKey.Max]: z.coerce.string().optional(),
  [RuleSeverityBandKey.Min]: z.coerce.string().optional(),
  [RuleSeverityBandKey.When]: z.array(z.string()).default([]),
});

const severityBandsOf = (
  bands: readonly z.infer<typeof SeverityBandSchema>[],
): SeverityDeclaration => ({
  bands: bands.map(({ max, min, when }) => ({ max: max ?? null, min: min ?? null, when })),
  kind: SeverityKind.Bands,
});

const SeveritySchema = z
  .union([
    z.string().transform((rung): SeverityDeclaration => ({ kind: SeverityKind.Rung, rung })),
    z.array(SeverityBandSchema).transform(severityBandsOf),
    SeverityBandSchema.transform(band => severityBandsOf([band])),
  ])
  .optional();

const PathListSchema = z
  .union([z.string(), z.array(z.string())])
  .transform(paths => (typeof paths === 'string' ? [paths] : paths))
  .optional();

/**
 * Defines the file kinds a rule's review entry names in `on`, as the YAML parser returns them.
 */
export const ReviewedOnSchema = z
  .array(z.nativeEnum(ReviewedFileKind))
  .min(1, { message: `A review entry's "${RuleFrontMatterKey.On}" names no file kind.` })
  .refine(kinds => new Set(kinds).size === kinds.length, {
    message: `A review entry's "${RuleFrontMatterKey.On}" names a file kind more than once.`,
  })
  .readonly();

const NestedReviewSchema = z.object({
  [RuleFrontMatterKey.Classifications]: z.array(z.string()).default([]),
  [RuleFrontMatterKey.GroundedIn]: PathListSchema,
  [RuleFrontMatterKey.On]: ReviewedOnSchema.optional(),
  [RuleFrontMatterKey.Reviewers]: z.array(z.string()).optional(),
  [RuleFrontMatterKey.Severity]: SeveritySchema,
});

/**
 * Defines the review facts of a rule's frontmatter as the YAML parser returns them, in either the
 * nested `review` object or the legacy top-level shape.
 *
 * Every local rule keeps the legacy shape permanently, with `review` as a list beside top-level
 * `severity` and `grounded-in`, so the schema parses both rather than the nested one alone.
 */
export const RuleReviewFrontMatterSchema = z.object({
  [RuleFrontMatterKey.GroundedIn]: PathListSchema,
  [RuleFrontMatterKey.Review]: z.union([z.array(z.string()), NestedReviewSchema]).optional(),
  [RuleFrontMatterKey.Severity]: SeveritySchema,
});

export type RuleReviewFrontMatter = z.infer<typeof RuleReviewFrontMatterSchema>;

/**
 * Defines the review facts of a rule's frontmatter as the YAML parser returns them, where the
 * `review` key must be the nested mapping.
 */
export const NestedRuleReviewFrontMatterSchema = RuleReviewFrontMatterSchema.extend({
  [RuleFrontMatterKey.Review]: NestedReviewSchema,
});

/**
 * Defines the `sources` a review lens lists in its frontmatter, as the YAML parser returns them.
 */
export const LensSourcesSchema = z.object({
  sources: z.array(z.object({ url: z.string() })).default([]),
});

/**
 * Defines one line of the recorded-writes JSONL file as the replay reads it.
 *
 * A file written before `carded` existed lacks it, and one written since lacks `isRetried`, so each
 * takes a default (an empty list and false) that lets either kind of line parse. A file written
 * before `at` and `model` existed lacks both, so each defaults to null for the same reason.
 */
export const RecordedWriteSchema = z.object({
  at: z.string().nullable().default(null),
  before: z.string().nullable(),
  carded: z.array(z.string()).readonly().default([]),
  context: z.string(),
  held: z.array(z.string()).readonly(),
  input: z.unknown(),
  isRetried: z.boolean().default(false),
  isSubagent: z.boolean(),
  line: z.number(),
  model: z.nativeEnum(AgentModel).nullable().default(null),
  read: z.array(z.string()).readonly(),
  repoPath: z.string(),
  tool: z.string(),
  transcript: z.string(),
});

export type RecordedWriteSource = z.infer<typeof RecordedWriteSchema>;

/**
 * Defines one proposed detector for a rule, as a proposals file stores it.
 *
 * The shape follows the proposals format of the hand-run audit, so that audit's files replay
 * unchanged.
 */
export const GateProposalSchema = z.object({
  flags: z.string().optional(),
  id: z.string(),
  pathPattern: z.string().optional(),
  pattern: z.string(),
  stem: z.string(),
  writeIsCreate: z.boolean().optional(),
});

export type GateProposalSource = z.infer<typeof GateProposalSchema>;

export const GateProposalsSchema = z.array(GateProposalSchema);

const ReviewCorpusReaderNamePattern = new RegExp(
  `^(?:${ReviewCorpusLeadReader}|${ReviewCorpusTestsReader}|` +
    `(?:${ReviewCorpusLeadReader}-|${ReviewCorpusSlicePrefix}|${ReviewCorpusTestsSlicePrefix})` +
    '[1-9]\\d*)$',
);

/**
 * Defines a review corpus's kind as a plan file or the command line names it.
 */
export const ReviewCorpusKindSchema = z.nativeEnum(ReviewCorpusKind);

/**
 * Defines a review corpus reader's name as a plan file or the command line names it: the lead
 * reader, the lead reader of one pull request in a run, numbered for that pull request, the test
 * reviewer's reader, or a slice reader of either, numbered from 1.
 */
export const ReviewCorpusReaderNameSchema = z.custom<ReviewCorpusReaderName>(
  value => typeof value === 'string' && ReviewCorpusReaderNamePattern.test(value),
);

/**
 * Defines a review corpus plan as its `<corpus>-plan.json` file stores it.
 *
 * A plan file written before `alsoRead` or `replacements` existed lacks it, so each defaults to an
 * empty list and the file still parses.
 */
export const ReviewCorpusPlanRecordSchema = z.object({
  corpus: ReviewCorpusKindSchema,
  readers: z
    .array(
      z.object({
        alsoRead: z.array(z.string()).readonly().default([]),
        files: z.array(z.string()).readonly(),
        headings: z.number().int().nonnegative(),
        name: ReviewCorpusReaderNameSchema,
        paths: z.array(z.string()).readonly().optional(),
        pathsByPullRequest: z
          .record(z.coerce.number().int().positive(), z.array(z.string()).readonly().optional())
          .readonly()
          .optional(),
        plannedAt: z.string().datetime({ offset: true }).optional(),
        pullRequests: z.array(z.number().int().positive()).readonly().optional(),
      }),
    )
    .readonly(),
  replacements: z
    .array(
      z.object({
        readers: z.array(ReviewCorpusReaderNameSchema).min(2).readonly(),
        replaced: ReviewCorpusReaderNameSchema,
      }),
    )
    .readonly()
    .default([]),
});

/**
 * Defines a run file as `rules:bundle --run` reads it: the pull requests reviewed together, each
 * path it lists relative to the file's own directory.
 */
export const ReviewCorpusRunSchema = z.object({
  members: z
    .array(
      z.object({
        classification: z.string().min(1),
        diff: z.string().min(1),
        number: z.number().int().positive(),
        testDiff: z.string().min(1).optional(),
      }),
    )
    .min(2, { message: 'A run lists two or more pull requests.' })
    .refine(members => new Set(members.map(({ number }) => number)).size === members.length, {
      message: 'A run lists a pull request more than once.',
    })
    .readonly(),
});

export type ReviewCorpusRunRecord = z.infer<typeof ReviewCorpusRunSchema>;
