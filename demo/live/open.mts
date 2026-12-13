import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import type { Launch } from './session.mts';
import type { LiveWorld } from './world.mts';
import type { ChildProcess } from 'node:child_process';

import { FakeOwner, FakeRepositoryName } from '../fake-github/paths.mts';
import { RunProfiles } from '../profiles/profile.mts';

import { LiveStartError, readAccounts } from './accounts.mts';
import { openLiveRun } from './world.mts';

export { openStandIn } from './stand-in.mts';
export type { LiveWorld } from './world.mts';

export interface OpenLiveWorldOptions {
  /**
   * The environment of the process that opens it, for `gh` and for where programs are found. A
   * session gets none of the tokens in it.
   */
  environment: Readonly<Record<string, string | undefined>>;
  /**
   * Starts each session, where something is to see its stream as well.
   *
   * @default the Agent SDK's own function
   */
  launch?: Launch;
  /**
   * A run profile whose agents are live.
   */
  profile: string;
}

const CiCommand = fileURLToPath(new URL('../ci/command/exec.mts', import.meta.url));

/**
 * Opens a run of real Claude sessions on real GitHub, with the simulated CI beside it. It resolves
 * once the board has been read, and rejects with a sentence to show where it cannot. No session
 * starts before its developer has said something.
 */
export const openLiveWorld = async ({
  environment,
  launch,
  profile: name,
}: OpenLiveWorldOptions): Promise<LiveWorld> => {
  const profile = RunProfiles.at().read(name);
  if (profile.live === undefined) {
    throw new LiveStartError(`The profile ${name} has no live sessions.`);
  }
  const accounts = await readAccounts();
  let ci: ChildProcess | null = null;

  const endCi = (): void => {
    ci?.kill();
  };

  const world = await openLiveRun({
    accounts,
    environment,
    ...(launch === undefined ? {} : { launch }),
    level: profile.live,
    onStop: () => {
      process.off('exit', endCi);
      endCi();
    },
    reality: { agents: 'live', ci: profile.ci, github: profile.github, profile: name },
    repository: `${FakeOwner}/${FakeRepositoryName}`,
    upstream: { api: 'https://api.github.com', git: 'https://github.com' },
  });
  ci = spawn(process.execPath, [CiCommand, 'watch', '--profile', name], {
    env: environment,
    stdio: 'ignore',
  });
  process.on('exit', endCi);
  return world;
};
