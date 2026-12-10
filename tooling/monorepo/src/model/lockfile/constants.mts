/**
 * Defines the run of blank lines that separates the entries of a yarn lockfile.
 */
export const LockfileEntrySeparator = /\n{2,}/;

/**
 * Defines the text that ends the key of a yarn lockfile entry.
 *
 * A yarn descriptor holds a colon of its own, as in `npm:^1.0.0`, so only a colon at the end of a
 * line closes the key.
 */
export const LockfileKeyTerminator = ':\n';

/**
 * Defines the version field of a yarn lockfile entry, capturing the version.
 *
 * Yarn indents an entry's own fields by two spaces and the members of its dependency maps by four,
 * so the indent is fixed at two to keep a dependency named `version` from being read as the
 * entry's version.
 */
export const LockfileVersionPattern = /^ {2}version: (.+)$/m;

/**
 * Defines the resolution field of a yarn lockfile entry, capturing the resolution.
 *
 * Yarn indents an entry's own fields by two spaces and the members of its dependency maps by four,
 * so the indent is fixed at two to keep a dependency named `resolution` from being read as the
 * entry's resolution.
 */
export const LockfileResolutionPattern = /^ {2}resolution: "?(.+?)"?$/m;
