import { Command, exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { Repository } from '@tooling/monorepo/model';

import { checkFlowWeb, writeFlowWeb } from './main.mts';

const parsed = Command.named('pr-issue-flow')
  .option(
    '--check',
    'fail where a committed SVG or a generated page region differs from the flow web, writing ' +
      'nothing',
  )
  .parseArguments(process.argv.slice(2));

if (parsed.error !== undefined) {
  process.exitCode = exitStatusOf(parsed.error, {
    error: text => stdout.error(text),
    out: text => stdout.write(text),
  });
} else if (parsed.data.options.check) {
  const outcome = await checkFlowWeb(Repository.current());
  stdout.log(outcome.message);
  stdout.warnings(outcome.warnings);
  process.exitCode = outcome.code;
} else {
  const written = await writeFlowWeb(Repository.current());
  if (written.error === undefined) {
    written.data.forEach(path => {
      stdout.success(`wrote ${path}`);
    });
  } else {
    stdout.error(written.error.message);
    process.exitCode = 1;
  }
}
