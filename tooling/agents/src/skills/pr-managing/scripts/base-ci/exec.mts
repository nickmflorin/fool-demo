import { setTimeout as sleep } from 'node:timers/promises';

import { workTreeRootOf } from '@tooling/github/checkouts';
import { GitHubClient } from '@tooling/github/client';

import { main } from './main.mts';

process.exitCode = await main(process.argv.slice(2), {
  github: GitHubClient.at({ cwd: workTreeRootOf(process.cwd()) }),
  now: () => Date.now(),
  output: console,
  wait: async milliseconds => {
    await sleep(milliseconds);
  },
});
