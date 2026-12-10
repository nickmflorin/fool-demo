import { Repository } from '@tooling/monorepo/model';

import { runAgentsCheck } from './run.mts';

process.exitCode = runAgentsCheck(Repository.current());
