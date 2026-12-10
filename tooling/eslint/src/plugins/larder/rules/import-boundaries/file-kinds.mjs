import { entryFolderOf } from '../../../../support/rules/entry-reach.mjs';

import { posixRelative } from './paths.mjs';

/**
 * @typedef {'config' | 'script' | 'source' | 'test'} FileKind
 */

/**
 * Defines the pattern of a config file's path within its workspace: a `*.config.*` file at the
 * workspace's root, or a module under its own `eslint/` directory, which its ESLint config spreads
 * in.
 *
 * A `*.config.*` module deeper in a workspace is its own code: the api's `src/config/` modules are
 * loaded at boot, where a devDependency is not installed.
 */
const ConfigFilePattern = /^(?:eslint\/|[^/]*\.config\.[^/]*$)/;

const TestFilePattern = /^tests?\/|(?:^|\/)__tests__\/|\.(?:spec|test)\.[^/]*$/;

const ScriptFilePattern = /^(?:src\/)?scripts\//;

/**
 * @param {import('./workspaces.mjs').Workspace} workspace The workspace the file sits in.
 * @param {string} filename The file's absolute path.
 *
 * @returns {FileKind} What the file is to its workspace.
 */
export const kindOf = (workspace, filename) => {
  const path = posixRelative(workspace.directory, filename);
  if (ConfigFilePattern.test(path)) {
    return 'config';
  }
  if (TestFilePattern.test(path)) {
    return 'test';
  }
  return ScriptFilePattern.test(path) || entryFolderOf(path) !== null ? 'script' : 'source';
};
