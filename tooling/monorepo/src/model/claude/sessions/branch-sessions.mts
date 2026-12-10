import { isAbsolute, join, relative, resolve, sep } from 'node:path';

import { stringField } from '@tooling/lib/claude-hooks';
import { realPathOf } from '@tooling/lib/fs';
import { hasLocalMarker } from '@tooling/lib/local-files';

import type { TranscriptStampedToolUse } from '../session-transcript.mts';
import type {
  BranchHolder,
  BranchSessionActivity,
  BranchSessionsScope,
  ChangeScope,
  LiveBranchSessionsOptions,
  LiveSession,
  LocatedBranchSessionsOptions,
  RecordedToolUse,
  SessionHolderOptions,
  SessionRecord,
  ShellPush,
  StreamChangeQuery,
  StreamChangeScope,
  StreamEvidence,
  StreamEvidenceOptions,
  StreamOutcome,
} from './types.mts';
import type { DateTime } from 'luxon';

import {
  BranchHoldGrounds,
  EndedSessionLookbackDays,
  SessionWriteLeaseMinutes,
} from '../../../config/sessions.mts';
import { Lazy } from '../../base/lazy.mts';
import { SessionTranscript } from '../session-transcript.mts';

import { ClaimReleases } from './claim-releases.mts';
import {
  AgentsJsonSessionState,
  AtomicPushOption,
  ClaudeWorktreesSegments,
  CommitSubcommand,
  DescriptorCopyToken,
  DirectoryChangeToken,
  DirectoryOption,
  ManyRefPushOptions,
  NoClaimReleases,
  OriginRemote,
  OwnDirectory,
  RecordedToolUseKind,
  RedirectionToken,
  RefspecGlob,
  RepositoryOverrideToken,
  SessionActivityKind,
  StreamCandidateEvidence,
  StreamOutcomeKind,
  SubshellClosedToken,
  SubshellOpener,
  WorktreeToolNames,
  WritePathFieldByTool,
} from './constants.mts';
import { BranchCoordination } from './coordination/branch-coordination.mts';

const BashToolName = 'Bash';
const TokenPattern =
  /"[^"]*"|'[^']*'|\d*[<>]+&(?:\d+|-)|&>{1,2}|\d*[<>]+[&|]?|&&|\|\||[;|&\n]|[^\s"';|&<>\n]+/g;
