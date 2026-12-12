import { appendFileSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

import { buildTimeline, loadLog } from '../src/player.ts';
import { defaultLiveFile, defaultRecording } from '../src/scenarios.ts';

const usage = `Usage: yarn workspace @larder/demo mission-control:simulate
         [source.jsonl] [target.jsonl] [--duration 55] [--speed <x>]

Writes the source log into the target one event at a time, at the pace the show plays it
(55 seconds by default), stamping each event with the moment it is written, so \`live\` sees exactly
what a real run would write.
The target is emptied first. Defaults: recordings/scenario-v2.jsonl into ${defaultLiveFile}.`;

const args = process.argv.slice(2);
if (args.includes('--help')) {
  process.stdout.write(`${usage}\n`);
  process.exit(0);
}
const flag = (name: string): null | number => {
  const index = args.indexOf(`--${name}`);
  if (index < 0) {
    return null;
  }
  const value = Number.parseFloat(args[index + 1] ?? '');
  if (!Number.isFinite(value) || value <= 0) {
    process.stderr.write(`--${name} takes a positive number\n\n${usage}\n`);
    process.exit(2);
  }
  args.splice(index, 2);
  return value;
};
const speed = flag('speed');
const duration = flag('duration');
const [source = defaultRecording, target = defaultLiveFile] = args;

const timeline = buildTimeline(loadLog(source), {
  duration: speed !== null && duration === null ? null : (duration ?? 55),
  maxGap: 3,
  speed: speed ?? 1,
});

writeFileSync(target, '');
process.stderr.write(
  `Writing ${timeline.entries.length} events from ${source} into ${target} ` +
    `over ${Math.round(timeline.displayDuration)}s\n`,
);
const start = performance.now();
let written = 0;
for (const entry of timeline.entries) {
  const wait = start + entry.displayAt * 1000 - performance.now();
  if (wait > 0) {
    await sleep(wait);
  }
  appendFileSync(target, `${JSON.stringify({ ...entry.event, at: new Date().toISOString() })}\n`);
  written += 1;
  if (written % 200 === 0) {
    process.stderr.write(`  ${written} of ${timeline.entries.length}\n`);
  }
}
process.stderr.write(`Done: ${written} events written.\n`);
