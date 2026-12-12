import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { LiveSource } from '../../mission-control/src/agents/live.ts';
import type { Line } from '../../mission-control/src/control/contract.ts';

import { createLiveAgents } from '../../mission-control/src/agents/live.ts';

import { scriptedLiveWorld } from './live-world.mts';

const step = (id: string): Line => ({ id, kind: 'step', label: id, state: 'done' });

const idsOf = (lines: readonly Line[]): string[] =>
  lines.flatMap(line => (line.kind === 'step' ? [`${line.id} ${line.state}`] : []));

describe('opening live agents', () => {
  let directory = '';

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'live-agents-'));
  });

  afterEach(() => {
    rmSync(directory, { recursive: true });
  });

  const agentsWith = (changed: Partial<LiveSource> = {}) => {
    const lines: Line[] = [];
    const source: LiveSource = {
      isRehearsal: false,
      openWorld: vi.fn(() => Promise.resolve(scriptedLiveWorld())),
      prepareBoard: vi.fn((onLine: (line: Line) => void) => {
        onLine(step('close-issue:1'));
        onLine({ kind: 'done', summary: 'Ready.' });
        return Promise.resolve();
      }),
      repository: () => null,
      ...changed,
    };
    const agents = createLiveAgents(source, directory);

    const open = (resets: boolean, signal = new AbortController().signal) =>
      agents.open({ onLine: line => lines.push(line), resets, signal });
    return { agents, lines, open, source };
  };

  it('puts the board back first, and ends only with the conversations open', async () => {
    expect.hasAssertions();
    const { lines, open } = agentsWith();
    await open(true);
    expect(idsOf(lines)).toStrictEqual([
      'close-issue:1 done',
      'open-conversations started',
      'open-conversations done',
    ]);
    expect(lines.some(({ kind }) => kind === 'done')).toBe(false);
  });

  it('leaves the board as it is unless a reset is owed', async () => {
    expect.hasAssertions();
    const { open, source } = agentsWith();
    await open(false);
    expect(source.prepareBoard).not.toHaveBeenCalled();
  });

  it('opens no world on a board that could not be put back', async () => {
    expect.hasAssertions();
    const { open, source } = agentsWith({
      prepareBoard: () => Promise.reject(new Error('The network is down.')),
    });
    await expect(open(true)).rejects.toThrow('The network is down.');
    expect(source.openWorld).not.toHaveBeenCalled();
  });

  it('opens no world once it was told to stop', async () => {
    expect.hasAssertions();
    const stop = new AbortController();
    const { open, source } = agentsWith({
      prepareBoard: () => {
        stop.abort();
        return Promise.resolve();
      },
    });
    await expect(open(true, stop.signal)).rejects.toThrow('aborted');
    expect(source.openWorld).not.toHaveBeenCalled();
  });

  it('stops the agents of a world that closes while it opens', async () => {
    expect.hasAssertions();
    const world = scriptedLiveWorld();
    const stopped = vi.spyOn(world, 'stop');
    const closing: Promise<void>[] = [];
    const { agents, open } = agentsWith({
      openWorld: () => {
        closing.push(agents.close());
        return Promise.resolve(world);
      },
    });
    await expect(open(false)).rejects.toThrow('aborted');
    await Promise.all(closing);
    expect(stopped).toHaveBeenCalledTimes(1);
  });

  it('stops the agents before the next conversations open, and once when closed', async () => {
    expect.hasAssertions();
    const first = scriptedLiveWorld();
    const stopped = vi.spyOn(first, 'stop');
    const openWorld = vi
      .fn<LiveSource['openWorld']>()
      .mockResolvedValueOnce(first)
      .mockResolvedValue(scriptedLiveWorld());
    const { agents, open } = agentsWith({ openWorld });
    await open(false);
    await open(false);
    expect(stopped).toHaveBeenCalledTimes(1);
    await agents.close();
    await agents.close();
    expect(stopped).toHaveBeenCalledTimes(1);
  });

  it('keeps a log of each run, with what came after the last frame', async () => {
    expect.hasAssertions();
    const world = scriptedLiveWorld();
    const { agents, open } = agentsWith({ openWorld: () => Promise.resolve(world) });
    await open(false);
    const seen = world.tick(1);
    agents.record(seen);
    world.say(world.developers.at(0)?.id ?? '', 'What is on the board?');
    await agents.close();
    const [file = ''] = readdirSync(directory);
    const logged = readFileSync(join(directory, file), 'utf8').trim().split('\n');
    expect(logged.length).toBeGreaterThanOrEqual(seen.length);
    expect(logged.some(line => line.includes('What is on the board?'))).toBe(true);
  });
});
