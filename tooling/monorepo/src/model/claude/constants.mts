import { escapeRegExp } from '@tooling/lib/regexp';

import type { AgentFrontMatterSchema } from './schemas.mts';
import type { AgentSpendBudget } from '../../config/spend-budgets.mts';
import type { z } from 'zod';

import { SharedWorkspaceScriptCommands } from '../../config/monorepo.mts';
import { Paths } from '../../config/paths.mts';
import { AgentSpendBudgets } from '../../config/spend-budgets.mts';

const WorkspaceFixerScripts = Object.entries(SharedWorkspaceScriptCommands).flatMap(
  ([script, command]) => (/--(?:fix|write)\b|\bformat\b/.test(command) ? [script] : []),
);

/**
 * Defines the spend budget set for each agent type, keyed by the type's name.
 */
export const BudgetsByAgentType = new Map<string, AgentSpendBudget>(
  Object.entries(AgentSpendBudgets),
);

/**
 * Defines the file extension Claude Code gives a session transcript.
 */
export const TranscriptExtension = '.jsonl';

/**
 * Defines the key a transcript line carries a tool call's result under.
 */
export const ToolResultKey = 'toolUseResult';

/**
 * Defines the text that marks a transcript line as holding a tool call's result.
 */
export const ToolResultMarker = '"tool_result"';

/**
 * Defines the record types a transcript line carries as its `type`, spelled as the harness spells
 * them.
 *
 * Claude Code also writes `api-request-blob` records, which repeat a turn's content, and the set
 * leaves them out so that content is not counted twice.
 */
export const TranscriptRecordType = Object.freeze({
  ApiRequest: 'api-request',
  Assistant: 'assistant',
  Attachment: 'attachment',
  User: 'user',
} as const);
export type TranscriptRecordType = (typeof TranscriptRecordType)[keyof typeof TranscriptRecordType];

/**
 * Defines the record types on which a transcript carries the origin of a wake.
 */
export const WakeRecordTypes = [
  TranscriptRecordType.Attachment,
  TranscriptRecordType.User,
] as const satisfies readonly TranscriptRecordType[];
export type WakeRecordType = (typeof WakeRecordTypes)[number];

/**
 * Defines the time zone a transcript's timestamps are read in.
 */
export const TranscriptTimeZone = 'utc';

/**
 * Defines the kinds a transcript's user record or queued-command attachment carries as its
 * `origin.kind`, spelled as the harness spells them.
 */
export const TranscriptOriginKind = Object.freeze({
  Human: 'human',
  /**
   * The origin of a message another agent sent, a subagent's hand-back to the agent that launched
   * it included.
   */
  Peer: 'peer',
  TaskNotification: 'task-notification',
} as const);
export type TranscriptOriginKind = (typeof TranscriptOriginKind)[keyof typeof TranscriptOriginKind];

/**
 * Defines the origin kinds with which an agent can wake the context that launched it.
 */
export const OwnAgentOriginKinds = [
  TranscriptOriginKind.Peer,
  TranscriptOriginKind.TaskNotification,
] as const satisfies readonly TranscriptOriginKind[];
export type OwnAgentOriginKind = (typeof OwnAgentOriginKinds)[number];

/**
 * Defines the content block types of a transcript message that the model reads, spelled as the
 * harness spells them.
 */
export const ContentBlockType = Object.freeze({
  Text: 'text',
  ToolResult: 'tool_result',
  ToolUse: 'tool_use',
} as const);
export type ContentBlockType = (typeof ContentBlockType)[keyof typeof ContentBlockType];

/**
 * Defines the names a transcript's context takes where its agent type is unknown: the main session
 * and a subagent.
 */
export const ContextName = Object.freeze({ Main: 'main', Subagent: 'subagent' } as const);
export type ContextName = (typeof ContextName)[keyof typeof ContextName];

/**
 * Defines the tool names the transcript model reads calls of, spelled as the harness spells them.
 */
export const TranscriptToolName = Object.freeze({
  Agent: 'Agent',
  Read: 'Read',
  SubagentHandback: 'SubagentHandback',
  TaskStop: 'TaskStop',
  Yield: 'Yield',
} as const);
export type TranscriptToolName = (typeof TranscriptToolName)[keyof typeof TranscriptToolName];

/**
 * Defines the tools a context calls to end its turn and wait, spelled as the harness spells them.
 */
