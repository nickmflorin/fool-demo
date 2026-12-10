import type {
  CheckWaiverSchema,
  SourceCoverageSchema,
  SpecImporterSchema,
  SpecPassSchema,
} from './schemas.mts';
import type { SpecFingerprints } from './spec-fingerprints.mts';
import type { SpecRecords } from './spec-records.mts';
import type { FanOutPolicy } from '../../config/checks.mts';
import type { CheckFamily, LocalVerifyingFileFamily } from '../../config/local-verifying.mts';
import type { IImportGraph } from '../imports/types.mts';
import type { IRepository } from '../repository/types.mts';
import type { IWorkspace } from '../workspace/types.mts';
import type { z } from 'zod';

/**
 * Defines how far past its import closure the inputs of a spec's result can lie.
 */
export const SpecReach = Object.freeze({
  /**
   * A spec that locates the real checkout, itself or through a test helper, so a change anywhere
   * can move its result.
   */
  Checkout: 'checkout',
  /**
   * A spec whose import closure captures every input of its result.
   */
  Closed: 'closed',
  /**
   * A spec whose imports cannot capture its inputs, because it runs code by path, reads files or
   * has an unresolved in-repository import.
   */
  Workspace: 'workspace',
} as const);

export type SpecReach = (typeof SpecReach)[keyof typeof SpecReach];

/**
 * Defines the sets of {@link SpecReach} a run may skip: `Every` reach, the `Dependent` reaches
 * (`Checkout` and `Closed`) that a run carrying changed dependency files may skip, and `None`.
 */
export const SpecSkippable: Readonly<
  Record<'Dependent' | 'Every' | 'None', ReadonlySet<SpecReach>>
> = Object.freeze({
  Dependent: new Set<SpecReach>([SpecReach.Checkout, SpecReach.Closed]),
  Every: new Set<SpecReach>(Object.values(SpecReach)),
  None: new Set<SpecReach>(),
});

export type CheckWaiver = z.infer<typeof CheckWaiverSchema>;

/**
 * Defines the part of a {@link CheckWaiver} a planned check must match for the waiver to hold.
 */
export type CheckWaiverQuery = Pick<CheckWaiver, 'base' | 'fingerprint' | 'id'>;

/**
 * Defines a waiver as it is granted, which is recorded whole.
 */
export type CheckWaiverGrant = CheckWaiver;

export interface CheckWaiversOptions {
  readonly root: string;
}

/**
 * Defines the reads {@link SuiteChange} makes about the changed paths and the workspace they sit
 * in.
 */
export interface ChangeLookup {
  readonly existedAtBase: (path: string) => boolean;
  readonly exists: (path: string) => boolean;
  /**
   * Lists the workspace's files, relative to the repository root.
   */
  readonly files: () => readonly string[];
  /**
   * Resolves what a set of start files, relative to the repository root, reaches through their
   * imports.
   */
  readonly reachOf: (starts: readonly string[]) => ImportReach;
  /**
   * Lists the workspace sources a spec imports, at the fork point and in the working tree.
   */
  readonly sourcesImportedBy: (spec: string) => readonly string[];
  /**
   * Lists the workspace's specs present in the working tree.
   */
  readonly specs: () => readonly string[];
  /**
   * Reads a file's text in the working tree, or null where the file does not exist there.
   */
  readonly text: (path: string) => null | string;
  /**
   * Reads a file's text at the base revision, or null where the file did not exist there.
   */
  readonly textAtBase: (path: string) => null | string;
  /**
   * The workspace the changed paths belong to.
   */
  readonly workspace: Pick<IWorkspace, 'isTooling' | 'path'>;
}

/**
 * Defines what a set of start files reaches through its imports.
 */
export interface ImportReach {
  /**
   * The workspace's own files reached, the start files among them.
   */
  readonly files: ReadonlySet<string>;
  /**
   * The mark of an import in the workspace that resolves to no module, an asset import left out.
   *
   * A spec that imports a deleted module fails, and the runner's related-test selection never
   * reports that failure.
   */
  readonly missingImport: boolean;
}

/**
 * Defines what a scoped run hands the runner and what it measures.
 */
export interface ScopedRun {
  /**
   * The paths handed to the runner's related-test selection.
   */
  readonly related: readonly string[];
  /**
   * The sources coverage is measured over.
   */
  readonly scope: readonly string[];
}

/**
 * Describes the part of a recorded test run that {@link PriorSuiteRun} reads.
 */
export interface RecordedSuiteRun {
  readonly at?: string;
  readonly command?: string;
  readonly coverageGaps?: readonly string[];
  readonly failedSpecs?: readonly string[];
  /**
   * The mark of a run limited to named specs, absent where the run covered its whole scope.
   */
  readonly namedSpecRun?: unknown;
  /**
   * The record's last pass, kept beside its latest run, absent where none is recorded.
   */
  readonly passed?: { readonly at: string; readonly command: string; readonly tree: string };
  readonly status: 'fail' | 'pass';
  readonly tree?: string;
}

