import type { Hook, PreToolUseOutput } from '@tooling/lib/claude-hooks';
import { denial, field, stringField } from '@tooling/lib/claude-hooks';
import { Repository } from '@tooling/monorepo/model';

import type { ReadOnlyOptions } from '../../read-only.mts';

import { reasonFor } from '../../read-only.mts';
import { isTestFile } from '../test-writer-scope/hook.mts';

import { decideFetch } from './sources.mts';

const TestFilesMode = 'test-files';

/**
 * Defines where the hook reads the corpus from, and what the agent may do beyond reading.
 */
export interface ReviewAgentReadOnlyOptions extends ReadOnlyOptions {
  /**
   * The checkout the allowed sources are read from.
   *
   * @default Repository.current().root
   */
  readonly repoRoot?: string;
}

/**
 * Decides what the hook answers for one payload: a denial for a Bash command that does more than
 * read or a fetch from a site the corpus does not name, and nothing otherwise.
 *
 * A payload that could not be read, which the runner hands over as null, is denied, because the
 * harness lets a call through when its hook gives no answer, so a guard that answered nothing here
 * would open on exactly the input it could not read.
 *
 * @param {unknown} payload The parsed payload, or null where it could not be read.
 * @param {ReviewAgentReadOnlyOptions} options
 *   The checkout to read the allowed sources from, the checkout root a `cd` may name, and what the
 *   agent may do beyond reading.
 *
 * @returns {PreToolUseOutput | null} The denial, or null for none.
 */
export const decideReviewAgentReadOnly = (
  payload: unknown,
  {
    checkoutRoot,
    isOwnFile,
    repoRoot = Repository.current().root,
  }: ReviewAgentReadOnlyOptions = {},
): null | PreToolUseOutput => {
  if (payload === null) {
    return denial('review-agent-read-only: refused a call whose payload could not be read.');
  }
  const toolName = field(payload, 'tool_name');
  if (toolName === 'WebFetch') {
    return decideFetch(payload, repoRoot);
  }
  if (toolName !== 'Bash') {
    return null;
  }
  const command = stringField(field(payload, 'tool_input'), 'command');
  if (command === undefined) {
    return null;
  }
  const reason = reasonFor(command, { checkoutRoot, isOwnFile });
  return reason === null ? null : denial(reason);
};

/**
 * Refuses a review agent's Bash command that does more than read, and its fetch from a site the
 * corpus does not name.
 *
 * Registered with the `test-files` argument, it also lets the agent move and remove test files.
 */
export const hook: Hook = (payload, context) =>
  decideReviewAgentReadOnly(payload, {
    checkoutRoot: context.checkoutRoot,
    isOwnFile: context.args.at(0) === TestFilesMode ? isTestFile : undefined,
  });
