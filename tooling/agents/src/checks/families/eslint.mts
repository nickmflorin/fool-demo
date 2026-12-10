import { existsSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

import { ESLint } from 'eslint';
import { messageOf } from '@larder/node-lib/errors';
import { stdout } from '@larder/node-lib/output/stdout';
import { loadWorkspaceLintConfig } from '@tooling/eslint/dev/configs';
import { tierPostures, toTierConfig } from '@tooling/eslint/dev/tier-config';
import type { LineChanges } from '@tooling/github/git';
import { changedLinesAgainstEvery, workingTreeParentsOf } from '@tooling/github/git';
import { CommandError, gitOrNull } from '@tooling/github/git/runner';
import type { CheckTrigger } from '@tooling/monorepo/config/checks';
import { LintableExtensions } from '@tooling/monorepo/config/extensions';
import { isExemptFromChangedLines } from '@tooling/monorepo/model';

import type { CheckOutcome, CheckRun } from './outcome.mts';
import type { Linter } from 'eslint';

import { fixMovesTypes } from '../../skills/local-verifying/index.mts';

import { couldNotRun } from './outcome.mts';

/**
 * Defines the rule tier each trigger lints with.
 *
 * Every trigger but an edit runs the program-free tier, because each judges finished text with no
 * type program; the type-aware rules a commit may run are a check of their own.
 */
const TierOf = {
  'after-edit': 'edit-safe',
  'at-commit': 'program-free',
  'at-push': 'program-free',
  'at-stop': 'program-free',
  'at-subagent-stop': 'program-free',
} as const satisfies Record<CheckTrigger, Parameters<typeof toTierConfig>[1]>;

const EslintGuidance = [
  'Resolve each ESLint finding in the file it names. Whatever a fixer could resolve at this',
  'trigger was rewritten already; what is listed is resolved by hand, on the terms of',
  'docs/wiki/practices/monorepo/eslint.md and never by a disable directive.',
].join('\n');

export const ownsFile = (file: string): boolean =>
  LintableExtensions.some(extension => file.endsWith(extension));

/**
 * Resolves the workspace a file is linted under: the nearest directory above it, up to the checkout
 * root, holding an `eslint.config.mjs`.
 *
 * Every workspace carries its own configuration and builds its program from its own tsconfig, so a
 * file is linted from its workspace's directory or not at all; a file under no configuration is one
 * the root config ignores anyway.
 *
 * @param {string} file The file's absolute path.
 * @param {string} root The checkout root the search stops at.
 *
 * @returns {string | null}
 *   The workspace directory, or `null` where no configuration reaches the file.
 */
export const workspaceOf = (file: string, root: string): null | string => {
  let directory = dirname(file);
  while (directory.startsWith(root)) {
    if (existsSync(join(directory, 'eslint.config.mjs'))) {
      return directory;
    }
    if (directory === root) {
      return null;
    }
    directory = dirname(directory);
  }
  return null;
};

/**
 * Groups files by the workspace each is linted under, dropping the ones no configuration reaches.
 *
 * @param {readonly string[]} files The files' absolute paths.
 * @param {string} root The checkout root.
 *
 * @returns {Map<string, string[]>} The files per workspace directory, in the order first seen.
 */
export const groupByWorkspace = (files: readonly string[], root: string): Map<string, string[]> => {
  const groups = new Map<string, string[]>();
  for (const file of files) {
    const workspace = workspaceOf(file, root);
    if (workspace !== null) {
      groups.set(workspace, [...(groups.get(workspace) ?? []), file]);
    }
  }
  return groups;
};

const describeFailure = (error: unknown): string => messageOf(error).replace(/\n[\s\S]*/, '');

const ErrorSeverity = 2;

/**
 * Defines whether a one-based line number is one the working tree added or modified.
 */
export type LineTest = LineChanges['isChanged'];

const everyLine: LineTest = () => true;

const lineChangesAgainstParents = (
  root: string,
  files: readonly string[],
): Map<string, LineChanges> | null => {
  try {
    return changedLinesAgainstEvery(root, { files, since: workingTreeParentsOf(root) });
  } catch (error) {
    if (error instanceof CommandError) {
      stdout.warn(
        'The eslint check could not diff the linted files against HEAD (and MERGE_HEAD during a ' +
          'merge), so every line counts as changed and a warning anywhere in them is held: ' +
          `${messageOf(error)}`,
      );
      return null;
    }
    throw error;
  }
};

/**
 * Reads, for each of a set of files, whether a line is one the working tree changed against every
 * parent the commit will have (`HEAD`, plus `MERGE_HEAD` during a merge), from one diff per parent
 * over every file.
 *
 * A warning is held only on such a line, because a grandfathered rule reports every line of a
 * legacy file and holding only new and modified lines to it leaves the rest reported rather than
 * swept. A diff git cannot produce holds every line, the direction that never lets a new line pass.
 *
 * @param {readonly string[]} files The files' absolute paths.
 * @param {string} root The checkout root git runs in.
 *
 * @returns {(file: string) => LineTest} The changed lines of a file, given by its absolute path.
 */
export const changedLinesOf = (
  files: readonly string[],
  root: string,
): ((file: string) => LineTest) => {
  const tracked = files
    .map(file => relative(root, file))
    .filter(path => gitOrNull(['ls-files', '--error-unmatch', '--', path], { cwd: root }) !== null);

  const changes = lineChangesAgainstParents(root, tracked);
  return file => changes?.get(relative(root, file))?.isChanged ?? everyLine;
};

/**
 * Describes the part of an ESLint message the check reads, which an `ESLint.LintResult` message
 * satisfies as it is.
 */
export interface LintedMessage {
  readonly column: number;
  readonly line: number;
  readonly message: string;
  readonly ruleId: null | string;
  readonly severity: number;
}

/**
 * Describes the part of an `ESLint.LintResult` the check reads for one linted file.
 */
export interface LintedFile {
  readonly filePath: string;
  readonly messages: readonly LintedMessage[];
  readonly output?: string;
}

/**
 * Defines one workspace's lint as the check hands it to a {@link FileLinter}: the files, the tier's
 * configuration, the fixes it accepts and the cache it reads.
 */
export interface LintRequest {
  readonly cacheLocation: string;
  readonly cwd: string;
  readonly files: readonly string[];
  readonly fix: ((message: Pick<LintedMessage, 'ruleId' | 'severity'>) => boolean) | false;
  readonly overrideConfig: Linter.Config[];
}

/**
 * Defines the linter the ESLint checks run each workspace's files through.
 *
 * Real ESLint with a type program in scratch directories times out under load, so a spec hands in a
 * fake linter while production keeps {@link EslintFileLinter}.
 */
export interface FileLinter {
  readonly lintFiles: (request: LintRequest) => Promise<readonly LintedFile[]>;
}

/**
 * Defines the {@link FileLinter} production runs, which lints through ESLint's Node API and writes
 * each accepted fix to disk.
 */
export const EslintFileLinter: FileLinter = {
  lintFiles: async ({ cacheLocation, cwd, files, fix, overrideConfig }) => {
    const eslint = new ESLint({
      cache: true,
      cacheLocation,
      cacheStrategy: 'content',
      cwd,
      errorOnUnmatchedPattern: false,
      fix,
      overrideConfig,
      overrideConfigFile: true,
      warnIgnored: false,
    });

    const results = await eslint.lintFiles([...files]);
    await ESLint.outputFixes(results);
    return results;
  },
};

/**
 * Defines the collaborators {@link runEslint} and {@link runEslintTyped} take in place of real
 * ESLint and git.
 *
 * Real ESLint, a type program and git in scratch directories time out under load, so a spec
 * supplies a fake linter and a fixed changed-lines lookup, and production omits both.
 */
export interface RunEslintOptions {
  readonly changedLinesOf?: (files: readonly string[], root: string) => (file: string) => LineTest;
  readonly linter?: FileLinter;
}

interface LintScope {
  readonly includeTypeAware: boolean;
  readonly tier: Parameters<typeof toTierConfig>[1];
}

const lintWith = async (
  run: CheckRun,
  { includeTypeAware, tier }: LintScope,
  { changedLinesOf: changedLinesFor = changedLinesOf, linter = EslintFileLinter }: RunEslintOptions,
): Promise<CheckOutcome> => {
  const { files, posture, root } = run;
  const findings: string[] = [];
  const notes: string[] = [];
  const passed: string[] = [];
  const rewrote: string[] = [];
  const retyped: string[] = [];
  const skipped: string[] = [];
  const linted: string[] = [];
  const reports: ((lineChangesOf: (file: string) => LineTest) => void)[] = [];

  const stopped = (message: string, owned: readonly string[]): void => {
    reports.push(() => {
      const outcome = couldNotRun(run, message);
      findings.push(...outcome.findings);
      notes.push(...outcome.notes);
      skipped.push(...owned);
    });
  };

  const report = (
    results: readonly LintedFile[],
    movesTypes: boolean,
    lineChangesOf: (file: string) => LineTest,
  ): void => {
    for (const result of results) {
      const path = relative(root, result.filePath);
      if (result.output !== undefined) {
        rewrote.push(path);
        if (movesTypes) {
          retyped.push(path);
        }
      }
      const isChanged = lineChangesOf(result.filePath);

      const held = result.messages.filter(
        message =>
          message.severity === ErrorSeverity ||
          (isChanged(message.line) && !isExemptFromChangedLines(message.ruleId)),
      );
      const exempt = result.messages.filter(
        message =>
          message.severity !== ErrorSeverity &&
          isChanged(message.line) &&
          isExemptFromChangedLines(message.ruleId),
      );

      for (const message of held) {
        const rule = message.ruleId ?? 'parse';
        findings.push(`${path}:${message.line}:${message.column} ${message.message} (${rule})`);
      }
      if (held.length === 0) {
        passed.push(result.filePath);
      }
      const untouched = result.messages.length - held.length - exempt.length;
      if (untouched > 0) {
        notes.push(
          `${path}: ${untouched} warning(s) on lines this change did not touch, left reported`,
        );
      }
      if (exempt.length > 0) {
        notes.push(
          `${path}: ${exempt.length} warning(s) from rules exempt on changed lines, left reported`,
        );
      }
    }
  };

  for (const [workspace, owned] of groupByWorkspace(files, root)) {
    const fixedRules = new Set<string>();
    const loaded = await loadWorkspaceLintConfig(workspace);
    if (loaded.status === 'failed') {
      stopped(
        `eslint skipped ${relative(root, workspace) || '.'}: ${describeFailure(loaded.error)}`,
        owned,
      );
      continue;
    }
    if (loaded.status === 'none') {
      stopped(`eslint skipped ${relative(root, workspace) || '.'}: no eslint.config.mjs`, owned);
      continue;
    }
    const postures = tierPostures(loaded.config, tier);
    let results: readonly LintedFile[];
    try {
      results = await linter.lintFiles({
        cacheLocation: `.eslintcache.${tier}${includeTypeAware ? '-typed' : ''}`,
        cwd: workspace,
        files: owned.map(file => relative(workspace, file)),
        fix:
          posture === 'fix'
            ? message => {
                if (
                  message.ruleId === null ||
                  message.severity !== ErrorSeverity ||
                  postures.get(message.ruleId) !== 'fix'
                ) {
                  return false;
                }
                fixedRules.add(message.ruleId);
                return true;
              }
            : false,
        overrideConfig: toTierConfig(loaded.config, tier, { includeTypeAware }),
      });
    } catch (error) {
      stopped(
        `eslint failed in ${relative(root, workspace) || '.'}: ${describeFailure(error)}`,
        owned,
      );
      continue;
    }
    const movesTypes = fixMovesTypes(fixedRules);
    linted.push(...results.map(result => result.filePath));
    reports.push(lineChangesOf => {
      report(results, movesTypes, lineChangesOf);
    });
  }
  const lineTestOf = changedLinesFor(linted, root);
  for (const pending of reports) {
    pending(lineTestOf);
  }
  return {
    findings,
    guidance: findings.length > 0 ? EslintGuidance : '',
    notes,
    passed,
    retyped,
    rewrote,
    skipped,
  };
};

/**
 * Runs the tier a trigger derives over the files each workspace owns, rewriting what the tier's
 * posture allows and reporting the rest.
 *
 * ESLint runs through its Node API rather than the CLI because the tier's per-rule posture has no
 * CLI spelling: `--fix` rewrites every fixable finding, and the `edit-safe` tier holds sorters
 * whose fix is unsafe while the file is still being edited. The API's `fix` predicate decides per
 * finding, which is what lets one pass report a sorter and rewrite Prettier's layout on the same
 * file.
 *
 * An error is a finding wherever it is reported, and so is a warning on a line the working tree
 * changed, unless its rule is exempt from failing on a changed line; a warning anywhere else, and
 * an exempt one, is counted in a note, left reported and never held. A workspace whose
 * configuration will not load, or whose lint throws, is a note in a session and a finding at a
 * commit or a push, where a note would let its files through unchecked.
 *
 * @param {CheckRun} run The files, checkout, trigger and posture.
 * @param {RunEslintOptions} [options={}]
 *   The linter and the changed-lines lookup to use in place of {@link EslintFileLinter} and
 *   {@link changedLinesOf}.
 *
 * @returns {Promise<CheckOutcome>} What was found and rewritten, and the files no config reached.
 */
export const runEslint = (run: CheckRun, options: RunEslintOptions = {}): Promise<CheckOutcome> =>
  lintWith(run, { includeTypeAware: false, tier: TierOf[run.trigger] }, options);

/**
 * Runs each workspace's whole configuration over the files it owns, type-aware rules and their
 * fixers included, on the same terms {@link runEslint} runs its tier.
 *
 * Building a type program per workspace is the cost the other triggers exist to avoid, which is why
 * the schedule admits this check only at a commit and leaves it off there by default.
 *
 * @param {CheckRun} run The files, checkout, trigger and posture.
 * @param {RunEslintOptions} [options={}]
 *   The linter and the changed-lines lookup to use in place of {@link EslintFileLinter} and
 *   {@link changedLinesOf}.
 *
 * @returns {Promise<CheckOutcome>} What was found and rewritten, and the files no config reached.
 */
export const runEslintTyped = (
  run: CheckRun,
  options: RunEslintOptions = {},
): Promise<CheckOutcome> => lintWith(run, { includeTypeAware: true, tier: 'type-aware' }, options);
