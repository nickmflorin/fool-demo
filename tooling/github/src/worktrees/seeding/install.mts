import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';

import type { NodeFloorVerdict } from '@tooling/monorepo/node/floor';

import type { SeedContext, SeedOutput } from './context.mts';

import { resolveRoots } from './context.mts';

/**
 * Reports that the install is starting, and how to finish one that stops before it completes.
 *
 * Both lines print ahead of the install because a caller's timeout, such as the one an agent's
 * shell tool applies, kills `git worktree add`, the checkout hook and yarn together. The killed
 * install leaves a half-linked `node_modules` and prints nothing after it.
 */
const announceInstall = (output: SeedOutput, mainRoot: string): void => {
  output.stdout(`setup-worktree: installing over the tree seeded from ${mainRoot}.`);
  output.stdout("  If this stops before it finishes, run 'yarn install' here.");
};

const installSeededWorktree = async (
  context: SeedContext,
  install: (root: string) => Promise<void>,
): Promise<void> => {
  const roots = resolveRoots(context);
  if (
    roots.worktreeRoot === roots.mainRoot ||
    !existsSync(join(roots.worktreeRoot, 'node_modules'))
  ) {
    return;
  }
  announceInstall(context.output, roots.mainRoot);
  await install(roots.worktreeRoot);
};

/**
 * Installs a worktree's dependencies over the tree the seeding copied, reporting a failure rather
 * than throwing it.
 *
 * The copy holds what the primary checkout last installed, which a matching `yarn.lock` does not
 * vouch for: the primary may have moved its lockfile since, or never installed it, and its
 * workspaces may differ from the worktree's branch.
 *
 * @param {SeedContext} context The environment, the git runner and the output streams.
 * @param {(root: string) => Promise<void>} install Runs the install in a worktree's root.
 */
export const installDependencies = async (
  context: SeedContext,
  install: (root: string) => Promise<void>,
): Promise<void> => {
  try {
    await installSeededWorktree(context, install);
  } catch (error) {
    context.output.stderr("setup-worktree: install failed (continuing); run 'yarn install' here");
    context.output.stderr(`  ${String(error)}`);
  }
};

/**
 * Resolves the `PATH` the install runs under, putting the pinned Node's directory first where the
 * running Node sits below the floor.
 *
 * @param {NodeFloorVerdict} verdict What the floor says about the running Node.
 * @param {string} path The running process's `PATH`.
 *
 * @throws {Error} If the running Node sits below the floor and no pinned Node resolves.
 *
 * @returns {string} The `PATH` handed to `yarn install`.
 */
export const installPathFor = (verdict: NodeFloorVerdict, path: string): string => {
  switch (verdict.kind) {
    case 'proceed':
      return path;
    case 'refuse':
      throw new Error(verdict.message);
    case 'rerun':
      return `${dirname(verdict.node)}${delimiter}${path}`;
  }
};

/**
 * Resolves the `PATH` the install runs under, falling back to the running one where the seeded tree
 * cannot supply the floor.
 *
 * A primary checkout installed before the floor's workspace existed seeds a tree that cannot
 * resolve it, and the install is what would supply it, so a missing module does not stop the
 * install.
 *
 * @param {() => Promise<NodeFloorVerdict>} readVerdict Reads the floor's verdict on this Node.
 * @param {string} path The running process's `PATH`.
 * @param {(line: string) => void} warn Reports the fallback.
 *
 * @throws {Error} If the floor refuses, or it fails to be read for any other reason.
 *
 * @returns {Promise<string>} The `PATH` handed to `yarn install`.
 */
export const installPathUnderFloor = async (
  readVerdict: () => Promise<NodeFloorVerdict>,
  path: string,
  warn: (line: string) => void,
): Promise<string> => {
  let verdict: NodeFloorVerdict;
  try {
    verdict = await readVerdict();
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ERR_MODULE_NOT_FOUND')) {
      throw error;
    }
    warn(`setup-worktree: installing without checking the Node floor: ${error.message}`);
    return path;
  }
  return installPathFor(verdict, path);
};

/* istanbul ignore next -- the process shell: it resolves the pinned Node through nvm and spawns
   yarn, which the suite cannot host. The decisions it acts on are `installDependencies` and
   `installPathUnderFloor`, both covered directly. Permanent: the shell stays a shell. */
/**
 * Installs a worktree's dependencies under a Node that clears the floor.
 *
 * The node-floor module is imported in the body rather than at the top of the file because a
 * worktree that `git worktree add` has just created holds no `node_modules` until the seeding
 * copies one, and a top-level import resolves before the seeding runs.
 */
export const installUnderPinnedNode = async (root: string): Promise<void> => {
  const path = await installPathUnderFloor(
    async () => {
      const { nodeFloorVerdict, readNodeFloor, resolvePinnedNode } =
        await import('@tooling/monorepo/node/floor');
      return nodeFloorVerdict(process.version, readNodeFloor(root), () => resolvePinnedNode(root));
    },
    process.env.PATH ?? '',
    line => process.stderr.write(`${line}\n`),
  );
  const result = spawnSync('yarn', ['install'], {
    cwd: root,
    env: { ...process.env, PATH: path },
    stdio: 'inherit',
  });
  if (result.error !== undefined) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(`yarn install exited with ${String(result.status ?? result.signal)}`);
  }
};
