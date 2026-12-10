import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import type { ConflictReportEntry, RebaseConflictOutcomeEntry } from '@tooling/monorepo/model';
import {
  ConflictClass,
  ConflictResolutionKind,
  DroppedLockfileResolutions,
  RebaseConflictOutcome,
  RebaseConflictOutcomes,
  TrialMergePrediction,
} from '@tooling/monorepo/model';

import type {
  DroppedOptions,
  PredictOptions,
  RebaseConflictsArguments,
  RebaseConflictsEnvironment,
  ResolvableConflictEntry,
} from './types.mts';

import { parseRebaseConflictsArguments } from './arguments.mts';
import { RebaseConflictsCommand } from './constants.mts';

const dropped = (
  { json, newBase, oldHead }: DroppedOptions,
  { conflicts }: RebaseConflictsEnvironment,
): 0 | 1 => {
  const { data, error } = conflicts.droppedResolutions({ newBase, oldHead });
  if (error !== undefined) {
    stdout.error(error.message);
    return 1;
  }
  const resolutions = DroppedLockfileResolutions.of(data);
  const rendered = json ? resolutions.json : resolutions.text;
  if (rendered !== '') {
    stdout.write(rendered);
  }
  return 0;
};

const predict = (
  { base, head, json, oldBase }: PredictOptions,
  { git }: RebaseConflictsEnvironment,
): 0 | 1 => {
  const { data, error } = git.trialMerge({ base, head, mergeBase: oldBase });
  if (error !== undefined) {
    stdout.error(error.message);
    return 1;
  }
  const prediction = TrialMergePrediction.of(data);
  stdout.write(json ? prediction.json : prediction.text);
  return 0;
};

const resolvedOutcomeOf = (
  { kind, path }: ResolvableConflictEntry,
  { conflicts, removeFile, writeFile }: RebaseConflictsEnvironment,
): RebaseConflictOutcomeEntry => {
  const { data, error } = conflicts.resolve(path);
  if (error !== undefined) {
    return { kind, outcome: RebaseConflictOutcome.Residue, path };
  }
  switch (data.kind) {
    case ConflictResolutionKind.Regenerate:
      if (data.deleted === true) {
        removeFile(path);
      } else {
        writeFile({ path, text: data.text });
      }
      return { command: data.command, kind, outcome: RebaseConflictOutcome.Regenerate, path };
    case ConflictResolutionKind.Text:
      writeFile({ path, text: data.text });
      return { kind, outcome: RebaseConflictOutcome.Resolved, path };
  }
};

const outcomeOf = (
  entry: ConflictReportEntry,
  environment: RebaseConflictsEnvironment,
): RebaseConflictOutcomeEntry => {
  switch (entry.kind) {
    case ConflictClass.AdjacentAdds:
    case ConflictClass.Generated:
    case ConflictClass.RerereKnown:
    case ConflictClass.WhitespaceOnly:
      return resolvedOutcomeOf(entry, environment);
    case ConflictClass.Residue:
      return { kind: entry.kind, outcome: RebaseConflictOutcome.Residue, path: entry.path };
  }
};

const resolve = (json: boolean, environment: RebaseConflictsEnvironment): 0 => {
  const outcomes = RebaseConflictOutcomes.of(
    environment.conflicts.report().map(entry => outcomeOf(entry, environment)),
  );
  environment.writeManifest(outcomes.residuePaths);
  stdout.write(json ? outcomes.json : outcomes.text);
  return 0;
};

const report = (json: boolean, { briefsOf, conflicts }: RebaseConflictsEnvironment): 0 | 1 => {
  const { data, error } = briefsOf(conflicts.residue());
  if (error !== undefined) {
    stdout.error(error.message);
    return 1;
  }
  data.write();
  stdout.write(json ? data.json : data.text);
  return 0;
};

const run = (
  invocation: RebaseConflictsArguments,
  environment: RebaseConflictsEnvironment,
): 0 | 1 => {
  switch (invocation.command) {
    case RebaseConflictsCommand.Dropped:
      return dropped(invocation, environment);
    case RebaseConflictsCommand.Predict:
      return predict(invocation, environment);
    case RebaseConflictsCommand.Report:
      return report(invocation.json, environment);
    case RebaseConflictsCommand.Resolve:
      return resolve(invocation.json, environment);
  }
};

/**
 * Runs the rebase-conflicts subcommand argv names and returns the process's exit status.
 */
export const main = (
  argv: readonly string[],
  environment: RebaseConflictsEnvironment,
): 0 | 1 | 2 => {
  const { data, error } = parseRebaseConflictsArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  return run(data, environment);
};
