import type { Result } from '@tooling/lib/errors';
import { parseJson } from '@tooling/lib/parse-json';
import type { PullRequestFile } from '@tooling/monorepo/model';
import { PullRequestFilePagesSchema } from '@tooling/monorepo/model';
import { UnreadableResponseError } from '@tooling/monorepo/model/github/client';

import type { PullRequestLookupOptions } from './references.mts';

import { ghOrNull } from '../git/index.mts';

/**
 * Defines how long the paginated files request may run, in milliseconds.
 *
 * GitHub serves at most 100 files a page, so a pull request of 1,177 files takes about 12
 * sequential requests, far more than the single request {@link GhCallTimeoutMs} allows for.
 */
const PullFilesTimeoutMs = 60_000;

/**
 * Lists the files a pull request changes, or fails with an {@link UnreadableResponseError} where
 * `gh` cannot answer or answers with text that is not JSON or does not match the files' schema.
 */
export const pullRequestFilesFor = (
  pull: number,
  { repo, root }: PullRequestLookupOptions,
): Result<readonly PullRequestFile[], UnreadableResponseError> => {
  const output = ghOrNull(
    [
      'api',
      '--paginate',
      '--slurp',
      `repos/${repo ?? '{owner}/{repo}'}/pulls/${String(pull)}/files?per_page=100`,
    ],
    { cwd: root, timeout: PullFilesTimeoutMs },
  );
  if (output === null) {
    return {
      error: new UnreadableResponseError({
        detail: `gh did not list the files of pull request ${String(pull)}.`,
      }),
    };
  }
  const json = parseJson(output);
  if (json.error !== undefined) {
    return {
      error: new UnreadableResponseError({ cause: json.error, detail: json.error.message }),
    };
  }
  const parsed = PullRequestFilePagesSchema.safeParse(json.data);
  return parsed.success
    ? { data: parsed.data }
    : { error: new UnreadableResponseError({ cause: parsed.error, detail: parsed.error.message }) };
};
