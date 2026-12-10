import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { ArgumentsError, ArgumentsErrorKind } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import type { Result } from '@tooling/lib/errors';
import { readText } from '@tooling/lib/files';
import { PlanTickedScope } from '@tooling/monorepo/config/plans';
import type {
  PlanFactsError,
  PlanLandingsError,
  PlanReadError,
  PlanRefusedFile,
  PlanRunError,
  PlanRunFileReader,
  PlanSelectionError,
} from '@tooling/monorepo/model';
import {
  Plan,
  PlanAnalysisStateKind,
  PlanAttribution,
  PlanEditAudit,
  PlanFacts,
  PlanRelations,
  PlanReport,
  PlanRun,
  PlanRunReportStepKind,
  PlanSync,
} from '@tooling/monorepo/model';

import type {
  SyncingPlansAnalysedReportOptions,
  SyncingPlansArguments,
  SyncingPlansAwaitVerdictsOptions,
  SyncingPlansEnvironment,
  SyncingPlansOpenedRun,
  SyncingPlansRefusedAnalysisOptions,
  SyncingPlansReuseRunOptions,
  SyncingPlansRunArguments,
  SyncingPlansRunSetting,
  SyncingPlansStaleAnalysisOptions,
  SyncingPlansWrittenReportOptions,
} from './types.mts';

import { refusedArgumentsStatusOf } from './arguments.mts';
import {
  RerunReportClause,
  RunRecordFile,
  RunReportFile,
  SyncingPlansDefaultBase,
  SyncingPlansRunSettingFlags,
} from './constants.mts';
import {
  readRun,
  removeOutputs,
  writeAnalysisBrief,
  writeBriefs,
  writeRun,
} from './run-directory.mts';

const failed = ({ message }: Error): 1 => {
  stdout.error(message);
  return 1;
};

const refused = (detail: string): { readonly error: ArgumentsError } => ({
  error: new ArgumentsError({ detail, kind: ArgumentsErrorKind.Invalid }),
});

const refusedConflicts = (
  settings: readonly SyncingPlansRunSetting[],
  runDirectory: string,
): { readonly error: ArgumentsError } =>
  refused(
    `The run in ${runDirectory} records another value for ` +
      `${settings.map(setting => SyncingPlansRunSettingFlags[setting]).join(', ')}, so pass the ` +
      'recorded value, leave the flag out or pass --run a new directory',
  );

const unopened = (
  error:
    | ArgumentsError
    | PlanFactsError
    | PlanLandingsError
    | PlanReadError
    | PlanRunError
    | PlanSelectionError,
): 0 | 1 | 2 => (error instanceof ArgumentsError ? refusedArgumentsStatusOf(error) : failed(error));

const readerOf =
  (runDirectory: string): PlanRunFileReader =>
  file =>
    readText(join(runDirectory, file));

const printGaps = (
  missingFiles: readonly string[],
  refusedFiles: readonly PlanRefusedFile[],
): void => {
  for (const file of missingFiles) {
    stdout.write(`No verdict file: ${file}`);
  }
  for (const { detail, file } of refusedFiles) {
    stdout.write(`Refused verdict file, its ids not judged: ${file}: ${detail}`);
  }
};

const openRun = (
  args: SyncingPlansRunArguments,
  { git, github }: SyncingPlansEnvironment,
): Result<SyncingPlansOpenedRun, ArgumentsError | PlanReadError | PlanRunError> => {
  const run = readRun(args);
  if (run.error !== undefined) {
    return run;
  }
  if (run.data === null) {
    return refused(`${args.runDirectory} holds no ${RunRecordFile}, so run report --full first`);
  }
  if (!run.data.isFullDepth) {
    return refused(
      `sync needs a full run, and ${args.runDirectory} holds a quick one, so run report with ` +
        '--full in a new --run directory first',
    );
  }
  const conflicts = run.data.conflictsWith(args);
  if (conflicts.length > 0) {
    return refusedConflicts(conflicts, args.runDirectory);
  }
  const plan = run.data.planAt(git);
  if (plan.error !== undefined) {
    return plan;
  }
  return {
    data: {
      attribution: PlanAttribution.of({ git, github, ref: run.data.facts.commitId }),
      plan: plan.data,
      readFile: readerOf(args.runDirectory),
      run: run.data,
    },
  };
};

/**
 * Prints what the plan leaves open at the base, and returns the exit status.
 *
 * A set of page filters that selects no work page is refused.
 */
