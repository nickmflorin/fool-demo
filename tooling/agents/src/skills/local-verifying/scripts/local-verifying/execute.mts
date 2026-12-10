import { spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join, relative } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

import { stdout } from '@larder/node-lib/output/stdout';
import { dependencyLevels } from '@tooling/github/affected';
import { GitClient } from '@tooling/github/client';
import { snapshotTree } from '@tooling/github/git/trees';
import { workerLimitOf } from '@tooling/lib/concurrency';
import { LocalFindingsHeading } from '@tooling/lib/local-files';
import { localFindingsIn } from '@tooling/lib/validator';
import type { LocalVerifyingFileFamily } from '@tooling/monorepo/config/local-verifying';
import { CheckFamily, FailureTailLines } from '@tooling/monorepo/config/local-verifying';
import { Repository } from '@tooling/monorepo/model';

import type { CheckOutput } from './buffered-output.mts';
import type { BlockedPrerequisite } from './build-scheduler.mts';
import type { CheckSteps } from './run-at-once.mts';
import type {
  Check,
  CheckAtBase,
  CheckOutputOptions,
  FileCheck,
  NamedSpecRun,
  Options,
  Planned,
  Session,
  SessionCheckout,
} from './types.mts';
import type { FileEntry, FileOutcome } from './verdicts.mts';

import {
  clearTestReports,
  coverageGapsOf,
  failedSpecsOf,
  PriorTestRunSchema,
  testCheckEnvOf,
  testNarrowingOf,
  testScopeOf,
} from '../../failed-specs.mts';
import { writeFileRecord } from '../../ledger.mts';
import { TestRunScope } from '../../schemas.mts';

import { createBufferedOutput } from './buffered-output.mts';
import { createBuildScheduler } from './build-scheduler.mts';
import { withLock } from './check-lock.mts';
import { baseTakenAtOf } from './checkout.mts';
import { namedSpecCommandFor } from './named-spec-run.mts';
import { createPlanSession, isPlanStaleAfter } from './plan-session.mts';
import { buildPlan } from './plan.mts';
import {
  checksDirectoryOf,
  distSignature,
  isFileCheck,
  logPathOf,
  logsDirectoryOf,
  pendingEntriesOf,
  readRecord,
  stateOf,
  writeRecord,
} from './records.mts';
import { chargeWindowSeconds, roundCountsAfter } from './rounds.mts';
import { runAtOnce } from './run-at-once.mts';
import { safeName } from './strings.mts';
import { CheckState } from './types.mts';
import { failedByLog, lintOutcomeOf, readVerdicts } from './verdicts.mts';

const LockPollMilliseconds = 2000;

const CheckWorkersVariable = 'LARDER_CHECK_WORKERS';

const CountsAsPassed = {
  [CheckState.Fail]: false,
  [CheckState.LeftToCi]: false,
  [CheckState.Never]: false,
  [CheckState.Pass]: true,
  [CheckState.Stale]: false,
  [CheckState.Unavailable]: false,
  [CheckState.Waived]: false,
} as const satisfies Record<CheckState, boolean>;

export interface CommandRun {
  readonly command: string;
  /**
   * The variables added to the command's environment, which carry a test check's id and prior run
   * to the coverage delta while leaving the command's text, and so its fingerprint, unchanged.
   */
  readonly env?: Readonly<Record<string, string>>;
  readonly log: string;
  readonly root: string;
}

interface LoggedCheck {
  readonly id: string;
  readonly logText: string;
}

/**
 * Defines the context {@link execute} runs a check in and records its result against.
 */
export interface ExecuteOptions {
  /**
   * The ISO instant since which HEAD has held the newest base update, or undefined where none
   * was read, so the check's runs count from the last PASSING alone.
   */
  readonly baseTakenAt: string | undefined;
  readonly namedSpecRun?: NamedSpecRun;
  readonly output?: CheckOutput;
  /**
   * The runner that spawns the check's command and settles with its exit code.
   *
   * @default runCommand
   */
  readonly runner?: (run: CommandRun) => Promise<number>;
  readonly session: Session;
  readonly tree: string;
}

/**
 * Defines a request to run one planned test check over spec files named on judgment, in place of
 * the scope the plan gave it.
 */
export interface NamedSpecRequest {
  readonly id: string;
  readonly reason: string;
  readonly specs: readonly string[];
}

/**
 * Runs a shell command in the checkout with the run's variables merged into its environment,
 * writing its output to a log, and settles with its exit code.
 */