export const TurnEndingToolNames = [
  TranscriptToolName.SubagentHandback,
  TranscriptToolName.Yield,
] as const satisfies readonly TranscriptToolName[];
export type TurnEndingToolName = (typeof TurnEndingToolNames)[number];

/**
 * Defines the element in which a task notification names its finished task, capturing the task id.
 *
 * A task notification names the finished task only inside its text.
 */
export const TaskIdPattern = /<task-id>([^<]+)<\/task-id>/g;

/**
 * Defines the statuses an `Agent` call's result reports for a foreground and a background launch,
 * spelled as the harness spells them.
 *
 * Claude Code can run a launch in the background even where the call does not set
 * `run_in_background`, so only the result's status tells a background launch from a foreground
 * one.
 */
export const AgentLaunchStatus = Object.freeze({
  Background: 'async_launched',
  Foreground: 'completed',
} as const);
export type AgentLaunchStatus = (typeof AgentLaunchStatus)[keyof typeof AgentLaunchStatus];

/**
 * Defines the openings of the text blocks the harness injects for a slash command.
 *
 * Of every block the harness injects into a user message, only a block with one of these openings
 * marks a command the developer typed.
 */
export const SlashCommandOpenings = Object.freeze(['<command-name>', '<command-message>'] as const);

/**
 * Defines the openings of the text blocks the harness injects into a user message.
 */
export const InjectedBlockOpenings = Object.freeze([
  '<system-reminder>',
  '<ide_',
  '<local-command-',
  ...SlashCommandOpenings,
  '<command-args>',
  '<task-notification>',
  '<bash-input>',
  '<bash-stdout>',
  '<bash-stderr>',
] as const);

/**
 * Defines the characters that carry a meaning in a regular expression, which escaping a literal
 * term prefixes.
 */
export const RegExpSpecialCharacters = /[.*+?^${}()|[\]\\]/g;

/**
 * Defines the directory name the rule library takes at either of its locations.
 */
export const RuleLibraryName = 'rule-library';

/**
 * Defines the rule library's path from the checkout root.
 */
export const RuleLibraryDirectory = Paths['rule-library'].path;

/**
 * Defines the rule library's path under the `.claude` directory, from the checkout root.
 *
 * Claude Code can show the library at this path as well as at {@link RuleLibraryDirectory}.
 */
export const MovedRuleLibraryDirectory = `${Paths.claude.path}/${RuleLibraryName}`;

/**
 * Defines the text {@link RuleLibraryDirectory} takes inside a longer path.
 */
export const RuleLibraryInfix = `/${RuleLibraryDirectory}/`;

/**
 * Defines the text {@link MovedRuleLibraryDirectory} takes inside a longer path.
 */
export const MovedRuleLibraryInfix = `/${MovedRuleLibraryDirectory}/`;

/**
 * Defines the source of a regular expression that matches the rule library's path at either of its
 * locations.
 */
export const RuleLibraryDirectoryPattern = `(?:${[MovedRuleLibraryDirectory, RuleLibraryDirectory]
  .map(directory => directory.replaceAll(RegExpSpecialCharacters, String.raw`\$&`))
  .join('|')})`;

/**
 * Defines the line Claude Code writes for a rule file it attaches to a context, capturing the
 * checkout root and the rule's stem.
 */
export const AttachmentPattern = new RegExp(
  String.raw`Contents of (\S+?)/${RuleLibraryDirectoryPattern}/(\S+?)\.md(?: \(|:)`,
  'g',
);

/**
 * Defines the opening of the block through which Claude Code reports that a background task ended.
 */
export const TaskNotificationMarker = '<task-notification>';

/**
 * Defines a task notification, capturing the tool-use id it names.
 *
 * Claude Code reports that a background call finished through a task notification naming its
 * tool-use id, except for a call that `TaskStop` stopped, which gets no notification.
 */
export const NotifiedToolUseId =
  /<task-notification>\s*(?:<task-id>[^<]*<\/task-id>\s*)?<tool-use-id>([^<]+)<\/tool-use-id>/g;

/**
 * Defines the result text of a background `Bash` call's start, capturing the task id it names.
 *
 * `TaskStop` names a task id rather than a tool-use id, and the start result's text is the only
 * place every successful background start surveyed carried that id.
 */
