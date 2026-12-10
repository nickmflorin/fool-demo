import { relative } from 'node:path';

import { messageOf } from '@larder/node-lib/errors';
import { Checkout } from '@tooling/github/checkouts';
import type { TreeSource } from '@tooling/github/git/trees';
import {
  CheckPosture,
  CheckTool,
  CheckTrigger,
  PostureIsOn,
  RuleDiffReadsStaged,
} from '@tooling/monorepo/config/checks';
import type { ScheduleRow } from '@tooling/monorepo/model/checks';

import type { CheckOutcome, CheckRun, FileCheck } from './families/outcome.mts';

import { runCspell } from './families/cspell.mts';
import { ownsFile, runEslint, runEslintTyped } from './families/eslint.mts';
import { runJsdoc } from './families/jsdoc.mts';
import { EmptyOutcome } from './families/outcome.mts';
import { runPrettier } from './families/prettier.mts';
import { runRuleDiff } from './families/rule-diff/run.mts';
import { ledgerFor } from './ledger.mts';

/**
 * Defines the triggers a Claude Code hook fires, which this runner serves; the git triggers have
 * entry points of their own.
 */
export const SessionTriggers = [
  CheckTrigger.AfterEdit,
  CheckTrigger.AtStop,
  CheckTrigger.AtSubagentStop,
] as const satisfies readonly CheckTrigger[];

export type SessionTrigger = (typeof SessionTriggers)[number];

export const isSessionTrigger = (value: string | undefined): value is SessionTrigger =>
  SessionTriggers.includes(value as SessionTrigger);

/**
 * Defines one checkout's share of a run: the files to check, all inside the root.
 */
export interface CheckTarget {
  readonly files: readonly string[];
  readonly root: string;
}

export interface ToolOutcome {
  /**
   * The milliseconds the checker took, summed across its passes where it ran more than once, and
   * absent where the outcome was not measured.
   */
  readonly elapsedMs?: number;
  readonly outcome: CheckOutcome;
  readonly posture: Exclude<CheckPosture, typeof CheckPosture.Off>;
  readonly tool: FileCheck;
}

const Adapters: Record<FileCheck, (run: CheckRun) => CheckOutcome | Promise<CheckOutcome>> = {
  [CheckTool.Cspell]: runCspell,
  [CheckTool.Eslint]: runEslint,
  [CheckTool.EslintTyped]: runEslintTyped,
  [CheckTool.Jsdoc]: runJsdoc,
  [CheckTool.Prettier]: runPrettier,
  [CheckTool.RuleDiff]: runRuleDiff,
};

interface MeasuredToolOutcome extends ToolOutcome {
  readonly elapsedMs: number;
}

interface ToolOutcomePair {
  readonly earlier: MeasuredToolOutcome | null;
  readonly later: MeasuredToolOutcome | null;
}

const mergeToolOutcomes = ({ earlier, later }: ToolOutcomePair): MeasuredToolOutcome | null => {
  if (earlier === null) {
    return later;
  }
  if (later === null) {
    return earlier;
  }
  return {
    elapsedMs: earlier.elapsedMs + later.elapsedMs,
    outcome: {
      findings: [...earlier.outcome.findings, ...later.outcome.findings],
      guidance: earlier.outcome.guidance === '' ? later.outcome.guidance : earlier.outcome.guidance,
      notes: [...earlier.outcome.notes, ...later.outcome.notes],
      passed: [...earlier.outcome.passed, ...later.outcome.passed],
      retyped: [...(earlier.outcome.retyped ?? []), ...(later.outcome.retyped ?? [])],
      rewrote: [...earlier.outcome.rewrote, ...later.outcome.rewrote],
      skipped: [...earlier.outcome.skipped, ...later.outcome.skipped],
    },
    posture: earlier.posture,
    tool: earlier.tool,
  };
};

/**
 * Defines the trigger, schedule row and launch checkout one {@link runTarget} call runs under.
 */
export interface RunTargetOptions {
  readonly cells: ScheduleRow;
  /**
   * A callback that answers whether the ledger already holds a pass for a file that a checker
   * accepts, which leaves the file out of that checker's run; absent where nothing is trusted.
   */
  readonly isVerified?: (tool: FileCheck, file: string) => boolean;
  /**
   * The checkout the hook was launched from.
   */
  readonly launchRoot: string;
  readonly trigger: CheckTrigger;
}

/**
 * Runs one checker, and in a session reports a checker that throws as a note on its outcome.
 *
 * A throw in a session would otherwise end the whole pass, dropping every other checker's findings
 * and rewrites for a "failed open" line nobody reads. At a commit or a push the throw is left to
 * propagate, because the git entry point fails closed and a note there would let the change through
 * unchecked.
 */
