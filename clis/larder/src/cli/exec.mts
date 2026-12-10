#!/usr/bin/env node
import { invocationDir } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';

import { runCli } from './run.mts';

process.exitCode = runCli(process.argv.slice(2), {
  cwd: invocationDir(process.env, process.cwd()),
  output: {
    error: message => {
      stdout.error(message);
    },
    log: message => {
      stdout.write(message);
    },
  },
});
