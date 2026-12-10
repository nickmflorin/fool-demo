import { Repository } from '@tooling/monorepo/model';

import { reportOptionsOf, runReport } from './report.mts';

runReport(reportOptionsOf(process.argv.slice(2), Repository.current()));
