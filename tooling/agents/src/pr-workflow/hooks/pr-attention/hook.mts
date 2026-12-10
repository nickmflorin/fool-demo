import { homedir } from 'node:os';
import { isAbsolute, relative, resolve } from 'node:path';

import { DateTime } from 'luxon';
import { checkoutRootOf, mainCheckoutOf } from '@tooling/github/checkouts';
import { GitClient, GitHubClient } from '@tooling/github/client';
import { GitInvocation } from '@tooling/github/git';
import type { Hook, HookOutcome } from '@tooling/lib/claude-hooks';
import { advice, denial, field, hookStateDir, stringField } from '@tooling/lib/claude-hooks';
import { realPathOf } from '@tooling/lib/fs';
import { AttentionRecheckMinutes } from '@tooling/monorepo/config/pull-requests/attention';
import { LiveSessions, Repository } from '@tooling/monorepo/model';
import type {
  AttentionObligation,
  PullRequestAttention,
} from '@tooling/monorepo/model/pr-workflow';
import { AttentionCheck } from '@tooling/monorepo/model/pr-workflow';

import type {
  PrAttentionCheckedEventKind,
  PrAttentionCheckRequest,
  PrAttentionContextEventKind,
  PrAttentionOptions,
  PrAttentionPayload,
  PrAttentionScope,
} from './types.mts';

import { claimOnce, hasClaim } from '../../../sessions/index.mts';

import {
  AgentToolNames,
  BashToolName,
  DeferCommand,
  FeedbackStateDirectoryName,
  FeedbackStateDirectoryVariable,
  GitCommitSubcommand,
  GitPushSubcommand,
  MillisecondsPerMinute,
  ObligationHoldClosing,
  ObligationHoldLead,
  PostCommandPattern,
  PrAttentionCheckedEvents,
  PrAttentionContextEventNames,
  PrAttentionEventKind,
  PrAttentionMode,
  PrAttentionStateDirectoryName,
  PrAttentionStateDirectoryVariable,
  RebaseDenialClosing,
  RebaseDenialLead,
  RebaseDenialRepeat,
  WriteToolNames,
} from './constants.mts';

const payloadOf = (payload: unknown): PrAttentionPayload => {
  const input = field(payload, 'tool_input');
  return {
    command: stringField(input, 'command'),
    eventName: stringField(payload, 'hook_event_name'),
    filePath: stringField(input, 'file_path') ?? stringField(input, 'notebook_path'),
    isSubagent: (stringField(payload, 'agent_id') ?? '') !== '',
    toolName: stringField(payload, 'tool_name'),
  };
};

const postToolEventOf = (
  { command, toolName }: PrAttentionPayload,
  cwd: string,
): null | PrAttentionEventKind => {
  if (AgentToolNames.has(toolName ?? '')) {
    return PrAttentionEventKind.AgentToolReturned;
  }
  if (toolName !== BashToolName || command === undefined) {
    return null;
  }
  if (
    GitInvocation.allIn(command, { cwd })
      .map(({ subcommand }) => subcommand)
      .includes(GitCommitSubcommand)
  ) {
    return PrAttentionEventKind.Commit;
  }
  return PostCommandPattern.test(command) ? PrAttentionEventKind.Post : null;
};

const preToolEventOf = (
  { command, toolName }: PrAttentionPayload,
  cwd: string,
): null | PrAttentionEventKind => {
  if (WriteToolNames.has(toolName ?? '')) {
    return PrAttentionEventKind.Write;
  }
  if (toolName !== BashToolName || command === undefined) {
    return null;
  }
  const subcommands = GitInvocation.allIn(command, { cwd }).map(({ subcommand }) => subcommand);
  if (subcommands.includes(GitCommitSubcommand)) {
    return PrAttentionEventKind.BeforeCommit;
  }
  return subcommands.includes(GitPushSubcommand) ? PrAttentionEventKind.BeforePush : null;
};

const eventOf = (payload: PrAttentionPayload, cwd: string): null | PrAttentionEventKind => {
  switch (payload.eventName) {
    case 'PostToolUse':
      return payload.isSubagent ? null : postToolEventOf(payload, cwd);
    case 'PreToolUse':
      return payload.isSubagent ? null : preToolEventOf(payload, cwd);
    case 'SessionStart':
      return PrAttentionEventKind.SessionStart;
    case 'Stop':
      return PrAttentionEventKind.Stop;
    case 'UserPromptSubmit':
      return PrAttentionEventKind.Prompt;
    default:
      return null;
  }
};

