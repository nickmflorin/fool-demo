import { join } from 'node:path';

import type { GhRunner } from './github.mts';
import type { GitHubMode } from '../profiles/profile.mts';

import { FakeEnvironment } from '../fake-github/environment.mts';
import { FakeGh } from '../fake-github/gh/cli.mts';
import { fakeEnvironmentOf, fakePathsOf } from '../fake-github/paths.mts';
import { resolveRun, RunProfiles } from '../profiles/profile.mts';

/**
 * Returns a `gh` runner that serves every call from the fake GitHub in this process, so the
 * scenario's dozens of calls pay no process start.
 */
export const fakeGhRunner =
  (): GhRunner =>
  (args, { cwd, env, input }) =>
    FakeGh.run(args, { cwd, env, input });

/**
 * Describes where a demo command runs once its GitHub mode is resolved: the checkout it acts in and
 * the main checkout that holds its local state. In simulated mode both are the fake's sandbox and
 * the process environment is fake mode's.
 */
export interface DemoTarget {
  readonly argv: readonly string[];
  readonly checkoutRoot: string;
  /**
   * How many pull requests the simulated CI plants a failing check on, from the resolved profile.
   */
  readonly ciFailures: number;
  readonly github: GitHubMode;
  readonly mainCheckoutRoot: string;
  /**
   * The CI pace of a profile named with `--profile`, or null where the `active` pointer chose it,
   * so the CI's own stored pace stays in charge.
   */
  readonly pace: 'instant' | null | number;
  readonly runner?: GhRunner;
}

/**
 * Resolves a demo command's `--profile` and `--github` and, for simulated GitHub, switches the
 * process into fake mode: the stand-ins first on PATH, every GitHub credential removed, and the
 * checkout moved to the sandbox. Throws where simulated GitHub is asked for and the fake is not up.
 */
export const resolveDemoTarget = (
  argv: readonly string[],
  {
    checkoutRoot,
    mainCheckoutRoot,
  }: { readonly checkoutRoot: string; readonly mainCheckoutRoot: string },
): DemoTarget => {
  const resolved = resolveRun(
    argv,
    RunProfiles.at(undefined, join(mainCheckoutRoot, 'demo', 'profiles')),
  );
  const ciFailures = resolved.profile.trouble.ciFailures ?? 0;
  if (resolved.github === 'real') {
    return {
      argv: resolved.argv,
      checkoutRoot,
      ciFailures,
      github: 'real',
      mainCheckoutRoot,
      pace: resolved.explicit ? resolved.profile.pace : null,
    };
  }
  const paths = fakePathsOf();
  if (!FakeEnvironment.at(paths).isUp) {
    throw new Error(
      `Simulated GitHub is selected (profile "${resolved.profile.name}"), but the fake is not ` +
        'up. Run: yarn workspace @larder/demo github fake up',
    );
  }
  const env = fakeEnvironmentOf(paths);
  for (const key of Object.keys(process.env)) {
    if (!(key in env)) {
      delete process.env[key];
    }
  }
  Object.assign(process.env, env);
  return {
    argv: resolved.argv,
    checkoutRoot: paths.sandbox,
    ciFailures,
    github: 'simulated',
    mainCheckoutRoot: paths.sandbox,
    pace: resolved.explicit ? resolved.profile.pace : null,
    runner: fakeGhRunner(),
  };
};

/**
 * Resolves a demo command's target as `resolveDemoTarget` does, and where it cannot (an unknown
 * profile, or simulated GitHub with the fake down) ends the process with status 1 after the
 * contract's last line: `{ kind: 'failed', error }` on standard output under `--json`, the message
 * on standard error otherwise. A command run by Mission Control therefore never ends in a stack
 * trace.
 */
export const resolveDemoTargetOrExit = (
  argv: readonly string[],
  roots: { readonly checkoutRoot: string; readonly mainCheckoutRoot: string },
): DemoTarget => {
  try {
    return resolveDemoTarget(argv, roots);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (argv.includes('--json')) {
      process.stdout.write(`${JSON.stringify({ error: message, kind: 'failed' })}\n`);
    } else {
      process.stderr.write(`${message}\n`);
    }
    process.exit(1);
  }
};
