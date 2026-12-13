import { setTimeout as sleep } from 'node:timers/promises';

import { afterEach, describe, expect, it } from 'vitest';

import type { LiveWorld } from '../../live/world.mts';
import type { SimEvent } from '../../sim/events.mts';

import { openStandIn } from '../../live/stand-in.mts';
import { runLabelOf } from '../../live/world.mts';
import { eventsOf } from '../sim/helpers.mts';

const Nick = 'nickmflorin';
const Teammate = 'nicksfriend-ai';

describe('a live run', () => {
  const worlds: LiveWorld[] = [];

  afterEach(async () => {
    await Promise.all(worlds.splice(0).map(async world => world.stop()));
  });

  /**
   * Opens a run that plays a recorded session, and gathers what it tells until `done`.
   */
  const opened = async (): Promise<{
    gather: (done: (events: readonly SimEvent[]) => boolean) => Promise<SimEvent[]>;
    live: LiveWorld;
  }> => {
    const live = await openStandIn(0.001);
    worlds.push(live);

    const gather = async (done: (events: readonly SimEvent[]) => boolean): Promise<SimEvent[]> => {
      const events: SimEvent[] = [];
      for (let tries = 0; tries < 400 && !done(events); tries += 1) {
        events.push(...live.tick(1));
        await sleep(10);
      }
      return events;
    };
    return { gather, live };
  };

  const turnsOf = (events: readonly SimEvent[], developer: string): string[] =>
    eventsOf(events, 'chat.turn')
      .filter(event => event.developer === developer)
      .map(({ state }) => state);

  it('opens on the board, with both developers to move and no session started', async () => {
    expect.hasAssertions();
    const { gather, live } = await opened();
    const events = await gather(seen => eventsOf(seen, 'issue.state').length === 10);
    expect(live.available(Nick).issues.map(({ key, number }) => [number, key])).toContainEqual([
      1,
      'low-stock-boundary',
    ]);
    expect([Nick, Teammate].map(developer => turnsOf(events, developer))).toStrictEqual([
      ['yours'],
      ['yours'],
    ]);
    expect(live.usage).toStrictEqual({});
    expect(live.problem).toBeNull();
  });

  it('says first what of it is real, and a recording is no live run', async () => {
    expect.hasAssertions();
    const { gather } = await opened();
    const [first] = await gather(events => events.length > 0);
    expect(first).toMatchObject({
      kind: 'run.started',
      label: 'SIMULATED RUN',
      reality: { agents: 'recorded', ci: 'simulated', github: 'simulated', profile: 'fake' },
    });
  });

  it('is called live only where real sessions work on real GitHub', () => {
    const run = { ci: 'simulated', profile: 'live' } as const;
    expect([
      runLabelOf({ ...run, agents: 'live', github: 'real' }),
      runLabelOf({ ...run, agents: 'live', github: 'simulated' }),
      runLabelOf({ ...run, agents: 'recorded', github: 'real' }),
      runLabelOf({ ...run, agents: 'scripted', github: 'real' }),
    ]).toStrictEqual(['LIVE RUN', 'REHEARSAL', 'SIMULATED RUN', 'SIMULATED RUN']);
  });

  it('tells a session from plan to pull request, one turn for each thing said', async () => {
    expect.hasAssertions();
    const { gather, live } = await opened();
    live.say(Nick, 'pick up issue 1 with a plan');
    const planned = await gather(events => turnsOf(events, Nick).length === 3);
    expect(turnsOf(planned, Nick)).toStrictEqual(['yours', 'working', 'yours']);
    expect(JSON.stringify(planned.findLast(({ kind }) => kind === 'chat.message'))).toContain(
      'plan for issue #1',
    );
    live.say(Nick, 'yes');
    const written = await gather(events => turnsOf(events, Nick).at(-1) === 'yours');
    expect(eventsOf(written, 'node.step').map(({ text }) => text)).toContain(
      'created pull request #11',
    );
    expect(turnsOf(planned, Teammate)).toStrictEqual(['yours']);
  });

  it('tells nothing once it is stopped', async () => {
    expect.hasAssertions();
    const { live } = await opened();
    live.tick(1);
    await live.stop();
    live.say(Nick, 'pick up issue 1');
    await sleep(50);
    expect(live.tick(1)).toStrictEqual([]);
  });
});
