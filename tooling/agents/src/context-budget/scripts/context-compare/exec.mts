import { invocationDir } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';

import { runCompare } from './compare.mts';

process.exitCode = runCompare(process.argv.slice(2), invocationDir(process.env, process.cwd()), {
  stderr: text => process.stderr.write(text),
  stdout: text => {
    stdout.write(text, { trailingNewline: false });
  },
});
