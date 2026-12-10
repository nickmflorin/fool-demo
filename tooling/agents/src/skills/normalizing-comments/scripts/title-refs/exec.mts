import { invocationDir } from '@larder/node-lib/cli';
import { Repository } from '@tooling/monorepo/model';

import { runTitleRefs } from './run.mts';

runTitleRefs({
  args: process.argv.slice(2),
  base: invocationDir(process.env, process.cwd()),
  root: Repository.current().root,
});
