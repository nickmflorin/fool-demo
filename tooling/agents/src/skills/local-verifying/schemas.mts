import { z } from 'zod';

export const TestRunScope = Object.freeze({
  /**
   * The scope of a run that executed only the related, the failing or the named specs.
   */
  Narrow: 'narrow',
  Whole: 'whole',
} as const);

export type TestRunScope = (typeof TestRunScope)[keyof typeof TestRunScope];

/**
 * Defines a run over spec files named on judgment, as a check's record stores it in place of the
 * planned run it stood in for.
 */
export const NamedSpecRunSchema = z.object({
  base: z.string(),
  reason: z.string().trim().min(1),
  replaced: z.string(),
  specs: z.array(z.string()).nonempty(),
});

/**
 * Defines what a completed run left on disk, which the next plan compares its fingerprint against.
 *
 * Several fields carry what one run cannot show on its own:
 *
 * 1. `failedSpecs`: Vitest's JSON reporter is the only structured source of which specs failed, so
 *    the record keeps them for a rerun to narrow to.
 * 2. `coverageGaps`: Vitest's `reportOnFailure` is off by default, so a failing run measured
 *    nothing, and a narrowed pass would otherwise vouch for coverage no run measured.
 * 3. `narrowedFrom`: a narrowed pass rests on an earlier run, which this names.
 * 4. `runs`, `seconds` and `windowSeconds`: the time budget needs the time spent across every
 *    repeat, which no single run's fields show.
 * 5. `continued`: a `continue` answer is per check and lasts one run.
 * 6. `namedSpecRun`: a pass over named specs covers only those specs, so the record carries that
 *    run, or the pass would read as a full run of the planned scope it stood in for.
 * 7. `passed`: the last pass over the record's scope, which the latest run no longer shows once a
 *    later run has replaced it.
 */
export const CheckRecordSchema = z.object({
  at: z.string().optional(),
  command: z.string().optional(),
  continued: z.boolean().optional(),
  coverageGaps: z.array(z.string()).optional(),
  dirtied: z.boolean().optional(),
  distSignature: z.string().optional(),
  exitCode: z.number().optional(),
  failedSpecs: z.array(z.string()).optional(),
  fingerprint: z.string(),
  log: z.string().optional(),
  namedSpecRun: NamedSpecRunSchema.optional(),
  narrowedFrom: z.string().optional(),
  passed: z.object({ at: z.string(), command: z.string(), tree: z.string() }).optional(),
  runs: z.number().int().nonnegative().optional(),
  scope: z.nativeEnum(TestRunScope).optional(),
  seconds: z.number().nonnegative().optional(),
  status: z.enum(['fail', 'pass']),
  tree: z.string().optional(),
  windowSeconds: z.number().nonnegative().optional(),
});

/**
 * Defines the round anchor as its file stores it: the last PASSING every check's round is counted
 * from, and the start of the current time window.
 */
export const RoundAnchorSchema = z.object({
  passedAt: z.string().optional(),
  windowFrom: z.string().optional(),
});

export type RoundAnchor = z.infer<typeof RoundAnchorSchema>;

/**
 * Defines a line of the run-seconds file as the file stores it, each line recording one `run` call.
 */
export const RunSecondsLineSchema = z.object({ at: z.string(), seconds: z.number().nonnegative() });

export type RunSecondsLine = z.infer<typeof RunSecondsLineSchema>;