const SeparatorToken = /^(?:&&|\|\||[;|&\n])$/;
const QuotedToken = /^(["'])(.*)\1$/s;
const GlobalOptionsWithValue = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace']);
const GitCommand = 'git';
const PushSubcommand = 'push';
const ForcePrefix = /^\+/;
const RefspecSource = /^.*:/;
const HeadsPrefix = 'refs/heads/';
const HeadRef = 'HEAD';

const wordOf = (token: string): null | string => {
  if (QuotedToken.test(token)) {
    return token.replace(QuotedToken, '$2');
  }
  const word = token.replace(SubshellOpener, '').replace(SubshellClosedToken, '$1');
  return word === '' ? null : word;
};

const commandsOf = (command: string): readonly (readonly string[])[] => {
  const commands: string[][] = [[]];
  let isTargetNext = false;
  for (const [token] of command.matchAll(TokenPattern)) {
    if (SeparatorToken.test(token)) {
      commands.push([]);
      isTargetNext = false;
    } else if (RedirectionToken.test(token)) {
      isTargetNext = !DescriptorCopyToken.test(token);
    } else if (isTargetNext) {
      isTargetNext = false;
    } else {
      const word = wordOf(token);
      if (word !== null) {
        commands.at(-1)?.push(word);
      }
    }
  }
  return commands;
};

const subcommandIndexOf = (tokens: readonly string[], gitIndex: number): number => {
  let index = gitIndex + 1;
  let token = tokens.at(index);
  while (token?.startsWith('-')) {
    index += GlobalOptionsWithValue.has(token) ? 2 : 1;
    token = tokens.at(index);
  }
  return index;
};

const branchOf = (argument: string): string => {
  const destination = argument.replace(ForcePrefix, '').replace(RefspecSource, '');
  return destination.startsWith(HeadsPrefix) ? destination.slice(HeadsPrefix.length) : destination;
};

/**
 * Reads the branches a `git push` names, given its tokens and the index of its subcommand.
 *
 * Git takes the remote as the first positional argument of `git push`, ahead of the refspecs that
 * name branches.
 */
const pushedBranchesIn = (tokens: readonly string[], subcommandIndex: number): readonly string[] =>
  tokens
    .slice(subcommandIndex + 1)
    .filter(argument => !argument.startsWith('-'))
    .slice(1)
    .flatMap(argument => {
      const branch = branchOf(argument);
      return branch === '' || branch === HeadRef ? [] : [branch];
    });

const directoryOptionOf = (options: readonly string[]): null | string => {
  const directoryIndex = options.lastIndexOf(DirectoryOption);
  return directoryIndex === -1 ? null : (options.at(directoryIndex + 1) ?? null);
};

const changesDirectory = (tokens: readonly string[]): boolean =>
  tokens.some(token => DirectoryChangeToken.test(token));

/**
 * Reads each `git push` a shell command runs.
 *
 * A shell passes a quoted word as one argument, so a `push` inside a quoted commit message is no
 * subcommand.
 */
const pushesIn = (command: string): readonly ShellPush[] => {
  const commands = commandsOf(command);
  const firstMoveIndex = commands.findIndex(changesDirectory);
  return commands.flatMap((tokens, index): readonly ShellPush[] => {
    const gitIndex = tokens.indexOf(GitCommand);
    const subcommandIndex = subcommandIndexOf(tokens, gitIndex);
    if (gitIndex === -1 || tokens.at(subcommandIndex) !== PushSubcommand) {
      return [];
    }
    const branches = pushedBranchesIn(tokens, subcommandIndex);
    const options = tokens.slice(gitIndex + 1, subcommandIndex);
    const pushArguments = tokens.slice(subcommandIndex + 1);
    const positionals = pushArguments.filter(argument => !argument.startsWith('-'));
    const remote = positionals.at(0);
    const isAllOrNothing =
      pushArguments.includes(AtomicPushOption) ||
      (positionals.length <= 2 &&
        !positionals.some(argument => argument.includes(RefspecGlob)) &&
        !pushArguments.some(argument => ManyRefPushOptions.has(argument)));
    const isOriginLocatable =
      remote === OriginRemote &&
      (firstMoveIndex === -1 || firstMoveIndex > index) &&
      !tokens.some(token => RepositoryOverrideToken.test(token)) &&
      options.filter(option => option === DirectoryOption).length <= 1;
    return [
      isOriginLocatable
        ? { branches, directory: directoryOptionOf(options), isAllOrNothing, isOriginLocatable }
        : { branches, isAllOrNothing, isOriginLocatable },
    ];
  });
};

const checkedOutChangeDirectoriesOf = (command: string): readonly (null | string)[] =>
  commandsOf(command).flatMap(tokens => {
    const gitIndex = tokens.indexOf(GitCommand);
    const subcommandIndex = subcommandIndexOf(tokens, gitIndex);
    const subcommand = tokens.at(subcommandIndex);
    const changesCheckedOutBranch =
      subcommand === CommitSubcommand ||
      (subcommand === PushSubcommand && pushedBranchesIn(tokens, subcommandIndex).length === 0);
    if (gitIndex === -1 || !changesCheckedOutBranch) {
      return [];
    }
    return [directoryOptionOf(tokens.slice(gitIndex + 1, subcommandIndex))];
  });

const changePathOf = (
  directory: null | string,
  { workingDirectory }: ChangeScope,
): null | string => {
  if (directory !== null && isAbsolute(directory)) {
    return directory;
  }
  return workingDirectory === null ? null : resolve(workingDirectory, directory ?? '.');
};

const innermostWorktreesHolding = (
  path: string,
  branchByWorktree: ChangeScope['branchByWorktree'],
): readonly (readonly [string, null | string])[] =>
  [...branchByWorktree]
    .filter(([worktree]) => path === worktree || path.startsWith(`${worktree}${sep}`))
    .toSorted(([left], [right]) => right.length - left.length)
    .slice(0, 1);

const branchesHolding = (
  path: string,
  branchByWorktree: ChangeScope['branchByWorktree'],
): readonly string[] =>
  innermostWorktreesHolding(path, branchByWorktree).flatMap(([, branch]) => branch ?? []);

const isOnNoBranch = (checkoutPath: string): boolean =>
  hasLocalMarker(checkoutPath) || checkoutPath.startsWith(join(...ClaudeWorktreesSegments, sep));

const branchesWrittenAt = (
  path: string,
  branchByWorktree: ChangeScope['branchByWorktree'],
): readonly string[] => {
  const [primaryCheckout] = branchByWorktree.keys();
  return innermostWorktreesHolding(path, branchByWorktree).flatMap(([worktree, branch]) =>
    worktree === primaryCheckout && isOnNoBranch(relative(worktree, path)) ? [] : (branch ?? []),
  );
};

const sessionDirectoryOf = (transcript: SessionTranscript): null | string => {
  const lastUse = transcript.toolUses.at(-1);
  return lastUse === undefined || WorktreeToolNames.has(lastUse.name)
    ? transcript.workingDirectory
    : transcript.directoryAt(lastUse);
};

const isLoneAllOrNothingPush = (command: string): boolean =>
  commandsOf(command).filter(tokens => tokens.length > 0).length === 1 &&
  pushesIn(command).some(push => push.isAllOrNothing);

const recordedToolUseOf = (
  transcript: SessionTranscript,
  use: TranscriptStampedToolUse,
): readonly RecordedToolUse[] => {
  if (transcript.wasCallDenied(use.id)) {
    return [];
  }
  const pathField = WritePathFieldByTool.get(use.name);
  if (pathField !== undefined) {
    const path = stringField(use.input, pathField);
    return path === undefined
      ? []
      : [
          {
            kind: RecordedToolUseKind.Write,
            latestTimestamp: use.latestTimestamp,
            path,
            workingDirectory: transcript.directoryAt(use),
          },
        ];
  }
  const command = use.name === BashToolName ? stringField(use.input, 'command') : undefined;
  if (
    command?.includes(GitCommand) !== true ||
    (transcript.hasCallFailed(use.id) && isLoneAllOrNothingPush(command))
  ) {
    return [];
  }
  return [
    {
      command,
      kind: RecordedToolUseKind.Command,
      latestTimestamp: use.latestTimestamp,
      workingDirectory: transcript.directoryAt(use),
    },
  ];
};

const recordModifiedAt = (transcript: SessionTranscript, modifiedAt: string): SessionRecord => ({
  agentName: transcript.agentName,
  currentDirectory: transcript.isSubagent ? null : sessionDirectoryOf(transcript),
  modifiedAt,
  sessionId: transcript.sessionId,
  toolUses: transcript.stampedToolUses.flatMap(use => recordedToolUseOf(transcript, use)),
});

const isPushedElsewhere = (push: ShellPush, scope: StreamChangeScope): boolean => {
  if (!push.isOriginLocatable) {
    return false;
  }
  const path = changePathOf(push.directory, scope);
  return path !== null && scope.isForeignDirectory(path);
};

const streamBranchesPushedBy = (command: string, scope: StreamChangeScope): readonly string[] =>
  pushesIn(command).flatMap(push => {
    const named = push.branches.filter(branch => scope.stream.has(branch));
    return named.length === 0 || isPushedElsewhere(push, scope) ? [] : named;
  });

/**
 * Builds the test of whether a directory's `origin` remote names a repository other than this
 * checkout's, reading each directory once.
 *
 * Each read runs git, so a directory is read only where a push from it names a branch of the
 * stream. A directory whose repository cannot be read, such as a removed worktree, is not told
 * apart.
 */
const foreignDirectoryTestOf = (
  originRepositoryAt: StreamEvidenceOptions['originRepositoryAt'],
): StreamChangeScope['isForeignDirectory'] => {
  const repositoryByDirectory = new Map<string, null | string>();

  const repositoryOf = (directory: string): null | string => {
    const known = repositoryByDirectory.get(directory);
    if (known !== undefined) {
      return known;
    }
    const repository = originRepositoryAt(directory);
    repositoryByDirectory.set(directory, repository);
    return repository;
  };
  return directory => {
    const other = repositoryOf(directory);
    const own = other === null ? null : repositoryOf(OwnDirectory);
    return own !== null && own !== other;
  };
};

const branchesChangedBy = (use: RecordedToolUse, scope: StreamChangeScope): readonly string[] => {
  switch (use.kind) {
    case RecordedToolUseKind.Command:
      return [
        ...streamBranchesPushedBy(use.command, scope),
        ...checkedOutChangeDirectoriesOf(use.command).flatMap(directory => {
          const path = changePathOf(directory, scope);
          return path === null ? [] : branchesHolding(path, scope.branchByWorktree);
        }),
      ];
    case RecordedToolUseKind.Write:
      return branchesWrittenAt(use.path, scope.branchByWorktree);
  }
};

const isWriteStateOf = (state: AgentsJsonSessionState | undefined): boolean => {
  switch (state) {
    case AgentsJsonSessionState.Blocked:
    case AgentsJsonSessionState.Done:
      return false;
    case AgentsJsonSessionState.Failed:
    case AgentsJsonSessionState.Stopped:
    case AgentsJsonSessionState.Working:
    case undefined:
      return true;
  }
};

const lookbackCutoffOf = (now: DateTime<true>): string =>
  now.minus({ days: EndedSessionLookbackDays }).toUTC().toISO();

const doesChangeStream = ({
  branchByWorktree,
  isForeignDirectory,
  releasedAtOf,
  stream,
  uses,
}: StreamChangeQuery): boolean =>
  uses.some(use =>
    branchesChangedBy(use, {
      branchByWorktree,
      isForeignDirectory,
      stream,
      workingDirectory: use.workingDirectory,
    }).some(branch => {
      if (!stream.has(branch)) {
        return false;
      }
      const releasedAt = releasedAtOf(branch);
      return (
        releasedAt === null || use.latestTimestamp === null || use.latestTimestamp > releasedAt
      );
    }),
  );

/**
 * Resolves which live sessions write to a branch and which work in its worktree, from the
 * sessions' transcripts, the directories Claude Code reports for the live sessions and the
 * branches' worktrees.
 *
 * The owner of a branch is resolved over every live session, the calling one included, while the
 * calling session is left out of the sessions listed as writing beside it.
 */
export class BranchSessions {
  readonly #sessions: readonly SessionRecord[];
  readonly #lastActivityById = new Lazy(
    (): Map<string, string> =>
      this.#sessions.reduce((latest, { modifiedAt, sessionId }) => {
        const known = latest.get(sessionId);
        return known === undefined || modifiedAt > known
          ? latest.set(sessionId, modifiedAt)
          : latest;
      }, new Map<string, string>()),
  );

  private constructor(sessions: readonly SessionRecord[]) {
    this.#sessions = sessions;
  }

  private static distinct(names: readonly string[]): string[] {
    return [...new Set(names)].toSorted((left, right) => left.localeCompare(right));
  }

  private static evidenceOptionsOf({
    branches,
    git,
    live,
    now,
    selfSessionId,
  }: SessionHolderOptions): StreamEvidenceOptions {
    const branchByWorktree = git.getBranchByWorktree();
    const { value } = branchByWorktree.keys().next();
    const liveSessionById = new Map(live.all.map(session => [session.sessionId, session]));
    return {
      branchByWorktree,
      branches,
      liveSessionById,
      now,
      originRepositoryAt: directory => git.getOriginRepositoryAt(directory),
      ownerSessionIdOf: branch =>
        value === undefined
          ? null
          : BranchCoordination.readingAt({ branch, primaryCheckoutRoot: value }).ownerOf(
              new Set(liveSessionById.keys()),
            ),
      releases: value === undefined ? NoClaimReleases : ClaimReleases.at(value),
      selfSessionId,
    };
  }

  private static *locatedTranscripts({
    checkoutRoot,
    liveSessionIds,
    projectsDirectory,
    selfSessionId,
  }: LocatedBranchSessionsOptions): Generator<SessionTranscript, undefined> {
    const live = new Set(liveSessionIds);
    yield* SessionTranscript.forSessions({
      projectsDirectory,
      sessionIds: liveSessionIds.filter(sessionId => sessionId !== selfSessionId),
    });
    for (const transcript of SessionTranscript.allUnder({ checkoutRoot, projectsDirectory })) {
      if (!live.has(transcript.sessionId)) {
        yield transcript;
      }
    }
  }

  private static namesAmong(
    liveSessionById: StreamEvidenceOptions['liveSessionById'],
    sessionIds: ReadonlySet<string>,
  ): string[] {
    return BranchSessions.distinct(
      [...liveSessionById].flatMap(([sessionId, { name }]) =>
        sessionIds.has(sessionId) ? name : [],
      ),
    );
  }

  private static releasedAtOf(
    releases: StreamEvidenceOptions['releases'],
    sessionId: string,
  ): (branch: string) => null | string {
    return branch => releases.releasedAt({ branch, sessionId });
  }

  #changedSessionIdsIn(
    {
      branchByWorktree,
      branches,
      liveSessionById,
      now,
      releases,
      selfSessionId,
    }: StreamEvidenceOptions,
    isForeignDirectory: StreamChangeScope['isForeignDirectory'],
  ): Set<string> {
    const cutoff = now.minus({ minutes: SessionWriteLeaseMinutes }).toUTC().toISO();
    const stream = new Set(branches);
    return new Set(
      this.#sessions.flatMap(session =>
        session.sessionId !== selfSessionId &&
        liveSessionById.has(session.sessionId) &&
        isWriteStateOf(liveSessionById.get(session.sessionId)?.state) &&
        session.modifiedAt >= cutoff &&
        doesChangeStream({
          branchByWorktree,
          isForeignDirectory,
          releasedAtOf: BranchSessions.releasedAtOf(releases, session.sessionId),
          stream,
          uses: session.toolUses.filter(
            ({ latestTimestamp }) => latestTimestamp !== null && latestTimestamp >= cutoff,
          ),
        })
          ? [session.sessionId]
          : [],
      ),
    );
  }

  #lastActivityAt(sessionId: string): null | string {
    return this.#lastActivityById.value.get(sessionId) ?? null;
  }

  #presentSessionIdsIn({
    branchByWorktree,
    branches,
    liveSessionById,
    selfSessionId,
  }: StreamEvidenceOptions): Set<string> {
    const stream = new Set(branches);
    const presenceBranchByWorktree = new Map(
      [...branchByWorktree].map(
        ([path, branch], index) => [realPathOf(path), index === 0 ? null : branch] as const,
      ),
    );
    const recordedDirectoryById = new Map(
      this.#sessions
        .toSorted((left, right) => left.modifiedAt.localeCompare(right.modifiedAt))
        .flatMap(({ currentDirectory, sessionId }) =>
          currentDirectory === null ? [] : [[sessionId, currentDirectory] as const],
        ),
    );
    return new Set(
      [...liveSessionById].flatMap(([sessionId, { cwd }]) => {
        if (sessionId === selfSessionId) {
          return [];
        }
        const directory = cwd ?? recordedDirectoryById.get(sessionId);
        return directory !== undefined &&
          branchesHolding(realPathOf(directory), presenceBranchByWorktree).some(branch =>
            stream.has(branch),
          )
          ? [sessionId]
          : [];
      }),
    );
  }

  /**
   * Classifies a stream's evidence as the outcome it calls for: the sessions that write beside the
   * stream's owner where any do, and none otherwise.
   */
  public static classify({ changedSessionNames, ownerName }: StreamEvidence): StreamOutcome {
    const sessionNames = BranchSessions.distinct(changedSessionNames);
    return sessionNames.length === 0
      ? { kind: StreamOutcomeKind.None, ownerName }
      : { kind: StreamOutcomeKind.Beside, ownerName, sessionNames };
  }

  /**
   * Renders the line that names one branch holder: its name, session id, process id, working
   * directory and the grounds it holds the branch by.
   */
  public static holderLineOf({ cwd, evidence, name, pid, sessionId }: BranchHolder): string {
    return [
      `${name}: session ${sessionId}`,
      ...(pid === undefined ? [] : [`pid ${pid}`]),
      ...(cwd === undefined ? [] : [`cwd ${cwd}`]),
      BranchHoldGrounds[evidence],
    ].join(', ');
  }

  /**
   * Builds the sessions over the transcripts, keeping a {@link SessionRecord} of each in place of
   * the transcript.
   *
   * @see {@link SessionRecord} for why no transcript outlives its record.
   */
  public static of(transcripts: Iterable<SessionTranscript>): BranchSessions {
    return new BranchSessions(
      Array.from(transcripts, transcript => BranchSessions.recordOf(transcript)),
    );
  }

  /**
   * Builds the sessions over the transcripts of the live sessions other than the calling one.
   */
  public static ofLive({ home, live, selfSessionId }: LiveBranchSessionsOptions): BranchSessions {
    return BranchSessions.of(
      SessionTranscript.forSessions({
        projectsDirectory: join(home, '.claude', 'projects'),
        sessionIds: live.others(selfSessionId).all.map(({ sessionId }) => sessionId),
      }),
    );
  }

  /**
   * Builds the sessions a query for the scope can use, over the transcripts of the live sessions
   * wherever they are filed and of the other sessions filed for the checkout.
   *
   * Claude Code refiles a session's transcript when the session changes directory, so a live
   * session's transcript can sit outside the project folders filed for the checkout.
   */
  public static ofLocated(options: LocatedBranchSessionsOptions): BranchSessions {
    return BranchSessions.ofScope(BranchSessions.locatedTranscripts(options), options);
  }

  /**
   * Builds the sessions over the transcripts a query for the scope can use, reading neither the
   * calling session's transcript nor any other that is not live and was last modified before the
   * {@link EndedSessionLookbackDays} lookback.
   */
  public static ofScope(
    transcripts: Iterable<SessionTranscript>,
    { cache, liveSessionIds, now, selfSessionId }: BranchSessionsScope,
  ): BranchSessions {
    const live = new Set(liveSessionIds);
    const lookbackCutoff = lookbackCutoffOf(now);
    return new BranchSessions(
      Array.from(transcripts, (transcript): SessionRecord[] => {
        if (transcript.sessionId === selfSessionId) {
          return [];
        }
        if (live.has(transcript.sessionId)) {
          return [BranchSessions.recordOf(transcript)];
        }
        if (transcript.modifiedAt < lookbackCutoff) {
          return [];
        }
        return [
          cache === undefined ? BranchSessions.recordOf(transcript) : cache.recordOf(transcript),
        ];
      }).flat(),
    );
  }

  /**
   * Derives the {@link SessionRecord} of a transcript, reading its modification time before its
   * lines.
   *
   * Claude Code can move or remove a transcript while a long one is parsed, and a read of the old
   * path's modification time then fails.
   */
  public static recordOf(transcript: SessionTranscript): SessionRecord {
    return recordModifiedAt(transcript, transcript.modifiedAt);
  }

  /**
   * Lists, for each of the branches, the live sessions other than the calling one that write to it
   * or work in its worktree, each with its activity and the time of its last activity.
   */
  public activityOf(options: SessionHolderOptions): BranchSessionActivity[] {
    const evidenceOptions = BranchSessions.evidenceOptionsOf(options);
    const isForeignDirectory = foreignDirectoryTestOf(evidenceOptions.originRepositoryAt);
    const sessions = options.live
      .others(options.selfSessionId)
      .all.toSorted((left, right) => left.name.localeCompare(right.name));
    return options.branches.flatMap(branch => {
      const branchOptions = { ...evidenceOptions, branches: [branch] };
      const writing = this.#changedSessionIdsIn(branchOptions, isForeignDirectory);
      const present = this.#presentSessionIdsIn(branchOptions);
      return sessions.flatMap<BranchSessionActivity>(session => {
        const lastActivityAt = this.#lastActivityAt(session.sessionId);
        if (writing.has(session.sessionId)) {
          return [{ ...session, activity: SessionActivityKind.Writing, branch, lastActivityAt }];
        }
        return present.has(session.sessionId)
          ? [{ ...session, activity: SessionActivityKind.Present, branch, lastActivityAt }]
          : [];
      });
    });
  }

  /**
   * Lists the live sessions other than the calling one that write to one of the branches.
   */
  public claimHoldersOf(options: SessionHolderOptions): BranchHolder[] {
    const writers = new Map(
      this.activityOf(options).flatMap(({ activity, branch: _branch, ...session }) => {
        switch (activity) {
          case SessionActivityKind.Present:
            return [];
          case SessionActivityKind.Writing:
            return [[session.sessionId, session] as const];
        }
      }),
    );
    return [...writers.values()]
      .toSorted((left, right) => left.name.localeCompare(right.name))
      .map(session => ({ ...session, evidence: StreamCandidateEvidence.RecentChange }));
  }

  /**
   * Gathers the evidence {@link BranchSessions.classify} weighs for a stream of branches.
   *
   * The evidence names each live session that changed one of the branches within
   * {@link SessionWriteLeaseMinutes}, the calling session excepted, and the live session that owns
   * the branches. A push from a checkout whose `origin` remote names another repository changes
   * none of the branches.
   *
   * A session's changes to a branch made at or before its release of that branch stop counting. A
   * release of one branch of the stream leaves the session holding the others.
   *
   * Sessions of every kind share the primary checkout, so working there names no session, and a
   * file written there changes its branch unless its path carries the local marker, or sits under
   * `.claude/worktrees/` where no listed worktree holds it.
   *
   * A call counts as changing a branch wherever a push in it may have moved a ref:
   *
   * 1. **A call the harness denied**: changes no branch, since it never ran.
   * 2. **A failed lone push naming at most one branch, or carrying `--atomic`**: changes no branch,
   *    since its failure is the push's and moved no ref.
   * 3. **A failed lone push of several refs without `--atomic`**: still counts, because git updates
   *    each ref of such a push on its own.
   * 4. **A failed longer command**: still counts, because its push may have run before another part
   *    of the command failed.
   *
   * A session absent from the live sessions is never named, so a session that has ended neither
   * writes beside the owner nor owns the branches.
   */
  public evidenceOf(options: StreamEvidenceOptions): StreamEvidence {
    const isForeignDirectory = foreignDirectoryTestOf(options.originRepositoryAt);
    return {
      changedSessionNames: BranchSessions.namesAmong(
        options.liveSessionById,
        this.#changedSessionIdsIn(options, isForeignDirectory),
      ),
      ownerName:
        options.branches
          .flatMap(branch => {
            const ownerSessionId = options.ownerSessionIdOf(branch);
            const name =
              ownerSessionId === null
                ? undefined
                : options.liveSessionById.get(ownerSessionId)?.name;
            return name === undefined ? [] : [name];
          })
          .at(0) ?? null,
    };
  }

  /**
   * Resolves the outcome for a stream of branches, counting the asking session as no other session.
   *
   * The branch each worktree holds is read from the git it is given, and the claim releases from
   * the store of the primary checkout, the first worktree git lists.
   */
  public holderOf(options: SessionHolderOptions): StreamOutcome {
    return BranchSessions.classify(this.evidenceOf(BranchSessions.evidenceOptionsOf(options)));
  }

  /**
   * Gets the live sessions, the calling one excepted, that work in a worktree of the branches,
   * whether or not they also changed one.
   */
  public presentSessionsOf(options: SessionHolderOptions): LiveSession[] {
    const present = this.#presentSessionIdsIn(BranchSessions.evidenceOptionsOf(options));
    return options.live
      .others(options.selfSessionId)
      .all.filter(({ sessionId }) => present.has(sessionId));
  }
}