const outcomeOf = async (tool: FileCheck, run: CheckRun): Promise<CheckOutcome> => {
  if (!isSessionTrigger(run.trigger)) {
    return Adapters[tool](run);
  }
  try {
    return await Adapters[tool](run);
  } catch (error) {
    return {
      ...EmptyOutcome,
      notes: [`${tool} could not run in ${run.root}: ${messageOf(error)}`],
    };
  }
};

/**
 * Runs every scheduled checker over one checkout's files.
 *
 * Formatting is owned by exactly one checker per file. When ESLint's cell is `fix`, ESLint takes
 * the files it owns, `prettier/prettier` formats them inside that pass, and standalone Prettier
 * covers the rest, including any file ESLint was handed and could not lint because its workspace
 * configuration did not load, so no file is formatted twice and none goes unformatted. When
 * ESLint's cell is `block` or `warn` it rewrites nothing, so Prettier keeps every file it covers
 * and runs first; ESLint then reports on an already-formatted file, and `prettier/prettier` has
 * nothing to say. Where ESLint is off Prettier covers every file kind. CSpell, the JSDoc shape
 * check and the rule-diff pass run once every checker that rewrites a file has finished, so they
 * judge the rewritten files. Where the row turns on `eslint-typed`, it runs in the type-free pass's
 * place on the same terms, since the whole configuration holds every rule the tier does.
 *
 * A file the ledger holds a pass for that a checker accepts is left out of that checker's run, and
 * which files are left out is decided for every checker before the first one runs, against the
 * content they held then. The blobs of the files the rule-diff check judges are read at that moment
 * too, so they are the blobs from before any rewrite.
 *
 * Where that read throws at a session trigger, the run carries on with no blobs, so one failed read
 * never costs the session every checker's findings. At a commit or a push the throw propagates, so
 * the git entry points fail closed.
 *
 * @param {CheckTarget} target The checkout and its files.
 * @param {RunTargetOptions} options
 *   The trigger, its schedule row, the launch checkout and what the ledger verified.
 *
 * @returns {Promise<ToolOutcome[]>}
 *   What each scheduled checker did, in the order ESLint, Prettier, CSpell, JSDoc and rule-diff,
 *   leaving out a checker that never ran and merging Prettier's passes into one outcome.
 */
