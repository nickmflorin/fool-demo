/**
 * Checks that `deploy/bridge/cloudbuild.yml`'s `_API_PATHS_REGEX` matches exactly the files
 * `deploy/api/cloudbuild.trigger.yaml` lists in `includedFiles`.
 *
 * Cloud Build reports no drift between the two: a path the regex misses silently fails open, and
 * the bridge deploy then runs without waiting for the api change it depends on.
 *
 * @example
 * yarn workspace @tooling/monorepo deploy:paths:check
 */
import { runValidator } from '@tooling/lib/validator';

import { Paths } from '../../../config/paths.mts';
import { Repository } from '../../../model/index.mts';

import { checkApiPathsRegex } from './main.mts';

const result = checkApiPathsRegex(Repository.current());
process.exitCode = runValidator({
  errors: result.ok ? [] : [result.message],
  success:
    `${Paths.deploy['bridge-build'].path} _API_PATHS_REGEX matches ` +
    `${Paths.deploy['api-trigger'].path} includedFiles`,
  summary: () =>
    'Bring the substitution back in step with the trigger, which the expected value is derived ' +
    'from.',
});
