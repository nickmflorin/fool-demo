import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { messageOf } from '@larder/node-lib/errors';
import { stdout } from '@larder/node-lib/output/stdout';
import { createsGitHubIssue, writesGitHubBody } from '@tooling/github/api';
import { GitClient } from '@tooling/github/client';
import { GitInvocation } from '@tooling/github/git';
import type { Hook, HookContext } from '@tooling/lib/claude-hooks';
import {
  advice,
  arrayField,
  denial,
  field,
  settingOr,
  stringField,
} from '@tooling/lib/claude-hooks';
import { ShellCommand } from '@tooling/lib/shell';
import { GitHubTool, GitHubToolGroup } from '@tooling/monorepo/config/github-tools';
import type { ReminderSubject } from '@tooling/monorepo/config/rules';
import { ReminderRuleIds } from '@tooling/monorepo/config/rules';
import { RuleStem } from '@tooling/monorepo/model';
import {
  isGitHubToolIn,
  PullRequestCall,
  pullRequestCallOf,
} from '@tooling/monorepo/model/github/tool-calls';

import { claimOnce } from '../../../sessions/index.mts';

/**
 * Defines the library file each subject's reminder sends the agent to read, as a path from the
 * repository root.
 */
const ReminderRules = {
  eslint: RuleStem.of(ReminderRuleIds.eslint).paths.library,
  'integration-branch': RuleStem.of(ReminderRuleIds['integration-branch']).paths.library,
  'pr-descriptions': RuleStem.of(ReminderRuleIds['pr-descriptions']).paths.library,
  questions: RuleStem.of(ReminderRuleIds.questions).paths.library,
  'single-version': RuleStem.of(ReminderRuleIds['single-version']).paths.library,
  testing: RuleStem.of(ReminderRuleIds.testing).paths.library,
  'tool-selection': RuleStem.of(ReminderRuleIds['tool-selection']).paths.library,
  'trial-merge': RuleStem.of(ReminderRuleIds['trial-merge']).paths.library,
  verification: RuleStem.of(ReminderRuleIds.verification).paths.library,
  'work-attribution': RuleStem.of(ReminderRuleIds['work-attribution']).paths.library,
} as const satisfies Record<ReminderSubject, string>;

/**
 * Defines the reminder each subject injects.
 */
export const Reminders: Record<ReminderSubject, string> = {
  eslint:
    `BINDING: this adds an eslint-disable. Read ${ReminderRules.eslint} IN FULL before disabling ` +
    'any rule.',
  'integration-branch':
    `BINDING: this opens a PR. Read ${ReminderRules['integration-branch']} first (find the ` +
    'active integration branch again now: fetch origin with --prune, list origin/integration/*, ' +
    'and check each listed branch for an open or draft pull request and for who opened its pull ' +
    "request into main; where one of the developer's own is active the pull request targets it, " +
    "never main, and another developer's branch only where the request names it).",
  'pr-descriptions':
    `BINDING: this writes prose GitHub renders. Read ${ReminderRules['pr-descriptions']} first ` +
    '(never hard-wrap a PR, issue or review body; one line per paragraph and bullet, and stage ' +
    'any body file outside the tree Prettier formats; before pushing, tick the Done When items ' +
    "of a committed plan that the push completes; after a push, read the open pull request's " +
    'body against what the push changed and correct what it made false).',
  questions:
    `BINDING: this asks the developer a question. Read ${ReminderRules.questions} first (ask ` +
    'only what is theirs to decide: never a verdict a rule already gave, a point the request ' +
    'settled, a choice one option clearly wins, or permission to proceed; an answer is the ' +
    'instruction).',
  'single-version':
    `BINDING: this touches dependency declarations. Read ${ReminderRules['single-version']} ` +
    'first (shared external deps live once in the .yarnrc.yml catalog: as catalog:, internal ' +
    'packages as workspace:*; run yarn constraints after any dependency change).',
  testing:
    `BINDING: this touches a test file. If the auto-attached testing rule has not appeared, read ` +
    `${ReminderRules.testing} IN FULL before writing tests this session (one spec file per ` +
    'tested unit, named after it; it.each tables; no blank line before the first expect).',
  'tool-selection':
    `REMINDER: searching this session. ${ReminderRules['tool-selection']} sets the search tools: ` +
    'rg honors .gitignore and skips hidden files, so pass -uuu to reach node_modules or dist, ' +
    'git grep searches tracked files only, hidden ones included, and rg is a Claude Code shell ' +
    'function rather than a binary, so it must never be written into a committed script, a CI ' +
    'step or a git hook.',
  'trial-merge':
    `BINDING: this rebases or opens a PR. Read ${ReminderRules['trial-merge']} first (detect ` +
    'conflicts with `git merge-tree --write-tree`, which never touches the checkout, surface the ' +
    "list rather than resolving unasked, and never drop the branch's own change for the base's " +
    'side: a hunk both sides rewrote goes to the developer).',
  verification:
    `BINDING: this runs a checker. Read ${ReminderRules.verification} first — the compiler, the ` +
    'linter and the test suites never run on your own initiative, and an explicit request covers ' +
    'only the request it was made in. Prettier on the changed files is the one exception.',
  'work-attribution':
    `BINDING: this attaches work to a deliverable. Read ${ReminderRules['work-attribution']} ` +
    'first (every PR links an issue and every issue carries a milestone; the conventional commit ' +
    'type states what the change did, not how large it felt).',
};