export const runTarget = async (
  target: CheckTarget,
  { cells, isVerified, launchRoot, trigger }: RunTargetOptions,
): Promise<ToolOutcome[]> => {
  const verifiedFor = (tool: FileCheck): ReadonlySet<string> =>
    new Set(target.files.filter(file => isVerified?.(tool, file) === true));

  const verified: Record<FileCheck, ReadonlySet<string>> = {
    [CheckTool.Cspell]: verifiedFor(CheckTool.Cspell),
    [CheckTool.Eslint]: verifiedFor(CheckTool.Eslint),
    [CheckTool.EslintTyped]: verifiedFor(CheckTool.EslintTyped),
    [CheckTool.Jsdoc]: verifiedFor(CheckTool.Jsdoc),
    [CheckTool.Prettier]: verifiedFor(CheckTool.Prettier),
    [CheckTool.RuleDiff]: verifiedFor(CheckTool.RuleDiff),
  };

  const unverified = (tool: FileCheck, files: readonly string[]): string[] =>
    files.filter(file => !verified[tool].has(file));

  const ruleDiffFiles = unverified(CheckTool.RuleDiff, target.files);

  const readBlobs = (): ReadonlyMap<string, string> => {
    try {
      return Checkout.at(target.root).blobsOf(
        ruleDiffFiles.map(file => relative(target.root, file)),
        { staged: RuleDiffReadsStaged[trigger] },
      );
    } catch (error) {
      if (!isSessionTrigger(trigger)) {
        throw error;
      }
      /* eslint-disable-next-line no-console -- a hook has no structured logger */
      console.warn(`check-runner could not read the blobs in ${target.root}: ${messageOf(error)}`);
      return new Map<string, string>();
    }
  };

  const blobsBeforeRewrite =
    !PostureIsOn[cells[CheckTool.RuleDiff]] || ruleDiffFiles.length === 0
      ? new Map<string, string>()
      : readBlobs();

  const runTool = async (
    tool: FileCheck,
    files: readonly string[],
  ): Promise<MeasuredToolOutcome | null> => {
    const posture = cells[tool];
    if (posture === CheckPosture.Off || files.length === 0) {
      return null;
    }
    const run: CheckRun = {
      blobsBeforeRewrite,
      files,
      launchRoot,
      posture,
      root: target.root,
      trigger,
    };
    const startedAt = performance.now();
    const outcome = await outcomeOf(tool, run);
    return { elapsedMs: performance.now() - startedAt, outcome, posture, tool };
  };

  const lint = PostureIsOn[cells[CheckTool.EslintTyped]] ? CheckTool.EslintTyped : CheckTool.Eslint;
  const eslintFiles = PostureIsOn[cells[lint]] ? target.files.filter(file => ownsFile(file)) : [];
  if (cells[lint] === CheckPosture.Fix) {
    const [firstPrettier, lintOutcome] = await Promise.all([
      runTool(
        CheckTool.Prettier,
        unverified(
          CheckTool.Prettier,
          target.files.filter(file => !eslintFiles.includes(file)),
        ),
      ),
      runTool(lint, unverified(lint, eslintFiles)),
    ]);
    const secondPrettier = await runTool(
      CheckTool.Prettier,
      unverified(
        CheckTool.Prettier,
        target.files.filter(file => lintOutcome?.outcome.skipped.includes(file) === true),
      ),
    );
    const [cspellOutcome, jsdocOutcome, ruleDiffOutcome] = await Promise.all([
      runTool(CheckTool.Cspell, unverified(CheckTool.Cspell, target.files)),
      runTool(CheckTool.Jsdoc, unverified(CheckTool.Jsdoc, target.files)),
      runTool(CheckTool.RuleDiff, ruleDiffFiles),
    ]);
    return [
      lintOutcome,
      mergeToolOutcomes({ earlier: firstPrettier, later: secondPrettier }),
      cspellOutcome,
      jsdocOutcome,
      ruleDiffOutcome,
    ].flatMap(outcome => (outcome === null ? [] : [outcome]));
  }
  const prettierOutcome = await runTool(
    CheckTool.Prettier,
    unverified(CheckTool.Prettier, target.files),
  );
  const [cspellOutcome, lintOutcome, jsdocOutcome, ruleDiffOutcome] = await Promise.all([
    runTool(CheckTool.Cspell, unverified(CheckTool.Cspell, target.files)),
    runTool(lint, unverified(lint, eslintFiles)),
    runTool(CheckTool.Jsdoc, unverified(CheckTool.Jsdoc, target.files)),
    runTool(CheckTool.RuleDiff, ruleDiffFiles),
  ]);
  return [lintOutcome, prettierOutcome, cspellOutcome, jsdocOutcome, ruleDiffOutcome].flatMap(
    outcome => (outcome === null ? [] : [outcome]),
  );
};

/**
 * Defines the trigger, schedule row and launch checkout one {@link runTargets} call runs under, and
 * whether the ledger may leave a file out.
 */
export interface RunTargetsOptions extends Omit<RunTargetOptions, 'isVerified'> {
  /**
   * The state the run judges, which the ledger keys against: the working tree where absent, or the
   * index at a commit.
   */
  readonly snapshotSource?: TreeSource;
  /**
   * Whether a file the ledger holds a pass for is left out of a checker's run, and the run's own
   * passes and rewrites recorded; true at `Stop` and at a commit where the settings turn
   * `trustLedger` on, and never after an edit, which is too frequent to snapshot the checkout for.
   */
  readonly trustsLedger: boolean;
}

/**
 * Runs every scheduled checker over each checkout's files in turn, and, where the ledger is
 * trusted, records what the run passed and the rewrites that leave every declaration's type as it
 * was as a fixer's, so the next check and the local-verifying results reading a file stay current
 * behind it.
 *
 * @param {readonly CheckTarget[]} targets The checkouts and their files.
 * @param {RunTargetsOptions} options
 *   The trigger, its schedule row, the launch checkout and whether the ledger is trusted.
 *
 * @returns {Promise<ToolOutcome[]>} What each scheduled checker did, across every checkout.
 */
export const runTargets = async (
  targets: readonly CheckTarget[],
  { cells, launchRoot, snapshotSource, trigger, trustsLedger }: RunTargetsOptions,
): Promise<ToolOutcome[]> => {
  const outcomes: ToolOutcome[] = [];
  for (const target of targets) {
    const ledger = trustsLedger ? ledgerFor(target.root, { source: snapshotSource }) : null;
    const ran = await runTarget(target, {
      cells,
      isVerified: ledger?.isVerified,
      launchRoot,
      trigger,
    });
    ledger?.recordRewrites(
      ran.flatMap(({ outcome }) =>
        outcome.rewrote.filter(path => !(outcome.retyped ?? []).includes(path)),
      ),
    );
    for (const { outcome, tool } of ran) {
      ledger?.recordPasses(tool, outcome.passed);
    }
    outcomes.push(...ran);
  }
  return outcomes;
};
