import type { RebaseScope, RebaseScopeQuery } from '@tooling/monorepo/model';

import type { RebaseScopeOptions } from './constants.mts';
import type { parseArgs } from 'node:util';

/**
 * Defines the rebase-scope flags as `parseArgs` returns them, before any is checked as required.
 */
export type RebaseScopeFlags = ReturnType<
  typeof parseArgs<{ readonly args: string[]; readonly options: typeof RebaseScopeOptions }>
>['values'];

/**
 * Defines a parsed rebase-scope command line: the scope query and whether to print JSON.
 */
export interface RebaseScopeArguments extends RebaseScopeQuery {
  readonly json: boolean;
}

/**
 * Defines the {@link RebaseScope} the rebase-scope script asks for its verdict.
 */
export interface RebaseScopeEnvironment {
  readonly scope: RebaseScope;
}
