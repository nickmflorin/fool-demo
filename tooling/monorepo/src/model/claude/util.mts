import { readdirSync } from 'node:fs';
import { join } from 'node:path';

import { DateTime } from 'luxon';
import { stdout } from '@larder/node-lib/output/stdout';
import { field, stringField } from '@tooling/lib/claude-hooks';

import type { OwnAgentOriginKind, TurnEndingToolName, WakeRecordType } from './constants.mts';
import type {
  TranscriptAdvisorUsage,
  TranscriptCardMarker,
  TranscriptLine,
  TranscriptSpan,
  TranscriptUsage,
} from './transcript-types.mts';

import {
  AdvisorCallBlockType,
  AdvisorResultBlockType,
  AdvisorToolName,
  ContentBlockType,
  IterationType,
  OwnAgentOriginKinds,
  QueuedCommandType,
  SyntheticModelId,
  ToolResultKey,
  TranscriptExtension,
  TranscriptRecordType,
  TranscriptTimeZone,
  TurnEndingToolNames,
  WakeRecordTypes,
} from './constants.mts';

const MaxDepth = 3;
const ErrorResultMarker = '"is_error":true';
const SkillBaseOpening = 'Base directory for this skill:';
const CardMarkerPattern = /^rule-card (\S+) (\S+)$/gm;

export const parsedJson = (text: string, source: string): unknown => {
  try {
    const value: unknown = JSON.parse(text);
    return value;
  } catch (error) {
    stdout.warn(`Skipping a line of ${source} that is not JSON`, { cause: error });
    return null;
  }
};

/**
 * Collects the strings in a value, leaving out everything under `toolUseResult`.
 *
 * The `toolUseResult` field duplicates the text of the tool result, which doubles each denial.
 */
export const stringsIn = (value: unknown): string[] => {
  if (typeof value === 'string') {
    return [value];
  }
  if (Array.isArray(value)) {
    return value.flatMap(item => stringsIn(item));
  }
  if (value !== null && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, item]) =>
      key === ToolResultKey ? [] : stringsIn(item),
    );
  }
  return [];
};

export const messageIdOf = (value: unknown): string | undefined =>
  stringField(value, 'type') === TranscriptRecordType.Assistant
    ? stringField(field(value, 'message'), 'id')
    : undefined;

export const contentOf = (value: unknown): unknown[] => {
  const content = field(field(value, 'message'), 'content');
  return Array.isArray(content) ? content : [];
};

/**
 * Reads the instant a transcript record carries as its timestamp, in milliseconds since the Unix
 * epoch, returning null where the record carries no valid one.
 */
export const timestampMillisOf = (value: unknown): null | number => {
  const timestamp = DateTime.fromISO(stringField(value, 'timestamp') ?? '', {
    zone: TranscriptTimeZone,
  });
  return timestamp.isValid ? timestamp.toMillis() : null;
};

/**
 * Narrows a value to an origin kind with which an agent can wake the context that launched it.
 */
export const isOwnAgentOriginKind = (value: unknown): value is OwnAgentOriginKind =>
  OwnAgentOriginKinds.includes(value as OwnAgentOriginKind);

/**
 * Narrows a value to the name of a tool a context calls to end its turn and wait.
 */
export const isTurnEndingToolName = (value: unknown): value is TurnEndingToolName =>
  TurnEndingToolNames.includes(value as TurnEndingToolName);

/**
 * Narrows a value to a record type on which a transcript carries the origin of a wake.
 */
export const isWakeRecordType = (value: unknown): value is WakeRecordType =>
  WakeRecordTypes.includes(value as WakeRecordType);

const queuedCommandOriginOf = (value: unknown): unknown => {
  const attachment = field(value, 'attachment');
  return stringField(attachment, 'type') === QueuedCommandType
    ? field(attachment, 'origin')
    : undefined;
};

const userOriginOf = (value: unknown): unknown => field(value, 'origin');

/**
 * Defines the reader of a wake's origin for each record type that carries one.
 */
export const WakeOriginReaders: Record<WakeRecordType, (value: unknown) => unknown> = {
  [TranscriptRecordType.Attachment]: queuedCommandOriginOf,
  [TranscriptRecordType.User]: userOriginOf,
};

const countField = (holder: unknown, key: string): number => {
  const value = field(holder, key);
  return typeof value === 'number' ? value : 0;
};

const inputSideOf = (holder: unknown): number =>
  countField(holder, 'input_tokens') +
  countField(holder, 'cache_read_input_tokens') +
  countField(holder, 'cache_creation_input_tokens');

const iterationsOf = (usage: unknown, type: IterationType): unknown[] => {
  const iterations = field(usage, 'iterations');
  return Array.isArray(iterations)
    ? iterations.filter(iteration => stringField(iteration, 'type') === type)
    : [];
};

/**
 * Collects the usage of each distinct assistant message in a span of transcript values, leaving out
 * every {@link SyntheticModelId} record.
 *
 * Claude Code splits one assistant message across several transcript lines that each carry the
 * same usage, so a usage counted per line would be counted once for every line. It also writes an
 * API error, such as a rate limit, as an assistant record with a zeroed usage, which would count as
 * a request with an empty context.
 */
