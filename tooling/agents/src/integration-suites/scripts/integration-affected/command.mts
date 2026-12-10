import { appendFileSync } from 'node:fs';
import { inspect } from 'node:util';

import { z } from 'zod';
import { ArgumentsErrorKind, Command } from '@larder/node-lib/cli';
import { DefaultBaseRef } from '@tooling/github/git';
import { Repository } from '@tooling/monorepo/model';

import type { IntegrationReach } from './reach.mts';

import { IntegrationChange, integrationReachOf, IntegrationVerdict } from './reach.mts';

type Environment = Readonly<Partial<Record<string, string>>>;

/**
 * Defines what a run of the command reads beside its arguments.
 */
export interface IntegrationAffectedOptions {
  readonly env: Environment;
  readonly print: (line: string) => void;
  readonly root: string;
}

const CommandName = 'integration-affected';

const IntegrationAffectedCommand = Command.named(CommandName)
  .option('--base <ref>', 'the ref the change is measured from')
  .option('--github', 'write the verdict to the step outputs GITHUB_OUTPUT names')
  .option('--legs <json>', 'a JSON array of the integration legs to plan')
  .option('--workspace <name>', 'the workspace whose integration suite is decided');

const IntegrationLegsSchema = z.array(z.object({ workspace: z.string() }).passthrough());

type IntegrationLeg = z.infer<typeof IntegrationLegsSchema>[number];

const githubOutputOf = (env: Environment): string => {
  if (env.GITHUB_OUTPUT === undefined || env.GITHUB_OUTPUT === '') {
    throw new Error('--github requires GITHUB_OUTPUT to be set');
  }
  return env.GITHUB_OUTPUT;
};

interface ReachOrUndecidedOptions {
  readonly print: (line: string) => void;
  readonly workspace: string;
}

/**
 * Runs a callback that decides a suite's reach, and on any failure logs it and answers undecided.
 *
 * The catch-all sits at the command boundary, so any failure still runs the suite.
 */
const reachOrUndecided = async (
  decide: () => Promise<IntegrationReach>,
  { print, workspace }: ReachOrUndecidedOptions,
): Promise<IntegrationReach> => {
  try {
    return await decide();
  } catch (error) {
    print(
      `::warning::the reach of the ${workspace} integration suite could not be decided: ` +
        inspect(error),
    );
    return { reason: 'the reach could not be decided', verdict: IntegrationVerdict.Undecided };
  }
};

const verdictLines = (reach: IntegrationReach, workspace: string): string[] => {
  switch (reach.verdict) {
    case IntegrationVerdict.Reached:
      return [
        `reached: ${reach.files.length} changed file(s) reach the ${workspace} integration suite`,
        ...reach.files.map(file => `  ${file}`),
      ];
    case IntegrationVerdict.Undecided:
      return [`reached: undecided, so the ${workspace} integration suite runs (${reach.reason})`];
    case IntegrationVerdict.Unreached:
      return [`not reached: no changed file reaches the ${workspace} integration suite`];
  }
};

const isReached = (reach: IntegrationReach): boolean =>
  reach.verdict !== IntegrationVerdict.Unreached;

type IntegrationTarget =
  | { readonly legs: string; readonly workspace?: never }
  | { readonly legs?: never; readonly workspace: string };

interface IntegrationArguments {
  readonly legs?: string;
  readonly workspace?: string;
}

const targetOf = ({ legs, workspace }: IntegrationArguments): IntegrationTarget => {
  if (legs !== undefined && workspace !== undefined) {
    throw new Error('--workspace and --legs cannot be passed together');
  }
  if (legs !== undefined) {
    return { legs };
  }
  if (workspace !== undefined) {
    return { workspace };
  }
  throw new Error('--workspace <name> is required, or --legs <json> in its place');
};

interface IntegrationRun {
  readonly base: string;
  readonly output: null | string;
  readonly print: (line: string) => void;
  readonly root: string;
}

const decideWorkspace = async (
  workspace: string,
  { base, output, print, root }: IntegrationRun,
): Promise<void> => {
  const reach = await reachOrUndecided(() => integrationReachOf(root, { base, workspace }), {
    print,
    workspace,
  });
  for (const line of verdictLines(reach, workspace)) {
    print(line);
  }
  if (output !== null) {
    appendFileSync(output, `reached=${String(isReached(reach))}\n`);
  }
};

const UnmeasuredReach = {
  reason: 'the change could not be measured',
  verdict: IntegrationVerdict.Undecided,
} satisfies IntegrationReach;

const UnmeasuredWarning =
  '::warning::the change could not be measured, so every integration leg runs';

const changeOrNull = (
  root: string,
  { base, print }: Pick<IntegrationRun, 'base' | 'print'>,
): IntegrationChange | null => {
  try {
    return IntegrationChange.measure(root, {
      base,
      graph: Repository.at(root, { cwd: root }).imports,
    });
  } catch (error) {
    print(`${UnmeasuredWarning}: ${inspect(error)}`);
    return null;
  }
};

const planLegs = async (
  legs: readonly IntegrationLeg[],
  { base, output, print, root }: IntegrationRun,
): Promise<void> => {
  const change = changeOrNull(root, { base, print });
  const decided = await Promise.all(
    legs.map(async leg => ({
      leg,
      reach:
        change === null
          ? UnmeasuredReach
          : await reachOrUndecided(() => change.reachOf(leg.workspace), {
              print,
              workspace: leg.workspace,
            }),
    })),
  );
  for (const { leg, reach } of decided) {
    for (const line of verdictLines(reach, leg.workspace)) {
      print(line);
    }
  }
  const reached = decided.flatMap(({ leg, reach }) => (isReached(reach) ? [leg] : []));
  print(`planned: ${reached.length} of ${legs.length} integration leg(s) reached`);
  if (output !== null) {
    appendFileSync(output, `legs=${JSON.stringify(reached)}\nany=${String(reached.length > 0)}\n`);
  }
};

/**
 * Prints whether a branch's change reaches a workspace's integration suite, or under `--legs` which
 * of several legs it reaches.
 *
 * Under `--github`, `--workspace` writes `reached` to the step's outputs and `--legs` writes the
 * reached legs as `legs` and whether any were reached as `any`. Under `--help` it prints the help
 * text and returns without running.
 *
 * @param {readonly string[]} argv The arguments after the script's path.
 * @param {IntegrationAffectedOptions} options The environment, the writer and the checkout root.
 *
 * @throws {Error}
 *   If both `--workspace` and `--legs` are passed, or neither, or `--github` is passed without
 *   `GITHUB_OUTPUT`. A `--legs` value that is not a JSON array of objects each naming a workspace
 *   also fails, with the parse or validation error.
 * @throws {ArgumentsError} If an argument is unknown, missing its value or invalid.
 */
export const runIntegrationAffected = async (
  argv: readonly string[],
  { env, print, root }: IntegrationAffectedOptions,
): Promise<void> => {
  const { data, error } = IntegrationAffectedCommand.parseArguments(argv);
  if (error?.kind === ArgumentsErrorKind.Help) {
    print(error.message.trimEnd());
    return;
  }
  if (error !== undefined) {
    throw error;
  }
  const target = targetOf(data.options);
  const run = {
    base: data.options.base ?? env.BASE_REF ?? DefaultBaseRef,
    output: data.options.github === true ? githubOutputOf(env) : null,
    print,
    root,
  };
  if (target.legs === undefined) {
    await decideWorkspace(target.workspace, run);
  } else {
    await planLegs(IntegrationLegsSchema.parse(JSON.parse(target.legs)), run);
  }
};
