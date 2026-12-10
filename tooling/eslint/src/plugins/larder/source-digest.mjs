import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';

const DigestLength = 12;

const filesBeneath = (directory, prefix) =>
  readdirSync(directory)
    .sort()
    .flatMap(name => {
      const path = join(directory, name);
      const label = prefix === '' ? name : `${prefix}/${name}`;
      return statSync(path).isDirectory() ? filesBeneath(path, label) : [{ label, path }];
    });

/**
 * Derives a short hex digest of the contents of the files and directories at the paths.
 *
 * ESLint serializes a plugin into its config hash as `namespace:name@version`, so a version derived
 * from content is the only way an edited rule invalidates `.eslintcache`. ESLint keys a cached
 * result on the linted file's content and the serialized config alone, so with no version a cached
 * lint replays results the edited rule would no longer produce.
 *
 * @param {readonly string[]} paths The absolute paths to digest, each a file or a directory.
 *
 * @returns {string} The hex digest of the contents of every file at or beneath the paths.
 */
export const sourceDigestOf = paths => {
  const hash = createHash('sha256');

  for (const entry of paths) {
    const files = statSync(entry).isDirectory()
      ? filesBeneath(entry, '')
      : [{ label: basename(entry), path: entry }];

    for (const { label, path } of files) {
      hash.update(`${label}\0`);
      hash.update(readFileSync(path));
    }
  }
  return hash.digest('hex').slice(0, DigestLength);
};
