import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient, GitHubClient } from '@tooling/github/client';

import { ReReviewsDocumentFileError } from './errors.mts';
import { main } from './main.mts';

const callerDirectory = process.env.INIT_CWD ?? process.cwd();

const root = workTreeRootOf(process.cwd());

process.exitCode = main(process.argv.slice(2), {
  git: GitClient.at({ cwd: root }),
  github: GitHubClient.at({ cwd: root }),
  writeDocument: ({ path, text }) => {
    const resolved = resolve(callerDirectory, path);
    try {
      writeFileSync(resolved, text, 'utf8');
      return { data: resolved };
    } catch (error: unknown) {
      return {
        error: new ReReviewsDocumentFileError({
          cause: error,
          detail: error instanceof Error ? error.message : 'the file could not be written.',
          path,
        }),
      };
    }
  },
});
