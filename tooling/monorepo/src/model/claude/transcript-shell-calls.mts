import { field, stringField } from '@tooling/lib/claude-hooks';

import type {
  TranscriptLine,
  TranscriptShellCall,
  TranscriptToolUse,
} from './transcript-types.mts';

import { Lazy } from '../base/index.mts';

import {
  BackgroundStartTaskId,
  ContentBlockType,
  LineContinuation,
  MovedToBackgroundTaskId,
  NotifiedToolUseId,
  OutputFilterStatement,
  PipeOperator,
  RepositoryFixerStatement,
  RipgrepPreprocessorFlag,
  RipgrepStage,
  ShellExpansionCharacter,
  StatementSeparator,
  TaskNotificationMarker,
  TaskStopMarker,
  ToolResultKey,
  ToolResultMarker,
  TranscriptToolName,
} from './constants.mts';
import { contentOf, timestampMillisOf } from './util.mts';

const ShellToolName = 'Bash';

const ShellToolNameMarker = `"name":"${ShellToolName}"`;

const GitStatement = /^\s*git(?:\s|$)/;

const QuotedOrEscaped = /"(?:[^"\\]|\\.)*"|'[^']*'|\\./gs;

const EscapedCharacter = /\\./gs;

const Substitution = /\$\(|`|<\(/;

const FileRedirect = />(?!&[\d-])/;

const unquotedOf = (command: string): string =>
  command.replaceAll(QuotedOrEscaped, match => {
    if (match === LineContinuation) {
      return '';
    }
    return match.startsWith('"') && Substitution.test(match.replaceAll(EscapedCharacter, ''))
      ? '$('
      : '_';
  });

const isPipelineOf = (pipeline: string, allowed: RegExp): boolean =>
  pipeline
    .split('|')
    .every(
      (stage, position) =>
        allowed.test(stage) || (position > 0 && OutputFilterStatement.test(stage)),
    );

/**
 * Reports whether a command could hand ripgrep a `--pre` preprocessor, which can write any file.
 *
 * The raw command is tested, since the shell can spell the flag through quoting or expansion.
 */
const canRunPreprocessor = (command: string): boolean =>
  ShellExpansionCharacter.test(command) || RipgrepPreprocessorFlag.test(command);

const runsOnly = (command: string, allowed: RegExp): boolean => {
  const unquoted = unquotedOf(command);
  if (Substitution.test(unquoted) || FileRedirect.test(unquoted)) {
    return false;
  }
  const piped = unquoted.replaceAll(PipeOperator, '|');
  if (RipgrepStage.test(piped) && canRunPreprocessor(command)) {
    return false;
  }
  const pipelines = piped.split(StatementSeparator).filter(pipeline => pipeline.trim() !== '');
  return pipelines.length > 0 && pipelines.every(pipeline => isPipelineOf(pipeline, allowed));
};

interface StartedShellCall extends Pick<
  TranscriptShellCall,
  'command' | 'isGitOnly' | 'startedAt'
> {
  /**
   * Whether the call's input asked to run in the background, which says nothing of a call Claude
   * Code moved there later.
   */
  readonly isRequestedInBackground: boolean;
  readonly line: number;
  readonly messageId: string | undefined;
}

interface TrackedShellCall {
  readonly call: TranscriptShellCall;
  readonly start: StartedShellCall;
}

const messageIdOf = (value: unknown): string | undefined =>
  stringField(field(value, 'message'), 'id');

const startsIn = (value: unknown, line: number): [string, StartedShellCall][] => {
  const startedAt = timestampMillisOf(value);
  if (startedAt === null) {
    return [];
  }
  return contentOf(value).flatMap(block => {
    const id = stringField(block, 'id');
    const input = field(block, 'input');
    const command = stringField(input, 'command') ?? '';
    return stringField(block, 'type') === ContentBlockType.ToolUse &&
      stringField(block, 'name') === ShellToolName &&
      id !== undefined
      ? [
          [
            id,
            {
              command,
              isGitOnly: runsOnly(command, GitStatement),
              isRequestedInBackground: field(input, 'run_in_background') === true,
              line,
              messageId: messageIdOf(value),
              startedAt,
            },
          ],
        ]
      : [];
  });
};

/**
 * Reads the texts in which a transcript line can carry a task notification.
 *
 * Claude Code writes a notification as a message's string content, as a line's own content or as
 * an attachment's prompt. A tool result's content is an array, so skipping array content keeps a
 * result that quotes a notification from ending a call.
 */
const notificationTextsOf = (value: unknown): string[] =>
  [
    field(field(value, 'message'), 'content'),
    field(value, 'content'),
    field(field(value, 'attachment'), 'prompt'),
  ].filter(text => typeof text === 'string');

const notifiedIn = (value: unknown): [string, number][] => {
  const notifiedAt = timestampMillisOf(value);
  return notifiedAt === null
    ? []
    : notificationTextsOf(value).flatMap(text =>
        [...text.matchAll(NotifiedToolUseId)].map(([, toolUseId]): [string, number] => [
          toolUseId,
          notifiedAt,
        ]),
      );
};

const taskStopsIn = (value: unknown): [string, string][] =>
  contentOf(value).flatMap((block): [string, string][] => {
    const id = stringField(block, 'id');
    const taskId = stringField(field(block, 'input'), 'task_id');
    return stringField(block, 'type') === ContentBlockType.ToolUse &&
      stringField(block, 'name') === TranscriptToolName.TaskStop &&
      id !== undefined &&
      taskId !== undefined
      ? [[id, taskId]]
      : [];
  });

/**
 * Reads the instants a line records a successful `TaskStop` result at, keyed by the task stopped.
 *
 * A stop that fails leaves the task as it was, so only a result that is not an error ends a call.
 */
const stoppedIn = (value: unknown, taskStops: ReadonlyMap<string, string>): [string, number][] => {
  const stoppedAt = timestampMillisOf(value);
  return stoppedAt === null
    ? []
    : contentOf(value).flatMap((block): [string, number][] => {
        const taskId = taskStops.get(stringField(block, 'tool_use_id') ?? '');
        return stringField(block, 'type') === ContentBlockType.ToolResult &&
          field(block, 'is_error') !== true &&
          taskId !== undefined
          ? [[taskId, stoppedAt]]
          : [];
      });
};

interface ShellCallEndings {
  readonly notified: ReadonlyMap<string, number>;
  /**
   * The instant each background task was stopped, keyed by its task id rather than a tool-use id.
   */
  readonly stopped: ReadonlyMap<string, number>;
}

interface ShellCallResult extends ShellCallEndings {
  readonly block: unknown;
  readonly resultedAt: number;
  readonly toolUseId: string;
  readonly value: unknown;
}

const resultTextOf = (block: unknown): string => stringField(block, 'content') ?? '';

/**
 * Reads the id of the task Claude Code moved a call's command to, or undefined where the command
 * stayed in the foreground.
 *
 * Claude Code keeps a moved command running after its tool result. The line's `toolUseResult`
 * decides where it is present, because the result text also holds the command's own output.
 */
const movedTaskIdOf = ({
  block,
  value,
}: Pick<ShellCallResult, 'block' | 'value'>): string | undefined => {
  const toolUseResult = field(value, ToolResultKey);
  return toolUseResult === undefined
    ? MovedToBackgroundTaskId.exec(resultTextOf(block))?.at(1)
    : stringField(toolUseResult, 'backgroundTaskId');
};

/**
 * Resolves the instant a call ended: its result for a call that failed or ran in the foreground,
 * and for a call that ran in the background, whether it asked to or was moved there, the earlier of
 * its task notification and the stop of its task.
 *
 * A failed result leaves no command running, even for a call that asked to run in the background.
 * Claude Code writes no task notification for a call that `TaskStop` stopped, so the stop is the
 * only end such a call records.
 */
const endedAtOf = (
  { isRequestedInBackground }: StartedShellCall,
  { block, notified, resultedAt, stopped, toolUseId, value }: ShellCallResult,
): number => {
  if (field(block, 'is_error') === true) {
    return resultedAt;
  }
  const taskId = isRequestedInBackground
    ? (BackgroundStartTaskId.exec(resultTextOf(block))?.at(1) ?? '')
    : movedTaskIdOf({ block, value });
  return taskId === undefined
    ? resultedAt
    : Math.min(
        notified.get(toolUseId) ?? Number.POSITIVE_INFINITY,
        stopped.get(taskId) ?? Number.POSITIVE_INFINITY,
      );
};

interface ShellCallIndex extends ShellCallEndings {
  readonly started: ReadonlyMap<string, StartedShellCall>;
}

const endsIn = (
  value: unknown,
  { notified, started, stopped }: ShellCallIndex,
): TrackedShellCall[] => {
  const resultedAt = timestampMillisOf(value);
  return resultedAt === null
    ? []
    : contentOf(value).flatMap(block => {
        const toolUseId = stringField(block, 'tool_use_id') ?? '';
        const start = started.get(toolUseId);
        return stringField(block, 'type') === ContentBlockType.ToolResult && start !== undefined
          ? [
              {
                call: {
                  command: start.command,
                  endedAt: endedAtOf(start, {
                    block,
                    notified,
                    resultedAt,
                    stopped,
                    toolUseId,
                    value,
                  }),
                  isGitOnly: start.isGitOnly,
                  startedAt: start.startedAt,
                  toolUseId,
                },
                start,
              },
            ]
          : [];
      });
};

const resultIdsIn = (value: unknown): string[] =>
  contentOf(value).flatMap(block => {
    const toolUseId = stringField(block, 'tool_use_id');
    return stringField(block, 'type') === ContentBlockType.ToolResult && toolUseId !== undefined
      ? [toolUseId]
      : [];
  });

const toolUseIdIn = (value: unknown): string | undefined =>
  stringField(
    contentOf(value).find(block => stringField(block, 'type') === ContentBlockType.ToolUse),
    'id',
  );

const isCovering = ({ endedAt, startedAt }: TranscriptShellCall, instant: number): boolean =>
  startedAt <= instant && instant <= endedAt;

/**
 * Owns the `Bash` calls a transcript records, each with the time it started and the time it ended,
 * a background call ending at its task notification or at the stop of its task.
 */
export class TranscriptShellCalls {
  readonly #tracked = new Lazy(() => this.#read());
  readonly #calls = new Lazy(() => this.#tracked.value.map(({ call }) => call));
  readonly #lines: readonly TranscriptLine[];
  readonly #resultLines = new Lazy(
    (): Map<string, number> =>
      new Map(
        this.#lines
          .flatMap(({ text, value }, line) =>
            text.includes(ToolResultMarker)
              ? resultIdsIn(value.value).map((toolUseId): [string, number] => [toolUseId, line])
              : [],
          )
          .toReversed(),
      ),
  );

  private constructor(lines: readonly TranscriptLine[]) {
    this.#lines = lines;
  }

  public get calls(): readonly TranscriptShellCall[] {
    return this.#calls.value;
  }

  #read(): readonly TrackedShellCall[] {
    const events = this.#lines.map(({ text, value }, line) => ({
      notifications: text.includes(TaskNotificationMarker) ? notifiedIn(value.value) : [],
      starts: text.includes(ShellToolNameMarker) ? startsIn(value.value, line) : [],
      taskStops: text.includes(TaskStopMarker) ? taskStopsIn(value.value) : [],
    }));
    const started = new Map(events.flatMap(({ starts }) => starts));
    if (started.size === 0) {
      return [];
    }
    const notified = new Map(events.flatMap(({ notifications }) => notifications).toReversed());
    const taskStops = new Map(events.flatMap(event => event.taskStops));
    const stopped = new Map(
      this.#lines
        .flatMap(({ text, value }) =>
          text.includes(ToolResultMarker) ? stoppedIn(value.value, taskStops) : [],
        )
        .toReversed(),
    );
    return this.#lines.flatMap(({ text, value }) =>
      text.includes(ToolResultMarker) ? endsIn(value.value, { notified, started, stopped }) : [],
    );
  }

  /**
   * Decides whether a shell call can have authored a file it wrote, which a call that runs only git
   * or only the repository's formatters and lint fixers cannot.
   */
  public static isAuthoring({ command, isGitOnly }: TranscriptShellCall): boolean {
    return !isGitOnly && !runsOnly(command, RepositoryFixerStatement);
  }

  public static of(lines: readonly TranscriptLine[]): TranscriptShellCalls {
    return new TranscriptShellCalls(lines);
  }

  public covering(instant: number): readonly TranscriptShellCall[] {
    return this.calls.filter(call => isCovering(call, instant));
  }

  /**
   * Lists the calls that cover an instant and that started in a later message than a write, after
   * the write's result was recorded, or none where the write's line names no tool use or its result
   * is not recorded.
   *
   * Claude Code records one message across several transcript lines and can land a write while a
   * shell call from the same message is still running, so only a call that starts after the write's
   * result can be told to have changed the file after the write.
   */
  public coveringAfter(
    instant: number,
    use: Pick<TranscriptToolUse, 'line'>,
  ): readonly TranscriptShellCall[] {
    const covering = this.#tracked.value.filter(({ call }) => isCovering(call, instant));
    if (covering.length === 0) {
      return [];
    }
    const value = this.#lines.at(use.line)?.value.value;
    const toolUseId = toolUseIdIn(value);
    if (toolUseId === undefined) {
      return [];
    }
    const resultLine = this.#resultLines.value.get(toolUseId);
    if (resultLine === undefined) {
      return [];
    }
    const messageId = messageIdOf(value);
    return covering.flatMap(({ call, start }) =>
      start.line > resultLine && start.messageId !== messageId ? [call] : [],
    );
  }
}
