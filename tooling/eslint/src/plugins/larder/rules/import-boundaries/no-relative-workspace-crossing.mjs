import { dirname, relative, resolve, sep } from 'node:path';

import { isBootstrapEdge } from './bootstrap-edges.mjs';
import { importBoundaryRule } from './factory.mjs';
import { pluginBoundaryVerdict } from './no-external-plugin-folder-imports.mjs';
import { LayersPage } from './pages.mjs';
import { isTooling, owningWorkspace } from './workspaces.mjs';

const ClaudeDirectory = '.claude';

const AgentDirectories = [ClaudeDirectory, '.github'];

const topDirectoryOf = (graph, path) => relative(graph.root.directory, path).split(sep)[0];

/**
 * Judges a relative import that leaves its workspace or reaches an agent directory.
 *
 * A path between two non-tooling workspaces is left to the product rules, as a named import between
 * them is. A path from the root into a workspace is reported whatever the target, since the root
 * reaches a workspace only by package name, from a config file.
 *
 * @param {import('./workspaces.mjs').Importer} importer The importing file's workspace and graph.
 * @param {string} filename The absolute path of the importing file.
 * @param {string} specifier The import's `./` or `../` path, as written.
 *
 * @returns {import('./factory.mjs').Verdict | null} The report, or null.
 */
export const relativeVerdict = ({ graph, workspace }, filename, specifier) => {
  const target = resolve(dirname(filename), specifier);
  const directory = topDirectoryOf(graph, target);
  if (AgentDirectories.includes(directory)) {
    const fromOwnClaude =
      workspace === graph.root &&
      topDirectoryOf(graph, filename) === ClaudeDirectory &&
      directory === ClaudeDirectory;
    return fromOwnClaude
      ? null
      : { data: { directory, importer: workspace.name, specifier }, messageId: 'agentDirectory' };
  }
  const owner = owningWorkspace(graph, target);
  return owner === workspace ||
    (workspace !== graph.root && !isTooling(owner) && !isTooling(workspace)) ||
    isBootstrapEdge(graph, filename, target)
    ? null
    : {
        data: { importer: workspace.name, specifier, target: owner.name },
        messageId: 'relativeCrossing',
      };
};

export const NoRelativeWorkspaceCrossingRule = importBoundaryRule({
  description:
    'Require a relative path to leave or enter a tooling package, or leave the root scope, only ' +
    'along the named edges a file read before an install takes into a built-ins-only file, and ' +
    `to reach ${AgentDirectories.join('/ or ')}/ only from the root workspace's own ` +
    `${ClaudeDirectory}/ files.`,
  messages: {
    agentDirectory:
      "{{importer}} may not import '{{specifier}}' from {{directory}}/: nothing imports from " +
      `${AgentDirectories.join('/ or ')}/ but the root workspace's own ${ClaudeDirectory}/ ` +
      `files, from one another. See ${LayersPage}.`,
    relativeCrossing:
      "'{{specifier}}' leaves {{importer}} for {{target}}: a workspace reaches another only by " +
      `its package name. See ${LayersPage}.`,
  },
  scope: 'relative',
  verdict: (importer, filename, specifier) =>
    pluginBoundaryVerdict(importer, filename, specifier) === null
      ? relativeVerdict(importer, filename, specifier)
      : null,
});
