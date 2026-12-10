import { z } from 'zod';
import type { Hook, HookOutcome } from '@tooling/lib/claude-hooks';
import { advice, denial } from '@tooling/lib/claude-hooks';
import { CommandSeparatorPattern } from '@tooling/lib/shell';

import { checkoutRootOf } from '../../../checkouts/index.mts';

import { SessionLaunchNote, SessionLaunchPattern } from './constants.mts';
import { findBashEscape, foreignCheckoutOf } from './escapes.mts';

const CompoundNote =
  'Blocked the WHOLE Bash call: a compound command is decided as one unit, so one flagged ' +
  'segment stops every segment and NOTHING ran. The separator and the shell are fine — reissue ' +
  'only the part that reaches across, through the route named next, and leave the rest of the ' +
  'chain as it was. ';

const launchesSession = (command: string): boolean =>
  command.split(CommandSeparatorPattern).some(segment => SessionLaunchPattern.test(segment));

const PayloadSchema = z
  .object({
    cwd: z.string().optional(),
    tool_input: z
      .object({ command: z.string().optional(), file_path: z.string().optional() })
      .passthrough()
      .optional(),
    tool_name: z.string().optional(),
  })
  .passthrough();

interface EscapeReason {
  readonly foreign: string;
  readonly home: string;
  readonly via: string;
}

const reasonFor = ({ foreign, home, via }: EscapeReason): string =>
  `worktree-isolation: this session works in ${home}, and this call reaches into ${foreign} ` +
  `through "${via}". A checkout is worked in by a session rooted there — use EnterWorktree to ` +
  'move this session into it, or run the call from a session launched in that checkout. Reaching ' +
  'across by path is what the harness meets with a directory-access prompt that ' +
  'bypassPermissions does not cover, and it is the rule in ' +
  '.claude/rules/workflow/worktree-isolation.md.';

const outcomeFor = (reason: string, mode: string): HookOutcome =>
  mode === 'deny' ? denial(reason) : advice(reason);

/**
 * Refuses a call that reaches into another checkout of this repository (a sibling worktree under
 * `.claude/worktrees/`, or the main checkout from inside one), and passes a call that stays home.
 * A refused call that launches a Claude Code session also names the procedure that starts one in
 * another checkout.
 *
 * The harness refuses a worktree-rooted session a git operation it cannot show targets that
 * worktree, and leaves the other direction to a directory-access prompt that `bypassPermissions`
 * does not cover, whose every approval is recorded as an allow rule for the fragment carrying the
 * path.
 */
export const hook: Hook = (payload, { mode }) => {
  if (mode === 'off') {
    return null;
  }
  const parsed = PayloadSchema.safeParse(payload);
  if (!parsed.success || parsed.data.cwd === undefined) {
    return null;
  }
  const { cwd, tool_input: toolInput, tool_name: toolName } = parsed.data;
  const home = checkoutRootOf(cwd);
  if (home === null) {
    return null;
  }
  if (toolName === 'Bash' && toolInput?.command !== undefined) {
    const escape = findBashEscape(toolInput.command, { from: cwd, home });
    if (escape === null) {
      return null;
    }
    const note = CommandSeparatorPattern.test(toolInput.command) ? CompoundNote : '';
    return outcomeFor(
      `${note}${reasonFor({ foreign: escape.foreign, home, via: escape.via })}` +
        (launchesSession(toolInput.command) ? SessionLaunchNote : ''),
      mode,
    );
  }
  if (toolInput?.file_path === undefined) {
    return null;
  }
  const foreign = foreignCheckoutOf(toolInput.file_path, { from: cwd, home });
  return foreign === null
    ? null
    : outcomeFor(reasonFor({ foreign, home, via: toolInput.file_path }), mode);
};
