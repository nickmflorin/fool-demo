/**
 * Runs the demo's activity-log hook, which `.claude/settings.json` calls directly rather than
 * through the tooling's hook runner, so no tooling workspace imports the demo.
 *
 * The hook answers nothing, and any failure exits 0 so no session waits on the recorder.
 *
 * @example
 * node demo/hooks/activity-log/exec.mts
 */
import { realpathSync } from 'node:fs';
import { text } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';

const CheckoutRoot = realpathSync(fileURLToPath(new URL('../../..', import.meta.url)));

try {
  const input = process.stdin.isTTY ? '' : await text(process.stdin);
  const payload: unknown = JSON.parse(input === '' ? '{}' : input);
  const { isRecording } = await import('../../recorder/activity-log/tap.mts');
  if (isRecording(CheckoutRoot)) {
    const { recordActivity } = await import('../../recorder/activity-log/recording.mts');
    recordActivity(payload, CheckoutRoot);
    const { recordShellCodeGeneration } = await import('../../recorder/activity-log/recording.mts');
    await recordShellCodeGeneration(payload, CheckoutRoot);
  }
} catch {
  // The event goes unrecorded.
}
process.exitCode = 0;
