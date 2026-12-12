import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface Scenario {
  blurb: string;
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

export const availableScenarios = (): Scenario[] =>
  Known.filter(scenario => existsSync(scenario.file));

export const scenarioFor = (file: string): Scenario => ({
  blurb: '',
  file,
  id: 'file',
  name: file,
});
