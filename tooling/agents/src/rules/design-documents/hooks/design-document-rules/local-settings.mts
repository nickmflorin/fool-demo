import { existsSync, realpathSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';

import { messageOf } from '@larder/node-lib/errors';
import { stdout } from '@larder/node-lib/output/stdout';
import { mainCheckoutOf } from '@tooling/github/checkouts';
import { readJsonFile } from '@tooling/lib/json-file';

import { LocalSettingsFile } from './constants.mts';
import { LocalSettingsSchema } from './schemas.mts';

/**
 * Resolves a path through every symlink above it that exists, so two spellings of one directory
 * compare equal: on macOS the temporary directory is reached through `/var`, which is a link to
 * `/private/var`.
 */
const canonicalPath = (path: string): string =>
  existsSync(path) ? realpathSync(path) : join(canonicalPath(dirname(path)), basename(path));

interface ReportIgnoredOptions {
  /**
   * The setting file that was ignored.
   */
  readonly file: string;
}

const reportIgnored = (reason: string, { file }: ReportIgnoredOptions): void => {
  stdout.warn(`The design-document-rules hook ignored ${file}: ${reason}`);
};

const localDirectories = (file: string): string[] => {
  const settings = readJsonFile(file, { schema: LocalSettingsSchema });
  if (settings.error !== undefined) {
    reportIgnored(messageOf(settings.error.cause), { file });
    return [];
  }
  if (settings.data === null) {
    return [];
  }
  return settings.data.directories.map(directory => canonicalPath(resolve(directory)));
};

/**
 * Defines the checkout {@link isLocalDesignDocument} reads the per-machine setting through.
 */
export interface LocalDesignDocumentOptions {
  /**
   * A checkout of the clone, whose main checkout holds the setting.
   */
  readonly checkoutRoot: string;
}

/**
 * Reports whether a file sits in a directory the machine's own setting names as holding design
 * documents.
 *
 * @param {string} filePath The absolute path the tool writes.
 * @param {LocalDesignDocumentOptions} options The checkout whose main checkout holds the setting.
 */
export const isLocalDesignDocument = (
  filePath: string,
  { checkoutRoot }: LocalDesignDocumentOptions,
): boolean => {
  const file = join(mainCheckoutOf(checkoutRoot) ?? checkoutRoot, LocalSettingsFile);
  const written = canonicalPath(filePath);
  return localDirectories(file).some(directory => written.startsWith(`${directory}${sep}`));
};
