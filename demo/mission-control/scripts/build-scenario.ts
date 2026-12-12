import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildSingle } from './scenario/single.ts';
import { buildTeam } from './scenario/team.ts';

const recordings = join(dirname(fileURLToPath(import.meta.url)), '..', 'recordings');

buildSingle(join(recordings, 'scenario.jsonl'));
buildTeam(join(recordings, 'scenario-team.jsonl'));
