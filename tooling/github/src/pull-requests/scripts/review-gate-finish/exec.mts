/**
 * Finishes the review of a pull request: reads its plan and the model output, and posts the review
 * the plan calls for.
 *
 * @example
 * node src/pull-requests/scripts/review-gate-finish/exec.mts
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';

import { stdout } from '@larder/node-lib/output/stdout';

import { main } from './main.mts';

process.exitCode = main(process.env, {
  appendFile: (path, content) => appendFileSync(path, content),
  error: line => {
    stdout.error(line);
  },
  log: line => {
    stdout.write(line);
  },
  readFile: path => (existsSync(path) ? readFileSync(path, 'utf8') : null),
});
