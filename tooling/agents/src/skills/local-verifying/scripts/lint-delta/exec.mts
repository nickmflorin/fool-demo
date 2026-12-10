import { workTreeRootOf } from '@tooling/github/checkouts';

import { runLintDelta } from './baseline.mts';

process.exitCode = await runLintDelta(process.argv.slice(2), workTreeRootOf(process.cwd()));
