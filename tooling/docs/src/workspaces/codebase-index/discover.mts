import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { messageOf } from '@larder/node-lib/errors';
import { unignoredFilesOrNull } from '@tooling/github/git';
import { FolderGroups, ManifestFileNames, ManifestKind } from '@tooling/monorepo/config/workspaces';
import type { IRepository } from '@tooling/monorepo/model';
import { Repository, Workspace } from '@tooling/monorepo/model';
import { classify } from '@tooling/monorepo/workspaces';

import type { ManifestFile, PackageEntry } from './types.mts';
import type { Dirent } from 'node:fs';

import { deliveryOf } from './delivery.mts';
import { readmeSentence } from './readme.mts';
import { tomlValue } from './toml.mts';

const MaxDepth = 3;

const manifestIn = (entries: readonly Dirent[]): ManifestFile | null => {
  const names = new Set(entries.filter(entry => entry.isFile()).map(entry => entry.name));
  if (names.has(ManifestFileNames[ManifestKind.Node])) {
    return { file: ManifestFileNames[ManifestKind.Node], kind: ManifestKind.Node };
  }
  if (names.has(ManifestFileNames[ManifestKind.Python])) {
    return { file: ManifestFileNames[ManifestKind.Python], kind: ManifestKind.Python };
  }
  if (names.has(ManifestFileNames[ManifestKind.Go])) {
    return { file: ManifestFileNames[ManifestKind.Go], kind: ManifestKind.Go };
  }
  if (names.has(ManifestFileNames[ManifestKind.Rust])) {
    return { file: ManifestFileNames[ManifestKind.Rust], kind: ManifestKind.Rust };
  }
  return names.has(ManifestFileNames[ManifestKind.Docker])
    ? { file: ManifestFileNames[ManifestKind.Docker], kind: ManifestKind.Docker }
    : null;
};

interface DescribeOptions {
  readonly manifest: ManifestFile;
  readonly repository: IRepository;
  readonly workspaces: ReadonlySet<string>;
}

const describePackage = (
  dir: string,
  { manifest, repository, workspaces }: DescribeOptions,
): PackageEntry => {
  const manifestPath = repository.resolve(join(dir, manifest.file));
  const relativeManifestPath = join(dir, manifest.file);
  const entry = (
    fields: Omit<PackageEntry, 'delivery' | 'manifest' | 'path'> &
      Partial<Pick<PackageEntry, 'delivery'>>,
  ): PackageEntry => ({
    ...fields,
    delivery: fields.delivery ?? null,
    description: fields.description ?? readmeSentence(dir, { root: repository.root }),
    manifest: manifest.file,
    path: dir,
  });

  switch (manifest.kind) {
    case ManifestKind.Docker:
      return entry({
        classification: null,
        description: undefined,
        kind: manifest.kind,
        name: dir.split('/').at(-1) ?? dir,
      });
    case ManifestKind.Go:
      return entry({
        classification: null,
        description: undefined,
        kind: manifest.kind,
        name: /^module\s+(\S+)/m.exec(readFileSync(manifestPath, 'utf8'))?.at(1) ?? dir,
      });
    case ManifestKind.Node: {
      const workspace = Workspace.of({ path: dir }, repository);
      return entry({
        classification: classify(
          workspace.packageJson.validated ?? undefined,
          relativeManifestPath,
        ),
        delivery: deliveryOf(workspace),
        description: workspace.description ?? undefined,
        kind: workspaces.has(dir) ? 'yarn workspace' : 'node (not a workspace)',
        name: workspace.name,
      });
    }
    case ManifestKind.Python: {
      const text = readFileSync(manifestPath, 'utf8');
      try {
        return entry({
          classification: null,
          description: tomlValue(text, { key: 'description', table: 'project' }),
          kind: manifest.kind,
          name: tomlValue(text, { key: 'name', table: 'project' }) ?? dir,
        });
      } catch (error) {
        throw new Error(`${relativeManifestPath}: ${messageOf(error)}`, { cause: error });
      }
    }
    case ManifestKind.Rust: {
      const text = readFileSync(manifestPath, 'utf8');
      try {
        return entry({
          classification: null,
          description:
            tomlValue(text, { key: 'description', table: 'package' }) ??
            tomlValue(text, { key: 'description', table: 'workspace.package' }),
          kind: manifest.kind,
          name: tomlValue(text, { key: 'name', table: 'package' }) ?? dir.split('/').at(-1) ?? dir,
        });
      } catch (error) {
        throw new Error(`${relativeManifestPath}: ${messageOf(error)}`, { cause: error });
      }
    }
  }
};

