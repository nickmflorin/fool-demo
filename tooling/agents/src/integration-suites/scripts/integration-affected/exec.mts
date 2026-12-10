import { stdout } from '@larder/node-lib/output/stdout';
import { RepoRoot } from '@tooling/lib/constants';

import { runIntegrationAffected } from './command.mts';

await runIntegrationAffected(process.argv.slice(2), {
  env: process.env,
  print: line => {
    stdout.write(line);
  },
  root: RepoRoot,
});
