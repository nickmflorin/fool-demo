import type { Result } from '@tooling/lib/errors';

import { CommandError } from '../git/index.mts';

export const commandResultOf = <Data,>(read: () => Data): Result<Data, CommandError> => {
  try {
    return { data: read() };
  } catch (error: unknown) {
    if (error instanceof CommandError) {
      return { error };
    }
    throw error;
  }
};
