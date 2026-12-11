/**
 * Declares the protocol a Claude Code hook speaks: the payload it reads, the context its runner
 * hands it and the answer it gives.
 *
 * A hook's guard and the seeding of a fresh worktree read this file before the checkout has an
 * install, so it imports only Node's built-ins, and a file in that set reaches it by relative path.
 */
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { text as streamText } from 'node:stream/consumers';

/**
 * Defines the events a hook in this repository is registered on.
 */
export type HookEventName =
  | 'PostToolUse'
  | 'PostToolUseFailure'
  | 'PreToolUse'
  | 'SessionEnd'
  | 'SessionStart'
  | 'Stop'
  | 'SubagentStart'
  | 'SubagentStop'
  | 'UserPromptExpansion'
  | 'UserPromptSubmit';

/**
 * Defines the events whose answer injects text into the conversation through `additionalContext`.
 *
 * A `PreToolUse` answer is a permission decision as well, which {@link PreToolUseOutput} shapes,
 * and Claude Code reads no `hookSpecificOutput` from a `SessionEnd` hook.
 */
export type ContextEventName = Exclude<HookEventName, 'PreToolUse' | 'SessionEnd'>;

/**
 * Defines the one answer a PreToolUse guard gives a call it has an opinion about: a permission
 * decision with its reason, or advice attached to a call it lets through.
 */
export type PreToolUseOutput =
  | {
      readonly additionalContext: string;
      readonly hookEventName: 'PreToolUse';
      readonly permissionDecision?: never;
      readonly permissionDecisionReason?: never;
    }
  | {
      readonly additionalContext?: never;
      readonly hookEventName: 'PreToolUse';
      readonly permissionDecision: 'allow' | 'ask' | 'deny';
      readonly permissionDecisionReason: string;
      // <--- DEMO ONLY ---> autopilot: the tool input an allowing hook answer replaces
      /**
       * The tool input the call runs with in place of its own, which an allowing answer may give.
       */
      readonly updatedInput?: Readonly<Record<string, unknown>>;
    };

/**
 * Defines the answer Claude Code reads under `hookSpecificOutput`.
 */
export type HookSpecificOutput =
  | PreToolUseOutput
  | {
      readonly additionalContext: string;
      readonly hookEventName: ContextEventName;
      readonly permissionDecision?: never;
      readonly permissionDecisionReason?: never;
    };

/**
 * Defines the answer a hook gives about the turn rather than about one event: blocking it with a
 * reason the session is shown, or a message shown to the developer alone.
 */
export type TurnDecision =
  | {
      readonly decision: 'block';
      readonly hookEventName?: never;
      readonly reason: string;
      readonly systemMessage?: never;
    }
  | {
      readonly decision?: never;
      readonly hookEventName?: never;
      readonly reason?: never;
      readonly systemMessage: string;
    };

/**
 * Defines what a hook returns: an answer for one event, a decision about the turn, or null for a
 * silent pass.
 */
export type HookOutcome = HookSpecificOutput | null | TurnDecision;

/**
 * Defines what the runner knows about a hook's run beyond its payload.
 *
 * @template Mode The modes the hook's registry entry declares.
 */
export interface HookContext<Mode extends string = string> {
  /**
   * The arguments the settings command passes after the hook's identifier.
   */
  readonly args: readonly string[];
  /**
   * The checkout the runner was launched from, which a hook declared in another workspace still
   * acts on.
   */
  readonly checkoutRoot: string;
  /**
   * The directory the payload's relative paths resolve against: the payload's `cwd` where it
   * carries one, then the project directory the harness pinned, then the process's own.
   */
  readonly cwd: string;
  /**
   * The mode the hook's variable selects, or the registry entry's fallback where it is unset or
   * empty.
   */
  readonly mode: Mode;
  /**
   * The session id made a file name by {@link sessionSegment}, from `nosession` where the payload
   * carries none.
   */
  readonly session: string;
}

/**
 * Defines the function a hook exports, which the runner calls with the parsed payload.
 *
 * @template Mode The modes the hook's registry entry declares.
 */
export type Hook<Mode extends string = string> = (
  payload: unknown,
  context: HookContext<Mode>,
) => HookOutcome | Promise<HookOutcome>;

