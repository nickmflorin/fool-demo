import { statSync } from 'node:fs';
import { delimiter, join } from 'node:path';

/**
 * Defines the binary the `typescript-lsp` plugin spawns to serve the `LSP` tool.
 *
 * The plugin installs nothing, and a global npm install belongs to one Node version, so switching
 * or reinstalling Node through nvm removes the binary with no other sign.
 */
const LanguageServerBinary = 'typescript-language-server';

const isExecutableFile = (candidate: string): boolean => {
  const stats = statSync(candidate, { throwIfNoEntry: false });
  return stats?.isFile() === true && (stats.mode & 0o111) !== 0;
};

/**
 * Composes the report for a TypeScript language server missing from the search path.
 *
 * @param {string | undefined} path
 *   The search path the session's tools are spawned with, as the `PATH` variable spells it.
 *
 * @returns {null | string} The report, or null where an executable of that name is on the path.
 */
export const languageServerNotice = (path: string | undefined): null | string => {
  const installed = (path ?? '')
    .split(delimiter)
    .some(directory => directory !== '' && isExecutableFile(join(directory, LanguageServerBinary)));
  if (installed) {
    return null;
  }
  return `${LanguageServerBinary} is not on this session's PATH, so every call to the LSP tool will
fail with 'Executable not found in $PATH'. The typescript-lsp plugin .claude/settings.json enables
spawns that binary and installs nothing, and a global install belongs to one Node version, so a new
or reinstalled Node leaves it behind.

Install it under the pinned Node before relying on the LSP tool:

  npm install -g ${LanguageServerBinary} typescript

The LSP tool is how verification-commands.md has a declaration read while writing; without it,
every such lookup falls back to reading the source by hand.`;
};
