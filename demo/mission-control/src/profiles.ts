import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { RunProfile } from '../../profiles/profile.mts';

import {
  ActiveFileName,
  DefaultProfileName,
  ProfilesDirectory,
  RunProfileSchema,
} from '../../profiles/profile.mts';

export type { RunProfile };

/**
 * Reads every valid profile file in a folder; a file the loader would reject is left out rather
 * than stopping the screen that lists it.
 */
const readProfiles = (dir: string): RunProfile[] =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter(file => file.endsWith('.json'))
        .sort()
        .flatMap(file => {
          try {
            const parsed = RunProfileSchema.safeParse(
              JSON.parse(readFileSync(join(dir, file), 'utf8')),
            );
            return parsed.success && `${parsed.data.name}.json` === file ? [parsed.data] : [];
          } catch {
            return [];
          }
        })
    : [];

/**
 * Defines the profiles the repository ships in demo/profiles/.
 */
export const BuiltInProfiles: readonly RunProfile[] = readProfiles(ProfilesDirectory);

/**
 * Reads and switches the run profiles.
 */
export interface ProfileStore {
  active(): RunProfile;
  list(): RunProfile[];
  use(name: string): void;
}

/**
 * Opens a store over the profile files in `dir`, the checkout whose demo commands Mission Control
 * runs, and in `activeDir`, the main checkout's demo/profiles/, which holds the `active` pointer
 * every worktree and demo command shares.
 */
export const fileProfiles = (
  dir: string = ProfilesDirectory,
  activeDir: string = dir,
): ProfileStore => {
  const list = (): RunProfile[] => {
    const own = readProfiles(dir);
    return [
      ...own,
      ...readProfiles(activeDir).filter(profile => !own.some(mine => mine.name === profile.name)),
    ];
  };
  return {
    active: () => {
      const all = list();
      const pointer = join(activeDir, ActiveFileName);
      const name = existsSync(pointer) ? readFileSync(pointer, 'utf8').trim() : '';
      /* A pointer naming a profile this checkout cannot read falls back rather than stopping
         Mission Control. */
      return (
        all.find(profile => profile.name === (name || DefaultProfileName)) ??
        all.find(profile => profile.name === DefaultProfileName) ??
        all.at(0) ??
        RunProfileSchema.parse({
          agents: 'scripted',
          ci: 'simulated',
          description: 'no profile files were found',
          github: 'simulated',
          name: DefaultProfileName,
          pace: 'instant',
          teammate: true,
          trouble: { enabled: false, rate: 0 },
        })
      );
    },
    list,
    use: name => {
      if (!list().some(profile => profile.name === name)) {
        throw new Error(`No run profile named "${name}".`);
      }
      mkdirSync(activeDir, { recursive: true });
      writeFileSync(join(activeDir, ActiveFileName), `${name}\n`);
    },
  };
};