const isInside = (path: string, { root }: PrAttentionScope, cwd: string): boolean => {
  const fromRoot = relative(root, resolve(cwd, path));
  return fromRoot !== '' && !fromRoot.startsWith('..') && !isAbsolute(fromRoot);
};

const contextOutcomeOf = (
  kind: PrAttentionContextEventKind,
  texts: readonly (null | string)[],
): HookOutcome => {
  const text = texts.flatMap(part => (part === null ? [] : [part])).join('\n\n');
  return text === ''
    ? null
    : { additionalContext: text, hookEventName: PrAttentionContextEventNames[kind] };
};

const adviceOf = (text: null | string): HookOutcome => (text === null ? null : advice(text));

const recheckKeyOf = ({ branch }: PrAttentionScope, now: DateTime<true>): string =>
  `${branch}-recheck-` +
  String(Math.floor(now.toMillis() / (AttentionRecheckMinutes * MillisecondsPerMinute)));

const checkedOutcomeOf = async (
  kind: PrAttentionCheckedEventKind,
  { check, scope }: Omit<PrAttentionCheckRequest, 'cause'>,
  options: PrAttentionOptions,
): Promise<HookOutcome> => {
  if (!check.isOwner) {
    return contextOutcomeOf(kind, [check.takeLedgerNotice()]);
  }
  const { cause, isThrottled, ownerReadsLedger } = PrAttentionCheckedEvents[kind];
  const ledger = ownerReadsLedger ? check.takeLedgerNotice() : null;
  if (isThrottled && !options.claim(recheckKeyOf(scope, options.now()))) {
    return contextOutcomeOf(kind, [ledger]);
  }
  const attention = await options.attentionOf({ cause, check, scope });
  return contextOutcomeOf(kind, [ledger, attention?.notice ?? null]);
};

const deferCommandsOf = (obligations: readonly AttentionObligation[]): string =>
  obligations
    .map(({ id, pullRequest }) => `\`${DeferCommand} ${pullRequest} ${id} --reason <text>\``)
    .join(', ');

const stopOutcomeOf = (
  check: AttentionCheck,
  mode: Exclude<PrAttentionMode, typeof PrAttentionMode.Off>,
): HookOutcome => {
  if (!check.obligations.holdsStop() || !check.isOwner) {
    return null;
  }
  const open = check.obligations.open();
  const reason =
    `${ObligationHoldLead}${open.map(({ id }) => id).join(', ')}. ` +
    `${ObligationHoldClosing} ${deferCommandsOf(open)}.`;
  switch (mode) {
    case PrAttentionMode.Hold:
      check.obligations.recordHold();
      return { decision: 'block', reason };
    case PrAttentionMode.Warn:
      return { systemMessage: reason };
  }
};

const rebaseDenialOf = (
  check: AttentionCheck,
  options: PrAttentionOptions,
  mode: Exclude<PrAttentionMode, typeof PrAttentionMode.Off>,
): HookOutcome => {
  const owed = check.obligations.owedRebases();
  if (owed.length === 0 || !check.isOwner) {
    return null;
  }
  const denied = owed.filter(({ id, recordedAt }) => options.claim(`denied-${id}-${recordedAt}`));
  if (denied.length === 0) {
    return null;
  }
  const reason =
    `${RebaseDenialLead}${denied.map(({ id }) => id).join(', ')}. ` +
    `${RebaseDenialClosing} ${deferCommandsOf(denied)}. ${RebaseDenialRepeat}`;
  switch (mode) {
    case PrAttentionMode.Hold:
      return denial(reason);
    case PrAttentionMode.Warn:
      return advice(reason);
  }
};

/**
 * Builds the outcome of a hook event for the pull request on the checkout's branch: the notice of
 * a check, the ledger events other sessions recorded, a hold on a stop that leaves obligations
 * open, or a denial of a commit or a write while a rebase is owed, or null where the event calls
 * for none.
 */
