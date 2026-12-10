import { isAbsolute, relative } from 'node:path';

import { z } from 'zod';
import { toPosixPath } from '@tooling/lib/fs';
import type { AnnotationLevel } from '@tooling/monorepo/config/annotations';

import type { Finding } from '../../index.mts';

const EslintSeveritySchema = z.union([z.literal(1), z.literal(2)]);

type EslintSeverity = z.infer<typeof EslintSeveritySchema>;

/**
 * Defines the level GitHub renders each severity the JSON formatter emits at.
 *
 * Keying the record by the severity union rather than by `number` is what makes a severity the
 * formatter starts emitting a compile error here instead of an annotation nobody sees.
 */
const LevelBySeverity: Record<EslintSeverity, AnnotationLevel> = {
  1: 'warning',
  2: 'failure',
};

const EslintMessageSchema = z.object({
  column: z.number().int().positive().optional(),
  line: z.number().int().positive().optional(),
  message: z.string(),
  ruleId: z.string().nullish(),
  severity: EslintSeveritySchema,
});

const EslintResultSchema = z.object({
  filePath: z.string(),
  messages: z.array(EslintMessageSchema),
});

export const EslintReportSchema = z.array(EslintResultSchema);

export type EslintReport = z.infer<typeof EslintReportSchema>;

/**
 * Defines the line a message with no position of its own is reported against.
 *
 * A parse failure and a configuration error are both reported for the file rather than for a
 * position in it, and an annotation with no line is rejected by the Checks API outright.
 */
const FileLevelLine = 1;

const repoRelative = (filePath: string, repoRoot: string): string =>
  toPosixPath(isAbsolute(filePath) ? relative(repoRoot, filePath) : filePath);

/**
 * Maps a parsed report onto findings, one per message.
 *
 * @param {EslintReport} report The report as {@link EslintReportSchema} validated it.
 * @param {string} repoRoot
 *   The absolute repository root, which the paths are rewritten against because a workspace's lint
 *   runs from the workspace directory while an annotation resolves from the root.
 *
 * @returns {Finding[]} Every message in the report, in the order the formatter emitted them.
 */
export const findingsFromReport = (report: EslintReport, repoRoot: string): Finding[] =>
  report.flatMap(result =>
    result.messages.map(message => ({
      column: message.column,
      level: LevelBySeverity[message.severity],
      line: message.line ?? FileLevelLine,
      message: message.message,
      path: repoRelative(result.filePath, repoRoot),
      rule: message.ruleId ?? undefined,
    })),
  );

/**
 * Parses the JSON formatter's output into findings.
 *
 * @param {string} raw The contents of the file the formatter wrote.
 * @param {string} repoRoot The absolute repository root the paths are rewritten against.
 *
 * @throws {TypeError} If the output is not JSON, or does not match the formatter's schema.
 *
 * @returns {Finding[]} Every message the report holds.
 */
export const findingsFromEslintJson = (raw: string, repoRoot: string): Finding[] => {
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch (error) {
    throw new TypeError('The lint report is not valid JSON.', { cause: error });
  }

  const parsed = EslintReportSchema.safeParse(payload);
  if (!parsed.success) {
    throw new TypeError(`The lint report does not match the JSON formatter's shape.`, {
      cause: parsed.error,
    });
  }
  return findingsFromReport(parsed.data, repoRoot);
};
