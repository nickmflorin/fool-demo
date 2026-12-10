import { workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient } from '@tooling/github/client';
import { Repository } from '@tooling/monorepo/model';

import { main } from './main.mts';

const CheckoutRoot = workTreeRootOf(process.cwd());

process.exitCode = main(process.argv.slice(2), {
  scope: Repository.at(CheckoutRoot, { cwd: CheckoutRoot }).rebaseScope(
    GitClient.at({ cwd: CheckoutRoot }),
  ),
});
