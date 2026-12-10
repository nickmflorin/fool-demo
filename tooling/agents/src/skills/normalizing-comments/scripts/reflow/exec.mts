import { invocationDir } from '@larder/node-lib/cli';
import { Repository } from '@tooling/monorepo/model';

import { parseArguments } from './arguments.mts';
import { runReflow } from './run.mts';

const options = parseArguments(process.argv.slice(2), invocationDir(process.env, process.cwd()));
await runReflow({ ...options, root: options.root ?? Repository.current().root });
