import { GitClient } from '@tooling/github/client';
import { gitHubRepositoryOf } from '@tooling/github/pull-requests/references';
import type { Hook } from '@tooling/lib/claude-hooks';
import {
  advice,
  denial,
  field,
  hookStateDir,
  settingOr,
  stringField,
} from '@tooling/lib/claude-hooks';
import { HookMode } from '@tooling/monorepo/config/hooks';
import { ReviewProcedureLog, SessionTranscript } from '@tooling/monorepo/model';
import { ReviewWriteJudge } from '@tooling/monorepo/model/github/reviews/write-judge';
import { ReviewWriteCalls } from '@tooling/monorepo/model/github/tool-calls';

export const hook: Hook = (payload, { checkoutRoot, mode }) => {
  const setting = settingOr(mode, HookMode.Deny);
  const sessionId = stringField(payload, 'session_id');
  if (
    setting === HookMode.Off ||
    sessionId === undefined ||
    stringField(payload, 'hook_event_name') !== 'PreToolUse'
  ) {
    return null;
  }
  const calls = ReviewWriteCalls.in(payload);
  if (calls.isEmpty) {
    return null;
  }
  const originUrl = GitClient.at({ cwd: checkoutRoot }).getOriginUrl();
  const reviewLog = ReviewProcedureLog.at(
    hookStateDir('claude-review-procedure', process.env.REVIEW_PROCEDURE_STATE_DIR),
    { sessionId },
  );
  const judge = ReviewWriteJudge.of({
    calls: calls.members,
    capturesDirectory: hookStateDir(
      'claude-review-captures',
      process.env.REVIEW_CAPTURES_STATE_DIR,
    ),
    checkoutRoot,
    defaultRepository: originUrl === null ? null : gitHubRepositoryOf(originUrl),
    holdingCapture: reviewLog.holdingCapture(
      SessionTranscript.at(stringField(payload, 'transcript_path') ?? ''),
    ),
    isDeny: setting === HookMode.Deny,
    reviewRecords: reviewLog.latestReviewRecords(),
    sessionId,
    toolInput: field(payload, 'tool_input'),
  });
  const { error } = judge.recordCaptures();
  if (judge.reason === null) {
    return null;
  }
  const reason = error === undefined ? judge.reason : `${judge.reason}\n\n${error.message}`;
  return setting === HookMode.Deny ? denial(reason) : advice(reason);
};
