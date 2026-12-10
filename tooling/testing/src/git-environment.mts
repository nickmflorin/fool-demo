import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/**
 * Defines the absolute path of the Vitest setup file that clears these variables, for a tooling
 * workspace's `setupFiles`.
 */
export const GitIsolationSetupFile = fileURLToPath(new URL('./test-setup.mts', import.meta.url));

/**
 * Defines the repository-local variables `git rev-parse --local-env-vars` prints, for when that
 * command cannot run.
 */
const FallbackRepositoryAddressingVariables: readonly string[] = [
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_COMMON_DIR',
  'GIT_CONFIG',
  'GIT_CONFIG_COUNT',
  'GIT_CONFIG_PARAMETERS',
  'GIT_DIR',
  'GIT_GRAFT_FILE',
  'GIT_IMPLICIT_WORK_TREE',
  'GIT_INDEX_FILE',
  'GIT_NO_REPLACE_OBJECTS',
  'GIT_OBJECT_DIRECTORY',
  'GIT_PREFIX',
  'GIT_REPLACE_REF_BASE',
  'GIT_SHALLOW_FILE',
  'GIT_WORK_TREE',
];

/**
 * Lists the variables a git executable treats as local to one repository, as its
 * `rev-parse --local-env-vars` prints them.
 *
 * The command needs no repository, so the list follows the installed git rather than a copy of it.
 *
 * @param {string} git The git executable to ask.
 *
 * @returns {readonly string[]} The variables, or the fallback list where the executable cannot run.
 */
export const listRepositoryAddressingVariables = (git: string): readonly string[] => {
  const result = spawnSync(git, ['rev-parse', '--local-env-vars'], { encoding: 'utf8' });
  const names = result.status === 0 ? result.stdout.split('\n').filter(name => name !== '') : [];
  return names.length === 0 ? FallbackRepositoryAddressingVariables : names;
};

/**
 * Defines the environment variables through which git addresses a repository other than the one
 * around its working directory, or carries one repository's configuration into another.
 *
 * Git runs a hook with them pointing at the hook's own repository, and every `git` the hook spawns
 * inherits them. A scratch repository created in a temporary directory then resolves to the real
 * one instead: `git init` reconfigures it as bare, and `git config` and `git update-ref` write into
 * it, for every checkout that shares it. A `git -c` push likewise hands its overrides to every
 * scratch `git` through `GIT_CONFIG_PARAMETERS`.
 */
export const RepositoryAddressingVariables = listRepositoryAddressingVariables('git');

/**
 * Removes every repository-addressing variable from an environment, so a `git` spawned with it
 * resolves its repository from its working directory alone.
 *
 * @param {NodeJS.ProcessEnv} env The environment to clear, changed in place.
 */
export const clearRepositoryAddressing = (env: NodeJS.ProcessEnv): void => {
  for (const name of RepositoryAddressingVariables) {
    Reflect.deleteProperty(env, name);
  }
};
