/**
 * Runs the checks the schedule turns on at a git boundary, and exits non-zero to refuse the commit
 * or the push.
 *
 * The schedule is read before anything a workspace install provides is loaded, so a boundary with
 * nothing on exits cleanly in a checkout that has no install, and a boundary with something on
 * refuses the operation rather than letting it through unchecked when the checks cannot load.
 *
 * A run that is told to stop, by `SIGINT` from the terminal or `SIGTERM` from a tool's timeout,
 * puts back what it hid before it exits, because a partly staged file's unstaged edits leave the
 * working tree while its staged content is checked and nothing but this process knows where they
 * went.
 *
 * Arguments:
 * - `at-commit`: runs the commit's checks over the staged files; `.husky/pre-commit` passes it.
 * - `at-push`: runs the push's checks over HEAD's tree, scoped by the ref lines git hands
 *   `.husky/pre-push` on stdin.
 * - `after-commit`: puts back in the index the committed files a pathspec commit left at their text
 *   from before the fixers ran, and exits 0 whatever happens, since the commit has been made;
 *   `.husky/post-commit` passes it.
 *
 * @example
 * node tooling/agents/src/checks/scripts/run-checks/exec.mts at-commit
 *
 * @example
 * node tooling/agents/src/checks/scripts/run-checks/exec.mts at-push
 *
 * @example
 * node tooling/agents/src/checks/scripts/run-checks/exec.mts after-commit
 */
import { text } from 'node:stream/consumers';

import type { LoadGitChecks } from './command.mts';

import { runChecks } from './command.mts';

/**
 * Defines the signals the entry point restores the working tree on before it exits, with the code a
 * process ended by each conventionally exits with.
 */
const RestoringSignals = { SIGINT: 130, SIGTERM: 143 } as const;

const load: LoadGitChecks = () => import('./verdict.mts');
for (const [signal, code] of Object.entries(RestoringSignals)) {
  process.on(signal, () => {
    void load()
      .then(checks => {
        checks.restoreInterrupted();
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        process.stderr.write(`run-checks: the hidden changes may not be restored: ${message}\n`);
      })
      .finally(() => {
        process.exit(code);
      });
  });
}
const { code, lines } = await runChecks({
  argv: process.argv.slice(2),
  env: process.env,
  load,
  loadIndexSync: () => import('@tooling/github/outgoing'),
  notify: line => {
    process.stderr.write(`${line}\n`);
  },
  refs: process.argv.at(2) === 'at-push' ? await text(process.stdin) : '',
  root: process.cwd(),
});
for (const line of lines) {
  process.stderr.write(`${line}\n`);
}
process.exitCode = code;
