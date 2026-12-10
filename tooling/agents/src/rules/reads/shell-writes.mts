import { createHash } from 'node:crypto';
import { statSync } from 'node:fs';
import { join } from 'node:path';

import { messageOf } from '@larder/node-lib/errors';
import { stdout } from '@larder/node-lib/output/stdout';
import { GitClient } from '@tooling/github/client';
import { stringField } from '@tooling/lib/claude-hooks';
import { isMachineWrittenPath } from '@tooling/monorepo/config/paths';
import { RuleCorpora } from '@tooling/monorepo/config/rules';
import {
  DoNotEditPattern,
  GeneratedHeaderPattern,
  HeadByteCount,
} from '@tooling/monorepo/config/sweeps';
import { isSpecifierOnlyEdit } from '@tooling/monorepo/imports';
import type {
  HoldDecision,
  ILibraryRule,
  TranscriptShellWriteQuery,
  TranscriptShellWrites,
  WritingContext,
} from '@tooling/monorepo/model';
import {
  HoldDecisionKind,
  Lazy,
  libraryEntries,
  PendingWrite,
  Regeneration,
  RuleFile,
  RuleStem,
} from '@tooling/monorepo/model';
import { isLayoutOnlyChange } from '@tooling/monorepo/source';

import type { SentinelOptions, StopNoticeSection } from '../../sessions/index.mts';

import { claimOnce, contextSegmentOf, sentinelOptionsOf } from '../../sessions/index.mts';
import { contextNameOf } from '../context-name.mts';

import { cardedRulesOf, deliveryTranscriptOf, releaseAgentBundle } from './card-delivery.mts';
import { wasRead } from './read-sentinels.mts';
import { readTextOrUndefined } from './write-hold.mts';

const GeneratedFromPattern = /^<!-- Generated from /m;

const GeneratedRegionPattern = /^<!-- generated: /m;

const NoAdvisedRules: ReadonlySet<string> = new Set<string>();

/**
 * Defines the checkout {@link shellWriteReportOf} reads and the files its context wrote through
 * its write tools.
 */
export interface ShellWriteReportOptions {
  readonly checkoutRoot: string;
  /**
   * The files the context wrote through `Edit`, `MultiEdit` or `Write`, each of which the report
   * counts only where a shell command started in a later message than the result of the context's
   * last write to it, since Claude Code can land such a write while a shell call made in the same
   * message is running.
   */
  readonly edited: ReadonlySet<string>;
}

interface UnreadShellWrite {
  readonly path: string;
  readonly rules: readonly ILibraryRule[];
}

const isGenerated = (text: string): boolean => {
  const head = text.slice(0, HeadByteCount);
  return (
    GeneratedHeaderPattern.test(head) ||
    DoNotEditPattern.test(head) ||
    GeneratedFromPattern.test(head) ||
    GeneratedRegionPattern.test(text)
  );
};

const isShellWritten = (
  file: TranscriptShellWriteQuery,
  shellWrites: Lazy<TranscriptShellWrites | undefined>,
): boolean => {
  const stats = statSync(file.absolutePath, { throwIfNoEntry: false });
  return stats !== undefined && shellWrites.value?.isWrittenAt(stats.mtimeMs, file) === true;
};

const gatedOf = (decision: HoldDecision): readonly ILibraryRule[] => {
  switch (decision.kind) {
    case HoldDecisionKind.Listed:
    case HoldDecisionKind.ProseDeferred:
      return decision.gated;
    case HoldDecisionKind.Pass:
    case HoldDecisionKind.ProseOnly:
      return [];
  }
};

/**
 * Defines the prefix that opens the name of each claim recording a rule already reported on a
 * shell-written file.
 */
export const ShellWriteClaimPrefix = 'shell-write';

const claimKeyOf = (rule: ILibraryRule, path: string, options: SentinelOptions): string =>
  `${ShellWriteClaimPrefix}${contextSegmentOf(options)}-${createHash('sha256')
    .update(`${rule.stem}\n${path}`)
    .digest('hex')
    .slice(0, 16)}`;

