import { mainCheckoutOf, workTreeRootOf } from '@tooling/github/checkouts';
import { Repository } from '@tooling/monorepo/model';

import { main } from './main.mts';

const root = workTreeRootOf(process.cwd());

process.exitCode = main({
  output: { write: text => process.stdout.write(`${text}\n`) },
  settings: await Repository.at(root).prWorkflow({
    env: process.env,
    mainCheckoutRoot: mainCheckoutOf(root),
  }),
});