export const BackgroundStartTaskId = /^Command running in background with ID: (\w+)\./;

/**
 * Defines the sentence a call's result text ends on where Claude Code moved the command to the
 * background, capturing the task id it names.
 *
 * Some results name the task only in this sentence, and the command's earlier output can come
 * before it, so the pattern matches the last line alone.
 */
export const MovedToBackgroundTaskId =
  /(?:^|\n)Command (?:did not complete within its \S+ timeout and )?was moved to the background \(ID: (\w+)\)[^\n]*\n?$/;

/**
 * Defines the text that marks a transcript line as holding a `TaskStop` call.
 */
export const TaskStopMarker = `"name":"${TranscriptToolName.TaskStop}"`;

/**
 * Defines the names of the tools that enter and leave a worktree, spelled as the harness spells
 * them.
 */
export const WorktreeToolName = Object.freeze({
  Enter: 'EnterWorktree',
  Exit: 'ExitWorktree',
} as const);
export type WorktreeToolName = (typeof WorktreeToolName)[keyof typeof WorktreeToolName];

/**
 * Defines the name of the advisor tool, spelled as the harness spells it.
 */
export const AdvisorToolName = 'advisor';

/**
 * Defines the content block type of an advisor call, spelled as the harness spells it.
 */
export const AdvisorCallBlockType = 'server_tool_use';

/**
 * Defines the content block type of an advisor call's result, spelled as the harness spells it.
 */
export const AdvisorResultBlockType = 'advisor_tool_result';

/**
 * Defines the types of the iterations a message's usage records, spelled as the harness spells
 * them.
 */
export const IterationType = Object.freeze({
  AdvisorMessage: 'advisor_message',
  Message: 'message',
} as const);
export type IterationType = (typeof IterationType)[keyof typeof IterationType];

/**
 * Defines the attachment type of a command queued for a running context, spelled as the harness
 * spells it.
 */
export const QueuedCommandType = 'queued_command';

/**
 * Defines the bracketed reference a message's recipient may end on, as in `name [ref]`, with the
 * reference captured.
 */
export const RecipientRefSuffix = / \[([^\]]*)\]$/;

/**
 * Defines the model id of an assistant record Claude Code writes itself rather than receives from
 * the API.
 *
 * Claude Code records an API error, such as a rate limit, as an assistant record with this model
 * and a zeroed usage, so such a record holds no request the model served and no context it read.
 */
export const SyntheticModelId = '<synthetic>';

/**
 * Defines the key a transcript's user record carries the kind of a tool call's denial under,
 * spelled as the harness spells it.
 */
export const DenialKindKey = 'toolDenialKind';

/**
 * Defines the key under which a transcript's user record flags a denial as made before the call
 * ran, spelled as the harness spells it.
 */
export const DenialBeforeRunKey = 'toolDenialBeforeRun';

/**
 * Defines the denial kind Claude Code records when the developer rejects a tool call.
 *
 * Claude Code also records this kind for a call the developer stopped mid-run, so the kind alone
 * does not show that the call never ran.
 */
export const UserRejectedDenialKind = 'user-rejected';

/**
 * Defines the denial kinds Claude Code records only for a tool call that never ran.
 */
export const UnrunDenialKinds: ReadonlySet<string> = new Set([
  'automode-blocked',
  'automode-unavailable',
  'cancelled',
  'permission-rule',
]);

/**
 * Defines the opening of a shell statement that runs a read-only output filter.
 *
 * `sort` is left out because its `-o` writes a file, `uniq` because it writes its second operand,
 * and `tee` and `xargs` because they write files or run commands.
 */
export const OutputFilterStatement = /^\s*(?:cat|cut|grep|head|tail|wc|rg)(?:\s|$)/;

/**
 * Defines a character through which the shell can rewrite an argument: a quote, a `$`, a backslash,
 * a brace or a glob.
 *
 * Each can spell `--pre` in a form its pattern misses, such as `--{pre,pre}` or `$'\x2d\x2dpre'`.
 */