const UnsafeFileNameCharacters = /[^A-Za-z0-9._-]/g;

/**
 * Reads the whole of standard input as text, which is how Claude Code hands a hook its payload.
 *
 * @param {NodeJS.ReadableStream} input The stream to read, `process.stdin` in a hook.
 *
 * @returns {Promise<string>} The payload, still unparsed.
 */
export const readStdin = (input: NodeJS.ReadableStream): Promise<string> => streamText(input);

/**
 * Reads one property of a value that may not be an object at all.
 *
 * @param {unknown} holder The value to read from.
 * @param {string} key The property's name.
 *
 * @returns {unknown} The property's value, or undefined where the holder is no object or lacks it.
 */
export const field = (holder: unknown, key: string): unknown => {
  if (typeof holder !== 'object' || holder === null || !(key in holder)) {
    return undefined;
  }
  return Reflect.get(holder, key);
};

/**
 * Reports whether a value is an object carrying a property, whatever the property holds.
 *
 * @param {unknown} holder The value to inspect.
 * @param {string} key The property's name.
 *
 * @returns {boolean} Whether the property is present.
 */
export const hasField = (holder: unknown, key: string): boolean =>
  typeof holder === 'object' && holder !== null && key in holder;

/**
 * Reads one property of a value, keeping it only where it is a string.
 *
 * @param {unknown} holder The value to read from.
 * @param {string} key The property's name.
 *
 * @returns {string | undefined} The string, or undefined where the property is absent or not one.
 */
export const stringField = (holder: unknown, key: string): string | undefined => {
  const value = field(holder, key);
  return typeof value === 'string' ? value : undefined;
};

/**
 * Reads one property of a value, keeping it only where it is an array.
 *
 * @param {unknown} holder The value to read from.
 * @param {string} key The property's name.
 *
 * @returns {unknown[]} The array, or an empty one where the property is absent or is not one.
 */
export const arrayField = (holder: unknown, key: string): unknown[] => {
  const value = field(holder, key);
  return Array.isArray(value) ? value : [];
};

/**
 * Reduces a session id to one path segment, so a state file keyed on it lands inside its state
 * directory.
 *
 * The id arrives in the hook's payload rather than from this repository, and an empty id, `.` and
 * `..` pass the character class whole, where a join would name the directory or its parent.
 *
 * @param {string} sessionId The session id, as the hook payload carries it.
 *
 * @returns {string} The segment, `_` in place of an id that names no file.
 */
export const sessionSegment = (sessionId: string): string => {
  const segment = sessionId.replaceAll(UnsafeFileNameCharacters, '_');
  return segment === '' || segment === '.' || segment === '..' ? '_' : segment;
};

/**
 * Defines the session the runner hands a hook whose payload carries no `session_id`, which a hook
 * compares against so that calls with no session never share one state file.
 */
export const NoSession = 'nosession';

/**
 * Defines the most characters of added context a hook hands over whole.
 *
 * Claude Code replaces added context past that many characters with a preview of about 2 KB.
 */
export const AdditionalContextLimit = 10_000;

/**
 * Returns a decision refusing the call, with the reason the agent is shown.
 *
 * @param {string} reason Why the call is refused, and the route that stays inside the rule.
 *
 * @returns {PreToolUseOutput} A deny decision carrying the reason.
 */
export const denial = (reason: string): PreToolUseOutput => ({
  hookEventName: 'PreToolUse',
  permissionDecision: 'deny',
  permissionDecisionReason: reason,
});

/**
 * Returns a decision putting the call to a human, with the reason the prompt carries.
 *
 * @param {string} reason What the human is approving.
 *
 * @returns {PreToolUseOutput} An ask decision carrying the reason.
 */
export const approvalPrompt = (reason: string): PreToolUseOutput => ({
  hookEventName: 'PreToolUse',
  permissionDecision: 'ask',
  permissionDecisionReason: reason,
});

