import { existsSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

import { closestDirectoryWhere } from '../../directories.mjs';

import { importBoundaryRule } from './factory.mjs';
import { PluginsPage } from './pages.mjs';
import { posixRelative } from './paths.mjs';
import { owningWorkspace } from './workspaces.mjs';

/**
 * Defines the file whose presence marks a directory as a plugin's folder.
 *
 * A plugin is found by its manifest and not by its location, because nothing outside a workspace
 * may name its `src/`, so no path convention could say where a plugin sits.
 */
const PluginMarker = join('.claude-plugin', 'plugin.json');

const pluginFolderOf = path =>
  closestDirectoryWhere(path, directory => existsSync(join(directory, PluginMarker)));

/**
 * @param {import('./workspaces.mjs').WorkspaceGraph} graph The repository's workspaces.
 * @param {string} pluginFolder The absolute path of the plugin's folder.
 *
 * @returns {string} The absolute path of the spec folder.
 */
const pluginSpecFolderOf = (graph, pluginFolder) => {
  const { directory } = owningWorkspace(graph, pluginFolder);
  const [first, ...rest] = relative(directory, pluginFolder).split(sep);
  return first === 'src' ? join(directory, 'tests', ...rest) : pluginFolder;
};

/**
 * The prefix test includes the separator, so a sibling folder such as `plugins/improve-x` is not
 * inside `plugins/improve`.
 *
 * @param {string} folder The absolute path of the folder.
 * @param {string} path The absolute path to test.
 *
 * @returns {boolean} True where the path is the folder or beneath it.
 */
const isWithin = (folder, path) => path === folder || path.startsWith(folder + sep);

/**
 * Judges a relative import into a plugin's folder from a file that is neither the plugin's own nor
 * one of its specs.
 *
 * Nothing outside a plugin's folder imports it but its own specs, so deleting a plugin is deleting
 * its folder and its spec folder.
 *
 * @param {import('./workspaces.mjs').Importer} importer The importing file's workspace and graph.
 * @param {string} filename The absolute path of the importing file.
 * @param {string} specifier The import's `./` or `../` path, as written.
 *
 * @returns {import('./factory.mjs').Verdict | null} The report, or null.
 */
export const pluginBoundaryVerdict = ({ graph }, filename, specifier) => {
  const pluginFolder = pluginFolderOf(resolve(dirname(filename), specifier));
  if (pluginFolder === null || isWithin(pluginFolder, filename)) {
    return null;
  }
  const specFolder = pluginSpecFolderOf(graph, pluginFolder);
  return isWithin(specFolder, filename)
    ? null
    : {
        data: {
          file: posixRelative(graph.root.directory, filename),
          plugin: posixRelative(graph.root.directory, pluginFolder),
          specifier,
          specs: posixRelative(graph.root.directory, specFolder),
        },
        messageId: 'pluginBoundary',
      };
};

export const NoExternalPluginFolderImportsRule = importBoundaryRule({
  description: "Require a plugin folder to be imported only by that plugin's own source and specs.",
  messages: {
    pluginBoundary:
      "{{file}} may not import '{{specifier}}': it is a file of the plugin in {{plugin}}/, " +
      `which only that folder and its specs in {{specs}}/ import. See ${PluginsPage}.`,
  },
  scope: 'relative',
  verdict: pluginBoundaryVerdict,
});
