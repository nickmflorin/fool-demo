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
    it('ships the five profiles, each valid and named for its file', () => {
      expect(profiles.list().map(profile => profile.name)).toStrictEqual([
        'full-real',
        'offline',
        'real-github',
        'scripted',
        'video',
      ]);
    });

    it('has the video profile play team seed 7, mirrored, with three pauses', () => {
      expect(profiles.read('video')).toMatchObject({
        agents: 'scripted',
        ci: 'simulated',
        engine: {
          mirror: true,
          pausePoints: ['selfReviewPosted', 'plantedCiFailure', 'mergePrompt'],
          scenario: 'team',
          seed: 7,
        },
        github: 'real',
      });
    });

    it('keeps simulated GitHub on the profiles that must not touch github.com', () => {
      expect(profiles.read('scripted')).toMatchObject({
        agents: 'scripted',
        ci: 'simulated',
        github: 'simulated',
      });
      expect(profiles.read('offline')).toMatchObject({
        agents: 'live',
        ci: 'simulated',
        github: 'simulated',
      });
      expect(profiles.read('real-github')).toMatchObject({ ci: 'simulated', github: 'real' });
      expect(profiles.read('full-real')).toMatchObject({ ci: 'actions', github: 'real' });
    });

    it('rejects a profile that does not match the contract shape', () => {
      expect(
        RunProfileSchema.safeParse({ ...profiles.read('offline'), github: 'fake' }).success,
      ).toBe(false);
      expect(RunProfileSchema.safeParse({ ...profiles.read('offline'), extra: true }).success).toBe(
        false,
      );
    });
  });

  describe('resolveRun', () => {
    it('falls back to scripted with no pointer or a broken one, and follows a set one', () => {
      expect(resolveRun([], profiles)).toMatchObject({
        explicit: false,
        github: 'simulated',
        profile: { name: 'scripted' },
      });
      mkdirSync(join(active, 'nested'), { recursive: true });
      writeFileSync(join(active, 'nested', 'active'), 'no-such-profile\n');
      expect(resolveRun([], profiles)).toMatchObject({
        github: 'simulated',
        profile: { name: 'scripted' },
      });
      profiles.use('offline');
      expect(readFileSync(join(active, 'nested', 'active'), 'utf8').trim()).toBe('offline');
      expect(resolveRun(['seed'], profiles)).toMatchObject({ argv: ['seed'], github: 'simulated' });
    });

    it('lets --github outrank the profile, takes fake as an alias, and strips both flags', () => {
      expect(
        resolveRun(['seed', '--profile', 'full-real', '--github', 'fake', '--yes'], profiles),
      ).toMatchObject({
        argv: ['seed', '--yes'],
        explicit: true,
        github: 'simulated',
        profile: { name: 'full-real' },
      });
      expect(resolveRun(['--github=real', '--profile=offline'], profiles).github).toBe('real');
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
        'scripted',
      ]);
    });

    it('exits 2 on a use with no name', () => {
      expect(
        main(['use'], { profiles, writeError: () => undefined, writeOutput: () => undefined }),
      ).toBe(2);
    });
  });
});
