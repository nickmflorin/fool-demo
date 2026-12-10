import { existsSync, globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RepoRoot = fileURLToPath(new URL('../../../../', import.meta.url));

/**
 * Defines the scope of the tooling packages, which a workspace reads while it is checked, formatted
 * or tested and which the running stack never loads.
 */
export const ToolingScope = '@tooling/';

/**
 * Defines the workspace graph read from the manifests.
 */
export interface Graph {
  /**
   * Each workspace's `workspace:*` dependencies, by name.
   */
  readonly dependencies: ReadonlyMap<string, readonly string[]>;
  /**
   * Each workspace's directory, repo-relative and posix-separated.
   */
  readonly location: ReadonlyMap<string, string>;
  /**
   * The root manifest's `workspace:*` dependencies, by name.
   */
  readonly rootDependencies: readonly string[];
  /**
   * Each workspace's `scripts`, by name.
   */
  readonly scripts: ReadonlyMap<string, JsonObject>;
}

export type JsonObject = Readonly<Partial<Record<string, unknown>>>;

export const isJsonObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const readJsonObject = (path: string): JsonObject => {
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  if (!isJsonObject(parsed)) {
    throw new TypeError(`${path} does not hold a JSON object.`);
  }
  return parsed;
};

const workspaceDependencies = (manifest: JsonObject): string[] =>
  [manifest.dependencies, manifest.devDependencies, manifest.peerDependencies]
    .filter(isJsonObject)
    .flatMap(field => Object.entries(field))
    .filter(([, range]) => typeof range === 'string' && range.startsWith('workspace:'))
    .map(([name]) => name);

/**
 * Lists the workspace directories from the root manifest's `workspaces` field.
 *
 * Asking `yarn workspaces list` instead would need a full install on the critical path of the job
 * gating every other one, and the field is what yarn itself reads.
 */
const workspaceLocations = (root: string, { workspaces }: JsonObject): string[] => {
  const patterns = Array.isArray(workspaces)
    ? workspaces.filter(pattern => typeof pattern === 'string')
    : [];
  const directories = new Set(
    patterns.flatMap(pattern =>
      pattern.includes('*') ? globSync(pattern, { cwd: root }) : [pattern],
    ),
  );
  return [...directories].filter(directory => existsSync(join(root, directory, 'package.json')));
};

/**
 * Reads the workspace graph from the manifests under a repository root.
 *
 * @throws {TypeError} When a manifest is not a JSON object, or a workspace's declares no name.
 */
export const readGraph = (root: string = RepoRoot): Graph => {
  const rootManifest = readJsonObject(join(root, 'package.json'));
  const dependencies = new Map<string, readonly string[]>();
  const location = new Map<string, string>();
  const scripts = new Map<string, JsonObject>();
  for (const directory of workspaceLocations(root, rootManifest)) {
    const path = join(root, directory, 'package.json');
    const manifest = readJsonObject(path);
    if (typeof manifest.name !== 'string') {
      throw new TypeError(`${path} declares no name.`);
    }
    location.set(manifest.name, directory);
    dependencies.set(manifest.name, workspaceDependencies(manifest));
    scripts.set(manifest.name, isJsonObject(manifest.scripts) ? manifest.scripts : {});
  }
  return {
    dependencies,
    location,
    rootDependencies: workspaceDependencies(rootManifest),
    scripts,
  };
};

export const directDependentsOf = (
  name: string,
  dependencies: ReadonlyMap<string, readonly string[]>,
): string[] =>
  [...dependencies].filter(([, deps]) => deps.includes(name)).map(([candidate]) => candidate);

/**
 * Collects a workspace and every workspace that transitively depends on it.
 */
export const withDependents = (
  name: string,
  dependencies: ReadonlyMap<string, readonly string[]>,
): Set<string> => {
  const reached = new Set([name]);
  const queue = [name];
  for (let current = queue.pop(); current !== undefined; current = queue.pop()) {
    for (const [candidate, deps] of dependencies) {
      if (deps.includes(current) && !reached.has(candidate)) {
        reached.add(candidate);
        queue.push(candidate);
      }
    }
  }
  return reached;
};
