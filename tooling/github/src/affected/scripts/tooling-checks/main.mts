import { commaList, Command, exitStatusOf, InvalidArgumentError } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import { CommandInterruptedError, runToEnd } from '@tooling/lib/processes';

import type { ToolingChecksOptions } from './types.mts';
import type { CommandError } from '../../../git/runner.mts';
import type { ToolingCheck, ToolingCheckKind, ToolingLeg } from '../../reach.mts';

import { DefaultBaseRef } from '../../../git/changes.mts';
import { ToolingCheckKinds, toolingChecksOf, toolingLegs } from '../../reach.mts';

const kindsOf = (value: string): ToolingCheckKind[] => {
  const kinds = commaList(value).map(name => {
    const kind = ToolingCheckKinds.find(known => known === name);
    if (kind === undefined) {
      throw new InvalidArgumentError(`'${name}' is not one of ${ToolingCheckKinds.join(', ')}.`);
    }
    return kind;
  });
  if (kinds.length === 0) {
    throw new InvalidArgumentError(
      `'${value}' names no check; use ${ToolingCheckKinds.join(', ')}.`,
    );
  }
  return kinds;
};

const ToolingChecksCommand = Command.named('tooling-checks')
  .option('--base <ref>', 'the ref the change is measured from')
  .option('--all', 'runs every tooling workspace, whatever changed')
  .option(
    '--only <kinds>',
    'a comma list of lint, tests and typecheck, all three by default',
    kindsOf,
  );

/**
 * Runs the checks `--only` selects (lint, tests and typecheck by default) of each tooling workspace
 * the change reaches, or of every one under `--all`, and returns the exit status.
 *
 * Without `--all`, the change is the files committed since the base, with the uncommitted and
 * untracked files beside them.
 *
 * Every check runs even after one fails, so a developer fixing several workspaces sees every
 * failure from one run. An interrupt stops the run at once.
 */
export const main = ({
  argv,
  changedFiles,
  output,
  ownerOnlyFiles,
  root,
  run,
  uncommittedFiles,
}: ToolingChecksOptions): number => {
  const { data, error } = ToolingChecksCommand.parseArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, output);
  }

  const legsSince = (base: string): Result<ToolingLeg[], CommandError> => {
    const committed = changedFiles(base);
    if (committed === null) {
      output.error(`'${base}' is not in this clone, so every tooling workspace is selected\n`);
      return { data: toolingLegs(null, root) };
    }
    const uncommitted = uncommittedFiles();
    if (uncommitted.error !== undefined) {
      return uncommitted;
    }
    const ownerOnly = ownerOnlyFiles(base, committed, line => output.error(`${line}\n`));
    return {
      data: toolingLegs([...new Set([...committed, ...uncommitted.data])], root, {
        ownerOnly: new Set([...ownerOnly].filter(file => !uncommitted.data.includes(file))),
      }),
    };
  };

  const reached: Result<ToolingLeg[], CommandError> =
    data.options.all === true
      ? { data: toolingLegs(null, root) }
      : legsSince(data.options.base ?? DefaultBaseRef);
  if (reached.error !== undefined) {
    output.error(`${reached.error.message}\n`);
    return 1;
  }
  if (reached.data.length === 0) {
    output.out(
      'no tooling workspace is reached; @tooling/github and files outside every workspace are ' +
        "checked by CI's static job, which this command does not run\n",
    );
    return 0;
  }
  output.out(`tooling workspaces: ${reached.data.map(leg => leg.workspace).join(', ')}\n`);

  const passed = (check: ToolingCheck): boolean => {
    output.out(`> yarn workspace ${check.workspace} ${check.script}\n`);
    const { status, stderr, stdout } = runToEnd(
      run,
      ['yarn', 'workspace', check.workspace, check.script],
      { cwd: root },
    );
    output.out(stdout);
    output.error(stderr);
    return status === 0;
  };

  const failedOf = (
    checks: readonly ToolingCheck[],
  ): Result<ToolingCheck[], CommandInterruptedError> => {
    try {
      return { data: checks.flatMap(check => (passed(check) ? [] : [check])) };
    } catch (caught) {
      if (caught instanceof CommandInterruptedError) {
        return { error: caught };
      }
      throw caught;
    }
  };

  const requested = data.options.only ?? ToolingCheckKinds;
  const checks = reached.data.flatMap(toolingChecksOf);
  const outcome = failedOf(
    ToolingCheckKinds.filter(kind => requested.includes(kind)).flatMap(kind =>
      checks.filter(check => check.kind === kind),
    ),
  );
  if (outcome.error !== undefined) {
    output.error(`${outcome.error.message}\n`);
    return 1;
  }
  if (outcome.data.length === 0) {
    output.out('every check passed\n');
    return 0;
  }
  for (const check of outcome.data) {
    output.error(`${check.workspace} failed ${check.script}\n`);
  }
  return 1;
};
