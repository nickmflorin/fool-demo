import { messageOf } from '@larder/node-lib/errors';
import { stdout } from '@larder/node-lib/output/stdout';
import type { Hook, PreToolUseOutput } from '@tooling/lib/claude-hooks';
import { advice, approvalPrompt, denial, field, stringField } from '@tooling/lib/claude-hooks';
import { statementsOf } from '@tooling/lib/shell';
import { RootScopeCheck } from '@tooling/monorepo/config/checks';

import { movedRootScopeInputAt } from '../../../checks/index.mts';

/**
 * Defines one Bash call the hook is asked about.
 */
export interface NarrowLintQuestion {
  readonly command: string;
  /**
   * The directory the command runs in, whose branch decides whether a root-scope lint is steered to
   * the cached run.
   */
  readonly cwd: string;
  /**
   * The configured mode: `off` never reaches this far, `deny` blocks a flagged command, and every
   * other value lets it through with the advice attached.
   */
  readonly mode: string;
}

const BroadCheckScripts =
  '(lint|lint:errors|lint:root|lint:root:errors|' +
  'eslint|eslint:root|eslint:errors|eslint:root:errors)';

const BroadFixScripts = '(format|eslint:format|eslint:root:format)';

const AnyBroadScript = `(${BroadCheckScripts}|${BroadFixScripts})`;

const EslintPrefix = String.raw`(yarn\s+exec\s+|npx\s+|yarn\s+--cwd\s+\S+\s+)?`;

/**
 * Defines the arguments a pathless ESLint call may carry: flags and `.`, in any order, both of
 * which mean "everything" once no real path follows.
 */
const PathlessArgs = String.raw`(\s+(-\S+|\.))*`;

const RootScopeSegment = new RegExp(
  String.raw`^\s*yarn\s+(lint:root|lint:root:errors|eslint:root|eslint:root:errors)(\s|$)`,
);

const EscapeToken = /# full-lint-ok\s*$/;

