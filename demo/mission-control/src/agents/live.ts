import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

import type { LiveWorld } from '../../../live/world.mts';
import type { Line } from '../control/contract.ts';
import type { RunEvent } from '../events.ts';
import type { RunProfile } from '../profiles.ts';
import type { AgentSource, ProfileBadge } from '../render/context.ts';

/**
 * Defines what the agents work on and how they are reached.
 */
export interface LiveSource {
  /**
   * Whether a recording plays in place of real agents, with no repository behind it.
   */
  isRehearsal: boolean;
  /**
   * Reads the board and returns a world on it. No session starts before a developer speaks.
   */
  openWorld: () => Promise<LiveWorld>;
  /**
   * Puts the board back to its start, naming each step as it goes, or null where the board is left
   * as it is. It rejects with what failed and how to fix it.
   */
  prepareBoard: ((onLine: (line: Line) => void, signal: AbortSignal) => Promise<void>) | null;
  /**
   * The GitHub repository the agents work on, as owner/name, or null where none is named.
   */
  repository: () => null | string;
}

export interface LiveAgents {
  /**
   * Stops the agents of the open world, once whatever was opening has ended.
   */
  close: () => Promise<void>;
  isRehearsal: boolean;
  /**
   * Opens a world, closing the one before it. Where `resets` is set the board is put back first,
   * and a board that could not be leaves no world open.
   */
  open: (options: {
    onLine: (line: Line) => void;
    resets: boolean;
    signal: AbortSignal;
  }) => Promise<LiveWorld>;
  /**
   * Adds events to the log of the open world's run, which a film is made from.
   */
  record: (events: readonly RunEvent[]) => void;
  repository: () => null | string;
  /**
   * Whether the board is put back to its start as the agents open.
   */
  resetsBoard: boolean;
}

/**
 * Defines what stands in for the parts of each mode in a rehearsal: LIVE plays a recording over a
 * simulated GitHub, and DEV has nothing real to replace.
 */
const RehearsedParts = {
  live: { agents: 'recorded', github: 'simulated' },
  scripted: {},
} as const satisfies Record<RunProfile['agents'], Partial<ProfileBadge>>;

/**
 * Returns a mode as the screen names it, with nothing called real in a rehearsal.
 */
export const shownProfile = (
  { agents, ci, github, name }: RunProfile,
  isRehearsal: boolean,
): ProfileBadge & { agents: AgentSource } => ({
  agents,
  ci,
  github,
  name,
  ...(isRehearsal ? RehearsedParts[agents] : {}),
});

const OpeningStep = {
  id: 'open-conversations',
  label: 'Read the board and open the conversations',
};

/**
 * Builds the live agents Mission Control talks to, each run's log written under `runsDir`.
 */
export const createLiveAgents = (source: LiveSource, runsDir: string): LiveAgents => {
  let current: null | { file: string; world: LiveWorld } = null;
  let opening = Promise.resolve();
  let stopOpening = new AbortController();

  const record = (events: readonly RunEvent[]): void => {
    if (current !== null && events.length > 0) {
      appendFileSync(current.file, events.map(event => `${JSON.stringify(event)}\n`).join(''));
    }
  };

  const stopWorld = async (): Promise<void> => {
    const stopping = current?.world;
    if (stopping !== undefined) {
      // A stopped world tells nothing more, and what came since the last frame belongs to the log.
      record(stopping.tick(0));
      current = null;
      await stopping.stop();
    }
  };

  const openNext = async (
    { onLine, resets }: { onLine: (line: Line) => void; resets: boolean },
    signal: AbortSignal,
  ): Promise<LiveWorld> => {
    await stopWorld();
    signal.throwIfAborted();
    if (resets && source.prepareBoard !== null) {
      await source.prepareBoard(line => {
        switch (line.kind) {
          case 'done':
          case 'failed':
            // The board's own end is not the opening's: the conversations are still to open.
            return;
          case 'plan':
          case 'status':
          case 'step':
          case 'steps':
            onLine(line);
        }
      }, signal);
      signal.throwIfAborted();
    }
    onLine({ ...OpeningStep, kind: 'step', state: 'started' });
    const world = await source.openWorld();
    if (signal.aborted) {
      await world.stop();
      signal.throwIfAborted();
    }
    mkdirSync(runsDir, { recursive: true });
    const file = join(runsDir, `${new Date().toISOString().replaceAll(':', '-')}.jsonl`);
    current = { file, world };
    onLine({ ...OpeningStep, kind: 'step', state: 'done' });
    return world;
  };
  return {
    close: async () => {
      stopOpening.abort();
      await opening;
      await stopWorld();
    },
    isRehearsal: source.isRehearsal,
    open: ({ onLine, resets, signal }) => {
      stopOpening.abort();
      stopOpening = new AbortController();
      const either = AbortSignal.any([signal, stopOpening.signal]);
      const next = opening.then(() => openNext({ onLine, resets }, either));
      opening = next.then(
        () => undefined,
        () => undefined,
      );
      return next;
    },
    record,
    repository: source.repository,
    resetsBoard: source.prepareBoard !== null,
  };
};
