import type { Hook } from '@tooling/lib/claude-hooks';
import { field, stringField } from '@tooling/lib/claude-hooks';
import { HookMode } from '@tooling/monorepo/config/hooks';

import type { DocDebtEntry } from '../../ledger.mts';

import { shellWriteReportOf } from '../../../rules/index.mts';
import {
  ContextPathKind,
  contextPathsOf,
  forgetContextPaths,
} from '../../../rules/reads/context-paths.mts';
import { sentinelOptionsOf } from '../../../sessions/index.mts';
import { markDocDebtReported, unreportedDocDebtOf } from '../../ledger.mts';

const lineOf = ({ declaration, hasBlock, kind, repoPath }: DocDebtEntry): string =>
  `- ${repoPath}: ${declaration} (${kind}, ${hasBlock ? 'block stale' : 'no block'})`;

const listOf = (entries: readonly DocDebtEntry[]): string =>
  [...new Set(entries.map(entry => entry.repoPath))]
    .flatMap(repoPath => entries.filter(entry => entry.repoPath === repoPath).map(lineOf))
    .join('\n');

const docDebtReasonOf = (entries: readonly DocDebtEntry[], sessionId: string): string =>
  `DOC DEBT: your writes left these declarations owing prose, which the dispatching session ` +
  `writes afterwards.\n\n${listOf(entries)}\n\nRead this ledger with: yarn rules:doc-debt ` +
  `--session ${sessionId}\n\nYour final report comes first, in full, as you would ` +
  'have written it without this list: the files you changed, the whys, the judgments and ' +
  'what is unsettled. After it, append this list and that command verbatim under a `Doc ' +
  'debt` heading, with the why for each declaration beside it where your report has not ' +
  'already given one, then stop. The list is added after the report and never replaces it: ' +
  'a reply holding only the list loses your report.';

/**
 * Hands a finishing subagent the ledger lines its writes left owing prose, and the files its shell
 * commands changed under rules it never read, as a block that keeps it running once so it can write
 * its full final report and append the lines after it. It stays silent where it owes neither or is
 * already continuing because of a block.
 *
 * Claude Code delivers a `SubagentStop` hook's output to the subagent that is stopping, never to
 * the session that dispatched it, so the agent's own report is the one channel through which the
 * ledger reaches the dispatcher.
 */
export const hook: Hook = (payload, { checkoutRoot, mode }) => {
  const agentId = stringField(payload, 'agent_id');
  if (field(payload, 'stop_hook_active') === true || agentId === undefined || agentId === '') {
    return null;
  }
  const options = sentinelOptionsOf(payload);
  const entries = unreportedDocDebtOf(agentId, options);
  const shellWrites =
    mode === HookMode.Off
      ? null
      : shellWriteReportOf(payload, {
          checkoutRoot,
          edited: new Set(contextPathsOf(ContextPathKind.Written, options)),
        });
  forgetContextPaths(ContextPathKind.Written, options);
  if (entries.length > 0) {
    markDocDebtReported(agentId, entries, options);
  }
  const reasons = [
    shellWrites?.text ?? null,
    entries.length === 0 ? null : docDebtReasonOf(entries, options.sessionId),
  ].filter(reason => reason !== null);
  return reasons.length === 0 ? null : { decision: 'block', reason: reasons.join('\n\n') };
};