const CompoundSeparator = /(&&|;|\||\$\()/;

const AskReason =
  "Explicit '# full-lint-ok' on a full-scope lint. Approve only if the whole-workspace run is " +
  'what was asked for — it takes minutes and emits nothing while it works.';

/**
 * Defines the sentence a denial of a compound command opens with.
 *
 * A permission decision applies to the whole Bash call, so one flagged segment stops every other
 * segment and nothing runs at all. Left unsaid, that has been read as the separator having failed,
 * and the surviving parts re-run as separate calls, which hit this hook again and cost a turn.
 */
const CompoundNote =
  'Blocked the WHOLE Bash call: a compound command is decided as one unit, so one flagged ' +
  'segment stops every segment and NOTHING ran. The separator and the shell are fine — do not ' +
  're-run the surviving parts as separate Bash calls, they hit this same hook. Reissue the ' +
  'flagged part with the narrow variant named next and leave the rest of the chain as it was. ';

interface BroadLintShape {
  readonly pattern: RegExp;
  readonly reason: string;
}

/**
 * Defines the full-scope shapes, in the order they are tested; the first a segment matches decides.
 */
const BroadLintShapes: readonly BroadLintShape[] = [
  {
    pattern: new RegExp(String.raw`^\s*yarn\s+${BroadFixScripts}(\s|$)`),
    reason:
      "'yarn format' / 'yarn eslint:format' run the full type-aware fixer across every " +
      "workspace. Use 'yarn eslint:format:changed' for this branch's files, or 'yarn " +
      "eslint:root:format:fast' or 'yarn workspace <w> eslint:format:fast' — the cached " +
      "format-only fixer — plus 'yarn prettier:format:changed' when Prettier should also run, or " +
      "scope 'eslint --fix' to explicit files. Append '# full-lint-ok' if the whole-repo fixer " +
      'is what was asked for.',
  },
  {
    pattern: new RegExp(String.raw`^\s*yarn\s+${BroadCheckScripts}(\s|$)`),
    reason:
      "'yarn <script>' fans the full type-aware lint across every workspace — minutes of " +
      'wall-clock with no output, which reads as a hung session. Use mcp__eslint__lint-files for ' +
      "specific files, 'yarn eslint:changed' for this branch's file set, or 'yarn eslint:cached' " +
      "once the config is stable. Append '# full-lint-ok' if the whole-repo run is what was " +
      'asked for.',
  },
  {
    pattern: new RegExp(String.raw`^\s*yarn\s+workspace\s+\S+\s+${BroadFixScripts}(\s|$)`),
    reason:
      "'yarn workspace <w> eslint:format' (and the 'format' script wrapping it) runs the full " +
      "type-aware fixer over the workspace. Use 'yarn workspace <w> eslint:format:changed' for " +
      "this branch's files, or 'yarn workspace <w> eslint:format:fast' — with '--type-aware' " +
      "only when a type-aware fix is genuinely needed — plus 'prettier:format:changed' when " +
      "Prettier should also run, or scope 'eslint --fix' to explicit files. Append '# " +
      "full-lint-ok' if the full fixer is what was asked for.",
  },
  {
    pattern: new RegExp(String.raw`^\s*yarn\s+workspace\s+\S+\s+${BroadCheckScripts}(\s|$)`),
    reason:
      "'yarn workspace <w> <script>' builds a type program over the entire workspace before " +
      "reporting anything. Use mcp__eslint__lint-files for the files you changed, or 'yarn " +
      "workspace <w> eslint:changed' / 'eslint:cached'. Append '# full-lint-ok' if the full " +
      'workspace run is what was asked for.',
  },
  {
    pattern: new RegExp(
      String.raw`^\s*yarn\s+workspaces\s+foreach\s+.*\srun\s+${AnyBroadScript}(\s|$)`,
    ),
    reason:
      "'yarn workspaces foreach … run <script>' is the whole-repo fan-out. Use " +
      "mcp__eslint__lint-files, 'eslint:changed', or 'eslint:cached' — or 'eslint:format:fast' " +
      "when the intent is fixing. Append '# full-lint-ok' if that run is what was asked for.",
  },
  {
    pattern: new RegExp(
      String.raw`^\s*${EslintPrefix}eslint${PathlessArgs}\s+--fix${PathlessArgs}\s*$`,
    ),
    reason:
      "A pathless 'eslint --fix' rewrites the whole tree through the full type-aware config. Use " +
      "'yarn workspace <w> eslint:format:fast' — the cached format-only fixer — or pass the " +
      "specific files to fix. Append '# full-lint-ok' if the full run is what was asked for.",
  },
  {
    pattern: new RegExp(String.raw`^\s*${EslintPrefix}eslint${PathlessArgs}\s*$`),
    reason:
      "A bare 'eslint' / 'eslint .' lints the whole tree. Pass the specific files instead, or " +
      "use mcp__eslint__lint-files. Append '# full-lint-ok' if the full run is what was asked for.",
  },
];

/**
 * Answers what root lint input the branch at a directory moved.
 *
 * @returns {string | null}
 *   A phrase naming what moved, or null when it moved none or the question could not be answered.
 */
const movedRootLintInput = (cwd: string): null | string => {
  try {
    return movedRootScopeInputAt({ check: RootScopeCheck.Lint, cwd });
  } catch (error) {
    stdout.warn(`The prefer-narrow-lint hook could not read the root scope: ${messageOf(error)}`);
    return null;
  }
};

const rootScopeSteer = (moved: string): string =>
  `This branch moved a root lint input (${moved}), so the whole-repository root lint is the ` +
  "answer being asked for — CI's static job runs it at that scope — but not uncached. Run " +
  "'yarn eslint:root:cached --quiet' for the errors CI fails on, adding 'yarn prettier:root' for " +
  "the format half of 'lint:root': the first run after the configuration changed lints every " +
  "root file, and each run after it re-lints only what changed. Append '# full-lint-ok' if the " +
  'uncached run is what was asked for.';

/**
 * Decides what the hook answers for one Bash call, or returns null when the call passes silently.
 */
export const answerFor = ({ command, cwd, mode }: NarrowLintQuestion): null | PreToolUseOutput => {
  const segments = statementsOf(command);
  const moved = segments.some(segment => RootScopeSegment.test(segment))
    ? movedRootLintInput(cwd)
    : null;
  const flagged =
    moved === null
      ? BroadLintShapes.find(shape => segments.some(segment => shape.pattern.test(segment)))
      : { reason: rootScopeSteer(moved) };
  if (flagged !== undefined) {
    if (command.split('\n').some(line => EscapeToken.test(line))) {
      return approvalPrompt(AskReason);
    }
    if (mode === 'deny') {
      return denial(
        CompoundSeparator.test(command) ? `${CompoundNote}${flagged.reason}` : flagged.reason,
      );
    }
    return advice(flagged.reason);
  }
  return null;
};

/**
 * Steers an agent's ESLint invocations in a Bash call to the narrow variants, by the registry mode:
 * `off` answers nothing, `deny` blocks a flagged command, and any other value advises.
 *
 * A full-scope lint script builds a type-aware program over a whole workspace before it reports
 * anything (minutes of wall-clock with no output, which reads as a hung session), while
 * `mcp__eslint__lint-files`, `eslint:changed`, `eslint:cached` and `eslint:format:fast` cover every
 * case an agent needs. On a branch that moved a root lint input, an uncached root-scope lint is
 * steered to `eslint:root:cached` instead: CI's `static` job runs `yarn eslint:root` over every
 * file outside the workspaces, so only a full-scope run can see what such a branch breaks, and the
 * cached one pays the full run once.
 */
export const hook: Hook = (payload, context) => {
  if (context.mode === 'off') {
    return null;
  }
  const command = stringField(field(payload, 'tool_input'), 'command') ?? '';
  if (command === '') {
    return null;
  }
  return answerFor({ command, cwd: context.cwd, mode: context.mode });
};
