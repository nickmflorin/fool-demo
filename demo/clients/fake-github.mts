import { join } from 'node:path';

import type { GitHubMode } from '../profiles/profile.mts';
import type { GhRunner } from './github.mts';

import { FakeEnvironment } from '../fake-github/environment.mts';
import { FakeGh } from '../fake-github/gh/cli.mts';
import { fakeEnvironmentOf, fakePathsOf } from '../fake-github/paths.mts';
import { resolveRun, RunProfiles } from '../profiles/profile.mts';

/**
 * Returns a `gh` runner that serves every call from the fake GitHub in this process, so the
 * scenario's dozens of calls pay no process start.
 */
export const fakeGhRunner = (): GhRunner => (args, { cwd, env, input }) => FakeGh.run(args, { cwd, env, input });

/**
 * Describes where a demo command runs once its GitHub mode is resolved: the checkout it acts in and
 * the main checkout that holds its local state. In simulated mode both are the fake's sandbox and
 * the process environment is fake mode's.
 */
export interface DemoTarget {
  readonly argv: readonly string[];
  readonly checkoutRoot: string;
  readonly github: GitHubMode;
  readonly mainCheckoutRoot: string;
  /**
   * The CI pace of a profile named with `--profile`, or null where the `active` pointer chose it,
   * so the CI's own stored pace stays in charge.
   */
  readonly pace: null | number | 'instant';
  readonly runner?: GhRunner;
}

/**
 * Resolves a demo command's `--profile` and `--github` and, for simulated GitHub, switches the
 * process into fake mode: the stand-ins first on PATH, every GitHub credential removed, and the
 * checkout moved to the sandbox. Throws where simulated GitHub is asked for and the fake is not up.
 */
export const resolveDemoTarget = (
  argv: readonly string[],
  { checkoutRoot, mainCheckoutRoot }: { readonly checkoutRoot: string; readonly mainCheckoutRoot: string },
): DemoTarget => {
  const resolved = resolveRun(argv, RunProfiles.at(undefined, join(mainCheckoutRoot, 'demo', 'profiles')));
  if (resolved.github === 'real') {
    return { argv: resolved.argv, checkoutRoot, github: 'real', mainCheckoutRoot, pace: resolved.explicit ? resolved.profile.pace : null };
  }
  const paths = fakePathsOf();
  if (!FakeEnvironment.at(paths).isUp) {
    throw new Error(`Simulated GitHub is selected (profile "${resolved.profile.name}"), but the fake is not up. Run: yarn workspace @larder/demo github fake up`);
  }
  const env = fakeEnvironmentOf(paths);
  for (const key of Object.keys(process.env)) {
    if (!(key in env)) delete process.env[key];
  }
  Object.assign(process.env, env);
  return { argv: resolved.argv, checkoutRoot: paths.sandbox, github: 'simulated', mainCheckoutRoot: paths.sandbox, pace: resolved.explicit ? resolved.profile.pace : null, runner: fakeGhRunner() };
};