const noticeOf = (writes: readonly UnreadShellWrite[]): StopNoticeSection => ({
  summary: `SHELL WRITES (${String(writes.length)} file(s))`,
  text:
    'SHELL WRITES: these files changed while a shell command this context ran was running, so ' +
    'no write gate held them, and the rules beside each hold such a write and were never read or ' +
    `carded here. Read each rule in full and bring the file into line with it.\n\n${writes
      .map(
        ({ path, rules }) =>
          `- ${path}: ${rules.map(rule => RuleStem.of(rule.stem).paths.library).join(', ')}`,
      )
      .join('\n')}`,
});

/**
 * Builds the notice section reporting the files that changed while a shell command the context ran
 * was running, each with the rules that hold such a write and that the context never read or
 * carded, and a summary counting the files, or `null` where there are none.
 *
 * The report names a rule once per file in a context, and leaves out each of these files, comparing
 * a staged rename against the old path's text:
 *
 * 1. A machine-written file, and a generated one, whether {@link Regeneration} declares it or its
 *    text carries a generated marker.
 * 2. A file whose text equals its text at `HEAD`, or differs from it only in module specifiers.
 * 3. A file present at `HEAD` whose text differs from it only in layout, as
 *    {@link isLayoutOnlyChange} judges it.
 * 4. A file present at `HEAD` whose text differs from it only in its `Rule-sync` pin lines, or in
 *    those pins plus layout, the pin lines being dropped from both texts before the equality and
 *    layout comparison.
 *
 * A rule counts as carded where the context read its card, a denial carried the card to the model,
 * or the preloaded bundle of the agent that runs the context holds it.
 */
export const shellWriteReportOf = (
  payload: unknown,
  { checkoutRoot, edited }: ShellWriteReportOptions,
): null | StopNoticeSection => {
  const git = GitClient.at({ cwd: checkoutRoot });
  const changes = git.getWorkingTreeChanges();
  if (changes.error !== undefined) {
    stdout.warn(
      `The write-scope-reminder hook could not list the changed files: ${messageOf(changes.error)}`,
    );
    return null;
  }
  const agentId = stringField(payload, 'agent_id');
  const transcriptPath = stringField(payload, 'transcript_path');
  const transcript = deliveryTranscriptOf({ agentId, transcriptPath });
  const shellWrites = new Lazy(() => transcript.value?.shellWritesUnder(checkoutRoot));
  const shellWritten = changes.data.filter(
    change =>
      !isMachineWrittenPath(change.path) &&
      Regeneration.declared.commandOf(change.path) === null &&
      isShellWritten(
        { absolutePath: join(checkoutRoot, change.path), isEdited: edited.has(change.path) },
        shellWrites,
      ),
  );
  if (shellWritten.length === 0) {
    return null;
  }
  const options = sentinelOptionsOf(payload);
  const library = new Lazy(() => libraryEntries(checkoutRoot, { corpora: RuleCorpora }));
  releaseAgentBundle({ agentId, library, sentinels: options, transcriptPath });
  const context: WritingContext = {
    advised: NoAdvisedRules,
    advisory: undefined,
    carded: cardedRulesOf({ library, sentinels: options, transcript }),
    name: contextNameOf(payload),
    read: { has: stem => wasRead(stem, options) },
  };
  const unread = shellWritten.flatMap(({ path, previousPath }) => {
    const text = readTextOrUndefined(join(checkoutRoot, path));
    if (text === undefined || isGenerated(text)) {
      return [];
    }
    const before = git.getFileTextAt({ path: previousPath ?? path, ref: 'HEAD' });
    const { withoutSyncPins } = RuleFile.from({ markdown: text });
    const headFile = before === null ? null : RuleFile.from({ markdown: before });
    if (
      isSpecifierOnlyEdit({ new_string: text, old_string: before }) ||
      (headFile !== null &&
        (headFile.withoutSyncPins === withoutSyncPins ||
          isLayoutOnlyChange(path, { after: withoutSyncPins, before: headFile.withoutSyncPins })))
    ) {
      return [];
    }
    const rules = gatedOf(
      new PendingWrite({
        before: before ?? undefined,
        creating: before === null,
        input: { content: text, file_path: join(checkoutRoot, path) },
        isCarried: false,
        library,
        repoPath: path,
        text,
      }).holdDecisionIn(context),
    ).filter(rule => claimOnce(claimKeyOf(rule, path, options), options));
    return rules.length === 0 ? [] : [{ path, rules }];
  });
  return unread.length === 0 ? null : noticeOf(unread);
};