const PullRequestHolds = {
  [PullRequestCall.Create]: [
    'work-attribution',
    'trial-merge',
    'integration-branch',
    'pr-descriptions',
  ],
  [PullRequestCall.Edit]: ['work-attribution', 'pr-descriptions'],
} as const satisfies Record<PullRequestCall, readonly ReminderSubject[]>;

/**
 * Defines what a statement that runs a checker opens with: the checker itself, run directly or
 * through yarn in the workspace-scoped form that is the common one.
 *
 * It is read at the head of a statement and nowhere else. A path or an argument that merely names a
 * checker, such as `tooling/eslint/` or a search for `typecheck`, runs nothing.
 */
const CheckerScripts = 'typecheck|test|lint|eslint|coverage';

const CheckerBinaries = 'eslint|tsc|vitest|playwright|cspell';

const CheckerHead = new RegExp(
  '^(?:' +
    [
      String.raw`yarn\s+(?:workspaces?\s+\S+\s+)*(?:run\s+)?(?:${CheckerScripts})\S*`,
      String.raw`yarn\s+workspaces\s+foreach\b[^\n]*?\s(?:run\s+)?(?:${CheckerScripts})\S*`,
      String.raw`yarn\s+(?:workspace\s+\S+\s+)?(?:exec\s+)?(?:${CheckerBinaries})\b`,
      String.raw`yarn\s+dictionary:check\b`,
      String.raw`(?:npx\s+)?(?:${CheckerBinaries}|pytest)\b`,
      String.raw`(?:python3?\s+-m|uv\s+run|poetry\s+run)\s+pytest\b`,
      String.raw`go\s+test\b`,
    ].join('|') +
    ')',
);

const StatementBreak = /\n|;|&&|\|\||\|/;

const EnvironmentPrefix = /^(?:(?:[A-Za-z_][A-Za-z0-9_]*=\S*|time|exec)\s+)+/;

const runsChecker = (command: string): boolean =>
  command
    .split(StatementBreak)
    .map(statement => statement.trim().replace(EnvironmentPrefix, ''))
    .some(statement => CheckerHead.test(statement));

const SpecFileName = /\.(test|spec)\./;

const CodeFileName = /\.[cm]?[jt]sx?$/;

const EslintDirectiveComment = /(?:\/\/|\/\*)\s*eslint-disable/;

const DependencyManifestPath = /(^|\/)(package\.json|yarn\.lock|\.yarnrc\.yml)$/;

const includesAny = (text: string, needles: readonly string[]): boolean =>
  needles.some(needle => text.includes(needle));

