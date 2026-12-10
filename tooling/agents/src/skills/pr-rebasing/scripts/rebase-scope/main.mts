import { stdout } from '@larder/node-lib/output/stdout';

import type { RebaseScopeEnvironment } from './types.mts';

import { parseRebaseScopeArguments } from './arguments.mts';
import { renderRebaseScopeJson, renderRebaseScopeText } from './report.mts';

/**
 * Prints the rebase scope verdict for the flags argv carries and returns the process's exit status.
 */
export const main = (argv: readonly string[], { scope }: RebaseScopeEnvironment): 0 | 1 | 2 => {
  const { data, error } = parseRebaseScopeArguments(argv);
  if (error !== undefined) {
    stdout.error(error.message);
    return 2;
  }
  const verdict = scope.of(data);
  if (verdict.error !== undefined) {
    stdout.error(verdict.error.message);
    return 1;
  }
  stdout.write(
    data.json ? renderRebaseScopeJson(verdict.data) : renderRebaseScopeText(verdict.data),
  );
  return 0;
};
