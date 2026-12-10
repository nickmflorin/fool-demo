import { stdout } from '@larder/node-lib/output/stdout';
import type { Result } from '@tooling/lib/errors';

import type { UnknownWorkspaceError } from '../../../errors/index.mts';
import type { ILibraryCompilation, IWorkspace } from '../../../model/index.mts';

import { LibraryCompileReason } from '../../../model/index.mts';

/**
 * Defines the part of a repository the library check reads: the workspaces a command line scopes it
 * to, the libraries a run in that scope compiles, and the command that compiles them.
 */
export interface CheckRepository {
  readonly libraries: Pick<ILibraryCompilation, 'fastCompileCommand'> & {
    toCompile(scopes: readonly string[]): Result<
      readonly {
        readonly library: Pick<IWorkspace, 'name'>;
        readonly reason: LibraryCompileReason;
      }[],
      UnknownWorkspaceError
    >;
  };
  readonly workspaces: readonly Pick<IWorkspace, 'contains' | 'name'>[];
}

/**
 * Reads the workspaces a command line scopes the check to: the names it lists, or with `--files`,
 * the workspaces holding the paths after it. Null where `--files` names no path a workspace holds,
 * so that a change outside every workspace checks nothing rather than everything.
 */
export const scopesFromArguments = (
  workspaces: readonly Pick<IWorkspace, 'contains' | 'name'>[],
  argv: readonly string[],
): null | string[] => {
  const marker = argv.indexOf('--files');
  if (marker === -1) {
    return [...argv];
  }
  const paths = argv.slice(marker + 1);
  const holding = workspaces
    .filter(workspace => paths.some(path => workspace.contains(path)))
    .map(workspace => workspace.name);
  return holding.length === 0 ? null : holding;
};

/**
 * Reports every library in the scope the argument list names that is unbuilt or stale, with the one
 * command that compiles them.
 *
 * A scope naming no workspace prints the error instead. Where `--files` names no path a workspace
 * holds, it checks nothing and succeeds.
 *
 * @returns {number}
 *   The exit status: 1 where any library needs a build or a scope names no workspace, otherwise 0.
 */
export const main = (
  argv: readonly string[],
  { repository }: { readonly repository: CheckRepository },
): number => {
  const scopes = scopesFromArguments(repository.workspaces, argv);
  if (scopes === null) {
    return 0;
  }
  const planned = repository.libraries.toCompile(scopes);
  if (planned.error !== undefined) {
    stdout.error(planned.error.message);
    return 1;
  }
  const uncompiled = planned.data.flatMap(({ library, reason }) =>
    reason === LibraryCompileReason.Unbuilt ? [`  ${library.name}`] : [],
  );
  const stale = planned.data.flatMap(({ library, reason }) =>
    reason === LibraryCompileReason.Stale ? [`  ${library.name}`] : [],
  );
  if (uncompiled.length === 0 && stale.length === 0) {
    return 0;
  }

  if (uncompiled.length > 0) {
    stdout.error('These packages are consumed through a dist that does not exist yet:');
    stdout.errors(uncompiled, { icon: false });
  }
  if (stale.length > 0) {
    stdout.error('These packages have a dist that is out of step with their sources:');
    stdout.errors(stale, { icon: false });
  }
  stdout.error(
    `Run \`${repository.libraries.fastCompileCommand(scopes)}\`, which compiles them in ` +
      'dependency order, then run `yarn libs:check` again.',
    { icon: false },
  );
  return 1;
};
