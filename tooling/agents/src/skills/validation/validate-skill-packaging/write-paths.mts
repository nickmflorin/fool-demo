import type { SkillUpstream } from '@tooling/monorepo/model';

/**
 * Defines the invocations that publish something to a pull request the moment they run: submitting
 * a review, approving, requesting changes, merging, closing.
 *
 * A skill may document them, and the pr-reviewing skill has to, but never as an instruction a
 * reader could follow without first meeting a gate.
 */
const WritePathInvocations: readonly RegExp[] = [
  /gh pr review\b/,
  /gh pr merge\b/,
  /gh pr close\b/,
  /--approve(?![\w-])/,
  /--request-changes\b/,
  /\bAPPROVE\b/,
  /\bREQUEST_CHANGES\b/,
];

/**
 * Defines the words that make a line a prohibition or a gate rather than an instruction.
 *
 * Deliberately broad: the check exists to catch an ungated imperative, not to police how the gate
 * is phrased.
 */
const GateMarkers =
  /\b(never|not|no|only (when|on|after|with|once)|unless|explicit(ly)?|asked|permission|approval|disallow(ed)?|forbidden|prohibited|must not|cannot)\b/i;

/**
 * Defines how far above an invocation the gate may sit, enough to reach the line introducing a
 * fence.
 */
const GateWindow = 8;

/**
 * Rejects a write-path invocation that no nearby line gates.
 *
 * A skill that reaches GitHub must never carry a publishing command as a bare instruction: the
 * guarantee that a review is drafted rather than submitted is the whole posture of
 * `docs/wiki/practices/workflow/code-review.md`, and prose alone cannot hold it.
 *
 * A pass is a tripwire that did not trip, never a proof that an invocation is gated.
 * {@link GateMarkers} is deliberately broad and the window is eight lines, so an unrelated "not"
 * standing near an invocation satisfies it. That false negative is the accepted price of a check
 * that catches an ungated imperative without policing how a real gate is phrased, so read a clean
 * run as "no bare imperative was found" and nothing stronger.
 *
 * @param {string} path The file's path relative to the repository root.
 * @param {string} contents The file's full text.
 * @param {null | SkillUpstream} [upstream]
 *   The upstream the skill is vendored from, which the error names so a re-sync failure names the
 *   pin it came in on.
 *
 * @returns {string[]} One error per ungated invocation; empty when every one of them is gated.
 */
export const validateWritePathGating = (
  path: string,
  contents: string,
  upstream: null | SkillUpstream = null,
): string[] => {
  const provenance =
    upstream === null
      ? ''
      : `. The file is vendored from ${upstream.repository} at ` +
        `${upstream.pinnedCommit.slice(0, 7)}, where the gate applies for the same reason it ` +
        'does anywhere — gate the content or record the deviation, never edit the vendored tree';
  const lines = contents.split('\n');
  return lines.flatMap((line, index) => {
    const invocation = WritePathInvocations.find(pattern => pattern.test(line));
    if (invocation === undefined) {
      return [];
    }
    const window = lines.slice(Math.max(0, index - GateWindow), index + 1);
    if (window.some(candidate => GateMarkers.test(candidate))) {
      return [];
    }
    return [
      `${path}:${index + 1}: a write-path invocation (${invocation.source}) with no prohibition ` +
        `or gate within ${GateWindow} lines above it — a publishing command must never read as a ` +
        `bare instruction${provenance}`,
    ];
  });
};
