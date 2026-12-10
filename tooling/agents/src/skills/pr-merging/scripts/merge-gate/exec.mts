import { workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient, GitHubClient } from '@tooling/github/client';

import { main } from './main.mts';

const root = workTreeRootOf(process.cwd());

process.exitCode = main(process.argv.slice(2), {
  git: GitClient.at({ cwd: root }),
  github: GitHubClient.at({ cwd: root }),
});