/**
 * Describes the parts of one tool call the subjects and the holds are read from.
 */
export interface ReminderCall {
  /**
   * The written text the call carries: an edit's new text, a file's content, a command and a body,
   * joined, with every edit of a MultiEdit batch included.
   */
  readonly body: string;
  /**
   * The directory the hook ran in, which every shell run of the call resolves against.
   */
  readonly cwd: string;
  readonly file: string;
  /**
   * The call's `tool_input.body` alone, whose presence says an MCP call writes prose.
   */
  readonly proseBody: string;
  /**
   * The kind of pull request call the call makes, or null where it makes none.
   */
  readonly pullRequest: null | PullRequestCall;
  readonly tool: string;
}

interface ReminderCallOptions {
  readonly cwd: string;
}

interface SentinelScope {
  readonly directory: string;
  readonly session: string;
}

const githubCommandSubjectsOf = ({ body, cwd, pullRequest }: ReminderCall): ReminderSubject[] => {
  const runs = ShellCommand.parse(body).runs({ cwd });
  const gitSubcommands = new Set(
    GitInvocation.allIn(body, { cwd }).map(invocation => invocation.subcommand),
  );
  const createsPullRequest = pullRequest === PullRequestCall.Create;
  return (
    [
      [
        'pr-descriptions',
        pullRequest !== null ||
          gitSubcommands.has('push') ||
          runs.some(run => writesGitHubBody(run, body)),
      ],
      [
        'work-attribution',
        createsPullRequest || gitSubcommands.has('commit') || runs.some(createsGitHubIssue),
      ],
      ['trial-merge', createsPullRequest || gitSubcommands.has('rebase')],
      ['integration-branch', createsPullRequest],
    ] as const
  ).flatMap(([subject, raised]) => (raised ? [subject] : []));
};

/**
 * Returns the subjects a GitHub MCP call raises. A writing tool carries its prose in `body`, so a
 * reaction-only call or a bare approval writes nothing to wrap; attribution, conflict detection and
 * the choice of base bind at creation whatever carries the body.
 *
 * @param {ReminderCall} call The MCP call, read for its tool and its prose body.
 *
 * @returns {ReminderSubject[]} The subjects, in order.
 */
const githubToolSubjectsOf = ({ proseBody, tool }: ReminderCall): ReminderSubject[] => {
  const subjects: ReminderSubject[] = [];
  if (isGitHubToolIn(tool, GitHubToolGroup.ProseWrite) && proseBody !== '') {
    subjects.push('pr-descriptions');
  }
  if (isGitHubToolIn(tool, GitHubToolGroup.PullRequestCreate) || tool === GitHubTool.IssueWrite) {
    subjects.push('work-attribution');
  }
  if (isGitHubToolIn(tool, GitHubToolGroup.PullRequestCreate)) {
    subjects.push('trial-merge', 'integration-branch');
  }
  return subjects;
};

/**
 * Returns every subject one call raises, in the order their reminders are written. A call can be
 * governed by several rules, so a spec edit adding a lint suppression raises both the testing and
 * the eslint subject.
 *
 * The eslint subject is raised only for a JavaScript or TypeScript file whose text holds a line or
 * block comment starting with `eslint-disable`. The bare word in prose, a string or a shell command
 * raises nothing, because a hand-run audit measured each such false positive at 5.3k tokens.
 *
 * @param {ReminderCall} call The tool call, read for its file, its body and its tool.
 *
 * @returns {ReminderSubject[]} The subjects, a subject possibly repeated.
 */