/**
 * Returns a decision letting the call run with no prompt, with a reason written only to the debug
 * log.
 *
 * Claude Code applies an `allow` to the whole Bash call, so an allowance given for one command in
 * a chain runs every other command in it unprompted too. It never overrides a matching `ask` or
 * `deny` permission rule.
 *
 * @param {string} reason
 *   Why every command in the call is safe to run unprompted, as the debug log records it.
 *
 * @returns {PreToolUseOutput} An allow decision carrying the reason.
 */
export const allowance = (reason: string): PreToolUseOutput => ({
  hookEventName: 'PreToolUse',
  permissionDecision: 'allow',
  permissionDecisionReason: reason,
});

/**
 * Returns an answer letting the call through with advice injected beside its result.
 *
 * @param {string} context The text injected beside the call's result.
 *
 * @returns {PreToolUseOutput} An answer that lets the call through with the text attached.
 */
export const advice = (context: string): PreToolUseOutput => ({
  additionalContext: context,
  hookEventName: 'PreToolUse',
});

/**
 * Builds the object Claude Code reads from a hook's outcome.
 *
 * @param {NonNullable<HookOutcome>} outcome The outcome a hook returned.
 *
 * @returns {TurnDecision | { readonly hookSpecificOutput: HookSpecificOutput }}
 *   A decision about the turn as it is, or an answer for one event under `hookSpecificOutput`.
 */
export const hookAnswerObjectOf = (
  outcome: NonNullable<HookOutcome>,
): TurnDecision | { readonly hookSpecificOutput: HookSpecificOutput } =>
  outcome.hookEventName === undefined ? outcome : { hookSpecificOutput: outcome };

/**
 * Renders a hook's outcome as the text it writes to stdout, which is nothing where it has none.
 *
 * Claude Code reads an answer for one event under `hookSpecificOutput`, and a decision about the
 * turn at the top level of the object.
 *
 * @param {HookOutcome} outcome The outcome, or null for a silent pass.
 *
 * @returns {string} The JSON the harness reads, or an empty string.
 */
export const renderAnswer = (outcome: HookOutcome): string =>
  outcome === null ? '' : JSON.stringify(hookAnswerObjectOf(outcome));

/**
 * Resolves a setting the way a shell's `${NAME:-fallback}` does, where an empty value counts as
 * unset.
 *
 * The guards first written in shell read their switches this way, and a spec that blanks a mode
 * variable relies on it to mean the default rather than an unrecognized value.
 *
 * @param {string | undefined} value The variable's value.
 * @param {string} fallback The value an unset or empty variable takes.
 *
 * @returns {string} The value, or the fallback where the value is unset or empty.
 */
export const settingOr = (value: string | undefined, fallback: string): string =>
  value === undefined || value === '' ? fallback : value;

/**
 * Returns a value with every trailing newline removed, as a shell's command substitution leaves the
 * value it captures.
 *
 * @param {string} value The captured text.
 *
 * @returns {string} The text, with no trailing newline.
 */
export const withoutTrailingNewlines = (value: string): string => value.replace(/\n+$/, '');

/**
 * Describes one replacement an `Edit` or a `MultiEdit` call makes, as its `tool_input` carries it.
 *
 * The strings stay optional because an absent string and an empty one differ to a caller that
 * rebuilds the file's text from before the edit.
 */
export interface FileEdit {
  readonly new_string: string | undefined;
  readonly old_string: string | undefined;
  readonly replace_all: boolean;
}

const fileEditOf = (edit: unknown): FileEdit => ({
  new_string: stringField(edit, 'new_string'),
  old_string: stringField(edit, 'old_string'),
  replace_all: field(edit, 'replace_all') === true,
});

/**
 * Defines how {@link FileWrite.textAfter} applies the call.
 */
export interface TextAfterOptions {
  /**
   * The treatment of a replacement whose old text the file does not hold: `append` adds its new
   * text at the end, so a reader errs toward treating the text as changed, and `keep` leaves the
   * text as it was, for a caller that asks only whether a write adds content.
   *
   * @default 'append'
   */
  readonly onMissing?: 'append' | 'keep';
}

interface MissingEditParts {
  readonly newString: string;
  readonly text: string;
}

const MissingEditResults = {
  append: ({ newString, text }) => `${text}\n${newString}`,
  keep: ({ text }) => text,
} as const satisfies Record<
  NonNullable<TextAfterOptions['onMissing']>,
  (parts: MissingEditParts) => string
