import type { RunProfile, RunProfiles } from '../profile.mts';

export const ProfileUsage = `Usage: yarn workspace @larder/demo profile <command> [--json]

Commands:
  list          every profile, the active one marked
  show <name>   one profile (the active one when no name is given)
  use <name>    make <name> the active profile every demo command reads`;

export interface ProfileEnvironment {
  readonly profiles: RunProfiles;
  readonly writeError: (text: string) => void;
  readonly writeOutput: (text: string) => void;
}

const describe = (profile: RunProfile, active: boolean): string =>
  `${active ? '*' : ' '} ${profile.name.padEnd(12)} ${profile.github === 'simulated' ? 'SIMULATED GITHUB' : 'REAL GITHUB     '}  ${profile.description}`;

/**
 * Runs one `profile` command and returns its exit status: 0 on success, 1 on a failure and 2 on
 * invalid arguments.
 */
export const main = (argv: readonly string[], { profiles, writeError, writeOutput }: ProfileEnvironment): 0 | 1 | 2 => {
  const json = argv.includes('--json');
  const [command, name, ...extra] = argv.filter(arg => arg !== '--json');
  try {
    switch (command) {
      case 'list': {
        const active = profiles.activeName;
        const all = profiles.list();
        if (json) {
          for (const profile of all) writeOutput(JSON.stringify({ active: profile.name === active, kind: 'profile', profile }));
        } else {
          for (const profile of all) writeOutput(describe(profile, profile.name === active));
        }
        return 0;
      }
      case 'show': {
        const profile = name === undefined ? profiles.active() : profiles.read(name);
        writeOutput(json ? JSON.stringify({ active: profile.name === profiles.activeName, kind: 'profile', profile }) : JSON.stringify(profile, null, 2));
        return 0;
      }
      case 'use': {
        if (name === undefined || extra.length > 0) {
          writeError(ProfileUsage);
          return 2;
        }
        const profile = profiles.use(name);
        writeOutput(json ? JSON.stringify({ active: true, kind: 'profile', profile }) : `Active profile: ${describe(profile, true).slice(2)}`);
        return 0;
      }
      default:
        writeError(ProfileUsage);
        return 2;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (json) writeOutput(JSON.stringify({ error: message, kind: 'failed' }));
    else writeError(message);
    return 1;
  }
};
