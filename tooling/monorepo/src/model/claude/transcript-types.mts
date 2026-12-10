import type { AgentSpendBudget } from '../../config/spend-budgets.mts';
import type { Lazy } from '../base/index.mts';

/**
 * Describes one requirements card a write-gate denial carried, as read back out of a transcript.
 */
export interface TranscriptDenialCard {
  /**
   * The length of the card's text in the denial, in bytes.
   */
  readonly bytes: number;
  /**
   * Whether the denial carried the card ahead for a later write rather than for the write it held.
   */
  readonly isAhead: boolean;
  readonly stem: string;
}

/**
 * Defines a text to look for in the result of one tool call.
 */
export interface TranscriptTextQuery {
  readonly text: string;
  readonly toolUseId: string;
}

/**
 * Describes one write-gate denial or notice, as read back out of a transcript.
 */
export interface TranscriptDenial<Kind extends string = string> {
  /**
   * The requirements cards the denial carried, absent on a denial that carries none.
   */
  readonly carried?: {
    readonly cards: readonly TranscriptDenialCard[];
    /**
     * Whether Claude Code cut the denial to a persisted-output preview, which it does to a tool
     * result past its size limit.
     */
    readonly isCut: boolean;
    /**
     * The stems of the cards the denial lists as already carried by an earlier call's denial.
     */
    readonly referenced: readonly string[];
  };
  readonly count: number;
  readonly kind: Kind;
  readonly rules: readonly string[];
  readonly target: string;
}

/**
 * Defines how a caller reads its own denials out of transcript text.
 *
 * The reader is passed in because `@tooling/monorepo` cannot import `@tooling/agents`, which owns
 * the denial template.
 */
export interface TranscriptDenialReader<Kind extends string = string> {
  readonly denialsIn: (text: string) => readonly TranscriptDenial<Kind>[];
  /**
   * The substrings a line must contain to be parsed, a cheap prefilter that avoids parsing every
   * line.
   */
  readonly markers: readonly string[];
}

/**
 * Describes a {@link TranscriptDenial} together with the transcript line it appears on and the tool
 * call whose result carried it.
 */
export interface LocatedTranscriptDenial<
  Kind extends string = string,
> extends TranscriptDenial<Kind> {
  /**
   * The index of the transcript line the denial appears on, which places it before or after a later
   * rule read.
   */
  readonly line: number;
  /**
   * The id of the assistant message that made the call whose result carried the denial, absent
   * where the transcript names none.
   */
  readonly messageId?: string;
  /**
   * The id of the tool call whose result carried the denial, absent where the denial text sits
   * outside a tool result that names one.
   */
  readonly toolUseId?: string;
}

/**
 * Describes a rule the harness attached to a session, as the transcript records it.
 */
export interface TranscriptAttachment {
  readonly line: number;
  /**
   * The checkout root the rule attached under, kept because the same rule attaches again under each
   * root, the main checkout and a worktree.
   */
  readonly root: string;
  readonly stem: string;
}

/**
 * Describes a `Read` of a rule's file in the library, the index, the wiki or the mirror, as the
 * transcript records it.
 */
export interface TranscriptRuleRead {
  /**
   * Whether the read carried neither an offset nor a limit, because the write gate releases a hold
   * only on such a read.
   */
  readonly isFull: boolean;
  readonly line: number;
  readonly stem: string;
}

/**
 * Describes one tool call an assistant message made, as the transcript records it.
 */
export interface TranscriptToolUse {
  readonly id: string;
  readonly input: unknown;
  readonly line: number;
  readonly name: string;
}

/**
 * Defines a {@link TranscriptToolUse} paired with the latest time the transcript records up to it.
 */
export interface TranscriptStampedToolUse extends TranscriptToolUse {
  /**
   * The latest timestamp on any transcript line up to and including the use's own line, or `null`
   * where none of those lines carries one.
   */
  readonly latestTimestamp: null | string;
}

/**
 * Defines the transcript lines a {@link TranscriptToolCalls} reads, and the directory the session
 * started in.
 */
export interface TranscriptToolCallsSource {
  readonly lines: readonly TranscriptLine[];
  readonly startDirectory: null | string;
}

/**
 * Describes one `Edit`, `MultiEdit` or `Write` call that has a tool result, as the transcript
 * records it.
 *
 * A call with no result is left out because it may or may not have landed: the session can end
 * between a call and its result.
 */
