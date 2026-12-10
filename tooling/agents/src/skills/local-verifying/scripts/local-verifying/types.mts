import type { GitClient } from '@tooling/github/client';
import type {
  CheckFamily,
  LocalVerifyingFileFamily,
} from '@tooling/monorepo/config/local-verifying';
import type { IRepository } from '@tooling/monorepo/model';
import type { CheckScopes } from '@tooling/monorepo/model/checks';

import type { CheckOutput } from './buffered-output.mts';
import type { BuildScheduler } from './build-scheduler.mts';
import type { Fingerprints } from './fingerprints.mts';
import type { PlanFacts } from './plan-facts.mts';
import type { PlanSession } from './plan-session.mts';
import type { Plan } from './plan.mts';
import type { Revalidators } from './revalidation.mts';
import type { WorkspaceSelection } from './selection.mts';
import type { FileEntry } from './verdicts.mts';
import type { CheckRecordSchema, NamedSpecRunSchema } from '../../schemas.mts';
import type { z } from 'zod';

/**
 * Defines the flags one invocation was given, beside the scope the check schedule gives each
 * command check.
 */
export interface Options {
  readonly all?: boolean;
  readonly base?: string;
  readonly 'build-apps'?: boolean;
  readonly 'exact-lint'?: boolean;
  readonly include?: readonly string[];
  /**
   * Whether the change is read from the index rather than the working tree, which only `reached`
   * and `families` accept, for a commit's own tree.
   */
  readonly index?: boolean;
  /**
   * Whether `loop` leaves a fan-out past the narrow set to CI, whatever fan-out policy the check
   * config resolves.
   */
  readonly narrow?: boolean;
  /**
   * The reason a waiver or a named-spec run is recorded with.
   */
  readonly reason?: string;
  readonly review?: boolean;
  readonly scopes: CheckScopes;
  /**
   * The commit, an ancestor of `HEAD`, after which the plan's commits start, refused together with
   * `base` since both name the commit the change is measured from.
   */
  readonly since?: string;
  readonly 'since-last'?: boolean;
  readonly skip?: string;
  /**
   * The spec files a named-spec run executes.
   */
  readonly spec?: readonly string[];
  /**
   * Whether `continue` opens a new time window for the loop's time budget rather than letting one
   * check past its trigger.
   */
  readonly time?: boolean;
}

/**
 * Defines where a command's report is written.
 */
export interface CheckOutputOptions {
  /**
   * The output the report is written to.
   *
   * @default stdout
   */
  readonly output?: CheckOutput;
}

export interface FileCommandOptions {
  /**
   * The flags placed before the file list, such as a fixer's.
   */
  readonly flags?: string;
  /**
   * The path the command writes its per-file report to, or empty where none is wanted.
   */
  readonly report: string;
}

/**
 * Defines what a completed run left on disk, as read back from its record file.
 */
export type CheckRecord = z.infer<typeof CheckRecordSchema>;

/**
 * Defines how much of a check a plan leaves to CI, which settles whether the check still needs a
 * local run.
 */
export const LeftToCiPart = Object.freeze({
  Part: 'part',
  Whole: 'whole',
} as const);

export type LeftToCiPart = (typeof LeftToCiPart)[keyof typeof LeftToCiPart];

/**
 * Defines what a plan leaves to CI of one check.
 */
export interface CheckLeftToCi {
  readonly part: LeftToCiPart;
  /**
   * The reason the check is left to CI, naming each part left where only part of it is.
   */
  readonly reason: string;
}

/**
 * Defines one unit of work in the plan: a command, what invalidates it, and what has to be built
 * first.
 */
export interface Check {
  readonly command: string;
  readonly commandFor?: (files: readonly string[], options: FileCommandOptions) => string;
  readonly directory?: string;
  readonly family: CheckFamily;
  readonly fileFamily?: LocalVerifyingFileFamily;
  readonly files?: readonly FileEntry[];
  readonly fingerprint: string;
  readonly id: string;
  readonly label?: string;
  /**
   * The part of the check left to CI, either the whole check or the part its local run cannot
   * reach, absent where a local run covers all of it.
   *
   * A check left to CI whole is never pending, because a pending check that no local run can pass
   * keeps the verdict failing and trains developers to ignore the gate.
   */
  readonly leftToCi?: CheckLeftToCi;
  readonly requires: readonly string[];
  readonly revalidate?: (record: CheckRecord) => boolean;
  readonly runnable?: boolean;
  readonly unavailable?: string;
}

/**
 * Defines a file-scoped check, with the members that make it one known to be present.
 */
export type FileCheck = Check & Required<Pick<Check, 'commandFor' | 'fileFamily' | 'files'>>;

/**
 * Defines a planned check carrying the base the plan was made against.
 */
export type CheckAtBase = Check & { readonly base: string };

export type NamedSpecRun = z.infer<typeof NamedSpecRunSchema>;

/**
 * Defines where a check stands at the current state of the tree, where {@link CheckState.LeftToCi}
 * is a property of the plan rather than a recorded result.
 */
export const CheckState = Object.freeze({
  Fail: 'fail',
  LeftToCi: 'left-to-ci',
  Never: 'never',
  Pass: 'pass',
  Stale: 'stale',
  Unavailable: 'unavailable',
  Waived: 'waived',
} as const);

export type CheckState = (typeof CheckState)[keyof typeof CheckState];

/**
 * Defines one plan with the library builds started against it, which are dropped with it.
 */
export interface Planned {
  /**
   * The ISO instant since which HEAD has held the newest base commit it carries, or undefined
   * where none was read.
   */
  readonly baseTakenAt: string | undefined;
  readonly builds: BuildScheduler;
  readonly plan: Plan;
}

/**
 * Defines what a lookup of when HEAD took in the newest base commit is made against.
 */
export interface BaseUpdateQuery {
  readonly base: string;
  readonly client: Pick<GitClient, 'getBaseUpdateTime'>;
  readonly since?: string;
}

/**
 * Defines one process's session over a checkout, under the flags it was given.
 *
 * The plan is held until a check writes a file, and a library build counts: a lint closure resolves
 * an import of the library through its `dist`, so lint results keyed by a plan made before the
 * build would carry closures the next plan no longer computes.
 */
export interface Session {
  readonly options: Options;
  readonly planned: PlanSession<Planned>;
  readonly repository: IRepository;
  readonly root: string;
}

/**
 * Defines the part of a {@link Session} that names its checkout, apart from its flags and plan.
 */
export type SessionCheckout = Pick<Session, 'repository' | 'root'>;

/**
 * Defines everything the builders of one plan's checks read, gathered once per plan.
 */
export interface PlanKit {
  readonly facts: PlanFacts;
  readonly fingerprints: Fingerprints;
  readonly revalidators: Revalidators;
  readonly selection: WorkspaceSelection;
}
