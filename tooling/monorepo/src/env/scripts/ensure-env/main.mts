import { existsSync, readFileSync, writeFileSync } from 'node:fs';

import { stdout } from '@larder/node-lib/output/stdout';

import { Repository } from '../../../model/index.mts';

import { parseEnsureEnvironmentArguments } from './arguments.mts';
import { ensureEnvironmentFile } from './ensure.mts';

/* istanbul ignore next -- the process shell: it reads the real repository, file system and
   process and reports a verdict the process exits with, and the verdict itself is what the
   exports above decide, covered directly. Remove this when the shell grows logic of its own. */
export const main = (): number => {
  const parsed = parseEnsureEnvironmentArguments(process.argv.slice(2));
  if (parsed === null) {
    stdout.error('Usage: env:ensure <workspace> [--scaffold] [--map <file>:<FROM>=<TO>]…');
    return 2;
  }
  const repository = Repository.current();
  const workspace = repository.findWorkspace({ name: parsed.workspaceName });
  if (workspace === null) {
    throw new TypeError(`No workspace is named "${parsed.workspaceName}".`);
  }
  return ensureEnvironmentFile({
    fileSystem: {
      exists: existsSync,
      read: path => readFileSync(path, 'utf8'),
      write: (path, content) => writeFileSync(path, content, { flag: 'wx' }),
    },
    mappings: parsed.mappings,
    output: {
      error: text => process.stderr.write(text),
      info: text => {
        stdout.write(text, { trailingNewline: false });
      },
    },
    repositoryRoot: repository.root,
    scaffold: parsed.scaffold,
    workspaceDirectory: workspace.directory,
    workspaceName: parsed.workspaceName,
  });
};
