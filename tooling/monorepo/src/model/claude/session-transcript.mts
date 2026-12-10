import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

import { DateTime } from 'luxon';
import { stdout } from '@larder/node-lib/output/stdout';
import { field, stringField } from '@tooling/lib/claude-hooks';
import { hasCode } from '@tooling/lib/errors';

import type {
  AgentTranscriptQuery,
  ContextTranscriptQuery,
  LocatedTranscriptDenial,
  RecipientTranscriptQuery,
  SessionTranscriptLocation,
  SessionTranscriptsQuery,
  TranscriptAttachment,
  TranscriptCardMarker,
  TranscriptDenialReader,
  TranscriptDispatch,
  TranscriptDispatchSpend,
  TranscriptLine,
  TranscriptReadTokenOverrun,
  TranscriptRuleRead,
  TranscriptShellWriteQuery,
  TranscriptShellWrites,
  TranscriptStampedToolUse,
  TranscriptTextQuery,
  TranscriptToolUse,
  TranscriptWrite,
} from './transcript-types.mts';
import type { ISessionTranscript, LaunchDirectoryOfOptions } from './types.mts';
import type { AgentSpendBudget } from '../../config/spend-budgets.mts';

import {
  FixProposalQuestionTool,
  ImproveCandidateAddPattern,
  ImproveCandidateOptionsPattern,
} from '../../config/inefficiency-remarks.mts';
import {
  DefaultAgentSpendBudget,
  isDispatchLimitExemptAgentType,
  OrchestratorSpendBudget,
} from '../../config/spend-budgets.mts';
import { Lazy, Model } from '../base/index.mts';

import {
  AttachmentPattern,
  BudgetsByAgentType,
  ContextName,
  DenialBeforeRunKey,
  DenialKindKey,
  LaunchHookNames,
  QueuedCommandType,
  RecipientRefSuffix,
  RuleLibraryName,
  TranscriptExtension,
  TranscriptOriginKind,
  TranscriptRecordType,
  TranscriptTimeZone,
  TranscriptToolName,
  UnrunDenialKinds,
  UserRejectedDenialKind,
} from './constants.mts';
import { TranscriptAgentWaits } from './transcript-agent-waits.mts';
import { TranscriptDelivery } from './transcript-delivery.mts';
import { TranscriptDeveloperPrompt } from './transcript-developer-prompt.mts';
import { TranscriptShellCalls } from './transcript-shell-calls.mts';
import { TranscriptToolCalls } from './transcript-tool-calls.mts';
import { TranscriptWrites } from './transcript-writes.mts';
import {
  advisorUsageOf,
  contentOf,
  contextTokensOf,
  distinctUsagesOf,
  failedToolUseIdsIn,
  messageIdOf,
  parsedJson,
  stringsIn,
  toolResultIdsOf,
  transcriptsIn,
  usageOf,
} from './util.mts';

export type {
  AgentTranscriptQuery,
  ContextTranscriptQuery,
  LocatedTranscriptDenial,
  SessionTranscriptLocation,
  TranscriptAdvisorUsage,
  TranscriptAttachment,
  TranscriptCardMarker,
  TranscriptDenial,
  TranscriptDenialCard,
  TranscriptDenialReader,
  TranscriptDispatch,
  TranscriptRuleRead,
  TranscriptShellCall,
  TranscriptShellWriteQuery,
  TranscriptShellWrites,
  TranscriptStampedToolUse,
  TranscriptTextQuery,
  TranscriptToolUse,
  TranscriptUsage,
  TranscriptWrite,
} from './transcript-types.mts';

interface LocatedText {
  readonly line: number;
  readonly text: string;
  readonly toolUseId?: string;
}

interface OtherTranscriptFile {
  readonly modifiedAt: number;
  readonly path: string;
}

interface WriteWindow {
  readonly calledAt: number;
  readonly path: string;
  readonly resultedAt: number;
}

const SubagentsDirectory = 'subagents';
const AgentTranscriptPrefix = 'agent-';
const MetaExtension = '.meta.json';
const WorktreesInfix = '--claude-worktrees-';
const ResumeMessageOpening = 'The coordinator sent a message';
const CompactBoundarySubtype = 'compact_boundary';
const CompactSummaryKey = 'isCompactSummary';
const ReadTruncationNoticeType = 'read_truncation_notice';
const EncodedCharacter = /[^A-Za-z0-9]/g;

const instantOf = (timestamp: null | string): null | number => {
  if (timestamp === null) {
    return null;
  }
  const instant = DateTime.fromISO(timestamp, { zone: 'utc' });
  return instant.isValid ? instant.toMillis() : null;
};

/**
 * Owns the lines of one Claude Code session transcript and what can be read out of them.
 */
