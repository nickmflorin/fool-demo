// <--- DEMO ONLY ---> autopilot: answers AskUserQuestion during an unattended run
import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { AutopilotSession } from '@tooling/monorepo/model';

import type { AutopilotEnvironment } from './types.mts';

import { parseAutopilotArguments } from './arguments.mts';
import { AutopilotAction } from './constants.mts';

/**
 * Starts, shows or stops autopilot for a session.
 *
 * @param {readonly string[]} argv The command's arguments, without the node binary and the script.
 * @param {AutopilotEnvironment} environment What the command keeps the session's state with.
 *
 * @returns {number} The exit status: 0 on success, and nonzero on a usage or write failure.
 */
export const main = (
  argv: readonly string[],
  { now, primaryCheckoutRoot }: AutopilotEnvironment,
): number => {
  const parsed = parseAutopilotArguments(argv);
  if (parsed.error !== undefined) {
    return exitStatusOf(parsed.error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  const { action, sessionId, takeovers } = parsed.data;
  const autopilot = AutopilotSession.at({ primaryCheckoutRoot, sessionId });
  switch (action) {
    case AutopilotAction.Show: {
      const state = autopilot.read();
      if (state === null) {
        stdout.write(`autopilot is off for ${sessionId}`);
        return 0;
      }
      stdout.write(
        [
          `autopilot is on for ${sessionId} since ${state.startedAt}`,
          `takeovers: ${state.takeovers.map(number => `#${String(number)}`).join(', ') || 'none'}`,
          `decisions (${String(state.decisions.length)}):`,
          ...state.decisions.map(
            ({ at, chosen, question }) =>
              `- ${at} "${question}" -> "${chosen}", chosen by autopilot`,
          ),
          `parked (${String(state.parked.length)}):`,
          ...state.parked.map(
            ({ at, question, reason, recommended }) =>
              `- ${at} "${question}" not answered: ${reason}; recommended: ` +
              (recommended === null ? 'none' : `"${recommended}"`),
          ),
        ].join('\n'),
      );
      return 0;
    }
    case AutopilotAction.Start: {
      const started = autopilot.start({ at: now.toUTC().toISO(), takeovers });
      if (started.error !== undefined) {
        stdout.error(`autopilot: ${started.error.message}`);
        return 1;
      }
      stdout.write(
        `autopilot is on for ${sessionId}: a question's recommended option is taken, and a ` +
          'question with none, or one whose recommended answer deletes data, merges or writes to ' +
          'a branch of another author no takeover names, is refused and its pull request parked',
      );
      return 0;
    }
    case AutopilotAction.Stop:
      autopilot.stop();
      stdout.write(`autopilot is off for ${sessionId}`);
      return 0;
  }
};