/**
 * Defines the reads {@link PriorSuiteRun.of} makes about a recorded run.
 */
export interface PriorSuiteRunLookup extends Pick<ChangeLookup, 'exists'> {
  /**
   * Decides whether a recorded command ran over the same scope as the run being planned.
   */
  readonly isSameScope: (command: string) => boolean;
}

/**
 * Defines what {@link PriorSuiteRun.narrowedRun} narrows a rerun from, beside the run it follows.
 */
export interface NarrowedRunInput {
  /**
   * The workspace's own files changed since the run the rerun follows.
   */
  readonly changedSince: readonly string[];
  /**
   * The sources the full scoped run would measure.
   */
  readonly scope: readonly string[];
}

/**
 * Defines the outcome of {@link PriorSuiteRun.narrowedRun}: the narrowed run, or the reason the
 * whole suite has to run.
 */
export type NarrowedRun =
  | { readonly run: ScopedRun; readonly wholeSuiteReason: null }
  | { readonly run?: never; readonly wholeSuiteReason: string };

/**
 * Defines the reads {@link RunnerInputs} makes about a workspace's files.
 */
export type RunnerInputsLookup = Pick<ChangeLookup, 'files' | 'text'>;

/**
 * Defines the reads {@link SpecFingerprints} makes about the checkout.
 */
export interface FingerprintLookup {
  /**
   * Lists the files of a workspace directory's build output, relative to the repository root.
   */
  readonly buildOutputsOf: (directory: string) => readonly string[];
  /**
   * Reads a file's bytes, or null where the file does not exist.
   */
  readonly bytes: (path: string) => Buffer | null;
  readonly exists: (path: string) => boolean;
  /**
   * Lists the checkout's files, tracked or untracked and not ignored, relative to the repository
   * root.
   */
  readonly files: () => readonly string[];
  /**
   * Reads a file's text, or null where the file does not exist.
   */
  readonly text: (path: string) => null | string;
  /**
   * Snapshots the working tree, returning the identifier of the tree object it is stored as.
   */
  readonly tree: () => string;
}

/**
 * Defines what {@link SpecFingerprints.of} fingerprints a workspace's specs over.
 */
export interface SpecFingerprintsOptions {
  readonly imports: IImportGraph;
  readonly lookup: FingerprintLookup;
  readonly owner: IWorkspace;
  /**
   * The runtime version every fingerprint takes in, such as Node's `process.version`.
   */
  readonly runtime: string;
  readonly workspaces: Pick<IRepository, 'findWorkspace' | 'transitiveDependenciesOf'>;
}

/**
 * Defines one spec's fingerprint, beside the closure and the reach it was taken over.
 */
export interface SpecFingerprint {
  /**
   * The checkout's files the spec reaches through its imports, the spec itself left out.
   */
  readonly closure: ReadonlySet<string>;
  readonly fingerprint: string;
  readonly reach: SpecReach;
}

/**
 * Defines what a spec's reach is judged from.
 */
export interface SpecReachOptions {
  readonly closure: ReadonlySet<string>;
  readonly spec: string;
  /**
   * The imports of the spec's closure that resolve to no module, each as `<path>:<specifier>`.
   */
  readonly unresolved: readonly string[];
}

export type SpecPass = z.infer<typeof SpecPassSchema>;

export type SpecImporter = z.infer<typeof SpecImporterSchema>;

export type SourceCoverage = z.infer<typeof SourceCoverageSchema>;

/**
 * Defines the checkout {@link SpecRecords.at} keeps its records in.
 */
export interface SpecRecordsOptions {
  readonly root: string;
}

/**
 * Defines a spec a selection may run or skip, with the fingerprint it had before the run.
 */
export interface SpecCandidate extends SpecFingerprint {
  readonly path: string;
}

/**
 * Defines what {@link SpecSelection.of} selects a run's specs from and which sources the run
 * measures.
 */
export interface SpecSelectionOptions {
  readonly fingerprints: SpecFingerprints;
  readonly records: SpecRecords;
  /**
   * The repository-relative sources the run measures coverage over.
   */
  readonly scope: readonly string[];
  /**
   * Decides whether a candidate spec belongs to the run.
   */
  readonly selects: (spec: Pick<SpecCandidate, 'closure' | 'path'>) => boolean;
  /**
   * The reaches whose spec the run may skip where the spec's recorded pass still holds.
   */
  readonly skippable: ReadonlySet<SpecReach>;
  /**
   * The workspace's specs, relative to the repository root, that the run's specs are selected from.
   */
  readonly specs: readonly string[];
}

