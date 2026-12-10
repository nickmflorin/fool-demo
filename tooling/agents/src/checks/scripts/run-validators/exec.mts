/**
 * Runs the repository validators from the root of the checkout, by default one per core at a time,
 * prints what each failing one printed and the local findings each passing one reported, and ends
 * on the names of the ones that failed, exiting non-zero where any did. A local finding never fails
 * the run.
 *
 * The environment variable `LARDER_VALIDATOR_WORKERS` sets another count for the machine. A value
 * that is not a whole number of 1 or more falls back to one per core, with a warning on stderr.
 *
 * The names come last because a git hook keeps only the tail of a failed command's output, and a
 * long log from the first failure would otherwise push them out of it.
 *
 * Arguments:
 * - `<validator>...`: runs only the named validators, as a git hook does for the members a
 *   machine's settings turn on there; with none, every validator runs.
 *
 * @example
 * yarn workspace @tooling/agents validators
 *
 * @example
 * yarn workspace @tooling/agents validators rules:check docs:links:check
 */
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';

import { stdout } from '@larder/node-lib/output/stdout';
import { workerLimitOf } from '@tooling/lib/concurrency';
import { runCommandAsync } from '@tooling/lib/processes';
import { Repository } from '@tooling/monorepo/model';

import { runValidators } from './command.mts';
import { createThreadRun, startThread } from './thread-run.mts';

const ValidatorWorkersVariable = 'LARDER_VALIDATOR_WORKERS';

const { limit, warning } = workerLimitOf({
  cores: availableParallelism(),
  name: ValidatorWorkersVariable,
  requested: process.env[ValidatorWorkersVariable],
});
if (warning !== null) {
  stdout.warn(warning);
}
const { code, lines } = await runValidators({
  limit,
  names: process.argv.slice(2),
  root: fileURLToPath(new URL('../../../../../../', import.meta.url)),
  run: createThreadRun({
    programOf: name => Repository.current().scriptProgramOf(name),
    spawn: runCommandAsync,
    start: startThread,
  }),
});
for (const line of lines) {
  stdout.write(line);
}
process.exitCode = code;
