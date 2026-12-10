import { existsSync, statSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import type { LoadedLocalSettings } from './types.mts';

import { isSettingsRecord } from './parse.mts';

/**
 * Imports a settings file and returns its default export.
 *
 * Node caches an ES module by its URL, so the URL carries the file's modification time: a
 * long-lived hook process would otherwise go on reading the config as it stood at its first import.
 */
export const importSettingsFile = async (file: string): Promise<unknown> => {
  const url = pathToFileURL(file);
  url.searchParams.set('mtime', String(Math.round(statSync(file).mtimeMs * 1000)));
  const loaded: unknown = await import(url.href);
  /* istanbul ignore next -- `import()` resolves to a module namespace, which is always an object,
     so the false side is unreachable; the guard narrows `unknown` without a cast. Permanent. */
  if (!isSettingsRecord(loaded)) {
    return undefined;
  }
  return loaded.default;
};

/**
 * Loads a machine's own settings file where one exists, reporting a file that fails to load as a
 * rejected setting and ignoring it rather than throwing.
 */
export const loadLocalSettingsFile = async (file: string): Promise<LoadedLocalSettings> => {
  if (!existsSync(file)) {
    return { rejected: [], source: null };
  }
  try {
    return { rejected: [], source: { file, settings: await importSettingsFile(file) } };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      rejected: [
        { file, key: 'default', reason: `could not be loaded (${message}), so it is ignored` },
      ],
      source: null,
    };
  }
};
