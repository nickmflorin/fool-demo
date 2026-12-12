import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { EngineMode, EngineScenario } from './engine.ts';

export interface Scenario {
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
 * Defines the log the live screen follows unless `live <file>` names another;
 * `scripts/simulate-live.ts` writes it by default.
 */
export const defaultLiveFile = join(recordings, 'live.jsonl');

/**
 * Returns the engine's own run, which plays with no conversation, on its own or one action at a
 * time.
 */
export const engineScenario = (mode: EngineMode): Scenario => ({
  engine: { mode, scenario: 'single' },
  file: '',
  id: `engine-${mode}`,
  name: `Nick and the Teammate · ${mode}`,
});

export const scenarioFor = (file: string): Scenario => ({
  file,
  id: 'file',
  name: file,
});
