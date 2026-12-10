import type { HookContext, HookOutcome } from '@tooling/lib/claude-hooks';
import { field } from '@tooling/lib/claude-hooks';
import { HookMode } from '@tooling/monorepo/config/hooks';
import { RuleCorpora } from '@tooling/monorepo/config/rules';
import { libraryEntries, RuleStem } from '@tooling/monorepo/model';

import type { SentinelOptions, StopNoticeSection } from '../../../sessions/index.mts';

import { sentinelOptionsOf, writeStopNoticeFile } from '../../../sessions/index.mts';
import { ContextPathKind, contextPathsOf, forgetContextPaths } from '../../reads/context-paths.mts';
import { unreadAdvisoriesOf } from '../../reads/read-sentinels.mts';
import { shellWriteReportOf } from '../../reads/shell-writes.mts';

import { advisoryStopNotice } from './reminder.mts';

/**
 * Defines the checkout and the hook mode {@link turnEndOutput} answers under.
 */
export type TurnEndOptions = Pick<HookContext, 'checkoutRoot' | 'mode'>;

interface UnreadAdvisoryOptions {
  readonly checkoutRoot: string;
  readonly sentinels: SentinelOptions;
}

const unreadAdvisoryNoticeOf = (
  landed: ReadonlySet<string>,
  { checkoutRoot, sentinels }: UnreadAdvisoryOptions,
): null | StopNoticeSection => {
  const unread = unreadAdvisoriesOf(sentinels).flatMap(({ paths, stem }) => {
    const written = paths.filter(path => landed.has(path));
    return written.length === 0 ? [] : [{ paths: written, stem }];
  });
  if (unread.length === 0) {
    return null;
  }
  const library = libraryEntries(checkoutRoot, { corpora: RuleCorpora });
  return advisoryStopNotice(
    unread.map(({ paths, stem }) => {
      const entry = library.find(candidate => candidate.stem === stem);
      return {
        appliesWhen: entry?.hasAppliesWhen === true ? entry.appliesWhen : undefined,
        path: RuleStem.of(stem).paths.library,
        written: paths,
      };
    }),
  );
};

/**
 * Composes the Stop reason that summarizes the notice's sections and names the file holding their
 * full text.
 *
 * Claude Code prints a blocking Stop hook's reason in full in the developer's session thread, so
 * the reason carries the summary and the model reads the notice from the file.
 */
const pointerReasonOf = (sections: readonly StopNoticeSection[], path: string): string =>
  `${sections.map(section => section.summary).join(' and ')}: the full notice is in ${path}. ` +
  'Read that file in full now and act on it exactly as if it were printed here.';

/**
 * Answers the end of a turn with a block over the advised rules the context wrote under and never
 * read, and the files shell commands changed under rules it never read or carded.
 *
 * The block's reason summarizes those notices and names, by its absolute path, a file in the
 * checkout's stop-notices cache folder that holds them in full, or carries them in full where that
 * file cannot be written. It answers `null` where there are none, or where the stop already
 * follows a block. The shell writes are left out under the `off` mode.
 *
 * The path is absolute because Claude Code's Read tool takes only an absolute path, and a session
 * started in a subdirectory would resolve a relative one against its own working directory.
 */
export const turnEndOutput = (
  payload: unknown,
  { checkoutRoot, mode }: TurnEndOptions,
): HookOutcome => {
  if (field(payload, 'stop_hook_active') === true) {
    return null;
  }
  const sentinels = sentinelOptionsOf(payload);
  const landed = new Set(contextPathsOf(ContextPathKind.Written, sentinels));
  forgetContextPaths(ContextPathKind.Written, sentinels);
  const sections = [
    unreadAdvisoryNoticeOf(landed, { checkoutRoot, sentinels }),
    mode === HookMode.Off ? null : shellWriteReportOf(payload, { checkoutRoot, edited: landed }),
  ].filter(section => section !== null);
  if (sections.length === 0) {
    return null;
  }
  const text = sections.map(section => section.text).join('\n\n');
  const path = writeStopNoticeFile(text, { checkoutRoot, now: Date.now(), sentinels });
  return {
    decision: 'block',
    reason: path === null ? text : pointerReasonOf(sections, path),
  };
};
