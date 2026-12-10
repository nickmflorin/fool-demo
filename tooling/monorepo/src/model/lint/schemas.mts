import { z } from 'zod';

import { ConfiguredSeverity } from './constants.mts';

/**
 * Defines a message's line or column, where ESLint writes 0 for a message about the whole file
 * rather than a place in it.
 */
const LocationSchema = z.number().int().nonnegative();

/**
 * Defines the severity of an ESLint message, 1 for a warning and 2 for an error.
 */
export const LintSeveritySchema = z.union([z.literal(1), z.literal(2)]);

/**
 * Defines one message of ESLint's JSON report.
 *
 * ESLint reports a file it could not parse as a message flagged `fatal` whose rule id is null, at
 * severity 2, so a message without a rule is an error to read rather than a malformed report. A
 * rule that reports by `message` alone leaves the message id absent.
 */
export const LintMessageSchema = z
  .object({
    column: LocationSchema.optional(),
    fatal: z.boolean().optional(),
    line: LocationSchema.optional(),
    message: z.string(),
    messageId: z.string().nullish(),
    ruleId: z
      .string()
      .nullish()
      .transform(ruleId => ruleId ?? null),
    severity: LintSeveritySchema,
  })
  .readonly();

/**
 * Defines one linted file's entry in ESLint's JSON report.
 */
export const LintResultSchema = z
  .object({
    filePath: z.string(),
    messages: z.array(LintMessageSchema).readonly(),
  })
  .readonly();

/**
 * Defines ESLint's JSON report, one entry per linted file.
 */
export const LintReportSchema = z.array(LintResultSchema).readonly();

/**
 * Defines the part of the configuration ESLint resolves for one file that holds its rule entries.
 */
export const ResolvedConfigSchema = z.object({
  rules: z.record(z.string(), z.unknown()).optional(),
});

const RuleLevelSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal('error'),
  z.literal('off'),
  z.literal('warn'),
]);

/**
 * Defines one rule's entry in a resolved configuration, read as its level whether the entry is a
 * bare level or a list that starts with one.
 */
export const RuleEntrySchema = z.union([
  RuleLevelSchema,
  z
    .tuple([RuleLevelSchema])
    .rest(z.unknown())
    .transform(([level]) => level),
]);

/**
 * Defines the JSON report a census child process prints for one workspace.
 *
 * The configured severity is null when no linted file's configuration names the rule, a child that
 * linted no file included.
 */
export const RuleCensusChildReportSchema = z
  .object({
    configuredSeverity: z.nativeEnum(ConfiguredSeverity).nullable(),
    results: z.array(LintResultSchema).readonly(),
  })
  .readonly();
