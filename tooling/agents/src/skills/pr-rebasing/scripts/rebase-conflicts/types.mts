import type { ParsedArgumentsOf } from '@larder/node-lib/cli';
import type { IGitClient, TrialMergeOptions } from '@tooling/github/client';
import type { Result } from '@tooling/lib/errors';
import type {
  ConflictBriefs,
  ConflictClass,
  ConflictReportEntry,
  DroppedResolutionsQuery,
  RebaseConflicts,
  ResidueConflictReportEntry,
} from '@tooling/monorepo/model';

import type { RebaseConflictsCommand, RebaseConflictsCommandLine } from './constants.mts';

/**
 * Defines the rebase-conflicts flags as {@link RebaseConflictsCommandLine} parses them, before they
 * are checked against the subcommand.
 */
export type RebaseConflictsFlags = ParsedArgumentsOf<typeof RebaseConflictsCommandLine>['options'];

/**
 * Defines a parsed rebase-conflicts command line, where only predict carries a base, a head and an
 * optional old base, and only dropped carries an old head and a new base.
 */
export type RebaseConflictsArguments =
  | {
      readonly base: string;
      readonly command: typeof RebaseConflictsCommand.Predict;
      readonly head: string;
      readonly json: boolean;
      readonly newBase?: never;
      readonly oldBase?: string | undefined;
      readonly oldHead?: never;
    }
  | {
      readonly base?: never;
      readonly command: typeof RebaseConflictsCommand.Dropped;
      readonly head?: never;
      readonly json: boolean;
      readonly newBase: string;
      readonly oldBase?: never;
      readonly oldHead: string;
    }
  | {
      readonly base?: never;
      readonly command:
        | typeof RebaseConflictsCommand.Report
        | typeof RebaseConflictsCommand.Resolve;
      readonly head?: never;
      readonly json: boolean;
      readonly newBase?: never;
      readonly oldBase?: never;
      readonly oldHead?: never;
    };

/**
 * Defines a report entry for a conflict that has a mechanical resolution.
 */
export type ResolvableConflictEntry = Exclude<
  ConflictReportEntry,
  { readonly kind: typeof ConflictClass.Residue }
>;

/**
 * Defines the parsed command line of the predict subcommand.
 */
export interface PredictOptions extends Omit<TrialMergeOptions, 'mergeBase'> {
  readonly json: boolean;
  /**
   * The commit the branch was cut from, where the base's history was rewritten since, taken as the
   * merge base in place of the one git finds.
   */
  readonly oldBase?: string | undefined;
}

/**
 * Defines the parsed command line of the dropped subcommand.
 */
export interface DroppedOptions extends DroppedResolutionsQuery {
  readonly json: boolean;
}

/**
 * Defines the resolved text to write into a conflicted path.
 */
export interface ResolvedConflictFile {
  readonly path: string;
  readonly text: string;
}

/**
 * Defines what the rebase-conflicts script reads and writes outside itself.
 */
export interface RebaseConflictsEnvironment {
  /**
   * The briefs of the residue conflicts, written under the directory git locates for their sides,
   * or the failure to locate it.
   */
  readonly briefsOf: (
    entries: readonly ResidueConflictReportEntry[],
  ) => Result<ConflictBriefs, Error>;
  /**
   * The conflicts model's dropped-resolutions, report, residue and resolve methods.
   *
   * The type picks them from the class because a class with private fields cannot be satisfied by
   * a fake.
   */
  readonly conflicts: Pick<
    RebaseConflicts,
    'droppedResolutions' | 'report' | 'residue' | 'resolve'
  >;
  readonly git: Pick<IGitClient, 'trialMerge'>;
  /**
   * The deletion of a generated path that the replayed commit removed.
   */
  readonly removeFile: (path: string) => void;
  readonly writeFile: (file: ResolvedConflictFile) => void;
  /**
   * The write of the manifest that lists the paths the conflict-resolver agent may edit.
   */
  readonly writeManifest: (paths: readonly string[]) => void;
}
