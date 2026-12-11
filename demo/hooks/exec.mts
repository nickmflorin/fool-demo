/**
 * Runs the demo's own Claude Code hooks, which `.claude/settings.json` calls directly rather than
 * through the tooling's hook runner, so no tooling workspace imports the demo.
 *
 * Arguments:
 * - `<hook-id>`: `activity-log`, the one demo hook.
 *
 * The hook answers nothing, and any failure exits 0 so no session waits on the recorder.
 *
 * @example
 * node demo/hooks/exec.mts activity-log
 */
import { realpathSync } from 'node:fs';
import { text } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';

const CheckoutRoot = realpathSync(fileURLToPath(new URL('../..', import.meta.url)));

const HookId = process.argv[2];

try {
  if (HookId === 'activity-log') {
    const payload: unknown = JSON.parse((process.stdin.isTTY ? '' : await text(process.stdin)) || '{}');
    const { hook } = await import('../recorder/activity-log/hook.mts');
    await hook(payload as never, { checkoutRoot: CheckoutRoot } as never);
  } else {
    process.stderr.write(`unknown demo hook id: ${String(HookId)}\n`);
  }
} catch {
  // The event goes unrecorded.
}
process.exitCode = 0;