export const ShellExpansionCharacter = /["'$\\{*?[]/;

/**
 * Defines a ripgrep stage that reads another stage's output through a pipe.
 */
export const RipgrepStage = /\|\s*rg(?:\s|$)/;

/**
 * Defines ripgrep's `--pre` flag, in its `--pre cmd` and `--pre=cmd` forms.
 *
 * The flag runs a command on every file searched, so a statement carrying it can write anything.
 */
export const RipgrepPreprocessorFlag = /\s--pre(?:\s|=|$)/;

/**
 * Defines the opening of a shell statement that runs one of the repository's formatters or lint
 * fixers.
 *
 * A fixer rewrites a file's layout without authoring its content, though the rewrite moves the
 * file's modification time like any other write.
 */
export const RepositoryFixerStatement = new RegExp(
  [
    String.raw`^\s*yarn\s+(?:exec\s+prettier-write`,
    String.raw`workspace\s+\S+\s+(?:${WorkspaceFixerScripts.map(escapeRegExp).join('|')})`,
    String.raw`eslint:root:format`,
    String.raw`eslint:format`,
    String.raw`format)(?:\s|$)`,
  ].join('|'),
);

/**
 * Defines the shell operator that pipes one statement's output into the next, with the whitespace
 * after it.
 *
 * In shell syntax `|&` also pipes standard error and a newline after `|` continues the pipeline,
 * while neither half of `||` is a pipe.
 */
export const PipeOperator = /(?<!\|)\|(?!\|)&?\s*/g;

/**
 * Defines the backslash-newline that continues a shell line.
 *
 * The shell removes each one before it parses the command, so a statement may span several lines.
 */
export const LineContinuation = '\\\n';

/**
 * Defines the operators and the newline that end one shell statement and start the next, leaving
 * out the `&` of a redirection such as `2>&1`.
 */
export const StatementSeparator = /&&|\|\||[;\n]|(?<!>)&(?!>)/;

/**
 * Defines the hook names Claude Code records when a session's process starts, resumes or forks,
 * spelled as the harness spells them.
 *
 * A transcript line carrying one as its `attachment.hookName` records, as its top-level `cwd`, the
 * directory the process launched in. A fork is a new process launched in its own directory, and its
 * agents load from there.
 */
export const LaunchHookName = Object.freeze({
  Fork: 'SessionStart:fork',
  Resume: 'SessionStart:resume',
  Startup: 'SessionStart:startup',
} as const);
export type LaunchHookName = (typeof LaunchHookName)[keyof typeof LaunchHookName];

/**
 * Defines every {@link LaunchHookName} as a set.
 */
export const LaunchHookNames: ReadonlySet<string> = new Set(Object.values(LaunchHookName));

/**
 * Defines the ways a review agent's loaded definition differs from its current one.
 */
export const StaleReviewAgentKind = Object.freeze({
  /**
   * The loaded checkout holds no definition of the agent.
   */
  Absent: 'absent',
  /**
   * The definition differs in its body alone, which a prompt can carry to the running agent.
   */
  Instructions: 'instructions',
  /**
   * The definition differs in the frontmatter Claude Code registers the agent from, which a prompt
   * cannot change.
   */
  Registration: 'registration',
} as const);
export type StaleReviewAgentKind = (typeof StaleReviewAgentKind)[keyof typeof StaleReviewAgentKind];

/**
 * Defines the frontmatter keys of an agent definition that are left out of its registration.
 *
 * No key in the set changes the agent Claude Code runs once it has registered the agent: `color` is
 * display-only, so an edit to it alone never changes the registered agent.
 */
export const UnregisteredAgentFrontmatterKey = Object.freeze({
  Color: 'color',
  Description: 'description',
  Models: 'models',
} as const satisfies Record<string, keyof z.input<typeof AgentFrontMatterSchema>>);
export type UnregisteredAgentFrontmatterKey =
  (typeof UnregisteredAgentFrontmatterKey)[keyof typeof UnregisteredAgentFrontmatterKey];

/**
 * Defines every {@link UnregisteredAgentFrontmatterKey} as a set.
 */
export const UnregisteredAgentFrontmatterKeys: ReadonlySet<string> = new Set(
  Object.values(UnregisteredAgentFrontmatterKey),
);

/**
 * Defines the frontmatter keys that list tool names.
 *
 * Each accepts either a comma-separated string or a YAML list, and the two spellings of one set of
 * names must not read as a registration change.
 */
export const ToolListFrontmatterKeys: ReadonlySet<string> = new Set([
  'disallowedTools',
  'tools',
] as const satisfies readonly (keyof z.input<typeof AgentFrontMatterSchema>)[]);