/**
 * Defines what a {@link SpecSelection} holds once its candidates are fingerprinted.
 */
export interface SpecSelectionState extends Omit<SpecSelectionOptions, 'specs'> {
  readonly candidates: readonly SpecCandidate[];
}

/**
 * Defines a finished run's outcome as {@link SpecSelection.record} records it.
 */
export interface SpecRunRecord {
  /**
   * The fingerprints of the checkout as the run left it, built after the run ended.
   */
  readonly after: SpecFingerprints;
  /**
   * The ISO timestamp the run is recorded at.
   */
  readonly at: string;
  /**
   * The specs the run's report shows failing.
   */
  readonly failed: readonly string[];
  /**
   * The sources whose coverage fell short, or null where nothing was measured or the run wrote no
   * report.
   */
  readonly gaps: null | readonly string[];
  /**
   * The specs the run's report shows passing.
   */
  readonly passed: readonly string[];
}

/**
 * Defines what a selection writes the coverage records of its measured sources from.
 */
export interface SpecCoverageRecord {
  readonly after: SpecFingerprints;
  /**
   * Each spec's fingerprint after the run, by the spec's path.
   */
  readonly afterFingerprints: ReadonlyMap<string, string>;
  /**
   * The sources whose coverage fell short.
   */
  readonly uncovered: ReadonlySet<string>;
}

/**
 * Defines a source a run measures coverage over, as its selection sees it before the run.
 */
export interface ScopedSource {
  /**
   * The source's content hash before the run.
   */
  readonly hash: string;
  /**
   * The candidate specs whose closure holds the source, sorted by path.
   */
  readonly importers: SpecImporter[];
  readonly path: string;
  /**
   * The coverage recorded for the source, or null where none is.
   */
  readonly recorded: null | SourceCoverage;
}

/**
 * Defines what a scan of one file's text finds that its imports cannot show.
 */
export interface FileScan {
  /**
   * Whether the file loads code its imports do not show, by spawning a process, requiring or
   * importing a module at run time, or starting a worker.
   */
  readonly loadsAtRuntime: boolean;
  /**
   * Whether the file locates the real checkout.
   */
  readonly locatesCheckout: boolean;
  /**
   * Whether the file reads files from disk.
   */
  readonly readsLocation: boolean;
}

/**
 * Defines who the mechanical loop hands a failed check to.
 */
export const FailureRoute = Object.freeze({
  /**
   * The fixer the loop runs itself.
   */
  Fixer: 'fixer',
  /**
   * The session that started the verification.
   */
  Session: 'session',
  /**
   * The local-verifier agent.
   */
  Verifier: 'verifier',
} as const);

export type FailureRoute = (typeof FailureRoute)[keyof typeof FailureRoute];

/**
 * Defines why the mechanical loop handed a failed check on rather than settling it.
 */
export const FailureReason = Object.freeze({
  /**
   * A failure of a check no fixer is tried on.
   */
  Failed: 'failed',
  /**
   * A failure still standing after the fixer ran as often as {@link FixAttemptsBeforeAsk} allows.
   */
  FixedTwice: 'fixed-twice',
  /**
   * A failure the fixer ran on and left findings in.
   */
  FixerLeft: 'fixer-left',
} as const);

export type FailureReason = (typeof FailureReason)[keyof typeof FailureReason];

/**
 * Defines where a check stands once the mechanical loop has run it.
 */
export const CheckRunState = Object.freeze({
  /**
   * A run that left nothing for the loop to settle.
   */
  Clear: 'clear',
  Failed: 'failed',
} as const);

export type CheckRunState = (typeof CheckRunState)[keyof typeof CheckRunState];

/**
 * Defines why the mechanical loop stopped.
 */
export const MechanicalStopKind = Object.freeze({
  /**
   * A stop after {@link MechanicalLoopPasses} passes with checks still pending.
   */
  Bound: 'bound',
  /**
   * A stop on a refusal the round triggers raised before a run.
   */
  CheckIn: 'check-in',
  /**
   * A stop with no runnable check left pending.
   */
  Done: 'done',
  /**
   * A stop on failures the loop could not settle itself.
   */
  Failures: 'failures',
  /**
   * A stop on a tier reaching past the narrow set under the `ask` fan-out policy.
   */
  FanOut: 'fan-out',
} as const);

export type MechanicalStopKind = (typeof MechanicalStopKind)[keyof typeof MechanicalStopKind];

/**
 * Defines a planned check still awaiting a run or a waiver, as the mechanical loop reads it.
 */
export interface PendingCheck {
  readonly family: CheckFamily;
  /**
   * The family of a file-scoped check's per-file results, absent on a check recorded whole.
   */
  readonly fileFamily?: LocalVerifyingFileFamily;
  readonly id: string;
  /**
   * The mark of a check a command can run, false on the corpus review an agent carries out.
   */
  readonly runnable?: boolean;
}

