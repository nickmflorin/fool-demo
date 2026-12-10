import { ActivityRecord } from './rows/activity-row.mts';

const TargetKeys = ['file_path', 'command', 'pattern', 'description', 'prompt'] as const;
const TargetLength = 40;

/**
 * Defines the changes a hook event can make to a session's activity record.
 */
export const ActivityMode = Object.freeze({
  Clear: 'clear',
  Set: 'set',
  Thinking: 'thinking',
} as const);

export type ActivityMode = (typeof ActivityMode)[keyof typeof ActivityMode];

const ActivityModes = Object.values(ActivityMode);

export const isActivityMode = (value: unknown): value is ActivityMode =>
  ActivityModes.includes(value as ActivityMode);

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/**
 * Extracts the target a tool call's input names, as the first line of its value cut to a fixed
 * length, or an empty string where the input names none.
 */
export const targetOf = (toolInput: unknown): string => {
  if (!isObject(toolInput)) {
    return '';
  }
  for (const key of TargetKeys) {
    const value = toolInput[key];
    if (value !== undefined && value !== null && value !== false) {
      const text = typeof value === 'string' ? value : JSON.stringify(value);
      return text.split('\n', 1).join('').slice(0, TargetLength);
    }
  }
  return '';
};

const ActivityModeHandlers = {
  [ActivityMode.Clear]: record => record.clear(),
  [ActivityMode.Set]: (record, input) =>
    record.record(
      typeof input.tool_name === 'string' ? input.tool_name : '',
      targetOf(input.tool_input),
    ),
  [ActivityMode.Thinking]: record => record.markThinking(),
} as const satisfies Record<
  ActivityMode,
  (record: ActivityRecord, input: Record<string, unknown>) => void
>;

/**
 * Applies a hook event to its session's {@link ActivityRecord} as the change its mode names, and
 * changes nothing where the event carries no session id.
 */
export const recordActivity = (options: {
  readonly mode: ActivityMode;
  readonly stdin: string;
  readonly temporaryDirectory: string;
}): void => {
  const input: unknown = JSON.parse(options.stdin);
  if (!isObject(input) || typeof input.session_id !== 'string' || input.session_id === '') {
    return;
  }
  const record = new ActivityRecord({
    sessionId: input.session_id,
    temporaryDirectory: options.temporaryDirectory,
  });
  ActivityModeHandlers[options.mode](record, input);
};