export const left = (
  { base = SyncingPlansDefaultBase, pageFilters = [], plan }: SyncingPlansArguments,
  { date, git, github }: SyncingPlansEnvironment,
): 0 | 1 => {
  const loaded = Plan.at({ path: plan, ref: base, tree: git });
  if (loaded.error !== undefined) {
    return failed(loaded.error);
  }
  const selected = loaded.data.selecting(pageFilters);
  if (selected.error !== undefined) {
    return failed(selected.error);
  }
  const facts = PlanFacts.collect({ base, date, git, github, plan: selected.data });
  if (facts.error !== undefined) {
    return failed(facts.error);
  }
  const relations = PlanRelations.of({ facts: facts.data, plan: selected.data });
  stdout.write(
    PlanReport.of({ facts: facts.data, isFullDepth: false, plan: selected.data, relations })
      .markdown,
  );
  return 0;
};

/**
 * Checks the working tree's edits to the plan against the base, whether made by hand or by `sync`,
 * prints each finding, and returns the exit status.
 */
export const audit = (
  { base = SyncingPlansDefaultBase, plan }: SyncingPlansArguments,
  { git, root }: SyncingPlansEnvironment,
): 0 | 1 => {
  const before = Plan.at({ path: plan, ref: base, tree: git });
  if (before.error !== undefined) {
    return failed(before.error);
  }
  const after = Plan.inWorkTree({ path: plan, root });
  if (after.error !== undefined) {
    return failed(after.error);
  }
  const { findings } = PlanEditAudit.of({ after: after.data, before: before.data });
  for (const finding of findings) {
    stdout.write(finding.line);
  }
  if (findings.length > 0) {
    return 1;
  }
  stdout.write('No findings.');
  return 0;
};

const startRun = (
  {
    base = SyncingPlansDefaultBase,
    isFullDepth,
    pageFilters = [],
    plan,
    runDirectory,
    tickedScope = PlanTickedScope.Suspect,
  }: SyncingPlansRunArguments,
  { date, git, github }: SyncingPlansEnvironment,
): Result<
  SyncingPlansOpenedRun,
  PlanFactsError | PlanLandingsError | PlanReadError | PlanSelectionError
> => {
  const loaded = Plan.at({ path: plan, ref: base, tree: git });
  if (loaded.error !== undefined) {
    return loaded;
  }
  const selected = loaded.data.selecting(pageFilters);
  if (selected.error !== undefined) {
    return selected;
  }
  const facts = PlanFacts.collect({ base, date, git, github, plan: selected.data });
  if (facts.error !== undefined) {
    return facts;
  }
  const attribution = PlanAttribution.of({ git, github, ref: facts.data.commitId });
  const judge = PlanRun.judgeBatchesOf({
    attribution,
    facts: facts.data,
    isFullDepth,
    plan: selected.data,
    tickedScope,
  });
  const written = writeBriefs(judge, runDirectory);
  if (written.error !== undefined) {
    return { error: written.error };
  }
  stdout.write(`Base ${base} at ${facts.data.commitId}`);
  return {
    data: {
      attribution,
      plan: selected.data,
      readFile: readerOf(runDirectory),
      run: PlanRun.start({
        batches: judge,
        facts: facts.data,
        isFullDepth,
        pageFilters,
        planPath: selected.data.path,
        tickedScope,
      }),
    },
  };
};

const reuseRun = (
  recorded: PlanRun,
  { args, environment: { date, git, github } }: SyncingPlansReuseRunOptions,
): Result<SyncingPlansOpenedRun, ArgumentsError | PlanFactsError | PlanReadError> => {
  if (args.isFullDepth && !recorded.isFullDepth) {
    return refused(
      `${args.runDirectory} holds a quick run, which --full does not deepen, so pass --run a ` +
        'new directory',
    );
  }
  const conflicts = recorded.conflictsWith(args);
  if (conflicts.length > 0) {
    return refusedConflicts(conflicts, args.runDirectory);
  }
  const plan = recorded.planAt(git);
  if (plan.error !== undefined) {
    return plan;
  }
  const facts = PlanFacts.collect({
    base: recorded.facts.base,
    date,
    git,
    github,
    plan: plan.data,
  });
  if (facts.error !== undefined) {
    return facts;
  }
  if (facts.data.commitId !== recorded.facts.commitId) {
    return refused(
      `The base ${recorded.facts.base} moved from ${recorded.facts.commitId} to ` +
        `${facts.data.commitId} since the run in ${args.runDirectory} was collected, so its ` +
        'verdicts are not reused; pass --run a new directory',
    );
  }
  stdout.write(
    `Base ${recorded.facts.base} at ${recorded.facts.commitId}, unchanged, so the run's ` +
      'verdicts are reused and the GitHub facts were read again',
  );
  return {
    data: {
      attribution: PlanAttribution.of({ git, github, ref: recorded.facts.commitId }),
      plan: plan.data,
      readFile: readerOf(args.runDirectory),
      run: recorded.withFacts(facts.data),
    },
  };
};