export const prAttentionOutcomeOf = async (
  payload: unknown,
  options: PrAttentionOptions,
): Promise<HookOutcome> => {
  switch (options.mode) {
    case PrAttentionMode.Hold:
    case PrAttentionMode.Warn:
      break;
    case PrAttentionMode.Off:
      return null;
  }
  const parsed = payloadOf(payload);
  const event = eventOf(parsed, options.cwd);
  if (event === null) {
    return null;
  }
  const root = options.checkoutRootOf(options.cwd);
  if (root === null) {
    return null;
  }
  const branch = options.branchOf(root);
  if (branch === null) {
    return null;
  }
  const scope = { branch, primaryCheckoutRoot: options.primaryCheckoutRootOf(root), root };
  const check = options.checkOf(scope);
  switch (event) {
    case PrAttentionEventKind.AgentToolReturned:
    case PrAttentionEventKind.Commit:
    case PrAttentionEventKind.Post:
    case PrAttentionEventKind.SessionStart:
      return checkedOutcomeOf(event, { check, scope }, options);
    case PrAttentionEventKind.BeforeCommit:
      return rebaseDenialOf(check, options, options.mode) ?? adviceOf(check.takeLedgerNotice());
    case PrAttentionEventKind.BeforePush:
      return adviceOf(check.takeLedgerNotice());
    case PrAttentionEventKind.Prompt:
      return contextOutcomeOf(event, [check.takeLedgerNotice()]);
    case PrAttentionEventKind.Stop:
      return stopOutcomeOf(check, options.mode);
    case PrAttentionEventKind.Write:
      return parsed.filePath !== undefined && isInside(parsed.filePath, scope, options.cwd)
        ? rebaseDenialOf(check, options, options.mode)
        : null;
  }
};

const attentionOf = async (
  { cause, check, scope: { branch, root } }: PrAttentionCheckRequest,
  session: string,
): Promise<null | PullRequestAttention> => {
  const git = GitClient.at({ cwd: root });
  const github = GitHubClient.at({ cwd: root });
  const pullRequest = github.getBranchPullRequest({
    branch,
    remoteUrl: git.getOriginUrl() ?? undefined,
  });
  if (!pullRequest?.isOpen) {
    return null;
  }
  const repository = Repository.at(root);
  const claims = {
    sessionId: session,
    stateDir: hookStateDir(FeedbackStateDirectoryName, process.env[FeedbackStateDirectoryVariable]),
  };
  const checked = check.check({
    cause,
    checkoutRoot: root,
    ciTriggers: repository.ciPullRequestTriggers,
    git,
    github,
    home: homedir(),
    pullRequest: pullRequest.number,
    sessions: repository,
    settings: await repository.prWorkflow({
      env: process.env,
      mainCheckoutRoot: mainCheckoutOf(root),
    }),
    toldFeedback: {
      tell: ids => {
        ids.forEach(id => claimOnce(`${pullRequest.number}-${id}`, claims));
      },
      told: ids => ids.filter(id => hasClaim(`${pullRequest.number}-${id}`, claims)),
    },
    warn: () => undefined,
  });
  return checked.error === undefined ? checked.data : null;
};

const prAttentionModeOf = (mode: string): PrAttentionMode => {
  switch (mode) {
    case PrAttentionMode.Off:
      return PrAttentionMode.Off;
    case PrAttentionMode.Warn:
      return PrAttentionMode.Warn;
    default:
      return PrAttentionMode.Hold;
  }
};

export const hook: Hook = (payload, { cwd, mode, session }) => {
  const stateDir = hookStateDir(
    PrAttentionStateDirectoryName,
    process.env[PrAttentionStateDirectoryVariable],
  );
  return prAttentionOutcomeOf(payload, {
    attentionOf: request => attentionOf(request, session),
    branchOf: root => {
      const real = realPathOf(root);
      return (
        [...GitClient.at({ cwd: root }).getBranchByWorktree()].find(
          ([path]) => realPathOf(path) === real,
        )?.[1] ?? null
      );
    },
    checkOf: ({ branch, primaryCheckoutRoot }) =>
      AttentionCheck.at({
        branch,
        now: () => DateTime.now(),
        primaryCheckoutRoot,
        readLiveSessions: () => LiveSessions.readFromCli({ home: homedir() }),
        session,
      }),
    checkoutRootOf,
    claim: key => claimOnce(key, { sessionId: session, stateDir }),
    cwd,
    mode: prAttentionModeOf(mode),
    now: () => DateTime.now(),
    primaryCheckoutRootOf: root => mainCheckoutOf(root) ?? root,
  });
};
