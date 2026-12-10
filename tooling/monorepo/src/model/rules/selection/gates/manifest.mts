import { changedTopLevelKeys } from '@tooling/lib/json-file';

import type { Detector, WrittenText } from './types.mts';

const isManifest = (repoPath: string): boolean => /(?:^|\/)package\.json$/.test(repoPath);

/**
 * Lists the top-level keys of a manifest whose value the write changes.
 *
 * Null stands for every key: a gate that cannot tell what changed holds the write, because a gate
 * that misses a change its rule governs is a silent skip.
 */
export const changedKeysOf = ({
  before,
  repoPath,
  text,
}: WrittenText): null | ReadonlySet<string> =>
  isManifest(repoPath) ? changedTopLevelKeys(before, text) : null;

/**
 * Defines the configuration files the manifest rules' `paths` select beside `package.json`, which
 * have no top-level keys to read and so hold a write as they did before the gate.
 */
const ManifestRuleConfigFile =
  /(?:^|\/)(?:tsconfig[^/]*\.json|(?:vitest|vite|prettier)\.config\.[^/]+|eslint\.config\.mjs|yarn\.config\.cjs|\.yarnrc\.yml|\.prettierrc[^/]*|\.prettierignore|taxonomy\.mts)$|(?:^|\/)\.github\/workflows\/[^/]+\.ya?ml$|(?:^|\/)\.husky\/[^/]+$/;

/**
 * Builds the gate for a rule about the parts of a manifest: a `package.json` write holds it when
 * one of the keys it governs changes, or when the changed keys cannot be told, and a configuration
 * file the rule's `paths` select holds it as before, since only a manifest has keys to read.
 */
export const manifestGate =
  (keys: readonly string[]): Detector =>
  ({ changedKeys, repoPath }) =>
    isManifest(repoPath)
      ? changedKeys === null || keys.some(key => changedKeys.has(key))
      : ManifestRuleConfigFile.test(repoPath);
