/**
 * Decides what a branch's change to the repository's root manifests reaches.
 *
 * A root manifest decides what every import in every workspace resolves to, so a change to one
 * reads as reaching all of them. Yarn rewrites a renamed workspace's own descriptor in `yarn.lock`
 * without moving a third-party version, and a root script edit changes `package.json` without
 * changing what anything resolves to, so most such changes reach nothing a check can observe.
 */
import { createHash } from 'node:crypto';

import type { RootChangeInput } from '../config/agents.mts';
import type { RootScopeCheckInputs } from '../config/checks.mts';
import type { IRootPackageJson } from '../model/index.mts';

import { RootChangeInputs, RootReach } from '../config/agents.mts';
import { RootPackageJson } from '../model/index.mts';

/**
 * Defines one root manifest's contents across the two trees a plan compares.
 */
export interface RootChange {
  readonly after: string;
  readonly before: string;
  readonly path: RootChangeInput;
}

/**
 * Defines a branch's change, the root-scope check asked about, and how to read either side of the
 * change.
 */
export interface MovedRootScopeInputOptions {
  /**
   * Every repository-relative path the branch changed against its fork point, deletions included.
   */
  readonly changedPaths: readonly string[];
  readonly inputs: RootScopeCheckInputs;
  /**
   * The reader of a file's text at the fork point, returning an empty string where it did not
   * exist.
   */
  readonly readBase: (path: string) => string;
  /**
   * The reader of a file's text in the state being checked, returning an empty string where it does
   * not exist.
   */
  readonly readHead: (path: string) => string;
}

/**
 * Defines a lockfile's resolution line, whose capture is the descriptor it resolves.
 *
 * The descriptor carries the package and the version together, so the set of them is the whole of
 * what a lockfile says about what resolves to what.
 */
const ResolutionLine = /^\s*resolution: "(.+)"\s*$/gmu;

/**
 * Defines the mark of a descriptor naming one of this repository's own workspaces.
 *
 * Yarn moves a workspace descriptor when the workspace is renamed or relocated, and rebuilds the
 * symlink so every consumer resolves the same files.
 */
const WorkspaceDescriptor = '@workspace:';

const digest = (parts: readonly string[]): string =>
  createHash('sha256').update(parts.join('\n')).digest('hex').slice(0, 16);

const resolutionsIn = (lockfileText: string, pattern: RegExp): string[] =>
  [...lockfileText.matchAll(pattern)].flatMap(match => match.slice(1, 2));

const readableManifestOf = (parsed: unknown): IRootPackageJson | null => {
  const result = RootPackageJson.read({ data: parsed });
  return result.error === undefined ? result.data : null;
};

const resolvingFieldsOf = (manifestText: string): null | readonly string[] => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(manifestText);
  } catch {
    return null;
  }
  return readableManifestOf(parsed)?.resolvingFields ?? null;
};

const rootScriptOf = (manifestText: string, name: string): null | string => {
  if (manifestText === '') {
    return null;
  }
  return readableManifestOf(JSON.parse(manifestText))?.scripts.commandOf(name) ?? null;
};

interface LockfileComparison {
  readonly baseLockfile: string;
  readonly headLockfile: string;
  readonly pattern: RegExp;
}

const movedResolution = ({
  baseLockfile,
  headLockfile,
  pattern,
}: LockfileComparison): null | string => {
  const baseResolutions = resolutionsIn(baseLockfile, pattern);
  const headResolutions = resolutionsIn(headLockfile, pattern);
  return (
    headResolutions.find(resolution => !baseResolutions.includes(resolution)) ??
    baseResolutions.find(resolution => !headResolutions.includes(resolution)) ??
    null
  );
};

/**
 * Reduces a root manifest to the part of it any workspace's checks can observe.
 *
 * Two blobs sharing a fingerprint are the same input to every check, so a planner comparing
 * fingerprints rather than blob hashes neither re-selects nor re-stales anything on a change that
 * moved only the rest of the file.
 *
 * @param {RootChangeInput} path The manifest being fingerprinted.
 * @param {string} text Its contents, or the empty string where the blob is absent.
 *
 * @returns {string} A digest of the resolving part alone, stable across every other edit.
 */
export const fingerprintRootInput = (path: RootChangeInput, text: string): string => {
  if (path === 'yarn.lock') {
    return digest([
      'yarn.lock',
      ...resolutionsIn(text, ResolutionLine)
        .filter(descriptor => !descriptor.includes(WorkspaceDescriptor))
        .toSorted(),
    ]);
  }
  if (path === 'package.json') {
    return digest(['package.json', ...(resolvingFieldsOf(text) ?? [text])]);
  }
  return digest(['.yarnrc.yml', text]);
};

/**
 * Answers whether a root manifest's change reaches every workspace or none of them.
 *
 * @param {RootChange} change The manifest, and its contents across the two trees.
 *
 * @returns {RootReach} `all` where what the file resolves has moved, `none` where it has not.
 */
export const rootChangeReach = ({ after, before, path }: RootChange): RootReach =>
  fingerprintRootInput(path, before) === fingerprintRootInput(path, after)
    ? RootReach.None
    : RootReach.All;

/**
 * Narrows a changed path to one of the root manifests {@link rootChangeReach} answers for.
 */
export const isRootChangeInput = (path: string): path is RootChangeInput =>
  RootChangeInputs.includes(path as RootChangeInput);

/**
 * Names the root-scope input a branch moved, or returns null when it moved none.
 *
 * A branch moving one of these inputs changes what CI's root lint and every workspace's Prettier
 * check report, so it can fail CI in a file it never opened.
 *
 * @param {MovedRootScopeInputOptions} options The branch's change and the check asked about.
 *
 * @throws {SyntaxError} If a changed root manifest does not parse as JSON.
 *
 * @returns {string | null} A phrase naming what moved, such as `yarn.lock moved eslint@npm:10.8.1`.
 */
export const movedRootScopeInput = ({
  changedPaths,
  inputs,
  readBase,
  readHead,
}: MovedRootScopeInputOptions): null | string => {
  const changedInput = changedPaths.find(path => inputs.paths.some(pattern => pattern.test(path)));
  if (changedInput !== undefined) {
    return `${changedInput} changed`;
  }
  const changedScript = changedPaths.includes('package.json')
    ? inputs.rootScripts.find(
        name =>
          rootScriptOf(readBase('package.json'), name) !==
          rootScriptOf(readHead('package.json'), name),
      )
    : undefined;
  if (changedScript !== undefined) {
    return `the root ${changedScript} script changed`;
  }
  const resolution = changedPaths.includes('yarn.lock')
    ? movedResolution({
        baseLockfile: readBase('yarn.lock'),
        headLockfile: readHead('yarn.lock'),
        pattern: inputs.resolutions,
      })
    : null;
  return resolution === null ? null : `yarn.lock moved ${resolution}`;
};