const awaitVerdicts = (
  run: PlanRun,
  { gaps, runDirectory, step }: SyncingPlansAwaitVerdictsOptions,
): 0 => {
  writeRun(run, runDirectory);
  for (const { detail, file } of gaps.refusedFiles) {
    stdout.write(`Refused verdict file, its ids not judged: ${file}: ${detail}`);
  }
  const briefs = run.briefsFor([
    ...gaps.missingFiles,
    ...gaps.refusedFiles.map(({ file }) => file),
  ]);
  stdout.write(
    `${briefs.length} ${step} ${briefs.length === 1 ? 'batch awaits' : 'batches await'} a verdict`,
  );
  for (const brief of briefs) {
    stdout.write(join(runDirectory, brief));
  }
  stdout.write(
    `Next: launch one plan-item-judge agent per brief above, in ${step} mode, ` + RerunReportClause,
  );
  return 0;
};

const invalidAnalysis = (
  run: PlanRun,
  { analysis, error, runDirectory }: SyncingPlansRefusedAnalysisOptions,
): 1 => {
  writeRun(run, runDirectory);
  stdout.error(error.message);
  stdout.error(
    `Next: launch one plan-analyst agent on ${join(runDirectory, analysis.briefFile)} again, ` +
      RerunReportClause,
  );
  return 1;
};

const staleAnalysis = (
  run: PlanRun,
  { analysis, runDirectory }: SyncingPlansStaleAnalysisOptions,
): 1 => {
  writeRun(run, runDirectory);
  removeOutputs([analysis.outputFile], runDirectory);
  stdout.error(
    `The analysis in ${join(runDirectory, analysis.outputFile)} was stale: the ` +
      'issues or pull requests read from GitHub, or the items judged partly done, changed since ' +
      "it was written, so it was removed and must be run again. The run's other verdicts stand.",
  );
  stdout.error(
    'Next: launch one plan-analyst agent on the refreshed ' +
      `${join(runDirectory, analysis.briefFile)}, ${RerunReportClause}`,
  );
  return 1;
};

const writtenReport = (
  opened: SyncingPlansOpenedRun,
  { analysis, evaluated, runDirectory }: SyncingPlansWrittenReportOptions,
): void => {
  writeRun(opened.run, runDirectory);
  const { markdown } = PlanReport.of({
    analysis,
    facts: opened.run.facts,
    isFullDepth: opened.run.isFullDepth,
    plan: opened.plan,
    relations: PlanRelations.of({ facts: opened.run.facts, plan: opened.plan }),
    run: evaluated,
  });
  writeFileSync(join(runDirectory, RunReportFile), markdown, 'utf8');
  stdout.write(markdown);
};

const analysedReport = (
  opened: SyncingPlansOpenedRun,
  { analysis, evaluated, runDirectory, state }: SyncingPlansAnalysedReportOptions,
): 0 | 1 => {
  writeAnalysisBrief(analysis, runDirectory);
  switch (state.kind) {
    case PlanAnalysisStateKind.Invalid:
      return invalidAnalysis(opened.run, { analysis, error: state.error, runDirectory });
    case PlanAnalysisStateKind.Missing:
      writtenReport(opened, { analysis: null, evaluated, runDirectory });
      stdout.write('No analysis verdict yet, so the report above is the fallback without one.');
      stdout.write(join(runDirectory, analysis.briefFile));
      stdout.write(`Next: launch one plan-analyst agent on the brief above, ${RerunReportClause}`);
      return 0;
    case PlanAnalysisStateKind.Stale:
      return staleAnalysis(opened.run, { analysis, runDirectory });
    case PlanAnalysisStateKind.Valid:
      writtenReport(opened, { analysis: state.verdict, evaluated, runDirectory });
      return 0;
  }
};

