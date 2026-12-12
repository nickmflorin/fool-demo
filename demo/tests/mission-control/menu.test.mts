import { describe, expect, it } from 'vitest';

import type { MenuSetting } from '../../mission-control/src/menu.ts';

import { menuItems, nextMode } from '../../mission-control/src/menu.ts';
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
