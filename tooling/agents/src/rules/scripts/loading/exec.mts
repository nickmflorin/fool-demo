import { homedir } from 'node:os';

import { DateTime } from 'luxon';
import { Repository } from '@tooling/monorepo/model';

import { rulesLoadingExitCode } from './command.mts';

process.exitCode = rulesLoadingExitCode(process.argv.slice(2), {
  home: homedir(),
  now: () => DateTime.utc(),
  random: Math.random,
  repository: Repository.current(),
});
