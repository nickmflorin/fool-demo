import { z } from 'zod';
import { checkoutRootOf } from '@tooling/github/checkouts';
import type { GitInvocationsOptions } from '@tooling/github/git';
import { GitInvocation } from '@tooling/github/git';
import type { Hook, PreToolUseOutput } from '@tooling/lib/claude-hooks';
import { advice, denial } from '@tooling/lib/claude-hooks';
import { LocalVerifyingGatePosture } from '@tooling/monorepo/config/hooks';
import { JudgmentCallKind, JudgmentCallKinds } from '@tooling/monorepo/config/local-verifying';

import type { LocalVerifyingMark } from '../../marks.mts';

import { markSinceReachesHead, markTreeCoversPush, readLocalVerifyingMark } from '../../marks.mts';

const GatedTool = 'Bash';

/**
 * Defines the fields this hook reads from a payload, narrowed to the one tool it gates so that
 * every other call fails the parse and ends the run silently.
 */
const PayloadSchema = z.object({
  cwd: z.string(),
  tool_input: z.object({ command: z.string() }),
  tool_name: z.literal(GatedTool),
});

/**
 * Answers whether a shell command runs `git push`.
 *
 * @see {@link GitInvocation.allIn} for how far the scan reads.
 *
 * @param {string} command The shell command the tool call carries.
 * @param {GitInvocationsOptions} options The directory the command starts in.
 *
 * @returns {boolean} Whether the command pushes.
 */
export const isGitPush = (command: string, options: GitInvocationsOptions): boolean =>
  GitInvocation.allIn(command, options).some(invocation => invocation.subcommand === 'push');

/**
 * Defines what a finding says after its reason, per posture.
 *
 * Only a denial asks for a run. A machine set to `deny` chose to be held until the tree is
 * verified, so naming the local-verifying skill there is its owner's request. A warning lets a
 * deliberate work-in-progress push through and asks for nothing.
 */
const FindingClosings = {
  deny:
    "Run local-verifying from this checkout: it plans only the checks this branch's own changes " +
    'can break — lint over the changed files, typecheck and the suites for the workspaces those ' +
    'files reach — and records the tree it passed over. ' +
    '`LOCAL_VERIFYING_GATE_MODE=warn` lets a deliberate work-in-progress push through instead.',
  warn:
    'The push is not held, and this is a report rather than a request: run no checker on the ' +
    'strength of it. Leave the run to the developer, who asks for it by name. ' +
    '`LOCAL_VERIFYING_GATE_MODE=off` silences this gate.',
} as const satisfies Record<LocalVerifyingGatePosture, string>;

/**
 * Builds the finding a gated push carries.
 *
 * @param {string} reason Why the recorded mark does not cover this push.
 * @param {LocalVerifyingGatePosture} posture Whether the push is held or let through.
 *
 * @returns {string} The text the hook emits.
 */
export const findingFor = (reason: string, posture: LocalVerifyingGatePosture): string =>
  `${reason} ${FindingClosings[posture]}`;

const NamedGapLimit = 5;

/**
 * Composes the reason a push carries when the mark covering it names what its run left unverified.
 *
 * A mark's gaps run to one entry per check that has not passed, and a scoped run over a wide change
 * leaves dozens, so the reason names the first few and counts the rest rather than burying the
 * finding.
 *
 * @param {readonly string[]} gaps The gaps the mark names.
 *
 * @returns {string} The reason, ahead of the posture's closing.
 */
export const gapsReason = (gaps: readonly string[]): string => {
  const named = gaps.slice(0, NamedGapLimit).join('; ');
  const unnamed = gaps.length - NamedGapLimit;
  const rest = unnamed > 0 ? `; and ${String(unnamed)} more` : '';
  return (
    `The last local-verifying run over this tree left ${String(gaps.length)} gap(s): ` +
    `${named}${rest}.`
  );
};

const outcomeFor = (reason: string, posture: LocalVerifyingGatePosture): PreToolUseOutput => {
  const finding = findingFor(reason, posture);
  return posture === LocalVerifyingGatePosture.Deny ? denial(finding) : advice(finding);
};

type GateFinding =
  | { readonly note: null | string; readonly reason: string }
  | { readonly note: string; readonly reason?: never };

/**
 * Words a mark's left-to-CI checks as one note, each by its id and reason, or returns null where
 * the mark left none to CI.
 *
 * CI runs those checks, so they are named in their own wording rather than as gaps the run left
 * unverified.
 */
export const leftToCiNote = (leftToCi: LocalVerifyingMark['leftToCi']): null | string =>
  leftToCi.length === 0
    ? null
    : `Left to CI: ${leftToCi.map(entry => `${entry.id} (${entry.reason})`).join('; ')}.`;