export const subjectsOf = (call: ReminderCall): ReminderSubject[] => {
  const isBash = call.tool === 'Bash';
  const subjects: ReminderSubject[] = [];
  if (SpecFileName.test(call.file)) {
    subjects.push('testing');
  }
  if (DependencyManifestPath.test(call.file)) {
    subjects.push('single-version');
  }
  if (CodeFileName.test(call.file) && EslintDirectiveComment.test(call.body)) {
    subjects.push('eslint');
  }
  if (isBash) {
    subjects.push(...githubCommandSubjectsOf(call));
  }
  subjects.push(...githubToolSubjectsOf(call));
  if (call.tool === 'AskUserQuestion') {
    subjects.push('questions');
  }
  if (isBash && runsChecker(call.body)) {
    subjects.push('verification');
  }
  if (isBash && includesAny(call.body, ['rg ', 'git grep', 'find '])) {
    subjects.push('tool-selection');
  }
  if (
    isBash &&
    includesAny(call.body, [
      'yarn add',
      'yarn remove',
      'yarn up',
      'npm install',
      'npm i ',
      'npm uninstall',
    ])
  ) {
    subjects.push('single-version');
  }
  return subjects;
};

/**
 * Reads the parts of a call the subjects are drawn from.
 *
 * @param {unknown} payload The parsed payload.
 * @param {ReminderCallOptions} options The directory the hook ran in.
 *
 * @returns {ReminderCall} The parts of the call the subjects and the holds are read from.
 */
const reminderCallOf = (payload: unknown, { cwd }: ReminderCallOptions): ReminderCall => {
  const toolInput = field(payload, 'tool_input');
  const text = (key: string): string => stringField(toolInput, key) ?? '';
  const edits = arrayField(toolInput, 'edits').map(edit => stringField(edit, 'new_string') ?? '');
  return {
    body: [
      text('new_string'),
      text('content'),
      text('command'),
      text('body'),
      edits.join(' '),
    ].join(' '),
    cwd,
    file: stringField(toolInput, 'file_path') ?? '',
    proseBody: text('body'),
    pullRequest: pullRequestCallOf(payload),
    tool: stringField(payload, 'tool_name') ?? '',
  };
};

/**
 * Records that a subject was named, reporting rather than raising a failure: the reminder is still
 * worth giving, and it repeats on the next call rather than being lost.
 *
 * @param {string} sentinel The sentinel's path.
 *
 * @returns {boolean} Whether the sentinel was written.
 */
const recordReminder = (sentinel: string): boolean => {
  try {
    mkdirSync(dirname(sentinel), { recursive: true });
    writeFileSync(sentinel, '');
  } catch (error) {
    stdout.warn(`The rule-reminder hook could not record ${sentinel}: ${messageOf(error)}`);
    return false;
  }
  return true;
};

type SentinelClaim = 'claimed' | 'failed' | 'taken';

const claimHold = (
  subject: ReminderSubject,
  { directory, session }: SentinelScope,
): SentinelClaim => {
  try {
    return claimOnce(`hold-${subject}`, { sessionId: session, stateDir: directory })
      ? 'claimed'
      : 'taken';
  } catch (error) {
    stdout.warn(`The rule-reminder hook could not record ${subject} as held: ${messageOf(error)}`);
    return 'failed';
  }
};

/**
 * Lists the subjects a call is held on until their rules have been shown.
 */
export const heldSubjectsOf = ({ pullRequest, tool }: ReminderCall): readonly ReminderSubject[] => {
  if (tool === 'AskUserQuestion') {
    return ['questions'];
  }
  return pullRequest === null ? [] : PullRequestHolds[pullRequest];
};

const reminderSentinelOf = (
  subject: ReminderSubject,
  { directory, session }: SentinelScope,
): string => join(directory, `${session}-${subject}`);

const holdSentinelOf = (subject: ReminderSubject, { directory, session }: SentinelScope): string =>
  join(directory, `${session}-hold-${subject}`);

const integrationBranchParagraphOf = (checkoutRoot: string): string => {
  const branches = GitClient.at({ cwd: checkoutRoot }).getIntegrationBranches();
  return branches.length === 0
    ? "No integration branch was listed at this checkout's last fetch. Fetch with --prune " +
        "before choosing this pull request's base."
    : `Integration branches origin listed at this checkout's last fetch: ${branches.join(', ')}. ` +
        'Fetch with --prune and check each for an open or draft pull request and for who opened ' +
        "its pull request into main before choosing this pull request's base; only the " +
        "developer's own is a default base.";
};

