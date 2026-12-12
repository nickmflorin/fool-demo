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

/**
 * Defines the engine's recording of a run, which the snapshots and the frame check draw.
 */
export const defaultRecording = join(recordings, 'scenario-v2.jsonl');

/**
 * Defines the log "Watch a live run" follows unless `live <file>` names another;
 * `scripts/simulate-live.ts` writes it by default.
 */
export const defaultLiveFile = join(recordings, 'live.jsonl');

/**
 * Finds the scenario a scripted profile's `recording` names, by id or file; `scripted` is the first
 * run. Undefined when the profile names none, and Run the demo offers the chooser.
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
  { blurb: 'Nick and the Teammate', name: 'Nick and the Teammate', scenario: 'single' },
];

/**
 * Lists the runs the control room can play: each engine scenario, autonomous and manual,
 * once the engine can play it.
 */
export const availableScenarios = (): Scenario[] => [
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