export const distinctUsagesOf = (values: readonly unknown[]): unknown[] => {
  const byMessage = new Map(
    values.flatMap((value, index) => {
      const message = field(value, 'message');
      const usage = field(message, 'usage');
      return stringField(value, 'type') === TranscriptRecordType.Assistant &&
        stringField(message, 'model') !== SyntheticModelId &&
        usage !== undefined
        ? [[stringField(message, 'id') ?? String(index), usage] as const]
        : [];
    }),
  );
  return [...byMessage.values()];
};

/**
 * Measures the size in tokens of the context one assistant message's usage records.
 */
export const contextTokensOf = (usage: unknown): number =>
  inputSideOf(iterationsOf(usage, IterationType.Message).at(-1) ?? usage);

const advisorSecondsOf = (values: readonly unknown[]): number => {
  const blocks = values.flatMap(value => {
    const millis = timestampMillisOf(value);
    return millis === null ? [] : contentOf(value).map(block => ({ block, millis }));
  });
  const answeredAt = new Map(
    blocks.flatMap(({ block, millis }) => {
      const id = stringField(block, 'tool_use_id');
      return stringField(block, 'type') === AdvisorResultBlockType && id !== undefined
        ? [[id, millis] as const]
        : [];
    }),
  );
  return blocks
    .flatMap(({ block, millis }) => {
      const id = stringField(block, 'id');
      const answered = id === undefined ? undefined : answeredAt.get(id);
      return stringField(block, 'type') === AdvisorCallBlockType &&
        stringField(block, 'name') === AdvisorToolName &&
        answered !== undefined
        ? [Math.floor((answered - millis) / 1000)]
        : [];
    })
    .reduce((total, seconds) => total + seconds, 0);
};

/**
 * Sums the advisor calls a {@link TranscriptSpan} records, with the tokens and the wall time they
 * spent.
 *
 * Claude Code counts an `advisor_message` iteration in none of a usage's top-level counts, so the
 * advisor's tokens show only in `iterations`, and its wall time only in the gap between the
 * `server_tool_use` record of a call and its `advisor_tool_result`.
 */
export const advisorUsageOf = ({ usages, values }: TranscriptSpan): TranscriptAdvisorUsage => {
  const iterations = usages.flatMap(usage => iterationsOf(usage, IterationType.AdvisorMessage));
  return {
    calls: iterations.length,
    inputTokens: iterations.reduce<number>((total, entry) => total + inputSideOf(entry), 0),
    outputTokens: iterations.reduce<number>(
      (total, entry) => total + countField(entry, 'output_tokens'),
      0,
    ),
    seconds: advisorSecondsOf(values),
  };
};

/**
 * Sums the token counts of a list of usages, each assistant message's usage given once, as
 * {@link distinctUsagesOf} collects them.
 */
export const usageOf = (usages: readonly unknown[]): TranscriptUsage =>
  usages.reduce<TranscriptUsage>(
    (total, usage) => ({
      cacheCreation: total.cacheCreation + countField(usage, 'cache_creation_input_tokens'),
      cacheRead: total.cacheRead + countField(usage, 'cache_read_input_tokens'),
      input: total.input + countField(usage, 'input_tokens'),
      output: total.output + countField(usage, 'output_tokens'),
    }),
    { cacheCreation: 0, cacheRead: 0, input: 0, output: 0 },
  );

/**
 * Collects the ids of the tool calls whose result a transcript marks as an error.
 *
 * The harness marks a call's result `is_error` where the call was denied or failed.
 */
export const failedToolUseIdsIn = (lines: readonly TranscriptLine[]): Set<string> =>
  new Set(
    lines.flatMap(entry =>
      entry.text.includes(ErrorResultMarker)
        ? contentOf(entry.value.value).flatMap(block =>
            stringField(block, 'type') === ContentBlockType.ToolResult &&
            field(block, 'is_error') === true
              ? (stringField(block, 'tool_use_id') ?? [])
              : [],
          )
        : [],
    ),
  );

export const toolResultIdsOf = (value: unknown): Map<string, string> =>
  new Map(
    contentOf(value)
      .toReversed()
      .flatMap(block => {
        const id = stringField(block, 'tool_use_id');
        return stringField(block, 'type') === ContentBlockType.ToolResult && id !== undefined
          ? stringsIn(block).map(text => [text, id] as const)
          : [];
      }),
  );

export const transcriptsIn = (directory: string, depth: number): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      return depth < MaxDepth ? transcriptsIn(path, depth + 1) : [];
    }
    return entry.name.endsWith(TranscriptExtension) ? [path] : [];
  });

export const preloadedSkillTextsOf = (value: unknown): string[] =>
  stringField(value, 'type') === TranscriptRecordType.User && field(value, 'isMeta') === true
    ? contentOf(value).flatMap(block => {
        const text = stringField(block, 'text');
        return text?.startsWith(SkillBaseOpening) === true ? [text] : [];
      })
    : [];

export const cardMarkersIn = (text: string): TranscriptCardMarker[] => {
  const markers = [...text.matchAll(CardMarkerPattern)];
  return markers.map((match, index) => ({
    digest: match.slice(2, 3).join(''),
    stem: match.slice(1, 2).join(''),
    text: text
      .slice(match.index + match.slice(0, 1).join('').length, markers.at(index + 1)?.index)
      .trim(),
  }));
};