export const runCommand = ({ command, env, log, root }: CommandRun): Promise<number> =>
  new Promise<number>(settle => {
    const output = createWriteStream(log);

    const child = spawn(command, {
      cwd: root,
      env: { ...process.env, ...env, FORCE_COLOR: '0', NO_COLOR: '1' },
      shell: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    child.stdout.pipe(output, { end: false });
    child.stderr.pipe(output, { end: false });
    child.on('error', error => output.end(`${error.message}\n`, () => settle(1)));
    child.on('close', code => output.end(() => settle(code ?? 1)));
  });

const reportLocalFindingsOf = ({ id, logText }: LoggedCheck, output: CheckOutput): void => {
  const findings = localFindingsIn(logText);
  if (findings.length > 0) {
    output.warn(`${id} — ${LocalFindingsHeading}`, { icon: false });
    output.write(findings.join('\n'));
  }
};

/**
 * Runs one check's command, records its result, revokes any waiver the check carried, and drops the
 * session's plan where the run wrote a file the plan was made from. A failed run prints the tail of
 * its log with the failure.
 *
 * A test check's reports are cleared before it runs, because a run killed by a timeout writes none
 * and would otherwise read the previous run's failures as its own.
 *
 * A named-spec run measures no coverage, and its record carries the specs the session named rather
 * than the ones its report lists. Vitest matches a spec filter by inclusion, so a report can list a
 * file whose path merely contains a named one.
 */
export const execute = async (
  check: Check,
  {
    baseTakenAt,
    namedSpecRun,
    output = stdout,
    runner = runCommand,
    session,
    tree,
  }: ExecuteOptions,
): Promise<number> => {
  mkdirSync(logsDirectoryOf(session.root), { recursive: true });
  const log = logPathOf({ id: check.id, root: session.root });
  const query = { id: check.id, root: session.root };
  const isTest = check.family === CheckFamily.Test;
  const measuresCoverage = isTest && namedSpecRun === undefined;
  const prior = readRecord(query);
  if (isTest) {
    clearTestReports(query);
  }
  const startedAt = Date.now();
  output.heading(`run ${check.id}: ${check.label ?? check.command}`);

  const exitCode = await runner({
    command: check.command,
    env: isTest
      ? testCheckEnvOf({
          command: check.command,
          id: check.id,
          prior: prior === null ? undefined : PriorTestRunSchema.parse(prior),
        })
      : undefined,
    log,
    root: session.root,
  });

  const seconds = Math.round((Date.now() - startedAt) / 1000);
  const dirtied = snapshotTree(session.root) !== tree;
  const at = new Date().toISOString();
  writeRecord({
    id: check.id,
    record: {
      ...roundCountsAfter(prior, { baseTakenAt, root: session.root, seconds }),
      at,
      command: check.command,
      coverageGaps: measuresCoverage ? coverageGapsOf(query) : undefined,
      dirtied,
      distSignature:
        check.family === CheckFamily.Build && check.directory !== undefined
          ? distSignature({ directory: check.directory, root: session.root })
          : undefined,
      exitCode,
      failedSpecs: isTest ? failedSpecsOf(query) : undefined,
      fingerprint: check.fingerprint,
      log: relative(session.root, log),
      namedSpecRun,
      narrowedFrom: measuresCoverage ? testNarrowingOf(query) : undefined,
      passed:
        measuresCoverage && exitCode === 0 ? { at, command: check.command, tree } : prior?.passed,
      scope: isTest ? (testScopeOf(query) ?? TestRunScope.Whole) : undefined,
      seconds,
      status: exitCode === 0 ? 'pass' : 'fail',
      tree,
    },
    root: session.root,
  });
  session.repository.checkWaivers.revoke(check.id);
  if (isPlanStaleAfter({ dirtied, family: check.family })) {
    session.planned.invalidate();
  }
  if (exitCode === 0) {
    output.success(`pass ${check.id} (${seconds}s)`);
    reportLocalFindingsOf({ id: check.id, logText: readFileSync(log, 'utf8') }, output);
  } else {
    output.error(
      `FAIL ${check.id} exit ${exitCode} (${seconds}s) — last ${FailureTailLines} lines of ` +
        `${relative(session.root, log)}:`,
    );
    output.write(readFileSync(log, 'utf8').split('\n').slice(-FailureTailLines).join('\n'));
  }
  if (dirtied) {
    output.warn(
      `note: the working tree changed while ${check.id} ran, so its result is already stale`,
    );
  }
  return exitCode;
};

const lockHolderAlive = (lock: string): boolean => {
  const holder = Number(readFileSync(lock, 'utf8'));
  if (!Number.isInteger(holder) || holder <= 0) {
    return true;
  }
  try {
    process.kill(holder, 0);
    return true;
  } catch (error) {
    return !(error instanceof Error && 'code' in error && error.code === 'ESRCH');
  }
};

const buildLibrary = (
  id: string,
  { baseTakenAt, plan }: Pick<Planned, 'baseTakenAt' | 'plan'>,
  session: Session,
): Promise<number> =>
  withLock(
    id,
    async () => {
      const check = plan.allChecks.find(candidate => candidate.id === id);
      if (check === undefined) {
        throw new Error(`The plan names no ${id}.`);
      }
      if (CountsAsPassed[stateOf(session, check)]) {
        return 0;
      }
      const output = createBufferedOutput();
      try {
        return await execute(check, { baseTakenAt, output, session, tree: plan.tree });
      } finally {
        output.flush(stdout);
      }
    },
    {
      directory: checksDirectoryOf(session.root),
      isHolderAlive: lockHolderAlive,
      wait: () => delay(LockPollMilliseconds),
    },
  );

/**
 * Builds the libraries a check reads that have no current pass, a dependency level at a time and
 * every library of a level at once.
 */
export const buildPrerequisites = (
  check: Check,
  { builds, plan }: Planned,
  session: SessionCheckout,
): Promise<BlockedPrerequisite | null> => {
  const stale = check.requires.filter(id => {
    const requirement = plan.allChecks.find(candidate => candidate.id === id);
    return requirement === undefined || !CountsAsPassed[stateOf(session, requirement)];
  });

  const levels = dependencyLevels(
    new Set(stale.map(id => id.slice('build:'.length))),
    plan.dependencies,
  );
  return builds.buildLevels(levels.map(level => level.map(name => `build:${name}`)));
};

/**
 * Opens one process's session over a checkout, whose plan is made on its first read.
 */
export const openSession = (options: Options, root: string): Session => {
  const session: Session = {
    options,
    planned: createPlanSession(() => {
      const plan = buildPlan(options, root);
      const baseTakenAt = baseTakenAtOf({
        base: plan.base,
        client: GitClient.at({ cwd: root }),
        since: options.since,
      });
      return {
        baseTakenAt,
        builds: createBuildScheduler(id => buildLibrary(id, { baseTakenAt, plan }, session)),
        plan,
      };
    }),
    repository: Repository.at(root),
    root,
  };
  return session;
};

const writeFileOutcomes = (
  root: string,
  family: LocalVerifyingFileFamily,
  entries: readonly FileEntry[],
  outcomeOf: (entry: FileEntry) => FileOutcome,
): void => {
  const at = new Date().toISOString();
  for (const entry of entries) {
    writeFileRecord(root, {
      ...entry.key,
      ...outcomeOf(entry),
      at,
      family,
      path: entry.path,
    });
  }
};

/**
 * Runs a file-scoped check over the files without a current pass, and records each file's result.
 */
export const runFileCheck = async (
  check: FileCheck,
  { baseTakenAt, plan }: Pick<Planned, 'baseTakenAt' | 'plan'>,
  session: Session,
  output: CheckOutput,
): Promise<number> => {
  const { root } = session;
  const pending = pendingEntriesOf(root, check);
  if (pending.length === 0) {
    output.success(`pass ${check.id} (every file already has a current pass)`);
    return 0;
  }
  mkdirSync(logsDirectoryOf(root), { recursive: true });
  const report = join(logsDirectoryOf(root), `${safeName(check.id)}.verdicts.json`);
  rmSync(report, { force: true });

  const exitCode = await execute(
    {
      ...check,
      command: check.commandFor(
        pending.map(entry => entry.path),
        { report },
      ),
      label: `${check.label ?? check.id} · ${pending.length} to run`,
    },
    { baseTakenAt, output, session, tree: plan.tree },
  );

  if (check.fileFamily === 'lint') {
    const verdicts = readVerdicts(report);
    writeFileOutcomes(root, 'lint', pending, entry => lintOutcomeOf(verdicts[entry.path]));
  } else {
    const failed = failedByLog(
      pending,
      exitCode,
      readFileSync(logPathOf({ id: check.id, root }), 'utf8'),
    );

    writeFileOutcomes(root, check.fileFamily, pending, entry => ({
      blockingRules: [],
      status: failed.has(entry.path) ? 'fail' : 'pass',
      typeAwareMessages: 0,
      typeAwareRules: [],
    }));
  }
  return exitCode;
};

const prepareCheck =
  (session: SessionCheckout) =>
  async (check: Check, planned: Planned, output: CheckOutput): Promise<null | number> => {
    if (check.runnable === false) {
      output.error(`${check.id} is agent-driven: run review-scope, review, then record`);
      return 2;
    }
    if (check.unavailable) {
      output.warn(`unavailable ${check.id}: ${check.unavailable}`);
      return 2;
    }
    const blocked = await buildPrerequisites(check, planned, session);
    if (blocked !== null) {
      output.error(`blocked ${check.id}: prerequisite ${blocked.id} did not pass`);
      return blocked.exitCode;
    }
    return null;
  };

const checkStepsOf = (session: Session): CheckSteps<Planned, CheckAtBase> => ({
  find: ({ plan }, id) => plan.allChecks.find(candidate => candidate.id === id),
  planned: session.planned,
  prepare: prepareCheck(session),
  run: (check, planned, output) => {
    if (isFileCheck(check)) {
      return runFileCheck(check, planned, session, output);
    }
    return check.family === CheckFamily.Build
      ? planned.builds.buildOnce(check.id)
      : execute(check, {
          baseTakenAt: planned.baseTakenAt,
          output,
          session,
          tree: planned.plan.tree,
        });
  },
});

const chargingWindow = async (root: string, run: () => Promise<number>): Promise<number> => {
  const startedAt = Date.now();
  try {
    return await run();
  } finally {
    chargeWindowSeconds(root, Math.round((Date.now() - startedAt) / 1000));
  }
};

export const runChecks = (
  ids: readonly string[],
  session: Session,
  { output = stdout }: CheckOutputOptions = {},
): Promise<number> => {
  const { limit, warning } = workerLimitOf({
    cores: availableParallelism(),
    name: CheckWorkersVariable,
    requested: process.env[CheckWorkersVariable],
  });
  if (warning !== null) {
    output.warn(warning);
  }
  return chargingWindow(session.root, () =>
    runAtOnce(ids, checkStepsOf(session), output, { limit }),
  );
};

/**
 * Defines a named-spec request once it is resolved to the command that runs it.
 */
interface ResolvedNamedSpecs {
  readonly command: string;
  readonly reason: string;
  readonly specs: NamedSpecRun['specs'];
}

const namedSpecStepsOf = (
  { command, reason, specs }: ResolvedNamedSpecs,
  session: Session,
): CheckSteps<Planned, CheckAtBase> => ({
  ...checkStepsOf(session),
  run: (check, { baseTakenAt, plan }, output) =>
    execute(
      { ...check, command, label: `named specs (${specs.length} files)` },
      {
        baseTakenAt,
        namedSpecRun: { base: check.base, reason, replaced: check.command, specs },
        output,
        session,
        tree: plan.tree,
      },
    ),
});

/**
 * Runs a planned test check over spec files named on judgment, after building its prerequisites,
 * and records the run as standing in for the planned one, or refuses the request before anything
 * is built where the named specs cannot stand in for the check.
 */
export const runNamedSpecs = (request: NamedSpecRequest, session: Session): Promise<number> => {
  const { plan } = session.planned.current();
  const check = plan.allChecks.find(candidate => candidate.id === request.id);
  if (check === undefined) {
    return chargingWindow(session.root, () =>
      runAtOnce([request.id], checkStepsOf(session), stdout, { limit: 1 }),
    );
  }
  const named = namedSpecCommandFor(check, {
    repository: session.repository,
    root: session.root,
    specs: request.specs,
  });
  if (named.refusal !== undefined) {
    stdout.error(named.refusal);
    return Promise.resolve(2);
  }
  const first = named.specs.at(0);
  if (first === undefined) {
    stdout.error(`cannot run ${request.id} over named specs: no spec was named`);
    return Promise.resolve(2);
  }
  const steps = namedSpecStepsOf(
    {
      command: named.command,
      reason: request.reason,
      specs: [first, ...named.specs.slice(1)],
    },
    session,
  );
  return chargingWindow(session.root, () => runAtOnce([request.id], steps, stdout, { limit: 1 }));
};
