/**
 * Reduces a check's command to the part that fixes what its run covers.
 *
 * A fix that edits a file the failing run never saw lengthens the changed-file list and the
 * dependency files, so two rounds of one scope share a key however those lists differ. The base,
 * the directory, the workspace and `--dependency` stay in the key, so a `--since` round and a whole
 * `test:cov` each key apart from a whole-branch delta.
 *
 * @returns {string}
 *   The text before the first `--dependency-file` flag or `--` separator, or the whole command
 *   where it carries neither.
 */
export const commandScopeKeyOf = (command: string): string => {
  const ends = [' --dependency-file ', ' -- ']
    .map(marker => command.indexOf(marker))
    .filter(index => index !== -1);
  return ends.length === 0 ? command : command.slice(0, Math.min(...ends));
};
