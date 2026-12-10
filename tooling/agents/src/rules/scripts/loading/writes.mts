import { isAbsolute, relative } from 'node:path';

import { field, stringField } from '@tooling/lib/claude-hooks';
import { ManagedWorktreesPrefix } from '@tooling/monorepo/config/paths';
import type { LocatedTranscriptDenial, SessionTranscript } from '@tooling/monorepo/model';
import { agentModelOf, RuleStem } from '@tooling/monorepo/model';

import type { StartRoot } from './measure.mts';

import { WriteGateDenialKind } from '../../hooks/write-scope-reminder/denial-reader.mts';

interface StemAtLine {
  readonly line: number;
  readonly stem: string;
}

interface CardDelivery {
  readonly from: number;
  readonly stem: string;
}

/**
 * Defines what {@link writeLinesOf} reads beside a transcript to describe its writes.
 */
export interface WriteLineFacts {
  readonly checkoutRoot: string;
  readonly denials: readonly LocatedTranscriptDenial<WriteGateDenialKind>[];
  readonly startRoot: StartRoot;
}

const IgnoredDirectory = 'node_modules/';

const repoPathOf = (checkoutRoot: string, path: string): null | string => {
  const fromRoot = relative(checkoutRoot, path);
  if (fromRoot.startsWith('..') || isAbsolute(fromRoot)) {
    return null;
  }
  const repoPath = fromRoot.startsWith(ManagedWorktreesPrefix)
    ? fromRoot.slice(ManagedWorktreesPrefix.length).split('/').slice(1).join('/')
    : fromRoot;
  return repoPath === '' || repoPath.startsWith(IgnoredDirectory) ? null : repoPath;
};

const cardReadsOf = (transcript: SessionTranscript, checkoutRoot: string): StemAtLine[] =>
  transcript.toolUses.flatMap(use => {
    const path = use.name === 'Read' ? stringField(use.input, 'file_path') : undefined;
    const repoPath = path === undefined ? null : repoPathOf(checkoutRoot, path);
    const stem = repoPath === null ? null : RuleStem.ofCardPath(repoPath);
    return stem === null ||
      field(use.input, 'offset') !== undefined ||
      field(use.input, 'limit') !== undefined
      ? []
      : [{ line: use.line, stem }];
  });

/**
 * Serializes each write that landed inside the checkout as a JSON line naming the rules held on it
 * and the rules read and carded before it, the time it was made and the tier of the model that made
 * it.
 *
 * @see {@link LoadingTally.add} for which line counts a card as delivered, and why.
 */
export const writeLinesOf = (
  transcript: SessionTranscript,
  { checkoutRoot, denials, startRoot }: WriteLineFacts,
): string[] => {
  const gateDenials = denials.filter(
    denial => denial.kind === WriteGateDenialKind.Gate || denial.kind === WriteGateDenialKind.Card,
  );
  const fullReads = transcript.ruleReads.filter(read => read.isFull);
  const cardings: CardDelivery[] = [
    ...(transcript.isSubagent
      ? transcript.preloadedCards.map(card => ({ from: 0, stem: card.stem }))
      : []),
    ...denials.flatMap(denial => {
      const answer =
        denial.kind === WriteGateDenialKind.Card && denial.toolUseId !== undefined
          ? transcript.answerLineOf(denial.toolUseId)
          : null;
      return answer === null ? [] : denial.rules.map(stem => ({ from: answer, stem }));
    }),
    ...cardReadsOf(transcript, checkoutRoot).map(read => ({
      from: read.line + 1,
      stem: read.stem,
    })),
  ];
  return transcript.writes.flatMap(write => {
    const repoPath = repoPathOf(checkoutRoot, write.path);
    return repoPath === null || write.isDenied
      ? []
      : [
          JSON.stringify({
            at: write.timestamp,
            before: write.before,
            carded: [
              ...new Set(
                cardings.flatMap(carding => (carding.from <= write.line ? [carding.stem] : [])),
              ),
            ],
            context: transcript.contextName,
            held: [
              ...new Set(
                gateDenials.flatMap(denial => (denial.line < write.line ? denial.rules : [])),
              ),
            ],
            input: write.input,
            isSubagent: transcript.isSubagent,
            line: write.line,
            model: agentModelOf(write.model),
            path: write.path,
            read: [
              ...new Set(fullReads.flatMap(read => (read.line < write.line ? [read.stem] : []))),
            ],
            repoPath,
            session: transcript.sessionId,
            startRoot,
            tool: write.tool,
            transcript: transcript.path,
          }),
        ];
  });
};
