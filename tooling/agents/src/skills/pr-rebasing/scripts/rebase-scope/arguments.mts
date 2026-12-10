import { parseArgs } from 'node:util';

import type { Result } from '@tooling/lib/errors';

import type { RebaseScopeArguments, RebaseScopeFlags } from './types.mts';

import { RebaseScopeOptions } from './constants.mts';
import { RebaseScopeArgumentsError } from './errors.mts';

const flagsOf = (argv: readonly string[]): Result<RebaseScopeFlags, RebaseScopeArgumentsError> => {
  try {
    return { data: parseArgs({ args: [...argv], options: RebaseScopeOptions }).values };
  } catch (error: unknown) {
    return { error: new RebaseScopeArgumentsError({ cause: error, detail: String(error) }) };
  }
};

/**
 * Parses the rebase-scope flags into a scope query, or an error where a required revision is
 * missing.
 */
export const parseRebaseScopeArguments = (
  argv: readonly string[],
): Result<RebaseScopeArguments, RebaseScopeArgumentsError> => {
  const { data, error } = flagsOf(argv);
  if (error !== undefined) {
    return { error };
  }
  if (
    data.head === undefined ||
    data['new-base'] === undefined ||
    data['old-base'] === undefined ||
    data['pull-request-base'] === undefined
  ) {
    return {
      error: new RebaseScopeArgumentsError({
        detail: '--old-base, --new-base, --head and --pull-request-base are each required',
      }),
    };
  }
  return {
    data: {
      conflictsResolved: data['conflicts-resolved'] === true,
      head: data.head,
      json: data.json === true,
      newBase: data['new-base'],
      oldBase: data['old-base'],
      pullRequestBase: data['pull-request-base'],
    },
  };
};
