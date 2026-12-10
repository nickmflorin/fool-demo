import { DateTime, Interval } from 'luxon';
import { field, stringField } from '@tooling/lib/claude-hooks';

import type {
  TranscriptAgentLaunch,
  TranscriptAgentWaitsSource,
  TranscriptLine,
  TranscriptLineSpan,
  TranscriptTimeSpan,
  TranscriptToolUse,
  TranscriptWaitScan,
} from './transcript-types.mts';

import { Lazy } from '../base/index.mts';

import {
  AgentLaunchStatus,
  ContentBlockType,
  TaskIdPattern,
  ToolResultKey,
  ToolResultMarker,
  TranscriptOriginKind,
  TranscriptRecordType,
  TranscriptToolName,
} from './constants.mts';
import {
  contentOf,
  isOwnAgentOriginKind,
  isTurnEndingToolName,
  isWakeRecordType,
  stringsIn,
  timestampMillisOf,
  WakeOriginReaders,
} from './util.mts';

/**
 * Resolves which agents a transcript's context launched and how long it waited on them.
 */
export class TranscriptAgentWaits {
  readonly #lines: readonly TranscriptLine[];
  readonly #resultLineById = new Lazy(
    (): Map<string, number> =>
      new Map(
        this.#lines.flatMap(({ text, value }, line) =>
          text.includes(ToolResultMarker) &&
          stringField(value.value, 'type') === TranscriptRecordType.User
            ? contentOf(value.value).flatMap(block => {
                const id = stringField(block, 'tool_use_id');
                return stringField(block, 'type') === ContentBlockType.ToolResult &&
                  id !== undefined
                  ? [[id, line] as const]
                  : [];
              })
            : [],
        ),
      ),
  );
  readonly #toolUses: readonly TranscriptToolUse[];
  readonly #launches = new Lazy((): TranscriptAgentLaunch[] =>
    this.#toolUses.flatMap(use => {
      if (use.name !== TranscriptToolName.Agent) {
        return [];
      }
      const resultLine = this.#resultLineById.value.get(use.id);
      if (resultLine === undefined) {
        return [];
      }
      const result = field(this.#lines.at(resultLine)?.value.value, ToolResultKey);
      const agentId = stringField(result, 'agentId');
      return agentId === undefined
        ? []
        : [
            {
              agentId,
              agentType: stringField(use.input, 'subagent_type') ?? null,
              isForeground: stringField(result, 'status') === AgentLaunchStatus.Foreground,
              line: use.line,
              resultLine,
            },
          ];
    }),
  );
  readonly #agentIds = new Lazy(
    (): Set<string> => new Set(this.#launches.value.map(({ agentId }) => agentId)),
  );

  private constructor({ lines, toolUses }: TranscriptAgentWaitsSource) {
    this.#lines = lines;
    this.#toolUses = toolUses;
  }

  static #isWaitingTurn(value: unknown): boolean {
    return contentOf(value).every(
      block =>
        stringField(block, 'type') !== ContentBlockType.ToolUse ||
        isTurnEndingToolName(stringField(block, 'name')),
    );
  }

  static #secondsCovered(spans: readonly TranscriptTimeSpan[]): number {
    const intervals = spans.flatMap(({ endedAt, startedAt }) =>
      endedAt > startedAt
        ? [Interval.fromDateTimes(DateTime.fromMillis(startedAt), DateTime.fromMillis(endedAt))]
        : [],
    );
    return Math.floor(
      Interval.merge(intervals).reduce((total, merged) => total + merged.length(), 0) / 1000,
    );
  }

  static #wakeOriginOf(value: unknown): unknown {
    const type = stringField(value, 'type');
    return isWakeRecordType(type) ? WakeOriginReaders[type](value) : undefined;
  }

  #foregroundWaitsIn(span: TranscriptLineSpan): TranscriptTimeSpan[] {
    return this.#launchesWithin(span).flatMap(({ isForeground, line, resultLine }) => {
      if (!isForeground) {
        return [];
      }
      const startedAt = timestampMillisOf(this.#lines.at(line)?.value.value);
      const endedAt = timestampMillisOf(this.#lines.at(resultLine)?.value.value);
      return startedAt === null || endedAt === null ? [] : [{ endedAt, startedAt }];
    });
  }

  #idleWaitsIn({ firstLine, lastLine }: TranscriptLineSpan): readonly TranscriptTimeSpan[] {
    return this.#lines
      .slice(firstLine, lastLine + 1)
      .reduce<TranscriptWaitScan>((scan, { value }) => this.#scanned(scan, value.value), {
        idleSince: null,
        waits: [],
      }).waits;
  }

  #launchesWithin({ firstLine, lastLine }: TranscriptLineSpan): TranscriptAgentLaunch[] {
    return this.#launches.value.filter(({ line }) => line >= firstLine && line <= lastLine);
  }

  #scanned({ idleSince, waits }: TranscriptWaitScan, value: unknown): TranscriptWaitScan {
    if (stringField(value, 'type') === TranscriptRecordType.Assistant) {
      return {
        idleSince: TranscriptAgentWaits.#isWaitingTurn(value) ? timestampMillisOf(value) : null,
        waits,
      };
    }
    if (idleSince === null || TranscriptAgentWaits.#wakeOriginOf(value) === undefined) {
      return { idleSince, waits };
    }
    const endedAt = timestampMillisOf(value);
    return {
      idleSince: null,
      waits:
        endedAt !== null && this.isFromOwnAgent(value)
          ? [...waits, { endedAt, startedAt: idleSince }]
          : waits,
    };
  }

  public static of(source: TranscriptAgentWaitsSource): TranscriptAgentWaits {
    return new TranscriptAgentWaits(source);
  }

  /**
   * Reports whether a transcript record is a hand-back or a task notification from an agent the
   * transcript's context launched.
   */
  public isFromOwnAgent(value: unknown): boolean {
    const origin = TranscriptAgentWaits.#wakeOriginOf(value);
    const kind = stringField(origin, 'kind');
    if (!isOwnAgentOriginKind(kind)) {
      return false;
    }
    switch (kind) {
      case TranscriptOriginKind.Peer:
        return this.#agentIds.value.has(stringField(origin, 'senderTaskId') ?? '');
      case TranscriptOriginKind.TaskNotification:
        return stringsIn(value).some(text =>
          [...text.matchAll(TaskIdPattern)].some(match =>
            this.#agentIds.value.has(match.slice(1, 2).join('')),
          ),
        );
    }
  }

  /**
   * Lists the agent type of each agent the context launched within a span of transcript lines, null
   * for a launch whose call named no type.
   */
  public launchedTypesIn(span: TranscriptLineSpan): (null | string)[] {
    return this.#launchesWithin(span).map(({ agentType }) => agentType);
  }

  /**
   * Totals the whole seconds a span of transcript lines spent waiting on agents the context
   * launched, in that span or an earlier one, counting overlapping waits once.
   *
   * A resumed orchestrator can sit idle on an agent an earlier dispatch launched, and that waiting
   * is not work.
   *
   * Claude Code shows a background launch's completion only as a later wake record, so the time
   * between a turn ending and that wake is waiting rather than work.
   */
  public waitSecondsIn(span: TranscriptLineSpan): number {
    return TranscriptAgentWaits.#secondsCovered([
      ...this.#foregroundWaitsIn(span),
      ...this.#idleWaitsIn(span),
    ]);
  }
}
