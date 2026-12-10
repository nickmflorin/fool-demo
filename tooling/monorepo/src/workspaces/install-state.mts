import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const LockfileEntrySeparator = '\n\n';

const ResolutionLine = /^\s*resolution: "(.+)"\s*$/mu;

const InstalledLocatorLine = /^"(.+)":\s*$/gmu;

const VirtualLocatorPart = /@virtual:[0-9a-f]+#/u;

const WorkspaceProtocol = '@workspace:';

const readOrNull = (path: string): null | string => {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return null;
  }
};

/**
 * Reports whether a checkout's `node_modules` holds an install its `yarn.lock` no longer describes.
 *
 * The install is stale where it holds a package the lockfile resolves no longer, which a version
 * bump leaves, or lacks one of the lockfile's workspaces, which a merge that adds a workspace
 * leaves. A lockfile package missing from the install is not counted: a platform's optional
 * packages, and everything only they depend on, are resolved on every platform and installed on
 * one. That leaves the common case unseen: a merge that only adds a dependency reads current here,
 * and the installer `.husky/post-commit` runs on a merge commit is what covers it.
 *
 * @param {string} root The checkout root.
 *
 * @returns {boolean} False where either file cannot be read, so a checkout with no install is left
 *   to whatever reads it next.
 */
export const isInstallStale = (root: string): boolean => {
  const lockfile = readOrNull(join(root, 'yarn.lock'));
  const state = readOrNull(join(root, 'node_modules', '.yarn-state.yml'));
  if (lockfile === null || state === null) {
    return false;
  }
  const resolved = new Set(
    lockfile
      .split(LockfileEntrySeparator)
      .flatMap(entry => ResolutionLine.exec(entry)?.slice(1, 2) ?? []),
  );
  const installed = new Set(
    [...state.matchAll(InstalledLocatorLine)].map(([, locator]) =>
      locator.replace(VirtualLocatorPart, '@'),
    ),
  );
  return (
    [...installed].some(locator => !resolved.has(locator)) ||
    [...resolved].some(locator => locator.includes(WorkspaceProtocol) && !installed.has(locator))
  );
};
