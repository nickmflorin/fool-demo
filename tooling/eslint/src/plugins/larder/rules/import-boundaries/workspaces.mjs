import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { isDependentsList } from '@tooling/monorepo/workspaces/dependents';

import { closestDirectoryWhere } from '../../directories.mjs';

/**
 * @typedef {{
 *   readonly declared: ReadonlySet<string>;
 *   readonly dependents: null | readonly string[];
 *   readonly directory: string;
 *   readonly name: string;
 *   readonly subtype: null | string;
 *   readonly type: null | string;
 * }} Workspace
 */

/**
 * @typedef {{
 *   readonly byDirectory: ReadonlyMap<string, Workspace>;
 *   readonly byName: ReadonlyMap<string, Workspace>;
 *   readonly members: readonly Workspace[];
 *   readonly root: Workspace;
 *   readonly stamp: string;
 * }} WorkspaceGraph
 */

/**
 * @typedef {{
 *   readonly graph: WorkspaceGraph;
 *   readonly workspace: Workspace;
 * }} Importer
 */

/**
 * @typedef {{
 *   readonly dependencies?: Record<string, string>;
 *   readonly devDependencies?: Record<string, string>;
 *   readonly name?: unknown;
 *   readonly workspace?: {
 *     readonly dependents?: unknown;
 *     readonly subtype?: string;
 *     readonly type?: string;
 *   };
 *   readonly workspaces?: string[];
 * }} Manifest
 */

const ManifestFile = 'package.json';

const ToolingSubtype = 'tooling';

/**
 * Manifests are read as JSON and never imported, because the shared config that loads these rules
 * is itself a workspace that every other one depends on.
 *
 * @param {string} directory The directory to read.
 *
 * @returns {Manifest | null} The parsed manifest, or null.
 */
const readManifest = directory => {
  const path = join(directory, ManifestFile);
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;
};

/**
 * @param {string} directory The directory to start from.
 *
 * @returns {null | string} The root, or null where no ancestor is one.
 */
const repositoryRootOf = directory =>
  closestDirectoryWhere(directory, candidate => Array.isArray(readManifest(candidate)?.workspaces));

/**
 * @param {string} directory The absolute path of the directory holding the manifest.
 *
 * @returns {Workspace}
 *   Its directory, name, type, sub-type and dependents, and the packages it declares in
 *   `dependencies` and `devDependencies`, as its manifest gives them.
 */
const workspaceAt = directory => {
  const manifest = readManifest(directory);
  const dependents = manifest?.workspace?.dependents;
  return {
    declared: new Set([
      ...Object.keys(manifest?.dependencies ?? {}),
      ...Object.keys(manifest?.devDependencies ?? {}),
    ]),
    dependents: isDependentsList(dependents) ? dependents : null,
    directory,
    name: String(manifest?.name),
    subtype: manifest?.workspace?.subtype ?? null,
    type: manifest?.workspace?.type ?? null,
  };
};

/**
 * @param {readonly string[]} directories The directories, the repository root's first.
 *
 * @returns {string} The stamp; a missing manifest stamps as -1.
 */
const manifestStampOf = directories =>
  directories
    .map(directory => {
      const path = join(directory, ManifestFile);
      return existsSync(path) ? statSync(path).mtimeMs : -1;
    })
    .join(',');

/**
 * Defines the workspace graph of each repository root, rebuilt whenever a manifest it was read from
 * changes.
 *
 * An editor's ESLint server and the MCP linter are long-lived processes, so a graph held for the
 * life of the process would go on enforcing the `workspace.dependents` a manifest declared when the
 * process started.
 *
 * @type {Map<string, WorkspaceGraph>}
 */
const GraphsByRoot = new Map();

/**
 * @param {string} root The repository root.
 *
 * @throws {Error} When the manifest no longer declares a `workspaces` array, having declared one
 *   when the root was resolved.
 *
 * @returns {string[]} The declared paths.
 */
const workspacePathsOf = root => {
  const paths = readManifest(root)?.workspaces;
  if (!Array.isArray(paths)) {
    throw new Error(
      `${join(root, ManifestFile)} no longer declares a workspaces array, and ` +
        'the larder import boundary rules resolved it as the repository root',
    );
  }
  return paths;
};

/**
 * @param {string} root The repository root.
 *
 * @throws {Error} When the root declares a workspace by glob, which this reads as no workspace.
 *
 * @returns {WorkspaceGraph} Every declared workspace, by directory and by name, and the root.
 */
const graphOf = root => {
  const cached = GraphsByRoot.get(root);
  if (cached !== undefined && cached.stamp === manifestStampOf([...cached.byDirectory.keys()])) {
    return cached;
  }
  const rootWorkspace = workspaceAt(root);
  const paths = workspacePathsOf(root);
  const glob = paths.find(path => path.includes('*'));
  if (glob !== undefined) {
    throw new Error(
      `${join(root, ManifestFile)} declares the workspace glob '${glob}', and ` +
        'the larder import boundary rules read literal workspace paths only',
    );
  }
  /** @type {Workspace[]} */
  const workspaces = paths.map(path => workspaceAt(join(root, path)));
  const directories = [rootWorkspace, ...workspaces].map(workspace => workspace.directory);
  const graph = {
    byDirectory: new Map(
      [rootWorkspace, ...workspaces].map(workspace => [workspace.directory, workspace]),
    ),
    byName: new Map(workspaces.map(workspace => [workspace.name, workspace])),
    members: workspaces,
    root: rootWorkspace,
    stamp: manifestStampOf(directories),
  };
  GraphsByRoot.set(root, graph);
  return graph;
};

/**
 * Resolves the workspace a path sits in: the nearest declared workspace directory above it, or the
 * root where none is.
 *
 * @param {WorkspaceGraph} graph The repository's workspaces.
 * @param {string} path The absolute path.
 *
 * @returns {Workspace} The deepest declared workspace holding the path, or the root.
 */
export const owningWorkspace = (graph, path) => {
  const workspace = graph.byDirectory.get(path);
  if (workspace !== undefined) {
    return workspace;
  }
  const parent = dirname(path);
  return parent === path ? graph.root : owningWorkspace(graph, parent);
};

/**
 * Defines the repository root each directory resolved to, or null outside any repository.
 *
 * @type {Map<string, null | string>}
 */
const RootsByDirectory = new Map();

const rootOf = directory => {
  const cached = RootsByDirectory.get(directory);
  if (cached !== undefined) {
    return cached;
  }
  const root = repositoryRootOf(directory);
  RootsByDirectory.set(directory, root);
  return root;
};

/**
 * Resolves the workspace the files in a directory import from.
 *
 * @param {string} directory The directory of the linted file.
 *
 * @returns {Importer | null} The workspace with its graph, or null outside any repository.
 */
export const importerOf = directory => {
  const root = rootOf(directory);
  if (root === null) {
    return null;
  }
  const graph = graphOf(root);
  return { graph, workspace: owningWorkspace(graph, directory) };
};

/**
 * @param {Workspace} workspace The workspace whose sub-type is read.
 *
 * @returns {boolean} True where its sub-type is `tooling`.
 */
export const isTooling = workspace => workspace.subtype === ToolingSubtype;
