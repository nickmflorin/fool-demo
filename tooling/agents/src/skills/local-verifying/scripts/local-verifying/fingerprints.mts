import { dependencyClosure, topologicalOrder } from '@tooling/github/affected';
import type { LocalVerifyingFileFamily } from '@tooling/monorepo/config/local-verifying';
import { RootInputs, Suites } from '@tooling/monorepo/config/local-verifying';
import { fingerprintRootInput, isRootChangeInput } from '@tooling/monorepo/workspaces/root-changes';

import type { PlanFacts } from './plan-facts.mts';
import type { FileEntry } from './verdicts.mts';

import { canonicalBlob, configDigestAt, configInputsOf, digest } from '../../ledger.mts';

import { treeEntries } from './checkout.mts';

const DeclarationFile = /\.d\.[cm]?ts$/;

export interface ClosureQuery {
  readonly command: string;
  readonly name: string;
}

export interface FileEntryQuery {
  readonly directory: string;
  readonly family: LocalVerifyingFileFamily;
  readonly path: string;
}

/**
 * Defines the digests a plan stamps its checks with, each over the part of the tree its check
 * reads.
 */
export interface Fingerprints {
  readonly closureDigest: (query: ClosureQuery) => string;
  readonly compiledDependencies: (name: string) => string[];
  readonly entryOf: (path: string) => string;
  readonly fileEntryOf: (query: FileEntryQuery) => FileEntry;
  readonly rootDigest: string;
}

/**
 * Digests what a file's type-aware lint result reads beyond the file itself.
 *
 * A compiled workspace is read through its build output, which cannot be mapped back to the source
 * that moved.
 *
 * A `declare module` or `declare global` block reaches the whole program without an import, so the
 * import graph draws no edge to the declaration file that holds it.
 */
const lintClosureDigestOf = (
  { changes, graph, imports, repository, root }: PlanFacts,
  entryOf: (path: string) => string,
  path: string,
): string => {
  const closure = imports.closureOf([path]);
  const workspace = repository.findWorkspace({ path })?.name;

  const declarations = [...changes.diffLineOf.keys()].filter(
    file =>
      DeclarationFile.test(file) && repository.findWorkspace({ path: file })?.name === workspace,
  );

  const reached = [...new Set([...closure.files, ...declarations])].filter(file => file !== path);

  const compiled = [
    ...new Set(
      reached.flatMap(file => {
        const owner = repository.findWorkspace({ path: file });
        return owner?.emits(file) === true ? [owner.name] : [];
      }),
    ),
  ].sort();
  return digest([
    ...reached
      .filter(file => changes.diffLineOf.has(file))
      .sort()
      .map(file => `${file}:${canonicalBlob(root, changes.blobOf(file))}`),
    ...closure.unresolved,
    ...compiled.map(name => entryOf(graph.location.get(name) ?? name)),
  ]);
};

/**
 * Builds the digests a plan stamps its checks with: the root inputs, a workspace's closure, the
 * configuration a file's family reads, and the dependencies a build needs first.
 */
export const createFingerprints = (facts: PlanFacts): Fingerprints => {
  const entries = treeEntries({
    paths: [
      ...RootInputs,
      ...facts.graph.location.values(),
      ...Suites.flatMap(suite => [suite.directory, ...suite.inputs]),
    ],
    root: facts.root,
    tree: facts.tree,
  });

  const entryOf = (path: string): string => `${path}:${entries.get(path) ?? 'absent'}`;

  /**
   * Defines the digest of the root inputs, each root manifest entering by its fingerprint rather
   * than its blob. It reaches every check's closure digest, so fingerprinting the manifests is what
   * stops a rename from re-staling a repository that nothing about it changed.
   */
  const rootDigest = digest(
    RootInputs.map(path =>
      isRootChangeInput(path)
        ? `${path}:${fingerprintRootInput(path, facts.blobs.read(facts.tree, path))}`
        : entryOf(path),
    ),
  );

  const configDigests = new Map<string, string>();

  const configDigestOf = (family: LocalVerifyingFileFamily, workspaceDirectory: string): string => {
    const key = `${family}|${workspaceDirectory}`;
    const known = configDigests.get(key);
    if (known !== undefined) {
      return known;
    }

    const computed = configDigestAt(
      facts.root,
      facts.tree,
      configInputsOf(family, workspaceDirectory),
    );

    configDigests.set(key, computed);
    return computed;
  };
  return {
    closureDigest: ({ command, name }) =>
      digest([
        command,
        rootDigest,
        ...[name, ...dependencyClosure(name, facts.graph.dependencies)]
          .sort()
          .map(member => entryOf(facts.graph.location.get(member) ?? member)),
      ]),
    compiledDependencies: name =>
      topologicalOrder(
        new Set(facts.repository.compiledDependenciesOf(name).map(workspace => workspace.name)),
        facts.graph.dependencies,
      ),
    entryOf,
    fileEntryOf: ({ directory, family, path }) => ({
      key: {
        base: family === 'lint' ? facts.base : '',
        blob: facts.changes.blobOf(path),
        closure: family === 'lint' ? lintClosureDigestOf(facts, entryOf, path) : '',
        config: configDigestOf(family, directory),
      },
      path,
    }),
    rootDigest,
  };
};
