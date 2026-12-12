import { describe, expect, it, vi } from 'vitest';

import type { MenuMoment, MenuSetting } from '../../mission-control/src/menu.ts';

import {
  menuItems,
  menuQuestion,
  nextMode,
  startQuestion,
} from '../../mission-control/src/menu.ts';
import { BuiltInProfiles } from '../../mission-control/src/profiles.ts';

const profileNamed = (name: string) => {
  const profile = BuiltInProfiles.find(candidate => candidate.name === name);
  if (profile === undefined) {
    throw new Error(`demo/profiles holds no ${name}.`);
  }
  return profile;
};

const dev = profileNamed('dev');
const live = profileNamed('live');

const setting: MenuSetting = {
  isAlone: false,
  mouse: true,
  next: live,
  profile: dev,
};

const actionsOf = (changed: Partial<MenuSetting>): string[] =>
  menuItems({ ...setting, ...changed }).map(({ action }) => action);

describe('the menu', () => {
  it('offers the same lines in both modes, and never one that starts agents', () => {
    const lines = ['again', 'seed', 'reset', 'mode', 'mouse', 'quit'];
    expect(actionsOf({})).toStrictEqual(lines);
    expect(actionsOf({ next: dev, profile: live })).toStrictEqual(lines);
  });

  it('leaves only the mouse and quitting over a run the command line named', () => {
    expect(actionsOf({ isAlone: true })).toStrictEqual(['mouse', 'quit']);
    expect(actionsOf({ isAlone: true, mouse: null })).toStrictEqual(['quit']);
  });

  it('gives every line a key of its own', () => {
    for (const profile of [dev, live]) {
      const keys = menuItems({ ...setting, profile }).map(({ key }) => key);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  it('says what the other mode makes real', () => {
    expect(menuItems(setting).find(({ action }) => action === 'mode')?.does).toBe(
      'switch to LIVE: real agents on real GitHub',
    );
  });
});

describe('the next mode', () => {
  it('goes round the profiles, and is none where there is one', () => {
    expect(nextMode([dev, live], dev)).toBe(live);
    expect(nextMode([dev, live], live)).toBe(dev);
    expect(nextMode([dev], dev)).toBeNull();
  });
});

const moment: MenuMoment = {
  isUnderWay: true,
  originOf: () => 'owner/larder',
  profile: dev,
  resetsNext: false,
};

describe('what the menu asks first', () => {
  it('lets a conversation go only once the presenter says so', () => {
    expect(menuQuestion('again', { ...moment, isUnderWay: false })).toBeNull();
    expect(menuQuestion('again', moment)?.asks).toBe('Start both conversations over?');
    expect(menuQuestion('seed', moment)?.yes).toBe('seed it');
  });

  it('asks before every line that stops real agents at work', () => {
    for (const action of ['again', 'mode', 'quit', 'reset', 'seed'] as const) {
      const question = menuQuestion(action, { ...moment, profile: live });
      expect(question?.means).toBe(
        'The agents stop now. What they already pushed stays on GitHub.',
      );
      expect(menuQuestion(action, { ...moment, isUnderWay: false, profile: live })).toBeNull();
    }
  });

  it('names the repository a switch to LIVE resets, whatever is under way', () => {
    const question = menuQuestion('mode', { ...moment, isUnderWay: false, resetsNext: true });
    expect(question?.asks).toBe('Switch to LIVE and reset owner/larder?');
    expect(menuQuestion('mode', moment)).toBeNull();
  });

  it('names the repository before the first words reach real agents', () => {
    expect(startQuestion(() => 'owner/larder').asks).toBe(
      'Start real agents for Nick and the Teammate on owner/larder?',
    );
    expect(startQuestion(() => null).asks).toContain('the real repository');
  });

  it('looks the repository up only for a question that names it', () => {
    const originOf = vi.fn(() => null);
    for (const action of ['again', 'mode', 'quit', 'reset', 'seed'] as const) {
      menuQuestion(action, { ...moment, originOf });
    }
    expect(originOf).not.toHaveBeenCalled();
  });
});
