import { readFileSync } from 'node:fs';

import { FakeGh } from './cli.mts';

const args = process.argv.slice(2);

const readsStdin = args.some(arg => arg === '-' || arg === '@-' || arg.endsWith('=@-'));

let input: string | undefined;
if (readsStdin) {
  try {
    input = readFileSync(0, 'utf8');
  } catch {
    input = '';
  }
}

const invocation = { cwd: process.cwd(), env: process.env, input };

const result = args.includes('--watch') && args[0] === 'pr' && args[1] === 'checks'
  ? await FakeGh.watchChecks(args, invocation)
  : FakeGh.run(args, invocation);

process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
process.exitCode = result.status;
