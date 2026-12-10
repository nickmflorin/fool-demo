import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';

import { ArgumentsError, ArgumentsErrorKind } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import { readText } from '@tooling/lib/files';
import type { PlanAnalysis, PlanLandingsError, PlanRunError } from '@tooling/monorepo/model';
import { PlanRun } from '@tooling/monorepo/model';

import type {
  SyncingPlansBrief,
  SyncingPlansComposedBrief,
  SyncingPlansRunArguments,
} from './types.mts';

import { RunRecordFile } from './constants.mts';

const invalid = (detail: string): { readonly error: ArgumentsError } => ({
  error: new ArgumentsError({ detail, kind: ArgumentsErrorKind.Invalid }),
});

/**
 * Resolves a run directory, refusing one inside the checkout.
 */
export const outsideCheckout = (
  runDirectory: string,
  root: string,
): Result<string, ArgumentsError> => {
  const within = relative(root, resolve(runDirectory));
  return within !== '..' && !within.startsWith(`..${sep}`) && !isAbsolute(within)
    ? invalid(`--run ${runDirectory} is inside the checkout, so pass a directory outside it`)
    : { data: resolve(runDirectory) };
};

/**
 * Reads the run a run directory records, or `null` where it records none, refusing a directory
 * that records a run of another plan.
 */
export const readRun = ({
  plan,
  runDirectory,
}: SyncingPlansRunArguments): Result<null | PlanRun, ArgumentsError | PlanRunError> => {
  const text = readText(join(runDirectory, RunRecordFile));
  if (text === null) {
    return { data: null };
  }
  const run = PlanRun.parse(text);
  return run.error !== undefined || run.data.isFor(plan)
    ? run
    : invalid(`${runDirectory} holds a run of ${run.data.planPath}, not of ${plan}`);
};

const writeComposedBriefs = (
  briefs: readonly SyncingPlansComposedBrief[],
  runDirectory: string,
): string[] => {
  mkdirSync(runDirectory, { recursive: true });
  return briefs.map(({ briefFile, text }) => {
    const path = join(runDirectory, briefFile);
    writeFileSync(path, text, 'utf8');
    return path;
  });
};

/**
 * Writes each brief into the run directory and returns the paths it wrote, writing none where any
 * brief cannot be composed.
 */
export const writeBriefs = (
  briefs: readonly SyncingPlansBrief[],
  runDirectory: string,
): Result<string[], PlanLandingsError> => {
  const composed: SyncingPlansComposedBrief[] = [];
  for (const brief of briefs) {
    const text = brief.briefIn(runDirectory);
    if (text.error !== undefined) {
      return { error: text.error };
    }
    composed.push({ briefFile: brief.briefFile, text: text.data });
  }
  return { data: writeComposedBriefs(composed, runDirectory) };
};

/**
 * Writes the analyst's brief into the run directory.
 */
export const writeAnalysisBrief = (analysis: PlanAnalysis, runDirectory: string): void => {
  writeComposedBriefs(
    [{ briefFile: analysis.briefFile, text: analysis.briefIn(runDirectory) }],
    runDirectory,
  );
};

/**
 * Deletes the named output files from the run directory, passing over any that is already missing.
 */
export const removeOutputs = (outputFiles: readonly string[], runDirectory: string): void => {
  for (const file of outputFiles) {
    rmSync(join(runDirectory, file), { force: true });
  }
};

export const writeRun = (run: PlanRun, runDirectory: string): void => {
  mkdirSync(runDirectory, { recursive: true });
  writeFileSync(join(runDirectory, RunRecordFile), `${JSON.stringify(run, null, 2)}\n`, 'utf8');
};
