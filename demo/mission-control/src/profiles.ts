import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { RunProfile } from '../../profiles/profile.mts';

import { ProfilesDirectory, RunProfiles, RunProfileSchema } from '../../profiles/profile.mts';

export type { RunProfile };

/**
 * Defines the profiles the repository ships in demo/profiles/, which the editor never overwrites.
 */
export const BuiltInProfiles: readonly RunProfile[] = RunProfiles.at().list();

/**
 * Reads and switches the run profiles.
 */
export interface ProfileStore {
  active(): RunProfile;
  list(): RunProfile[];
  save(profile: RunProfile): void;
  use(name: string): void;
  /**
   * Where the profiles are kept, for the picker to name.
   */
  readonly where: string;
}

/**
 * A store over the demo's own profile loader: the profiles in `dir`, and the `active` pointer in `activeDir`, the
 * main checkout's demo/profiles/, which every worktree and every demo command shares.
 */
export const fileProfiles = (
  dir: string = ProfilesDirectory,
  activeDir: string = dir,
): ProfileStore => {
  const profiles = RunProfiles.at(dir, activeDir);
  return {
    active: () => profiles.active(),
    list: () => [...profiles.list()],
    save: profile => {
      // The loader rejects a partial file, so a saved profile is checked whole before it is written.
      const checked = RunProfileSchema.parse(profile);
      writeFileSync(join(dir, `${checked.name}.json`), `${JSON.stringify(checked, null, 2)}\n`);
    },
    use: name => {
      profiles.use(name);
    },
    where: dir,
  };
};

/**
 * The short labels the picker shows for a profile, one chip each.
 */
export const profileChips = (profile: RunProfile): { label: string; real: boolean }[] => [
  {
    label: profile.github === 'real' ? 'GitHub REAL' : 'GitHub sim',
    real: profile.github === 'real',
  },
  { label: profile.ci === 'actions' ? 'CI Actions' : 'CI sim', real: profile.ci === 'actions' },
  {
    label: profile.agents === 'live' ? 'live agents' : 'scripted',
    real: profile.agents === 'live',
  },
  {
    label: profile.trouble.enabled
      ? `trouble ${Math.round(profile.trouble.rate * 100)}%`
      : 'no trouble',
    real: false,
  },
  { label: profile.teammate ? 'teammate' : 'solo', real: false },
  { label: profile.pace === 'instant' ? 'pace instant' : `pace ${profile.pace}s`, real: false },
];

/**
 * The fields the profile editor steps through, in order.
 */
export const EditorFields = [
  'name',
  'github',
  'ci',
  'trouble',
  'teammate',
  'pace',
  'agents',
] as const;
export type EditorField = (typeof EditorFields)[number];

const TroubleRates = [0, 0.1, 0.3, 0.5];
const Paces: RunProfile['pace'][] = ['instant', 5, 10, 20, 40];

const stepIn = <T>(list: readonly T[], value: T, step: number): T =>
  list[(Math.max(0, list.indexOf(value)) + step + list.length) % list.length]!;

/**
 * The profile with one field moved to its next (step 1) or previous (step -1) value.
 */
export const stepField = (profile: RunProfile, field: EditorField, step: number): RunProfile => {
  switch (field) {
    case 'agents':
      return { ...profile, agents: profile.agents === 'live' ? 'scripted' : 'live' };
    case 'ci':
      return { ...profile, ci: profile.ci === 'actions' ? 'simulated' : 'actions' };
    case 'github':
      return { ...profile, github: profile.github === 'real' ? 'simulated' : 'real' };
    case 'name':
      return profile;
    case 'pace':
      return { ...profile, pace: stepIn(Paces, profile.pace, step) };
    case 'teammate':
      return { ...profile, teammate: !profile.teammate };
    case 'trouble': {
      const rate = stepIn(TroubleRates, profile.trouble.enabled ? profile.trouble.rate : 0, step);
      return { ...profile, trouble: { ...profile.trouble, enabled: rate > 0, rate } };
    }
  }
};

/**
 * The value a field shows in the editor.
 */
export const fieldValue = (profile: RunProfile, field: EditorField): string => {
  switch (field) {
    case 'agents':
      return profile.agents === 'live'
        ? 'live Claude Code sessions'
        : 'scripted: plays a recording';
    case 'ci':
      return profile.ci === 'actions' ? 'GitHub Actions' : 'simulated';
    case 'github':
      return profile.github === 'real' ? 'real: github.com' : 'simulated: the local fake';
    case 'name':
      return profile.name;
    case 'pace':
      return profile.pace === 'instant' ? 'instant' : `${profile.pace} s a CI run`;
    case 'teammate':
      return profile.teammate ? 'on' : 'off';
    case 'trouble':
      return profile.trouble.enabled
        ? `${Math.round(profile.trouble.rate * 100)}% of writes`
        : 'off';
  }
};
