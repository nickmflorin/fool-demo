import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import type { GateDraft } from '@tooling/monorepo/model';
import { ClassificationRegistry, FeedbackDraftSchema } from '@tooling/monorepo/model';

const [FindingVariant, QuestionVariant, NoteVariant] = FeedbackDraftSchema.options;

/**
 * Builds the schema that accepts one of the given codes, or nothing where there are none.
 *
 * Zod's enum takes a non-empty tuple, which a plain array of codes cannot promise.
 */
const classificationSchemaOf = <Code extends string>(codes: readonly Code[]) => {
  const firstCode = codes.at(0);
  /* istanbul ignore next -- the committed registry holds codes, so the empty case never occurs. */
  return firstCode === undefined ? z.never() : z.enum([firstCode, ...codes.slice(1)]);
};

const classifiedShapeOf = () => ({
  classification: classificationSchemaOf(ClassificationRegistry.committed.codes).optional(),
});

/**
 * Defines a feedback draft as the model emits it, before the gate sets its `sources` and its
 * `verdict`, with a classification limited to the registry's codes.
 */
export const ModelDraftSchema = z.discriminatedUnion('kind', [
  FindingVariant.omit({ sources: true, verdict: true }).extend(classifiedShapeOf()),
  QuestionVariant.omit({ sources: true, verdict: true }).extend(classifiedShapeOf()),
  NoteVariant.omit({ sources: true }),
]) satisfies z.ZodType<GateDraft, z.ZodTypeDef, unknown>;

export type ModelDraft = GateDraft;

/**
 * Defines the drafts of one review together with its summary.
 */
export const ReviewFindingsSchema = z.object({
  drafts: z.array(ModelDraftSchema).max(50),
  summary: z.string().min(1),
});

export type ReviewFindings = z.infer<typeof ReviewFindingsSchema>;

/**
 * Defines the JSON Schema of {@link ReviewFindingsSchema}.
 */
export const findingsJsonSchema = zodToJsonSchema(ReviewFindingsSchema);
