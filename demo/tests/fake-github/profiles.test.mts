import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { main } from '../../profiles/command/main.mts';
import {
  ProfileError,
  resolveRun,
  RunProfiles,
  RunProfileSchema,
} from '../../profiles/profile.mts';

describe('run profiles', () => {
  let active: string;
  let profiles: RunProfiles;

  beforeEach(() => {
    active = mkdtempSync(join(tmpdir(), 'profiles-spec-'));
    profiles = RunProfiles.at(undefined, join(active, 'nested'));
  });

  afterEach(() => {
    rmSync(active, { force: true, recursive: true });
  });

  describe('the shipped profiles', () => {
    it('ships the two modes, each valid and named for its file', () => {
      expect(profiles.list().map(profile => profile.name)).toStrictEqual(['dev', 'live']);
    });

    it('simulates everything in dev, and reads no CI failure to plant from it', () => {
      const dev = profiles.read('dev');
      expect(dev).toMatchObject({ agents: 'scripted', ci: 'simulated', github: 'simulated' });
      expect(dev.trouble.ciFailures).toBeUndefined();
    });

    it('simulates only a CI failure in live, with nothing planted while agents write', () => {
      expect(profiles.read('live')).toMatchObject({
        agents: 'live',
        ci: 'simulated',
        github: 'real',
        trouble: { ciFailures: 1, enabled: false, rate: 0 },
      });
    });

    it.each([
      ['dev', ['selfReviewPosted', 'plantedCiFailure', 'mergePrompt']],
      ['live', []],
    ])('gives the engine its scenario, seed and pauses in %s', (name, pausePoints) => {
      expect(profiles.read(name).engine).toStrictEqual({
        pausePoints,
        scenario: 'single',
        seed: 7,
      });
    });

    it('rejects a profile that does not match the contract shape', () => {
      expect(RunProfileSchema.safeParse({ ...profiles.read('live'), github: 'fake' }).success).toBe(
        false,
      );
      expect(RunProfileSchema.safeParse({ ...profiles.read('live'), extra: true }).success).toBe(
        false,
      );
    });
  });

  describe('resolveRun', () => {
    it('falls back to dev with no pointer or a broken one, and follows a set one', () => {
      expect(resolveRun([], profiles)).toMatchObject({
        explicit: false,
        github: 'simulated',
        profile: { name: 'dev' },
      });
      mkdirSync(join(active, 'nested'), { recursive: true });
      writeFileSync(join(active, 'nested', 'active'), 'no-such-profile\n');
      expect(resolveRun([], profiles)).toMatchObject({
        github: 'simulated',
        profile: { name: 'dev' },
      });
      profiles.use('live');
      expect(readFileSync(join(active, 'nested', 'active'), 'utf8').trim()).toBe('live');
      expect(resolveRun(['seed'], profiles)).toMatchObject({ argv: ['seed'], github: 'real' });
    });

    it('lets --github outrank the profile, takes fake as an alias, and strips both flags', () => {
      expect(
        resolveRun(['seed', '--profile', 'live', '--github', 'fake', '--yes'], profiles),
      ).toMatchObject({
        argv: ['seed', '--yes'],
        explicit: true,
        github: 'simulated',
        profile: { name: 'live' },
      });
      expect(resolveRun(['--github=real', '--profile=dev'], profiles).github).toBe('real');
    });

    it('refuses an unknown profile or GitHub mode', () => {
      expect(() => resolveRun(['--profile', 'nope'], profiles)).toThrow(ProfileError);
      expect(() => resolveRun(['--github', 'staging'], profiles)).toThrow(ProfileError);
    });
  });

  describe('the profile command', () => {
    it('lists the profiles as JSON Lines with the active one marked', () => {
      const lines: string[] = [];
      expect(
        main(['list', '--json'], {
          profiles,
          writeError: () => undefined,
          writeOutput: text => lines.push(text),
        }),
      ).toBe(0);
      const parsed = lines.map(
        line => JSON.parse(line) as { active: boolean; profile: { name: string } },
      );
      expect(parsed.filter(line => line.active).map(line => line.profile.name)).toStrictEqual([
        'dev',
      ]);
    });

    it('exits 2 on a use with no name', () => {
      expect(
        main(['use'], { profiles, writeError: () => undefined, writeOutput: () => undefined }),
      ).toBe(2);
    });
  });
});
