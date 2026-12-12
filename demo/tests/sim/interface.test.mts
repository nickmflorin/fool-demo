import { describe, expect, it } from 'vitest';

import { recordRun } from '../../sim/record.mts';
import { Nick } from '../../sim/scenario.mts';
import { createWorld } from '../../sim/world.mts';

import { eventsOf, run } from './helpers.mts';

const sentencesOf = (text: string): number => text.split(/(?<=[.!?])\s+/).length;

const teamRun = (() => {
  let cache: null | ReturnType<typeof recordRun> = null;
  return () => {
    cache ??= recordRun({ scenario: 'team', seed: 7 });
    return cache;
  };
})();

const switchedRun = (() => {
  let cache: null | { later: ReturnType<typeof run>; world: ReturnType<typeof createWorld> } = null;
  return () => {
    if (cache === null) {
      const world = createWorld({ mode: 'autonomous', scenario: 'team', seed: 7 });
      run(world, 20);
      world.setMode('manual');
      cache = { later: run(world, 40), world };
    }
    return cache;
  };
})();

describe('the world Mission Control drives', () => {
  it('names no repository and never syncs without a profile', () => {
    const world = createWorld({ mode: 'manual', scenario: 'single', seed: 7 });
    expect(world.repo).toBeNull();
    expect(world.syncing).toBe(false);
  });

  it('gives every posted review a body of two or three sentences', () => {
    expect(
      eventsOf(teamRun().events, 'review.posted')
        .map(event => sentencesOf(event.summary ?? ''))
        .filter(count => count < 2 || count > 3),
    ).toStrictEqual([]);
  });

  it('emits no pause without pause points', () => {
    expect(eventsOf(teamRun().events, 'run.paused')).toStrictEqual([]);
  });

  it('pauses only in the order the plan lists, each point once', () => {
    expect(
      eventsOf(
        recordRun({
          pausePoints: ['plantedCiFailure', 'selfReviewPosted'],
          scenario: 'team',
          seed: 7,
        }).events,
        'run.paused',
      ).map(event => event.reason.split(' ')[0]),
    ).toStrictEqual(['CI', 'review']);
  });
});

describe('switching an autonomous run to manual', () => {
  it('turns off the standing orders the autopilot set', () => {
    expect(switchedRun().world.standingOrders(Nick)).toStrictEqual([]);
  });

  it('stops the autopilot deciding', () => {
    expect(eventsOf(switchedRun().later, 'decision')).toStrictEqual([]);
  });

  it('asks the presenter instead of acting', () => {
    expect(switchedRun().world.prompts().length).toBeGreaterThan(0);
  });

  it('gives the orders back when switched to autonomous again', () => {
    const { world } = switchedRun();
    world.setMode('autonomous');
    expect(world.standingOrders(Nick)).toHaveLength(5);
  });
});