const steppedReport = (opened: SyncingPlansOpenedRun, runDirectory: string): 0 | 1 => {
  const stepped = opened.run.reportStep(opened);
  if (stepped.error !== undefined) {
    return failed(stepped.error);
  }
  switch (stepped.data.kind) {
    case PlanRunReportStepKind.Analysing:
      return analysedReport(
        { ...opened, run: stepped.data.run },
        { ...stepped.data, runDirectory },
      );
    case PlanRunReportStepKind.Awaiting:
      return awaitVerdicts(opened.run, {
        gaps: stepped.data.gaps,
        runDirectory,
        step: stepped.data.step,
      });
    case PlanRunReportStepKind.Refuting: {
      const written = writeBriefs(stepped.data.batches, runDirectory);
      if (written.error !== undefined) {
        return failed(written.error);
      }
      removeOutputs(
        stepped.data.batches.map(({ outputFile }) => outputFile),
        runDirectory,
      );
      return steppedReport({ ...opened, run: stepped.data.run }, runDirectory);
    }
  }
};

/**
 * Takes a run one step toward its report, starting the run where its directory records none, and
 * returns the exit status.
 */
export const report = (
  args: SyncingPlansRunArguments,
  environment: SyncingPlansEnvironment,
): 0 | 1 | 2 => {
  const recorded = readRun(args);
  if (recorded.error !== undefined) {
    return unopened(recorded.error);
  }
  const opened =
    recorded.data === null
      ? startRun(args, environment)
      : reuseRun(recorded.data, { args, environment });
  if (opened.error !== undefined) {
    return unopened(opened.error);
  }
  return steppedReport(opened.data, args.runDirectory);
};

/**
 * Writes a full run's verdicts into the plan's pages in the working tree, and returns the exit
 * status.
 *
 * A directory that records no run or a quick one is refused, as is a flag that gives a setting
 * another value than the run records, and as is a run whose current proposals differ from those its
 * refute batches record. The whole edit is refused where the edit audit finds anything, and a
 * failed read leaves every page unwritten.
 */
export const sync = (
  args: SyncingPlansRunArguments,
  environment: SyncingPlansEnvironment,
): 0 | 1 | 2 => {
  const opened = openRun(args, environment);
  if (opened.error !== undefined) {
    return unopened(opened.error);
  }
  if (opened.data.run.refutationDue(opened.data) !== null) {
    stdout.error(
      `The proposals in ${args.runDirectory} differ from the ones its refute batches record, so ` +
        'no page was written. Next: run report again with the same --run.',
    );
    return 1;
  }
  const evaluated = opened.data.run.evaluate({
    attribution: opened.data.attribution,
    plan: opened.data.plan,
    readFile: opened.data.readFile,
  });
  if (evaluated.error !== undefined) {
    return failed(evaluated.error);
  }
  const workTreePlan = Plan.inWorkTree({
    path: opened.data.run.planPath,
    root: environment.root,
  });
  if (workTreePlan.error !== undefined) {
    return failed(workTreePlan.error);
  }
  const before = opened.data.run.selectionOf(workTreePlan.data);
  const planSync = PlanSync.of({
    date: opened.data.run.facts.date,
    outcomes: evaluated.data.outcomes,
    plan: before,
  });
  const { findings } = PlanEditAudit.of({ after: planSync.revised, before });
  if (findings.length > 0) {
    for (const finding of findings) {
      stdout.write(finding.line);
    }
    stdout.error('The edit was refused, and no page was written.');
    return 1;
  }
  for (const [path, text] of planSync.changes) {
    writeFileSync(join(environment.root, path), text, 'utf8');
    stdout.write(path);
  }
  if (planSync.changes.size === 0) {
    stdout.write('No page changed.');
  }
  printGaps(evaluated.data.missingFiles, evaluated.data.refusedFiles);
  for (const { line, pagePath } of planSync.skippedItems) {
    stdout.write(
      `Skipped, gone from the working tree or its tick changed: ${pagePath}:${line} at the base`,
    );
  }
  stdout.write(
    PlanReport.of({
      facts: opened.data.run.facts,
      isFullDepth: opened.data.run.isFullDepth,
      plan: planSync.revised,
      relations: PlanRelations.of({ facts: opened.data.run.facts, plan: planSync.revised }),
      run: evaluated.data,
    }).syncMarkdown,
  );
  return 0;
};
