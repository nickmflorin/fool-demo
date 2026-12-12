import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { EngineMode, EngineScenario } from './engine.ts';

import { engineReady } from './engine.ts';

export interface Scenario {
  blurb: string;
  /**
   * Set where the run is the simulation engine's, played in process rather than read from a log.
   */
  engine?: { mode: EngineMode; scenario: EngineScenario };
  file: string;
  id: string;
  name: string;
}

const recordings = join(dirname(fileURLToPath(import.meta.url)), '..', 'recordings');

const Known: Scenario[] = [
  {
    blurb: 'One sentence typed, 31 agents, 8 changes shipped',
    file: join(recordings, 'scenario.jsonl'),
    id: 'single',
    name: 'One developer and a teammate',
  },
  {
    blurb: 'Four sentences typed, 49 agents, 11 changes shipped',
    file: join(recordings, 'scenario-team.jsonl'),
    id: 'team',
    name: 'A team of four',
  },
  {
    blurb: 'The engine\'s recording: one developer and a teammate, with the work tree',
    file: join(recordings, 'scenario-v2.jsonl'),
    id: 'single-v2',
    name: 'One developer (v2)',
  },
  {
    blurb: 'The engine\'s recording: four developers, with the work tree',
    file: join(recordings, 'scenario-team-v2.jsonl'),
    id: 'team-v2',
    name: 'A team of four (v2)',
  },
];

/**
 * The log "Watch a live run" follows unless `live <file>` names another; `scripts/simulate-live.ts` writes it by default.
 */
export const defaultLiveFile = join(recordings, 'live.jsonl');

/**
 * The scripted runs the control room can play: every known log that is on disk.
 */
/**
 * The scenario a scripted profile's `recording` names, by id or file; `scripted` is the first log. Undefined when the
 * profile names none, and Run the demo offers the chooser.
 */
export const recordedScenario = (
  recording: string | undefined,
  scenarios: readonly Scenario[],
): Scenario | undefined =>
  recording === undefined
    ? undefined
    : (scenarios.find(scenario => scenario.id === recording || scenario.file.endsWith(recording)) ??
      (recording === 'scripted' ? scenarios[0] : undefined));

const EngineRuns: { blurb: string; name: string; scenario: EngineScenario }[] = [
  { blurb: 'one developer and a teammate', name: 'One developer', scenario: 'single' },
  { blurb: 'four developers on one backlog', name: 'A team of four', scenario: 'team' },
];

/**
 * The runs the control room can play: every known log on disk, then each engine scenario autonomous and manual, once
 * the engine can play it.
 */
export const availableScenarios = (): Scenario[] => [
  ...Known.filter(scenario => existsSync(scenario.file)),
  ...EngineRuns.filter(run => engineReady(run.scenario)).flatMap(run =>
    (['autonomous', 'manual'] as const).map(mode => ({
      blurb:
        mode === 'autonomous'
          ? `The engine plays ${run.blurb} on its own`
          : `The engine runs ${run.blurb}; you choose each action`,
      engine: { mode, scenario: run.scenario },
      file: '',
      id: `engine-${run.scenario}-${mode}`,
      name: `${run.name} · ${mode}`,
    })),
  ),
];

export const scenarioFor = (file: string): Scenario => ({
  blurb: '',
  file,
  id: 'file',
  name: file,
});
