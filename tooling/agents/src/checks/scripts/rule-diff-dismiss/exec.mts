import { DateTime } from 'luxon';
import { Repository } from '@tooling/monorepo/model';

import { dismissRuleDiffFinding } from './command.mts';

process.exitCode = dismissRuleDiffFinding(process.argv.slice(2), {
  at: DateTime.now().toUTC().toISO(),
  repository: Repository.current(),
});
