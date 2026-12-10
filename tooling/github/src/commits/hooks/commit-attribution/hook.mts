import type { Hook } from '@tooling/lib/claude-hooks';
import { advice, denial, field, stringField } from '@tooling/lib/claude-hooks';

import type { GitInvocationsOptions } from '../../../git/index.mts';

import { GitInvocation } from '../../../git/index.mts';
import { aiCoAuthorTrailersIn } from '../../index.mts';

/**
 * Returns the reason a commit is refused, or null where the command commits nothing or credits no
 * AI tool as a co-author.
 *
 * Only a message the command itself carries can be read. Git takes the message for `-F` from a file
 * and keeps the amended commit's message for `--amend --no-edit`, so neither reaches the command.
 *
 * @param {string} command The shell command the tool call carries.
 * @param {GitInvocationsOptions} options The directory the command starts in.
 *
 * @returns {string | null} The reason, naming each trailer to remove.
 */
export const reasonFor = (command: string, options: GitInvocationsOptions): null | string => {
  if (
    !GitInvocation.allIn(command, options).some(invocation => invocation.subcommand === 'commit')
  ) {
    return null;
  }
  const trailers = aiCoAuthorTrailersIn(command);
  if (trailers.length === 0) {
    return null;
  }
  const named = trailers.map(trailer => `"${trailer.line}"`).join(', ');
  return (
    `commit-attribution: this commit credits an AI tool as a co-author with ${named}. A ` +
    'co-author trailer states authorship, and the person committing is the author of record. ' +
    'Reissue the commit with the trailer removed and the message otherwise unchanged. The rule ' +
    'is .rule-library/workflow/work-attribution.md.'
  );
};

/**
 * Answers a commit that credits an AI tool as a co-author: `off` mode silences the hook, `deny`
 * blocks the call, and any other mode advises.
 *
 * A call that carries no command passes.
 *
 * @param {unknown} payload The tool call, as the harness sent it.
 * @param {HookContext} context The run's context, whose mode is `deny` where the variable is unset.
 *
 * @returns {HookOutcome} The answer, or null for none.
 */
export const hook: Hook = (payload, context) => {
  if (context.mode === 'off') {
    return null;
  }
  const command = stringField(field(payload, 'tool_input'), 'command');
  const reason = command === undefined ? null : reasonFor(command, { cwd: context.cwd });
  if (reason === null) {
    return null;
  }
  return context.mode === 'deny' ? denial(reason) : advice(reason);
};
