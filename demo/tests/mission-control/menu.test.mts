import { describe, expect, it, vi } from 'vitest';

import type { MenuSetting } from '../../mission-control/src/menu.ts';

import { menuItems, menuQuestion, nextMode } from '../../mission-control/src/menu.ts';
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
  startsAgents: true,
};

const actionsOf = (changed: Partial<MenuSetting>): string[] =>
  menuItems({ ...setting, ...changed }).map(({ action }) => action);

describe('the menu', () => {
  it('starts conversations over in DEV, and never offers to start real agents there', () => {
    expect(actionsOf({})).toStrictEqual(['again', 'seed', 'reset', 'mode', 'mouse', 'quit']);
  });

  it('offers to start the agents in LIVE only where this screen can', () => {
    expect(actionsOf({ next: dev, profile: live })).toContain('start-agents');
    expect(actionsOf({ next: dev, profile: live, startsAgents: false })).not.toContain(
      'start-agents',
    );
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

describe('what the menu asks first', () => {
  it('lets a conversation go only once the presenter says so', () => {
    expect(menuQuestion('again', 'simulated', false, () => null)).toBeNull();
    expect(menuQuestion('again', 'simulated', true, () => null)?.asks).toBe(
      'Start both conversations over?',
    );
    expect(menuQuestion('seed', 'simulated', true, () => null)?.yes).toBe('seed it');
  });

  it('names the repository before real agents start, whatever is under way', () => {
    const question = menuQuestion('start-agents', 'real', false, () => 'owner/larder');
    expect(question?.asks).toBe('Start real agents for Nick and the Teammate on owner/larder?');
    expect(question?.means).toBe('They will open real pull requests.');
  });

  it('looks the repository up only for the question that names it', () => {
    const originOf = vi.fn(() => null);
    for (const action of ['again', 'mode', 'quit', 'reset', 'seed'] as const) {
      menuQuestion(action, 'simulated', true, originOf);
    }
    expect(originOf).not.toHaveBeenCalled();
    expect(menuQuestion('start-agents', 'real', false, originOf)?.asks).toContain(
      'the real repository',
    );
  });

  it('leaves the questions about real GitHub to the seed and reset screens', () => {
    expect(menuQuestion('seed', 'real', true, () => null)).toBeNull();
    expect(menuQuestion('reset', 'simulated', true, () => null)).toBeNull();
  });
});
