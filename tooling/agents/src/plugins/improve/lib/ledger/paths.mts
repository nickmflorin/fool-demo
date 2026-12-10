import fs from 'node:fs';
import path from 'node:path';

import { Paths } from '@tooling/monorepo/config/paths';

import type { LocatedLedger } from './types.mts';

import { checkoutsOf } from '../git/git.mts';

export const LedgerRelative = path.join(Paths.store.data.path, 'improve');
/**
 * Defines the ledger's former location, relative to the checkout root.
 *
 * A checkout can hold a ledger at this path that an earlier plugin version wrote, and a ledger
 * outlives the code that wrote it.
 */
export const LegacyLedgerRelative = path.join('.claude', 'local', 'improve');
export const IgnoreLine = Paths.store.data.withTrailingSlash;

export const locateLedger = (cwd: string): LocatedLedger => {
  const checkouts = checkoutsOf(cwd);
  if (checkouts === null) {
    return { ok: false, reason: 'not-a-repository' };
  }
  return { ok: true, ...checkouts, root: path.join(checkouts.checkout, LedgerRelative) };
};

export const ledgerExists = (root: string): boolean =>
  fs.existsSync(root) && fs.statSync(root).isDirectory();

/**
 * Reports whether a checkout holds a ledger directory at {@link LegacyLedgerRelative}.
 */
export const legacyLedgerExists = (checkout: string): boolean =>
  ledgerExists(path.join(checkout, LegacyLedgerRelative));

export const configPath = (root: string): string => path.join(root, 'config.yaml');
export const focusAreasDir = (root: string): string => path.join(root, 'focus-areas');

export const focusDir = (root: string, focusId: string): string =>
  path.join(focusAreasDir(root), focusId);

export const focusConfigPath = (root: string, focusId: string): string =>
  path.join(focusDir(root, focusId), 'config.yaml');

export const observationsDir = (root: string, focusId: string): string =>
  path.join(focusDir(root, focusId), 'observations');

export const observationPath = (root: string, focusId: string, id: string): string =>
  path.join(observationsDir(root, focusId), `${id}.yaml`);

export const sessionsDir = (root: string): string => path.join(root, 'sessions');

export const sessionPath = (root: string, sessionId: string): string =>
  path.join(sessionsDir(root), `${sessionId}.yaml`);

export const quarantineDir = (root: string): string => path.join(root, 'quarantine');

export const relativeTo = (root: string, file: string): string =>
  path.relative(root, file).split(path.sep).join('/');

interface LedgerFileBase {
  readonly cwd: string;
  readonly root: string;
}

export const resolveLedgerFile = (given: string, { cwd, root }: LedgerFileBase): string => {
  const fromRoot = path.isAbsolute(given) ? given : path.resolve(root, given);
  const candidates = path.isAbsolute(given) ? [given] : [path.resolve(cwd, given), fromRoot];
  return candidates.find(candidate => fs.existsSync(candidate)) ?? fromRoot;
};

const listNames = (dir: string, isListed: (entry: fs.Dirent) => boolean): string[] => {
  if (!fs.existsSync(dir)) {
    return [];
  }
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap(entry => (isListed(entry) && !entry.name.startsWith('.') ? [entry.name] : []))
    .sort();
};

export const listDirectories = (dir: string): string[] =>
  listNames(dir, entry => entry.isDirectory());

export const listYamlFiles = (dir: string): string[] =>
  listNames(dir, entry => entry.isFile() && entry.name.endsWith('.yaml'));