export interface TranscriptWrite {
  /**
   * The file's text before the write, taken from the tool result's `originalFile`, or null where
   * the result carries none. A created file and a refused write are null, and so is a landed edit
   * whose result omits the text, so a null cannot mark a denial and
   * {@link TranscriptWrite.isDenied} does.
   */
  readonly before: null | string;
  readonly input: unknown;
  /**
   * Whether the write's tool result is an error, in which case the write never ran.
   */
  readonly isDenied: boolean;
  readonly line: number;
  /**
   * The raw model id of the assistant entry holding the tool call, or null where the entry lacks
   * one.
   */
  readonly model: null | string;
  readonly path: string;
  /**
   * The raw timestamp of the transcript line holding the call's tool result, or null where the call
   * has no result line yet or that line lacks one.
   */
  readonly resultTimestamp: null | string;
  /**
   * The raw timestamp of the assistant entry holding the tool call, or null where the entry lacks
   * one.
   */
  readonly timestamp: null | string;
  readonly tool: string;
}

/**
 * Defines a span of a session's transcript, as a sum of its usage reads it.
 */
export interface TranscriptSpan {
  /**
   * The usage of each distinct assistant message among the span's values, as
   * {@link distinctUsagesOf} collects them.
   */
  readonly usages: readonly unknown[];
  readonly values: readonly unknown[];
}

/**
 * Defines the token counts of a span of a session.
 */
export interface TranscriptUsage {
  readonly cacheCreation: number;
  readonly cacheRead: number;
  readonly input: number;
  readonly output: number;
}

/**
 * Defines the advisor calls a span of a session made, with the tokens and the wall time they spent.
 */
export interface TranscriptAdvisorUsage {
  readonly calls: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly seconds: number;
}

/**
 * Defines one dispatch of a context, the span of a transcript from a prompt to the next.
 */
export interface TranscriptDispatch {
  /**
   * The advisor calls the dispatch made, whose tokens {@link TranscriptDispatch.usage} leaves out.
   */
  readonly advisor: TranscriptAdvisorUsage;
  /**
   * The seconds the dispatch spent waiting on agents its context launched, in that dispatch or an
   * earlier one.
   *
   * @see {@link TranscriptAgentWaits.waitSecondsIn} for what counts as waiting rather than work.
   */
  readonly agentWaitSeconds: number;
  /**
   * The ISO timestamp of the dispatch's last event, or null when it has none.
   */
  readonly endedAt: null | string;
  readonly firstLine: number;
  /**
   * Whether the dispatch resumes an earlier one, reported apart because a resume replays its
   * context, which matters for per-agent-type spend budgets.
   */
  readonly isResumed: boolean;
  readonly lastLine: number;
  /**
   * The agent type of each launch the dispatch made, one entry per launch, null for a launch whose
   * call named no type.
   */
  readonly launchedAgentTypes: readonly (null | string)[];
  /**
   * The largest context, in tokens, that any assistant message of the dispatch records.
   */
  readonly peakContextTokens: number;
  /**
   * The number of distinct assistant messages the dispatch records, a {@link SyntheticModelId}
   * record left out.
   */
  readonly requests: number;
  readonly startedAt: null | string;
  readonly toolCalls: number;
  readonly usage: TranscriptUsage;
}

/**
 * Defines what one dispatch spent, in tokens read and seconds of wall time, the waits on agents its
 * context launched left out of that time.
 */
export interface TranscriptDispatchSpend {
  readonly readTokens: number;
  readonly wallSeconds: number;
}

/**
 * Defines a dispatch's spend paired with the budget whose tokens read it exceeds.
 */
export interface TranscriptReadTokenOverrun {
  readonly budget: AgentSpendBudget;
  readonly spend: TranscriptDispatchSpend;
}

/**
 * Defines what the waits on a context's own agents are read from.
 */
export interface TranscriptAgentWaitsSource {
  readonly lines: readonly TranscriptLine[];
  readonly toolUses: readonly TranscriptToolUse[];
}

/**
 * Defines a run of transcript lines, bounded by its first and last line, both included.
 */
export type TranscriptLineSpan = Pick<TranscriptDispatch, 'firstLine' | 'lastLine'>;

/**
 * Describes one agent launch, as the transcript records it.
 */