const JudgmentCallLabels = {
  [JudgmentCallKind.NamedSpecs]: 'Run over named specs on judgment',
  [JudgmentCallKind.Waived]: 'Waived on judgment',
} as const satisfies Record<JudgmentCallKind, string>;

const judgmentSentenceOf = (
  label: string,
  entries: LocalVerifyingMark['judgmentCalls'],
): string[] =>
  entries.length === 0
    ? []
    : [`${label}: ${entries.map(entry => `${entry.id} (${entry.reason})`).join('; ')}.`];

/**
 * Words a mark's judgment calls as one note, with a labelled sentence for each kind of call the
 * mark records and each call named by its id and reason, or returns null where the mark records
 * none.
 */
export const judgmentCallsNote = (
  judgmentCalls: LocalVerifyingMark['judgmentCalls'],
): null | string => {
  const sentences = JudgmentCallKinds.flatMap(kind =>
    judgmentSentenceOf(
      JudgmentCallLabels[kind],
      judgmentCalls.filter(entry => entry.kind === kind),
    ),
  );
  return sentences.length === 0 ? null : sentences.join(' ');
};

interface FindingOfOptions extends GitInvocationsOptions {
  readonly posture: LocalVerifyingGatePosture;
}

const HoldsOnJudgmentCalls = {
  [LocalVerifyingGatePosture.Deny]: true,
  [LocalVerifyingGatePosture.Warn]: false,
} as const satisfies Record<LocalVerifyingGatePosture, boolean>;

const judgmentCallsReason = (note: string): string =>
  'The last local-verifying run over this tree rests on judgment calls, which no check backs: ' +
  `${note} \`run <id>\` on each replaces the call with a result.`;

const findingOf = (
  payload: unknown,
  { posture, ...options }: FindingOfOptions,
): GateFinding | null => {
  const parsed = PayloadSchema.safeParse(payload);
  if (!parsed.success || !isGitPush(parsed.data.tool_input.command, options)) {
    return null;
  }
  const checkoutRoot = checkoutRootOf(parsed.data.cwd);
  if (checkoutRoot === null) {
    return null;
  }
  const mark = readLocalVerifyingMark(checkoutRoot);
  if (mark === null) {
    return { note: null, reason: 'Nothing has recorded a local-verifying run for this checkout.' };
  }
  if (mark.since !== undefined && !markSinceReachesHead(checkoutRoot, mark)) {
    return {
      note: null,
      reason:
        `The last local-verifying run, recorded at ${mark.recordedAt}, covered the commits since ` +
        `${mark.since.slice(0, 9)}, and HEAD no longer descends from that commit.`,
    };
  }
  if (!markTreeCoversPush(checkoutRoot, mark)) {
    return {
      note: null,
      reason:
        `The last local-verifying run covered a different tree, recorded at ${mark.recordedAt}; ` +
        'the content has moved since.',
    };
  }
  const leftToCi = leftToCiNote(mark.leftToCi);
  const judgmentCalls = judgmentCallsNote(mark.judgmentCalls);
  const notes = [leftToCi, judgmentCalls].filter(entry => entry !== null);
  const note = notes.length === 0 ? null : notes.join(' ');
  if (mark.gaps.length > 0) {
    return { note, reason: gapsReason(mark.gaps) };
  }
  if (judgmentCalls !== null && HoldsOnJudgmentCalls[posture]) {
    return { note: leftToCi, reason: judgmentCallsReason(judgmentCalls) };
  }
  return note === null ? null : { note };
};

/**
 * Reports a `git push` whose content nothing has recorded as passing, so a branch reaches CI having
 * already passed the checks locally rather than using CI to discover them.
 *
 * The gate runs no checker, because a PreToolUse hook has seconds and the checks have minutes, so
 * it compares the content the push would send against the mark the last local-verifying run left.
 * Its default posture then lets an uncovered push through with a report rather than blocking it,
 * since a deliberate work-in-progress push is the common case and a hook cannot see the intent.
 */
export const hook: Hook = (payload, context) => {
  if (context.mode === 'off') {
    return null;
  }
  const posture =
    context.mode === LocalVerifyingGatePosture.Deny
      ? LocalVerifyingGatePosture.Deny
      : LocalVerifyingGatePosture.Warn;
  const finding = findingOf(payload, { cwd: context.cwd, posture });
  if (finding === null) {
    return null;
  }
  if (finding.reason === undefined) {
    return advice(finding.note);
  }
  return outcomeFor(
    finding.note === null ? finding.reason : `${finding.reason} ${finding.note}`,
    posture,
  );
};
