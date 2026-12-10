import { z } from 'zod';
import type { AnnotationLevel } from '@tooling/monorepo/config/annotations';
import { AnnotationLevels } from '@tooling/monorepo/config/annotations';

/**
 * Defines one reported problem, in the shape both linters are mapped onto before anything is
 * scoped, rendered or published.
 */
export interface Finding {
  /**
   * The one-based column, where the reporting tool gives one.
   */
  readonly column?: number;
  readonly level: AnnotationLevel;
  /**
   * The one-based line in the file as the branch has it.
   */
  readonly line: number;
  readonly message: string;
  /**
   * The path relative to the repository root, which is the only form the Checks API resolves.
   */
  readonly path: string;
  /**
   * The identifier of the rule that reported the problem, where the tool names one.
   */
  readonly rule?: string;
}

export const FindingSchema = z.object({
  column: z.number().int().positive().optional(),
  level: z.enum(AnnotationLevels),
  line: z.number().int().positive(),
  message: z.string(),
  path: z.string(),
  rule: z.string().optional(),
});

/**
 * Defines how many annotations one Checks API request accepts.
 *
 * GitHub rejects a request carrying more and drops nothing silently, so a larger finding set is
 * split across a create and a sequence of updates rather than truncated.
 */
export const AnnotationsPerRequest = 50;