export interface TranscriptAgentLaunch {
  readonly agentId: string;
  /**
   * The agent type the launching call named, or null where it named none.
   */
  readonly agentType: null | string;
  readonly isForeground: boolean;
  /**
   * The index of the transcript line holding the launching call.
   */
  readonly line: number;
  readonly resultLine: number;
}

/**
 * Defines a stretch of time between two instants, each in milliseconds since the Unix epoch.
 */
export interface TranscriptTimeSpan {
  readonly endedAt: number;
  readonly startedAt: number;
}

/**
 * Defines the state carried from one transcript line to the next while waits are collected.
 */
export interface TranscriptWaitScan {
  /**
   * The instant the context's open wait began, in milliseconds since the Unix epoch, or null where
   * no wait is open.
   */
  readonly idleSince: null | number;
  readonly waits: readonly TranscriptTimeSpan[];
}

/**
 * Defines where a checkout's session transcripts are filed.
 *
 * Claude Code files a transcript under the session's checkout path, encoded with every
 * non-alphanumeric character turned into `-`, and each worktree gets a directory of its own whose
 * name extends the main checkout's encoding.
 */
export interface SessionTranscriptLocation {
  readonly checkoutRoot: string;
  readonly projectsDirectory: string;
}

export interface SessionTranscriptsQuery {
  readonly projectsDirectory: string;
  readonly sessionIds: readonly string[];
}

/**
 * Defines what locates one subagent's transcript, as a hook payload carries it.
 */
export interface AgentTranscriptQuery {
  readonly agentId: string;
  readonly transcriptPath: string;
}

/**
 * Defines what locates the transcript of the subagent a `SendMessage` call addresses.
 */
export interface RecipientTranscriptQuery {
  /**
   * The agent id the call addresses, or the name the agent was launched under, either one possibly
   * followed by a bracketed reference, as in `name [ref]`.
   */
  readonly recipient: string;
  readonly transcriptPath: string;
}

/**
 * Defines what locates the transcript of the context a hook ran in, a subagent's or the main
 * session's, as the hook payload carries it.
 */
export interface ContextTranscriptQuery {
  readonly agentId: string | undefined;
  readonly transcriptPath: string;
}

/**
 * Describes a `rule-card <stem> <digest>` marker line a preloaded card-bundle skill carries, as the
 * transcript records it.
 */
export interface TranscriptCardMarker {
  readonly digest: string;
  readonly stem: string;
  /**
   * The card text that follows the marker, as it reached the context.
   *
   * A preloaded bundle can arrive cut short, leaving a marker whose card did not arrive whole.
   */
  readonly text: string;
}

export interface TranscriptLine {
  readonly text: string;
  readonly value: Lazy<unknown>;
}

/**
 * Describes one `Bash` call and the span from its start to its end, as the transcript records it.
 */
export interface TranscriptShellCall {
  readonly command: string;
  /**
   * The time the call ended, which for a background call is the time of the first task
   * notification naming its tool-use id, or `Infinity` where none does.
   *
   * The result line of a background call marks only its launch.
   */
  readonly endedAt: number;
  readonly isGitOnly: boolean;
  readonly startedAt: number;
  readonly toolUseId: string;
}

/**
 * Defines a file whose latest change a context's shell calls are tested for.
 */
export interface TranscriptShellWriteQuery {
  readonly absolutePath: string;
  /**
   * The verdict that the context also wrote the file through `Edit`, `MultiEdit` or `Write`, so
   * that only a shell call started after that write's result counts, on the terms
   * {@link TranscriptShellCalls.coveringAfter} sets.
   */
  readonly isEdited: boolean;
}

/**
 * Defines the test of whether a context's shell calls wrote a file under a checkout.
 */
export interface TranscriptShellWrites {
  /**
   * The test of whether a shell call other than one that runs git alone was running when the file
   * changed at the given time, on the terms {@link TranscriptShellWriteQuery.isEdited} sets for a
   * file the context also edited, and no undenied `Edit`, `MultiEdit` or `Write` of the file by
   * another context of the session, or by any context of another session of the checkout, spans
   * that time from its call to its result, inclusive.
   *
   * A write in a transcript that is gone when it is read is not seen, so a change it covers is
   * still counted.
   */
  readonly isWrittenAt: (modifiedAt: number, file: TranscriptShellWriteQuery) => boolean;
}