const holdReasonOf = async (
  subjects: readonly ReminderSubject[],
  { checkoutRoot }: Pick<HookContext, 'checkoutRoot'>,
): Promise<string> => {
  const { Repository } = await import('@tooling/monorepo/model');
  const repository = Repository.at(checkoutRoot);
  const names = subjects.map(subject => `${basename(ReminderRuleIds[subject])}.md`);
  return [
    `rule-reminder: this call is governed by ${names.join(', ')}, shown once per session. Bring ` +
      'the call into line with what follows, then issue it again:\n\n' +
      subjects.map(subject => repository.rule(ReminderRuleIds[subject]).holdText).join('\n\n'),
    ...(subjects.includes('integration-branch')
      ? [integrationBranchParagraphOf(checkoutRoot)]
      : []),
  ].join('\n\n');
};

/**
 * Answers a call with the reminder for every subject it raises that was not already named this
 * session, except the `pr-descriptions` reminder on a `git push`, which is given on every push, and
 * holds a session's first pull request create, its first update carrying a body, and
 * its first question to the developer, on the rules each is held on.
 *
 * The mode moves the hold alone: `deny` denies the held call, `warn` gives the same text as advice,
 * and `off` skips the hold, while the reminders run in every mode.
 *
 * The harness delivers a `PreToolUse` hook's advice beside the result of a call that has already
 * run, so only a denial reaches the model before a pull request body is posted, and a reminder due
 * on a held call is folded into that denial rather than given as advice the model may never see.
 *
 * Two pull request calls in one turn can both pass the existence check before either writes, so
 * each hold sentinel is claimed by exclusive creation, and a call that loses the claim still denies
 * with the same reason. Where a claim fails for any other reason, every sentinel the call wrote is
 * removed and the call answers as though nothing were held, so a rule the model never saw is not
 * marked as shown for the session.
 */
export const hook: Hook = async (payload, { checkoutRoot, cwd, mode, session }) => {
  if (stringField(payload, 'session_id') === '') {
    return null;
  }
  const scope: SentinelScope = {
    directory: settingOr(process.env.RULE_REMINDER_STATE_DIR, '/tmp/claude-rule-reminders'),
    session,
  };
  const call = reminderCallOf(payload, { cwd });
  const due =
    mode === 'off'
      ? []
      : heldSubjectsOf(call).filter(
          subject =>
            existsSync(join(checkoutRoot, ReminderRules[subject])) &&
            !existsSync(holdSentinelOf(subject, scope)),
        );
  const reason = due.length === 0 ? '' : await holdReasonOf(due, { checkoutRoot });
  const claims = due.map(subject => ({
    claim: claimHold(subject, scope),
    subject,
  }));
  const isClaimFailed = claims.some(({ claim }) => claim === 'failed');
  if (isClaimFailed) {
    for (const { claim, subject } of claims) {
      if (claim === 'claimed') {
        rmSync(holdSentinelOf(subject, scope), { force: true });
      }
    }
  }
  const held = isClaimFailed ? [] : due;
  for (const subject of held) {
    recordReminder(reminderSentinelOf(subject, scope));
  }
  const reminders: string[] = [];
  const isPush =
    call.tool === 'Bash' &&
    GitInvocation.allIn(call.body, { cwd }).some(invocation => invocation.subcommand === 'push');
  for (const subject of subjectsOf(call)) {
    if (subject === 'pr-descriptions' && isPush) {
      if (!held.includes(subject)) {
        reminders.push(Reminders[subject]);
      }
      continue;
    }
    const sentinel = reminderSentinelOf(subject, scope);
    if (!existsSync(sentinel)) {
      recordReminder(sentinel);
      reminders.push(Reminders[subject]);
    }
  }
  if (held.length === 0) {
    return reminders.length === 0 ? null : advice(reminders.join(' '));
  }
  const answer = [reason, ...reminders].join('\n\n');
  return mode === 'warn' ? advice(answer) : denial(answer);
};