>;

const applyFileEdit = (text: string, edit: FileEdit, onMissing: 'append' | 'keep'): string => {
  const oldString = edit.old_string ?? '';
  const newString = edit.new_string ?? '';
  const at = oldString === '' ? -1 : text.indexOf(oldString);
  if (at === -1) {
    return MissingEditResults[onMissing]({ newString, text });
  }
  if (edit.replace_all) {
    return text.split(oldString).join(newString);
  }
  return `${text.slice(0, at)}${newString}${text.slice(at + oldString.length)}`;
};

const reverseFileEdit = (text: string, edit: FileEdit): string | undefined => {
  const { new_string: replacement, old_string: old } = edit;
  const start = replacement === undefined || replacement === '' ? -1 : text.indexOf(replacement);
  if (
    old === undefined ||
    replacement === undefined ||
    start === -1 ||
    text.includes(replacement, start + 1)
  ) {
    return undefined;
  }
  return `${text.slice(0, start)}${old}${text.slice(start + replacement.length)}`;
};

/**
 * Reads the `tool_input` of a `Write`, `Edit` or `MultiEdit` call as one write to a file.
 */
export class FileWrite {
  /**
   * The replacements the call makes, in order, empty for a `Write`.
   */
  public readonly edits: readonly FileEdit[];

  /**
   * The text the call adds: a `Write`'s whole content, or each replacement's new text joined by
   * newlines.
   */
  public get addedText(): string {
    return this.content ?? this.edits.map(edit => edit.new_string ?? '').join('\n');
  }

  /**
   * Whether the call carries the whole file, as a `Write` does, rather than replacements.
   */
  public get isWholeFile(): boolean {
    return this.content !== undefined;
  }

  private readonly content: string | undefined;
  private readonly input: unknown;

  public constructor(input: unknown) {
    this.input = input;
    this.content = stringField(input, 'content');
    this.edits = (hasField(input, 'new_string') ? [input] : arrayField(input, 'edits')).map(
      fileEditOf,
    );
  }

  /**
   * Returns the file's text once the call is applied to the text it held before.
   *
   * A replacement whose old text the file does not hold is appended unless the options keep the
   * text instead, as {@link TextAfterOptions.onMissing} sets out.
   */
  public textAfter(before: string, options: TextAfterOptions = {}): string {
    const onMissing = options.onMissing ?? 'append';
    return (
      this.content ??
      this.edits.reduce<string>((text, edit) => applyFileEdit(text, edit, onMissing), before)
    );
  }

  /**
   * Rebuilds the file's text before the call from the text it left, or returns undefined where the
   * original cannot be recovered: a `Write`, a replacement whose new text is empty or missing, or
   * one whose new text occurs twice.
   */
  public textBefore(after: string): string | undefined {
    if (this.isWholeFile) {
      return undefined;
    }
    const edits = field(this.input, 'edits');
    const each = Array.isArray(edits) ? edits.map(fileEditOf) : [fileEditOf(this.input)];
    return each.reduceRight<string | undefined>(
      (current, edit) => (current === undefined ? undefined : reverseFileEdit(current, edit)),
      after,
    );
  }
}

/**
 * Reads the agent type a hook payload names, or undefined for a call from the main context.
 *
 * Claude Code's payload carries `agent_id` and `agent_type` only for a call a subagent makes, and
 * an empty value counts as absent.
 */
export const agentTypeOf = (payload: unknown): string | undefined => {
  const agentId = stringField(payload, 'agent_id');
  const agentType = stringField(payload, 'agent_type');
  return agentId === undefined || agentId === '' || agentType === undefined || agentType === ''
    ? undefined
    : agentType;
};

/**
 * Resolves a hook's state directory: the override where one is given, and otherwise a folder of the
 * given name in the system's temporary directory.
 *
 * @param {string} name The folder's name under the temporary directory.
 * @param {string | undefined} override
 *   The directory the hook's own environment variable names, which the caller reads and passes.
 *
 * @returns {string} The absolute path of the state directory.
 */
export const hookStateDir = (name: string, override: string | undefined): string =>
  override ?? join(tmpdir(), name);
