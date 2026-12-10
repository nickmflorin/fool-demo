import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { stdout } from '@larder/node-lib/output/stdout';
import { gitOrNull } from '@tooling/github/git/runner';
import { Paths } from '@tooling/monorepo/config/paths';

import { isActivityMode, recordActivity } from '../lib/activity-hook.mts';

const mode = process.argv.at(2);

if (!isActivityMode(mode)) {
  stdout.warn(`The statusline activity hook was given an unknown mode, "${String(mode)}".`);
  process.exit(0);
}

try {
  const projectRoot =
    gitOrNull(['rev-parse', '--show-toplevel'], { cwd: process.cwd() })?.trim() || process.cwd();
  const temporaryDirectory = path.join(projectRoot, Paths.store.data.path, 'statusline');
  mkdirSync(temporaryDirectory, { recursive: true });
  recordActivity({ mode, stdin: readFileSync(0, 'utf8'), temporaryDirectory });
} catch (error) {
  stdout.warn('The statusline activity hook could not record the activity', { cause: error });
}
process.exit(0);
