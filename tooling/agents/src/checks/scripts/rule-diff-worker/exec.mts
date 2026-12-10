import { messageOf } from '@larder/node-lib/errors';
import {
  CheckPosture,
  CheckTrigger,
  RuleDiffBackgroundStarts,
} from '@tooling/monorepo/config/checks';
import { Repository } from '@tooling/monorepo/model';

import { runRuleDiff } from '../../families/rule-diff/run.mts';

const Root = process.argv.at(2);
const Files = process.argv.slice(3);

if (Root !== undefined && Files.length > 0) {
  const verdicts = Repository.at(Root).ruleDiffVerdicts({ clock: () => Date.now() });
  setTimeout(() => {
    verdicts.releaseClaimsOf(process.pid);
    process.kill(-process.pid, 'SIGKILL');
  }, RuleDiffBackgroundStarts.workerLifetimeMs).unref();
  try {
    await runRuleDiff(
      {
        files: Files,
        launchRoot: Root,
        posture: CheckPosture.Warn,
        root: Root,
        trigger: CheckTrigger.AfterEdit,
      },
      { ownsGroup: true },
    );
  } catch (error: unknown) {
    process.stderr.write(`rule-diff-worker: the judgment failed: ${messageOf(error)}\n`);
    verdicts.releaseClaimsOf(process.pid);
  }
}