/**
 * Returns whether a directory of a checkout may hold a project the index describes: one holding a
 * file git tracks, or an untracked file the ignore rules do not match.
 *
 * A project under a gitignored directory exists on one machine and in no clone, so describing it
 * writes a page CI's check disagrees with.
 *
 * @param {string} root The checkout whose directories are asked about.
 *
 * @returns {(directory: string) => boolean} The predicate, over paths relative to the root.
 */
export const walkableIn = (root: string): ((directory: string) => boolean) => {
  const files = unignoredFilesOrNull(root);
  if (files === null) {
    return () => true;
  }
  const directories = new Set<string>();
  for (const file of files) {
    for (
      let directory = dirname(file);
      directory !== '.' && !directories.has(directory);
      directory = dirname(directory)
    ) {
      directories.add(directory);
    }
  }
  return directory => directories.has(directory);
};

/**
 * Finds every directory that looks like a package, to {@link MaxDepth}, under every folder group
 * and under the first path segment of each declared workspace.
 *
 * @param {ReadonlySet<string>} workspaces The declared workspace paths.
 * @param {IRepository} [repository] The checkout to walk, the current one by default.
 *
 * @returns {PackageEntry[]} Every package found, sorted by path.
 */
export const discover = (
  workspaces: ReadonlySet<string>,
  repository: IRepository = Repository.current(),
): PackageEntry[] => {
  const found: PackageEntry[] = [];
  const isWalkable = walkableIn(repository.root);

  const walk = (dir: string, depth: number): void => {
    if (depth > MaxDepth) {
      return;
    }
    let entries: Dirent[];
    try {
      entries = readdirSync(repository.resolve(dir), { withFileTypes: true });
    } catch {
      return;
    }
    const manifest = manifestIn(entries);
    if (manifest !== null) {
      found.push(describePackage(dir, { manifest, repository, workspaces }));
      return;
    }
    for (const entry of entries) {
      const path = join(dir, entry.name);
      if (
        entry.isDirectory() &&
        entry.name !== 'node_modules' &&
        !entry.name.startsWith('.') &&
        isWalkable(path)
      ) {
        walk(path, depth + 1);
      }
    }
  };

  const firstSegments = [...workspaces].map(path => path.split('/').at(0) ?? path);
  for (const searchRoot of new Set([...FolderGroups, ...firstSegments])) {
    walk(searchRoot, 1);
  }
  return found.sort((left, right) => left.path.localeCompare(right.path));
};

/**
 * Lists the declared workspaces discovery failed to reach.
 *
 * @param {readonly Pick<PackageEntry, 'path'>[]} packages What discovery found.
 * @param {ReadonlySet<string>} workspaces The declared workspace paths.
 *
 * @returns {string[]} The undiscovered workspace paths, sorted.
 */
export const undiscoveredWorkspaces = (
  packages: readonly Pick<PackageEntry, 'path'>[],
  workspaces: ReadonlySet<string>,
): string[] => {
  const discovered = new Set(packages.map(entry => entry.path));
  return [...workspaces].filter(path => !discovered.has(path)).sort();
};

/**
 * Reads the root `package.json` `workspaces` array.
 *
 * @throws {WorkspaceGlobError} If the array holds a glob, which discovery does not expand.
 *
 * @returns {Set<string>} The declared workspace paths.
 */
export const readWorkspaces = (repository: Pick<IRepository, 'workspacePaths'>): Set<string> =>
  new Set(repository.workspacePaths);
