import { messageOf } from '@larder/node-lib/errors';
import { LocalFindingsHeading } from '@tooling/lib/local-files';
import { Paths } from '@tooling/monorepo/config/paths';
import { OverrideKind, Overrides } from '@tooling/monorepo/config/settings';
import type { IRepository } from '@tooling/monorepo/model';

import type { SettingsProblem } from './env.mts';

import { committedDrift, validateEnv } from './env.mts';
import { validateHooks } from './hook-commands.mts';
import { sparseCheckoutProblems } from './sparse-checkout.mts';

const reportLines = (
  heading: string,
  problems: readonly { readonly kind: string; readonly message: string }[],
): string[] => [heading, ...problems.map(problem => `  ${problem.kind}: ${problem.message}`)];

const sessionReport = (repository: IRepository): string[] => {
  const hookProblems = validateHooks(
    repository.settings.committed.hookRegistrations,
    repository.root,
  );
  const problems = validateEnv(repository.settings.env);
  return [
    ...(problems.length > 0
      ? reportLines(
          `The Claude settings carry ${problems.length} override problem(s) in their env blocks ` +
            `(${Paths.claude.settings.path} merged with ${Paths.claude['settings-local'].path}):`,
          problems,
        )
      : []),
    ...(hookProblems.length > 0
      ? reportLines(
          `${Paths.claude.settings.path} carries ${hookProblems.length} hook registration ` +
            'problem(s):',
          hookProblems,
        )
      : []),
  ];
};

/**
 * Reports the problems in the per-machine settings file under {@link LocalFindingsHeading}, none
 * where it has none.
 *
 * A file that cannot be read is one of those problems rather than a throw, since a local file never
 * fails the run.
 *
 * @param {IRepository} repository The checkout whose per-machine settings are read.
 *
 * @returns {string[]} The lines reporting them.
 */
export const localSettingsLines = (repository: IRepository): string[] => {
  let problems: readonly SettingsProblem[];
  try {
    problems = validateEnv(repository.settings.local.env);
  } catch (error) {
    return [
      LocalFindingsHeading,
      `  ${Paths.claude['settings-local'].path} cannot be read: ${messageOf(error)}`,
    ];
  }
  return problems.length === 0
    ? []
    : [LocalFindingsHeading, ...reportLines(`${Paths.claude['settings-local'].path}:`, problems)];
};

interface SettingsVerdict {
  /**
   * The code the process exits with.
   */
  readonly code: 0 | 1;
  /**
   * The lines the command prints, in order.
   */
  readonly lines: readonly string[];
}

/**
 * Validates the settings under a checkout in the mode the arguments name.
 *
 * The session mode always exits 0 and reports a settings file it cannot read rather than throwing:
 * a SessionStart hook that throws puts a stack trace in front of every session. The CI mode lets
 * the same failure throw.
 */
export const validateSettings = (
  args: readonly string[],
  repository: IRepository,
): SettingsVerdict => {
  if (args.includes('--session')) {
    try {
      return { code: 0, lines: sessionReport(repository) };
    } catch (error) {
      return {
        code: 0,
        lines: [`The Claude settings could not be validated: ${messageOf(error)}`],
      };
    }
  }
  const hookProblems = validateHooks(
    repository.settings.committed.hookRegistrations,
    repository.root,
  );
  const problems = [
    ...validateEnv(repository.settings.committed.env),
    ...committedDrift(repository.settings.committed.env),
  ];
  const sparseProblems = sparseCheckoutProblems(repository.settings.committed.sparsePaths);
  const localLines = localSettingsLines(repository);
  if (problems.length > 0 || hookProblems.length > 0 || sparseProblems.length > 0) {
    return {
      code: 1,
      lines: [
        ...(problems.length > 0
          ? reportLines(
              `${Paths.claude.settings.path} disagrees with the override registry:`,
              problems,
            )
          : []),
        ...(hookProblems.length > 0
          ? reportLines(
              `${Paths.claude.settings.path} registers a hook it cannot run:`,
              hookProblems,
            )
          : []),
        ...(sparseProblems.length > 0
          ? reportLines(
              `${Paths.claude.settings.path} makes every worktree sparse:`,
              sparseProblems,
            )
          : []),
        ...localLines,
      ],
    };
  }
  const counted = Overrides.filter(
    entry => entry.kind !== OverrideKind.Path && entry.kind !== OverrideKind.List,
  ).length;
  return {
    code: 0,
    lines: [
      `✅ ${Paths.claude.settings.path} carries every override at its default (${counted} ` +
        `variables) and runs ${repository.settings.committed.hookRegistrations.length} hook ` +
        `registration(s) from this checkout`,
      ...localLines,
    ],
  };
};