export class SessionTranscript
  extends Model<readonly TranscriptLine[]>
  implements ISessionTranscript
{
  public readonly path: string;
  readonly #agentWaits = new Lazy(() =>
    TranscriptAgentWaits.of({ lines: this.raw, toolUses: this.toolUses }),
  );
  readonly #delivery = new Lazy(
    () =>
      new TranscriptDelivery({
        path: this.path,
        readLines: () => this.raw,
      }),
  );
  /**
   * The denial the transcript records for each tool call, keyed by tool use id, with whether the
   * call never ran.
   *
   * Claude Code writes the `user-rejected` kind for a call the developer stopped mid-run as well as
   * for one rejected before it ran, so that kind marks an unrun call only where the record also
   * flags the denial as made before the run.
   */
  readonly #denialById = new Lazy(
    (): Map<string, { readonly isUnrun: boolean }> =>
      new Map(
        this.raw.flatMap(({ text, value }) => {
          if (!text.includes(DenialKindKey)) {
            return [];
          }
          const kind = stringField(value.value, DenialKindKey);
          if (
            kind === undefined ||
            stringField(value.value, 'type') !== TranscriptRecordType.User
          ) {
            return [];
          }
          const denial = {
            isUnrun:
              UnrunDenialKinds.has(kind) ||
              (kind === UserRejectedDenialKind && field(value.value, DenialBeforeRunKey) === true),
          };
          return contentOf(value.value).flatMap(block => {
            const id = stringField(block, 'tool_use_id');
            return id === undefined ? [] : [[id, denial] as const];
          });
        }),
      ),
  );
  readonly #developerPrompt = new Lazy(() => TranscriptDeveloperPrompt.of(this.raw));
  readonly #dispatches = new Lazy((): readonly TranscriptDispatch[] => {
    const starts = this.isSubagent ? this.#promptStarts() : [0];
    const toolLines = this.toolUses.map(use => use.line);
    return starts.map((firstLine, index) => {
      const lastLine = (starts.at(index + 1) ?? this.raw.length) - 1;
      const values = this.raw.slice(firstLine, lastLine + 1).map(entry => entry.value.value);
      const times = values
        .flatMap(value => stringField(value, 'timestamp') ?? [])
        .toSorted((left, right) => left.localeCompare(right));
      const usages = distinctUsagesOf(values);
      return {
        advisor: advisorUsageOf({ usages, values }),
        agentWaitSeconds: this.#agentWaits.value.waitSecondsIn({ firstLine, lastLine }),
        endedAt: times.at(-1) ?? null,
        firstLine,
        isResumed: index > 0,
        lastLine,
        launchedAgentTypes: this.#agentWaits.value.launchedTypesIn({ firstLine, lastLine }),
        peakContextTokens: Math.max(0, ...usages.map(usage => contextTokensOf(usage))),
        requests: usages.length,
        startedAt: times.at(0) ?? null,
        toolCalls: toolLines.filter(line => line >= firstLine && line <= lastLine).length,
        usage: usageOf(usages),
      };
    });
  });
  readonly #failedToolUseIds = new Lazy(() => failedToolUseIdsIn(this.raw));
  readonly #handback = new Lazy(
    (): null | string =>
      stringField(
        this.toolUses.findLast(use => use.name === TranscriptToolName.SubagentHandback)?.input,
        'message',
      ) ?? null,
  );
  readonly #isCompacted = new Lazy((): boolean =>
    this.raw.some(
      ({ text, value }) =>
        (text.includes(CompactBoundarySubtype) &&
          stringField(value.value, 'subtype') === CompactBoundarySubtype) ||
        (text.includes(CompactSummaryKey) && field(value.value, CompactSummaryKey) === true),
    ),
  );
  readonly #lastAssistantText = new Lazy((): null | string => {
    for (const { value } of this.raw.toReversed()) {
      if (stringField(value.value, 'type') === TranscriptRecordType.Assistant) {
        const content = field(field(value.value, 'message'), 'content');
        const text = (Array.isArray(content) ? content : []).flatMap(block =>
          stringField(block, 'type') === 'text' ? (stringField(block, 'text') ?? []) : [],
        );
        if (text.length > 0) {
          return text.join('');
        }
      }
    }
    return null;
  });
  readonly #lastReport = new Lazy((): null | string => this.handback ?? this.lastAssistantText);
  readonly #latestContext = new Lazy((): null | number => {
    const latest = distinctUsagesOf(this.raw.map(entry => entry.value.value)).at(-1);
    return latest === undefined ? null : contextTokensOf(latest);
  });
  readonly #launchDirectory = new Lazy((): null | string => {
    const launchHookNames = [...LaunchHookNames];
    for (const { text, value } of this.raw.toReversed()) {
      if (launchHookNames.some(hookName => text.includes(hookName))) {
        const hookName = stringField(field(value.value, 'attachment'), 'hookName');
        if (hookName !== undefined && LaunchHookNames.has(hookName)) {
          const directory = stringField(value.value, 'cwd');
          if (directory !== undefined) {
            return directory;
          }
        }
      }
    }
    return this.startDirectory;
  });
  /**
   * The parsed `.meta.json` file beside the transcript, or null where there is none.
   *
   * Claude Code records a subagent's agent type and the name it was launched under in that file,
   * beside the transcript rather than in it.
   */
  readonly #meta = new Lazy((): unknown => {
    const path = `${this.path.slice(0, -TranscriptExtension.length)}${MetaExtension}`;
    return existsSync(path) ? parsedJson(readFileSync(path, 'utf8'), path) : null;
  });
  readonly #openingPrompt = new Lazy((): null | string => {
    if (!existsSync(this.path)) {
      return null;
    }
    const opening = this.raw.find(
      entry => stringField(entry.value.value, 'type') === TranscriptRecordType.User,
    );
    const content = field(field(opening?.value.value, 'message'), 'content');
    return typeof content === 'string' ? content : null;
  });
  readonly #otherContexts = new Lazy((): readonly SessionTranscript[] => {
    const mainPath = this.isSubagent
      ? join(dirname(dirname(dirname(this.path))), `${this.sessionId}${TranscriptExtension}`)
      : this.path;
    return [
      ...(existsSync(mainPath) ? [mainPath] : []),
      ...SessionTranscript.#transcriptPathsIn(
        join(mainPath.slice(0, -TranscriptExtension.length), SubagentsDirectory),
      ),
    ].flatMap(path => (path === this.path ? [] : [SessionTranscript.at(path)]));
  });
  readonly #shellCalls = new Lazy(() => TranscriptShellCalls.of(this.raw));
  readonly #stampedToolUses = new Lazy((): readonly TranscriptStampedToolUse[] => {
    let scannedLineCount = 0;
    let latestTimestamp: null | string = null;
    return this.toolUses.map(use => {
      for (const { text } of this.raw.slice(scannedLineCount, use.line + 1)) {
        const timestamp = SessionTranscript.#timestampOf(text, () => parsedJson(text, this.path));
        if (timestamp !== undefined && (latestTimestamp === null || timestamp > latestTimestamp)) {
          latestTimestamp = timestamp;
        }
      }
      scannedLineCount = use.line + 1;
      return { ...use, latestTimestamp };
    });
  });
  readonly #startingContext = new Lazy((): null | number => {
    const lastLine = this.toolUses.at(0)?.line ?? this.raw.length - 1;
    const first = distinctUsagesOf(
      this.raw.slice(0, lastLine + 1).map(entry => entry.value.value),
    ).at(0);
    if (first === undefined) {
      return null;
    }
    const { cacheCreation, cacheRead, input } = usageOf([first]);
    return input + cacheRead + cacheCreation;
  });
  readonly #toolCalls = new Lazy(() =>
    TranscriptToolCalls.of({ lines: this.raw, startDirectory: this.startDirectory }),
  );
  /**
   * The tool use ids of the Read calls the tool truncated.
   *
   * The Read tool reports a truncation only in a separate attachment line of type
   * `read_truncation_notice`, never in the tool result or an error flag.
   */
  readonly #truncatedReadIds = new Lazy(
    (): Set<string> =>
      new Set(
        this.raw.flatMap(({ text, value }) => {
          const attachment = text.includes(ReadTruncationNoticeType)
            ? field(value.value, 'attachment')
            : undefined;
          const id =
            stringField(attachment, 'type') === ReadTruncationNoticeType
              ? stringField(attachment, 'toolUseID')
              : undefined;
          return id === undefined ? [] : [id];
        }),
      ),
  );
  readonly #wholeFileReads = new Lazy((): readonly string[] =>
    Object.freeze(
      this.toolUses.flatMap(use => {
        const path =
          use.name === TranscriptToolName.Read ? stringField(use.input, 'file_path') : undefined;
        return path === undefined ||
          field(use.input, 'offset') !== undefined ||
          field(use.input, 'limit') !== undefined ||
          this.#failedToolUseIds.value.has(use.id) ||
          this.#truncatedReadIds.value.has(use.id) ||
          this.resultTextOf(use.id) === null
          ? []
          : [path];
      }),
    ),
  );
  readonly #writes = new Lazy(() => new TranscriptWrites(this.raw, this.toolUses));

  private constructor(path: string, lines: Lazy<readonly TranscriptLine[]>) {
    super(lines);
    this.path = path;
  }

  /**
   * The id of the subagent the transcript belongs to, or null where it is a main session's.
   */
  public get agentId(): null | string {
    const name = basename(this.path, TranscriptExtension);
    return this.isSubagent && name.startsWith(AgentTranscriptPrefix)
      ? name.slice(AgentTranscriptPrefix.length)
      : null;
  }

  public get agentName(): null | string {
    const named = this.raw.toReversed().find(entry => this.#doesEntryHaveAgentName(entry));
    return stringField(named?.value.value, 'agentName') ?? null;
  }

  public get attachments(): readonly TranscriptAttachment[] {
    return this.#conversationTexts([RuleLibraryName]).flatMap(({ line, text }) =>
      [...text.matchAll(AttachmentPattern)].flatMap(match => {
        const root = match.at(1);
        const stem = match.at(2);
        /* istanbul ignore if -- unreachable while both groups of AttachmentPattern require a
           character, since a match then always carries both; the compiler types each group as
           possibly undefined. */
        if (root === undefined || stem === undefined) {
          return [];
        }
        return [{ line, root, stem }];
      }),
    );
  }

  public get contextName(): string {
    if (!this.isSubagent) {
      return ContextName.Main;
    }
    return stringField(this.#meta.value, 'agentType') ?? ContextName.Subagent;
  }

  /**
   * The dispatches this transcript holds, split at each message sent to a subagent.
   *
   * A dispatch starts at a user message opening "The coordinator sent a message", Claude Code's
   * delivery of a SendMessage, because prompt ids also change on other wake-ups.
   */
  public get dispatches(): readonly TranscriptDispatch[] {
    return this.#dispatches.value;
  }

  /**
   * The message of the transcript's last `SubagentHandback` call, or null where the subagent made
   * none.
   *
   * A hand-back is the one signal that a subagent finished its work. The last assistant text also
   * matches an agent that narrated and then errored, so {@link SessionTranscript.lastReport} cannot
   * tell whether a subagent reported.
   */
  public get handback(): null | string {
    return this.#handback.value;
  }

  /**
   * Whether the transcript records a successful {@link FixProposalQuestionTool} call on any
   * subject, or a successful Bash command staging an `improve` candidate with `--options`, since
   * the developer's latest typed message or typed slash command, or anywhere where it holds
   * neither.
   *
   * A call the harness denied, or one that failed, never counts.
   */
  public get hasProposedFixSinceLatestPrompt(): boolean {
    const { line } = this.#developerPrompt.value;
    return this.toolUses.some(
      use =>
        (line === null || use.line > line) &&
        this.#isFixProposal(use) &&
        !this.#failedToolUseIds.value.has(use.id),
    );
  }

  /**
   * Whether the context the transcript records was compacted.
   *
   * A read made before a compaction no longer shows that the file's text is still in the agent's
   * context.
   */
  public get isCompacted(): boolean {
    return this.#isCompacted.value;
  }

  public get isSubagent(): boolean {
    return basename(dirname(this.path)) === SubagentsDirectory;
  }

  /**
   * The text of the transcript's last assistant message that carries any text, or null where no
   * assistant message does.
   */
  public get lastAssistantText(): null | string {
    return this.#lastAssistantText.value;
  }

  /**
   * The final answer of the subagent the transcript belongs to, or null where it holds none.
   *
   * A background subagent's final answer is its `SubagentHandback` message where it made one, and
   * its last assistant text otherwise.
   */
  public get lastReport(): null | string {
    return this.#lastReport.value;
  }

  /**
   * The size in tokens of the context the transcript's latest assistant message records, or `null`
   * where no assistant message records its usage, a {@link SyntheticModelId} record left out.
   *
   * Claude Code writes an API error as an assistant record with a zeroed usage, which would report
   * an empty context.
   */
  public get latestContextTokens(): null | number {
    return this.#latestContext.value;
  }

  /**
   * The spend of the transcript's last dispatch, its wall time leaving out the waits on agents the
   * context launched, or null where that dispatch records no valid start or end time.
   */
  public get latestDispatchSpend(): null | TranscriptDispatchSpend {
    const latest = this.dispatches.at(-1);
    if (latest === undefined || latest.startedAt === null || latest.endedAt === null) {
      return null;
    }
    const startedAt = DateTime.fromISO(latest.startedAt, { zone: TranscriptTimeZone });
    const endedAt = DateTime.fromISO(latest.endedAt, { zone: TranscriptTimeZone });
    if (!startedAt.isValid || !endedAt.isValid) {
      return null;
    }
    const { seconds } = endedAt.diff(startedAt, 'seconds');
    return {
      readTokens: latest.usage.input + latest.usage.cacheRead + latest.usage.cacheCreation,
      wallSeconds: Math.max(0, Math.floor(seconds - latest.agentWaitSeconds)),
    };
  }

  /**
   * The directory the session's process last started, resumed or forked in, or the
   * {@link SessionTranscript.startDirectory} where the transcript records none of the three.
   *
   * Claude Code discovers project subagents from the directory it launches in, so this is taken as
   * the directory the session's agent definitions were loaded from.
   */
  public get launchDirectory(): null | string {
    return this.#launchDirectory.value;
  }

  /**
   * The number of messages the transcript's context received after its launch prompt, leaving out
   * queued task notifications and queued hand-backs from agents the context launched.
   *
   * Claude Code delivers a message sent to a running subagent either as a new dispatch or as a
   * `queued_command` attachment, the route a task notification takes too, although it is no message
   * sent to the agent. A hand-back from the context's own agent is no such message either, since it
   * returns work the context asked for rather than steering it.
   */
  public get messagesAfterLaunch(): number {
    return (
      Math.max(0, this.dispatches.length - 1) +
      this.raw.filter(({ text, value }) => {
        if (!text.includes(QueuedCommandType)) {
          return false;
        }
        const attachment = field(value.value, 'attachment');
        return (
          stringField(attachment, 'type') === QueuedCommandType &&
          stringField(field(attachment, 'origin'), 'kind') !==
            TranscriptOriginKind.TaskNotification &&
          !this.#agentWaits.value.isFromOwnAgent(value.value)
        );
      }).length
    );
  }

  /**
   * The instant the transcript file was last modified, as an ISO timestamp.
   *
   * The timestamp serves as a cheap prefilter: a transcript last modified before a window cannot
   * reach it, so the caller skips the transcript without reading it.
   */
  public get modifiedAt(): string {
    return statSync(this.path).mtime.toISOString();
  }

  /**
   * The prompt a subagent was launched with, or null where the transcript opens on none.
   *
   * Claude Code files a subagent's launch prompt as the first `user` record of its transcript, with
   * string content, and no hook payload carries the prompt beside the agent's id.
   */
  public get openingPrompt(): null | string {
    return this.#openingPrompt.value;
  }

  /**
   * The transcripts of the session's other contexts: a main session's subagents, or a subagent's
   * parent session and its sibling subagents.
   */
  public get otherContexts(): readonly SessionTranscript[] {
    return this.#otherContexts.value;
  }

  public get preloadedCards(): readonly TranscriptCardMarker[] {
    return this.#delivery.value.preloadedCards;
  }

  public get ruleReads(): readonly TranscriptRuleRead[] {
    return this.#toolCalls.value.ruleReads;
  }

  public get sessionId(): string {
    return this.isSubagent
      ? basename(dirname(dirname(this.path)))
      : basename(this.path, TranscriptExtension);
  }

  public get shellCalls(): TranscriptShellCalls {
    return this.#shellCalls.value;
  }

  /**
   * The transcript's tool uses, each paired with the latest timestamp recorded up to its line.
   */
  public get stampedToolUses(): readonly TranscriptStampedToolUse[] {
    return this.#stampedToolUses.value;
  }

  public get startDirectory(): null | string {
    return this.#firstString('cwd');
  }

  public get startedAt(): null | string {
    return this.#firstString('timestamp');
  }

  /**
   * The size in tokens of the context the transcript opened with, or `null` where no assistant
   * message before the first tool use records its usage, a {@link SyntheticModelId} record left
   * out.
   *
   * Claude Code writes an API error as an assistant record with a zeroed usage, which would report
   * an empty context.
   */
  public get startingContextTokens(): null | number {
    return this.#startingContext.value;
  }

  public get toolUses(): readonly TranscriptToolUse[] {
    return this.#toolCalls.value.all;
  }

  /**
   * The paths of the files the transcript's Read calls returned whole, in call order.
   *
   * A Read counts only with no offset or limit, a result that did not fail and no truncation by the
   * tool. The Read tool truncates a large file on its own and reports it only in a separate
   * attachment line (type `read_truncation_notice`, naming the Read's tool use id), never in the
   * tool result or an error flag, so without that line a partial read would count as whole.
   */
  public get wholeFileReads(): readonly string[] {
    return this.#wholeFileReads.value;
  }

  /**
   * The directory the session works in at the end of the transcript, or null where the transcript
   * records none.
   *
   * A session that starts in one checkout and enters a worktree keeps the checkout as its
   * {@link SessionTranscript.startDirectory}, so the start alone misses where it works.
   */
  public get workingDirectory(): null | string {
    return this.#toolCalls.value.workingDirectory;
  }

  public get writes(): readonly TranscriptWrite[] {
    return this.#writes.value.all;
  }

  /**
   * Yields the transcripts a listing names, one at a time, and lists again for one that is gone at
   * its turn, yielding it from the path that now files it.
   *
   * Claude Code moves a session's transcript to another project folder when the session changes its
   * working directory or switches worktree, and its retention sweep removes old transcripts. A long
   * transcript can take minutes to parse, so a listed transcript can move or vanish before its
   * turn, and a stat of the old path then throws ENOENT.
   */
  static *#listedBy(list: () => readonly string[]): Generator<SessionTranscript, undefined> {
    const paths = list();
    for (const path of paths) {
      if (existsSync(path)) {
        yield SessionTranscript.at(path);
      } else {
        for (const moved of list()) {
          if (basename(moved) === basename(path) && !paths.includes(moved)) {
            yield SessionTranscript.at(moved);
          }
        }
      }
    }
  }

  static #projectTranscriptPathsIn(projectDirectory: string): string[] {
    return readdirSync(projectDirectory, { withFileTypes: true }).flatMap(entry => {
      if (entry.isFile()) {
        return entry.name.endsWith(TranscriptExtension) ? [join(projectDirectory, entry.name)] : [];
      }
      return entry.isDirectory()
        ? SessionTranscript.#transcriptPathsIn(
            join(projectDirectory, entry.name, SubagentsDirectory),
          )
        : [];
    });
  }

  static #timestampOf(text: string, valueOf: () => unknown): string | undefined {
    return text.includes('"timestamp":"') ? stringField(valueOf(), 'timestamp') : undefined;
  }

  /**
   * Lists the paths of the transcript files directly inside a directory, none where the directory
   * is absent.
   */
  static #transcriptPathsIn(directory: string): string[] {
    return existsSync(directory)
      ? readdirSync(directory, { withFileTypes: true }).flatMap(entry =>
          entry.isFile() && entry.name.endsWith(TranscriptExtension)
            ? [join(directory, entry.name)]
            : [],
        )
      : [];
  }

  static #windowsOf(writes: readonly TranscriptWrite[], checkoutRoot: string): WriteWindow[] {
    return writes.flatMap(write => {
      const calledAt = instantOf(write.timestamp);
      const resultedAt = instantOf(write.resultTimestamp);
      return write.isDenied || calledAt === null || resultedAt === null
        ? []
        : [{ calledAt, path: resolve(checkoutRoot, write.path), resultedAt }];
    });
  }

  static #writesAt(path: string): readonly TranscriptWrite[] {
    try {
      return SessionTranscript.at(path).writes;
    } catch (error) {
      if (!hasCode(error, 'ENOENT')) {
        throw error;
      }
      stdout.warn(`Cannot read the writes of the transcript at ${path}`, { cause: error });
      return [];
    }
  }

  #conversationTexts(markers: readonly string[]): LocatedText[] {
    return this.raw.flatMap((entry, line) => {
      if (!markers.some(marker => entry.text.includes(marker))) {
        return [];
      }
      const value = entry.value.value;
      const recordType = stringField(value, 'type');
      if (
        recordType !== TranscriptRecordType.User &&
        recordType !== TranscriptRecordType.Attachment
      ) {
        return [];
      }
      const toolUseIds = toolResultIdsOf(value);
      return stringsIn(value).map(text => {
        const toolUseId = toolUseIds.get(text);
        return toolUseId === undefined ? { line, text } : { line, text, toolUseId };
      });
    });
  }

  #doesEntryHaveAgentName(entry: TranscriptLine): boolean {
    return (
      entry.text.includes('"agentName":"') &&
      stringField(entry.value.value, 'agentName') !== undefined
    );
  }

  #firstString(key: string): null | string {
    for (const entry of this.raw) {
      const value = entry.text.includes(`"${key}":"`)
        ? stringField(entry.value.value, key)
        : undefined;
      if (value !== undefined) {
        return value;
      }
    }
    return null;
  }

  #isFixProposal({ input, name }: TranscriptToolUse): boolean {
    if (name !== 'Bash') {
      return name === FixProposalQuestionTool;
    }
    const command = stringField(input, 'command') ?? '';
    return ImproveCandidateAddPattern.test(command) && ImproveCandidateOptionsPattern.test(command);
  }

  #otherTranscriptFiles(checkoutRoot: string): readonly OtherTranscriptFile[] {
    const ownDirectory = this.isSubagent
      ? dirname(dirname(dirname(this.path)))
      : dirname(this.path);
    const projectsDirectory = dirname(ownDirectory);
    const encoded = checkoutRoot.replaceAll(EncodedCharacter, '-');
    const siblingDirectories = readdirSync(projectsDirectory, { withFileTypes: true }).flatMap(
      entry =>
        entry.isDirectory() && (entry.name === encoded || entry.name.startsWith(`${encoded}-`))
          ? [join(projectsDirectory, entry.name)]
          : [],
    );
    return [...new Set([ownDirectory, ...siblingDirectories])]
      .flatMap(directory => SessionTranscript.#projectTranscriptPathsIn(directory))
      .flatMap(path => {
        if (path === this.path) {
          return [];
        }
        const stats = statSync(path, { throwIfNoEntry: false });
        return stats === undefined ? [] : [{ modifiedAt: stats.mtimeMs, path }];
      });
  }

  #promptStarts(): number[] {
    const starts = this.raw.flatMap((entry, line) => {
      const promptId = entry.text.includes('"promptId"')
        ? stringField(entry.value.value, 'promptId')
        : undefined;
      return promptId === undefined ? [] : [{ line, promptId }];
    });
    return [
      0,
      ...starts.flatMap((start, index) => {
        const opening =
          stringsIn(field(field(this.raw.at(start.line)?.value.value, 'message'), 'content')).at(
            0,
          ) ?? '';
        return index > 0 &&
          start.promptId !== starts.at(index - 1)?.promptId &&
          opening.startsWith(ResumeMessageOpening)
          ? [start.line]
          : [];
      }),
    ];
  }

  /**
   * Yields the session transcripts filed for a checkout and its worktrees, one at a time.
   *
   * Returning an array keeps every parsed transcript alive, which runs out of memory at 4 GB, so
   * the method yields them one at a time.
   */
  public static *allUnder({
    checkoutRoot,
    projectsDirectory,
  }: SessionTranscriptLocation): Generator<SessionTranscript, undefined> {
    if (!existsSync(projectsDirectory)) {
      return;
    }
    const encoded = checkoutRoot.replaceAll(EncodedCharacter, '-');
    yield* SessionTranscript.#listedBy(() =>
      readdirSync(projectsDirectory, { withFileTypes: true })
        .flatMap(entry =>
          entry.isDirectory() &&
          (entry.name === encoded || entry.name.startsWith(`${encoded}${WorktreesInfix}`))
            ? transcriptsIn(join(projectsDirectory, entry.name), 1)
            : [],
        )
        .sort(),
    );
  }

  public static at(path: string): SessionTranscript {
    return new SessionTranscript(
      path,
      new Lazy(() =>
        readFileSync(path, 'utf8')
          .split('\n')
          .flatMap(text =>
            text === '' ? [] : [{ text, value: new Lazy(() => parsedJson(text, path)) }],
          ),
      ),
    );
  }

  /**
   * Yields the transcripts of the named sessions, each session's subagent transcripts included, one
   * at a time.
   *
   * A subagent's transcript is credited to its parent session, because the commits and pushes a
   * session holds a branch by are often made by the agents it dispatched.
   */
  public static *forSessions({
    projectsDirectory,
    sessionIds,
  }: SessionTranscriptsQuery): Generator<SessionTranscript, undefined> {
    if (!existsSync(projectsDirectory)) {
      return;
    }
    yield* SessionTranscript.#listedBy(() => {
      const projects = readdirSync(projectsDirectory, { withFileTypes: true }).flatMap(entry =>
        entry.isDirectory() ? [join(projectsDirectory, entry.name)] : [],
      );
      return sessionIds.flatMap(sessionId =>
        projects.flatMap(project => {
          const path = join(project, `${sessionId}${TranscriptExtension}`);
          const subagents = join(project, sessionId, SubagentsDirectory);
          return [
            ...(existsSync(path) ? [path] : []),
            ...SessionTranscript.#transcriptPathsIn(subagents),
          ];
        }),
      );
    });
  }

  /**
   * Resolves the {@link SessionTranscript.launchDirectory} of a session's main transcript, or null
   * where no transcript records one.
   *
   * A directory that no longer exists is returned as recorded, so a caller can tell a checkout
   * known to be removed from one that is unknown.
   */
  public static launchDirectoryOf({
    projectsDirectory,
    sessionId,
  }: LaunchDirectoryOfOptions): null | string {
    for (const transcript of SessionTranscript.forSessions({
      projectsDirectory,
      sessionIds: [sessionId],
    })) {
      if (!transcript.isSubagent) {
        return transcript.launchDirectory;
      }
    }
    return null;
  }

  /**
   * Builds the model over one subagent's transcript.
   *
   * Claude Code files a subagent's transcript at `<session>/subagents/agent-<id>.jsonl` beside the
   * main `<session>.jsonl`, and its docs do not say which of the two a `PreToolUse` payload's
   * `transcript_path` names, so both are accepted.
   */
  public static ofAgent({ agentId, transcriptPath }: AgentTranscriptQuery): SessionTranscript {
    const fileName = `${AgentTranscriptPrefix}${agentId}${TranscriptExtension}`;
    return SessionTranscript.at(
      basename(transcriptPath) === fileName
        ? transcriptPath
        : join(transcriptPath.slice(0, -TranscriptExtension.length), SubagentsDirectory, fileName),
    );
  }

  /**
   * Builds the model over the transcript of the context a hook ran in, a subagent's or the main
   * session's.
   */
  public static ofContext({ agentId, transcriptPath }: ContextTranscriptQuery): SessionTranscript {
    return agentId === undefined || agentId === ''
      ? SessionTranscript.at(transcriptPath)
      : SessionTranscript.ofAgent({ agentId, transcriptPath });
  }

  /**
   * Builds the model over the transcript of the subagent a message addresses, found by its agent id
   * or else by the name it was launched under, or `null` where neither names a subagent of the
   * session.
   *
   * A recipient written as `name [ref]` is matched by either part, the reference as an agent id.
   */
  public static ofRecipient({
    recipient,
    transcriptPath,
  }: RecipientTranscriptQuery): null | SessionTranscript {
    const refs = RecipientRefSuffix.exec(recipient)?.slice(1) ?? [];
    for (const agentId of [recipient, ...refs]) {
      const byId = SessionTranscript.ofAgent({ agentId, transcriptPath });
      if (existsSync(byId.path)) {
        return byId;
      }
    }
    const name = recipient.replace(RecipientRefSuffix, '');
    return (
      [
        ...SessionTranscript.forSessions({
          projectsDirectory: dirname(dirname(transcriptPath)),
          sessionIds: [basename(transcriptPath, TranscriptExtension)],
        }),
      ]
        .filter(
          transcript =>
            transcript.isSubagent &&
            (transcript.agentId === name || stringField(transcript.#meta.value, 'name') === name),
        )
        .toSorted((left, right) => right.modifiedAt.localeCompare(left.modifiedAt))
        .at(0) ?? null
    );
  }

  /**
   * Locates the first transcript line that proves a tool call's result reached the model, or null
   * where the transcript holds no such line or the file cannot be read.
   *
   * Claude Code writes the transcript asynchronously, so the message answering a result can still
   * be unwritten when its own tool calls' hooks run, while the request that carried the result was
   * logged before the model began answering; the earlier of two lines therefore proves delivery:
   *
   * 1. A model request logged after the line holding the call's result.
   * 2. An assistant message after the line holding the call's result whose `message.id` differs
   *    from the call's, since one message spans several lines and can write a sibling call after a
   *    call's result.
   */
  public answerLineOf(toolUseId: string): null | number {
    return this.#delivery.value.answerLineOf(toolUseId);
  }

  /**
   * Narrows the transcript to the events before an instant.
   *
   * A session that started inside a window keeps adding events after the window closes, and without
   * the cut the main holds come out 7.6% over.
   */
  public before(instant: string): SessionTranscript {
    return new SessionTranscript(
      this.path,
      new Lazy(() => {
        const end = this.raw.findIndex(({ text, value }) => {
          const timestamp = SessionTranscript.#timestampOf(text, () => value.value);
          return timestamp !== undefined && timestamp >= instant;
        });
        return end === -1 ? this.raw : this.raw.slice(0, end);
      }),
    );
  }

  /**
   * Lists the denials a reader finds in the transcript's user and attachment records, each located
   * on its line and, where a tool result carried it, its call.
   *
   * A `user` record can hold one result's text twice, so a denial repeated within one line counts
   * once, while an equal denial on a later line is a denial of its own.
   */
  public denials<Kind extends string>(
    reader: TranscriptDenialReader<Kind>,
  ): readonly LocatedTranscriptDenial<Kind>[] {
    const messageIds = new Map(
      this.toolUses.map(use => [use.id, messageIdOf(this.raw.at(use.line)?.value.value)]),
    );
    const located = new Map<string, LocatedTranscriptDenial<Kind>>();
    for (const { text, ...place } of this.#conversationTexts(reader.markers)) {
      const messageId = place.toolUseId === undefined ? undefined : messageIds.get(place.toolUseId);
      for (const denial of reader.denialsIn(text)) {
        const key = [
          place.line,
          place.toolUseId,
          denial.kind,
          denial.target,
          denial.count,
          denial.rules.join(','),
        ].join('|');
        if (!located.has(key)) {
          located.set(key, {
            ...denial,
            ...place,
            ...(messageId === undefined ? {} : { messageId }),
          });
        }
      }
    }
    return [...located.values()];
  }

  /**
   * Resolves the directory a tool call ran in, or null where the transcript records none.
   *
   * Claude Code writes the working directory on every transcript line and changes it on
   * EnterWorktree and ExitWorktree, so the line holding the call names the directory it ran in.
   */
  public directoryAt(use: TranscriptToolUse): null | string {
    return this.#toolCalls.value.directoryAt(use);
  }

  /**
   * Reports whether the transcript shows a tool call's result reached the model.
   *
   * @see {@link SessionTranscript.answerLineOf} for which lines show it, and why.
   */
  public hasAnsweredAfter(toolUseId: string): boolean {
    return this.answerLineOf(toolUseId) !== null;
  }

  /**
   * Reports whether a tool call failed, a call the transcript records a denial for left out.
   *
   * A denial record stands either for a call that never ran or for one the developer stopped
   * mid-run, whose effect Claude Code does not record, so neither outcome is a known failure.
   */
  public hasCallFailed(toolUseId: string): boolean {
    return this.#failedToolUseIds.value.has(toolUseId) && !this.#denialById.value.has(toolUseId);
  }

  /**
   * Reports whether a tool call's result holds a text and the transcript shows that result reached
   * the model.
   */
  public hasDeliveredText({ text, toolUseId }: TranscriptTextQuery): boolean {
    return (
      this.resultTextOf(toolUseId)?.includes(text) === true && this.hasAnsweredAfter(toolUseId)
    );
  }

  public hasTypedPromptAfter(promptId: null | string): boolean {
    return (
      promptId !== null &&
      existsSync(this.path) &&
      this.#developerPrompt.value.isTypedAfter(promptId)
    );
  }

  /**
   * Resolves the spend budget the transcript's last dispatch is held to as a run of an agent type,
   * which allows for the agents that dispatch launched of a type outside
   * {@link DispatchLimitExemptAgentTypes}.
   */
  public latestDispatchBudget(agentType: string): AgentSpendBudget {
    const typeBudget = BudgetsByAgentType.get(agentType) ?? DefaultAgentSpendBudget;
    const isOrchestrating = this.dispatches
      .at(-1)
      ?.launchedAgentTypes.some(type => !isDispatchLimitExemptAgentType(type));
    return isOrchestrating === true
      ? {
          readTokens: Math.max(typeBudget.readTokens, OrchestratorSpendBudget.readTokens),
          wallSeconds: Math.max(typeBudget.wallSeconds, OrchestratorSpendBudget.wallSeconds),
        }
      : typeBudget;
  }

  /**
   * Reports whether the developer's latest typed message names a term as a whole word.
   *
   * A model name in that message counts as the developer asking for that tier, so text the harness
   * injects into the message never counts: it can name models the developer never typed.
   *
   * @param {string} term The word to look for, matched without regard to letter case.
   */
  public latestPromptNames(term: string): boolean {
    return existsSync(this.path) && this.#developerPrompt.value.names(term);
  }

  /**
   * Resolves the spend of the transcript's last dispatch together with the budget it is held to as
   * a run of an agent type, or null where that dispatch records no spend or has read no more
   * tokens than the budget allows.
   */
  public readTokenOverrun(agentType: string): null | TranscriptReadTokenOverrun {
    const spend = this.latestDispatchSpend;
    const budget = this.latestDispatchBudget(agentType);
    return spend !== null && spend.readTokens > budget.readTokens ? { budget, spend } : null;
  }

  /**
   * Reads the text of a tool call's result as the transcript records it, or null where it records
   * no result for the call.
   */
  public resultTextOf(toolUseId: string): null | string {
    return this.#delivery.value.resultTextOf(toolUseId);
  }

  /**
   * Builds the test of whether a file under a checkout changed while a shell call the context ran
   * that can author a file, per {@link TranscriptShellCalls.isAuthoring}, was running, on the terms
   * {@link TranscriptShellWriteQuery.isEdited} sets for a file the context also edited.
   *
   * A change is not counted where its time falls between the call and the result, inclusive, of an
   * undenied `Edit`, `MultiEdit` or `Write` of the same file that another context of the session,
   * or any context of another session of the checkout, made.
   *
   * Another session of the checkout is one whose transcript is filed in this transcript's project
   * directory or in a sibling project directory named for the checkout root, because Claude Code
   * files a session's transcript under a project folder named after the directory the session was
   * launched in, so a session launched in a subdirectory of the checkout or in one of its worktrees
   * files its transcript in a sibling folder.
   *
   * A transcript is read only when its file was modified at or after the change, since a covering
   * write's result is recorded after the change. A transcript that is gone when it is read is
   * skipped with a warning, so a write in it is not seen and the change is still counted, and any
   * other read failure throws.
   */
  public shellWritesUnder(checkoutRoot: string): TranscriptShellWrites {
    const lastWrites = new Lazy(
      (): Map<string, TranscriptWrite> =>
        new Map(
          this.writes.flatMap(write =>
            write.isDenied ? [] : [[resolve(checkoutRoot, write.path), write] as const],
          ),
        ),
    );
    const otherFiles = new Lazy(() => this.#otherTranscriptFiles(checkoutRoot));
    const otherWindows = new Map<string, readonly WriteWindow[]>();

    const otherWindowsAt = (path: string): readonly WriteWindow[] => {
      const known = otherWindows.get(path);
      if (known !== undefined) {
        return known;
      }
      const windows = SessionTranscript.#windowsOf(SessionTranscript.#writesAt(path), checkoutRoot);
      otherWindows.set(path, windows);
      return windows;
    };

    const isWithin = (modifiedAt: number, { calledAt, resultedAt }: WriteWindow): boolean =>
      calledAt <= modifiedAt && modifiedAt <= resultedAt;

    const isShellCovered = (
      modifiedAt: number,
      { absolutePath, isEdited }: TranscriptShellWriteQuery,
    ): boolean => {
      if (!isEdited) {
        return this.shellCalls
          .covering(modifiedAt)
          .some(call => TranscriptShellCalls.isAuthoring(call));
      }
      const lastWrite = lastWrites.value.get(absolutePath);
      return (
        lastWrite !== undefined &&
        this.shellCalls
          .coveringAfter(modifiedAt, lastWrite)
          .some(call => TranscriptShellCalls.isAuthoring(call))
      );
    };
    return {
      isWrittenAt: (modifiedAt, file) =>
        isShellCovered(modifiedAt, file) &&
        !otherFiles.value.some(
          other =>
            other.modifiedAt >= modifiedAt &&
            otherWindowsAt(other.path).some(
              window => window.path === file.absolutePath && isWithin(modifiedAt, window),
            ),
        ),
    };
  }

  /**
   * Reports whether the transcript shows that a tool call was denied before it ran.
   */
  public wasCallDenied(toolUseId: string): boolean {
    return this.#denialById.value.get(toolUseId)?.isUnrun === true;
  }
}
