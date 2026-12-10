import type { SeedContext } from '../../seeding/context.mts';

import { readGit } from '../../seeding/context.mts';
import { installDependencies, installUnderPinnedNode } from '../../seeding/install.mts';
import { syncLocalCorpus } from '../../seeding/local-corpus.mts';
import { main as seed } from '../../seeding/seed.mts';

import { runHook } from './hook-report.mts';

const InstallFlag = '--install';

const HookFlag = '--hook';

const SyncLocalFlag = '--sync-local';

/**
 * Runs the command the arguments select: the hook, the local corpus sync, or the seed with its
 * optional install.
 */
export const main = async (argv: readonly string[]): Promise<void> => {
  if (argv.includes(HookFlag)) {
    await runHook();
    return;
  }
  const context: SeedContext = {
    env: process.env,
    git: readGit,
    output: {
      stderr: line => process.stderr.write(`${line}\n`),
      stdout: line => process.stdout.write(`${line}\n`),
    },
  };
  if (argv.includes(SyncLocalFlag)) {
    process.exitCode = syncLocalCorpus(context) ? 0 : 1;
    return;
  }
  seed(context);
  if (argv.includes(InstallFlag)) {
    await installDependencies(context, installUnderPinnedNode);
  }
};