/**
 * Defines a check's run that left nothing for the mechanical loop to settle.
 */
export interface ClearCheckRun {
  readonly check: PendingCheck;
  readonly coverageGaps?: never;
  readonly failedSpecs?: never;
  readonly log?: never;
  readonly logText?: never;
  readonly state: typeof CheckRunState.Clear;
}

/**
 * Defines a check's failed run, with the evidence its record kept.
 */
export interface FailedCheckRun {
  readonly check: PendingCheck;
  /**
   * The sources whose coverage fell short, absent where the run measured none.
   */
  readonly coverageGaps?: readonly string[];
  /**
   * The specs the run's report shows failing, absent on a check that is not a test.
   */
  readonly failedSpecs?: readonly string[];
  /**
   * The path of the run's log, relative to the checkout.
   */
  readonly log?: string;
  readonly logText?: string;
  readonly state: typeof CheckRunState.Failed;
}

/**
 * Defines a check's run as the mechanical loop settles it.
 */
export type CheckRun = ClearCheckRun | FailedCheckRun;

/**
 * Defines the steps the mechanical loop takes through the local-verifying script.
 */
export interface MechanicalLoopSteps {
  /**
   * Applies the fixer to the files a check last failed, and resolves true where none still fails.
   */
  fix(id: string): Promise<boolean>;
  /**
   * Lists the planned checks still awaiting a run or a waiver.
   */
  pending(): readonly PendingCheck[];
  /**
   * Lists the refusals that stop a run of the named checks.
   */
  refusalsFor(ids: readonly string[]): readonly string[];
  /**
   * Runs the checks at once, and resolves to where each stands afterward.
   */
  run(checks: readonly PendingCheck[]): Promise<readonly CheckRun[]>;
}

/**
 * Defines the breadth an invocation asked for beyond what the change reaches.
 */
export interface RequestedBreadth {
  /**
   * Whether every workspace was asked for, as `--all` asks.
   */
  readonly all: boolean;
  /**
   * The ids of the checks `--include` forced into the plan.
   */
  readonly included: ReadonlySet<string>;
}

/**
 * Defines what {@link MechanicalLoop.of} runs the loop over.
 */
export interface MechanicalLoopOptions {
  readonly breadth: RequestedBreadth;
  /**
   * The paths the change touches, relative to the repository root.
   */
  readonly changedPaths: readonly string[];
  /**
   * The policy for a tier that reaches past the narrow set.
   */
  readonly fanOutPolicy: FanOutPolicy;
  readonly repository: Pick<IRepository, 'findWorkspace'>;
  readonly steps: MechanicalLoopSteps;
}

/**
 * Defines a check past the narrow set, with the workspace that puts it there.
 */
export interface LeftOutCheck {
  readonly id: string;
  readonly workspace: string;
}

/**
 * Defines a failed check the mechanical loop hands on, with why and to whom.
 */
export interface MechanicalFailure {
  readonly reason: FailureReason;
  readonly route: Exclude<FailureRoute, typeof FailureRoute.Fixer>;
  readonly run: FailedCheckRun;
}

interface MechanicalStopFields {
  readonly failures?: never;
  readonly narrowSet?: never;
  readonly passes?: never;
  readonly refusals?: never;
  readonly tier?: never;
  readonly widening?: never;
}

/**
 * Defines the stop that ended the mechanical loop, by its {@link MechanicalStopKind}.
 */
export type MechanicalStop =
  | (MechanicalStopFields & { readonly kind: typeof MechanicalStopKind.Done })
  | (Omit<MechanicalStopFields, 'failures'> & {
      readonly failures: readonly MechanicalFailure[];
      readonly kind: typeof MechanicalStopKind.Failures;
    })
  | (Omit<MechanicalStopFields, 'narrowSet' | 'tier' | 'widening'> & {
      readonly kind: typeof MechanicalStopKind.FanOut;
      readonly narrowSet: readonly string[];
      readonly tier: number;
      readonly widening: readonly LeftOutCheck[];
    })
  | (Omit<MechanicalStopFields, 'passes'> & {
      readonly kind: typeof MechanicalStopKind.Bound;
      readonly passes: number;
    })
  | (Omit<MechanicalStopFields, 'refusals'> & {
      readonly kind: typeof MechanicalStopKind.CheckIn;
      readonly refusals: readonly string[];
    });

/**
 * Defines what {@link MechanicalOutcome} reports.
 */
export interface MechanicalOutcomeData {
  /**
   * The ids of the pending checks only the corpus review settles.
   */
  readonly awaitingReview: readonly string[];
  /**
   * The checks left to CI under the `narrow` fan-out policy.
   */
  readonly leftToCi: readonly LeftOutCheck[];
  readonly stop: MechanicalStop;
}
