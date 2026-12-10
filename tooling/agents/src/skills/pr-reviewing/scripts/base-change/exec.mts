import { workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient } from '@tooling/github/client';

import { main } from './main.mts';

process.exitCode = main(process.argv.slice(2), {
  git: GitClient.at({ cwd: workTreeRootOf(process.cwd()) }),
});
