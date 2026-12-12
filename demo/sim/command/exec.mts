import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import { recordRun, toJsonl } from '../record.mts';

const Usage = 'Usage: sim record --scenario single|team [--seed N] --out <file>';

const valueOf = (args: readonly string[], flag: string): string | undefined => {
  const index = args.indexOf(flag);
  return index < 0 ? undefined : args[index + 1];
};

const main = (args: readonly string[]): number => {
  const [command, ...rest] = args;
  if (command !== 'record') {
    process.stderr.write(`${Usage}\n`);
    return 2;
  }
  const scenario = valueOf(rest, '--scenario');
  const out = valueOf(rest, '--out');
  const seed = Number(valueOf(rest, '--seed') ?? '7');
  if (
    (scenario !== 'single' && scenario !== 'team') ||
    out === undefined ||
    !Number.isInteger(seed)
  ) {
    process.stderr.write(`${Usage}\n`);
    return 2;
  }
  const recording = recordRun({ scenario, seed });
  const path = resolve(process.env.INIT_CWD ?? process.cwd(), out);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, toJsonl(recording.events));
  const merged = recording.events
    .filter(event => event.kind === 'pr.state' && event.merged)
    .map(event => ('pullRequest' in event ? event.pullRequest : 0));
  process.stderr.write(
    `${recording.finished ? 'Finished' : 'Stopped unfinished'} ` +
      `at ${recording.seconds.toFixed(1)} s: ` +
      `${String(recording.events.length)} events, ` +
      `${String(new Set(merged).size)} pull requests merged → ${path}\n`,
  );
  return recording.finished ? 0 : 1;
};

process.exitCode = main(process.argv.slice(2));
