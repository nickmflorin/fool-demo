import path from 'node:path';

import type { TriggerInvocation } from './types.mts';
import type { FocusDefinition } from '../focus-areas/types.mts';
import type { HookInput, HookOutput } from '../hook-runtime/types.mts';
import type { FocusTrigger } from '../schema/types.mts';

import { readFocusSettings } from '../focus-areas/focus-settings.mts';
import { isPlainObject } from '../guards.mts';
import { CliPath } from '../hook-runtime/runtime.mts';
import { areaDefinition, isUsableArea, loadFocusAreas } from '../ledger/ledger.mts';
import { ledgerExists, locateLedger } from '../ledger/paths.mts';
import { isSessionId } from '../schema/predicates.mts';

import { TriggerHookEvent } from './constants.mts';

interface TriggerNoteInput {
  readonly invocation: TriggerInvocation;
  readonly sessionId: string;
}

const SlashCommand = /^\/(\S+)/;
const McpToolPrefix = 'mcp__';
const PluginSeparator = ':';

const promptInvocation = (input: HookInput): null | TriggerInvocation => {
  if (typeof input.prompt !== 'string') {
    return null;
  }
  const name = SlashCommand.exec(input.prompt.trimStart())?.at(1);
  return name === undefined ? null : { kind: 'skill', name };
};

const toolInvocation = (input: HookInput): null | TriggerInvocation => {
  if (input.tool_name === 'Skill') {
    return isPlainObject(input.tool_input) && typeof input.tool_input.skill === 'string'
      ? { kind: 'skill', name: input.tool_input.skill }
      : null;
  }
  return typeof input.tool_name === 'string' && input.tool_name.startsWith(McpToolPrefix)
    ? { kind: 'tool', name: input.tool_name }
    : null;
};

const InvocationOf = {
  [TriggerHookEvent.PostToolUse]: toolInvocation,
  [TriggerHookEvent.UserPromptSubmit]: promptInvocation,
} as const satisfies Record<TriggerHookEvent, (input: HookInput) => null | TriggerInvocation>;

const matchesTrigger = (trigger: FocusTrigger, invocation: TriggerInvocation): boolean => {
  const named = trigger[invocation.kind];
  if (named === undefined) {
    return false;
  }
  return (
    named === invocation.name ||
    (invocation.kind === 'skill' &&
      !named.includes(PluginSeparator) &&
      invocation.name.endsWith(`${PluginSeparator}${named}`))
  );
};

const triggeredAreas = (cwd: string, invocation: TriggerInvocation): FocusDefinition[] => {
  const located = locateLedger(cwd);
  if (!located.ok || !ledgerExists(located.root)) {
    return [];
  }
  return loadFocusAreas(located.root, readFocusSettings(located)).flatMap(area => {
    if (!isUsableArea(area)) {
      return [];
    }
    const definition = areaDefinition(area);
    const fires =
      definition.status === 'active' &&
      (definition.triggers ?? []).some(trigger => matchesTrigger(trigger, invocation));
    return fires ? [definition] : [];
  });
};

const triggerNote = (
  definition: FocusDefinition,
  { invocation, sessionId }: TriggerNoteInput,
): string =>
  [
    `improve: the ${invocation.kind} \`${invocation.name}\` is a trigger of the focus area ` +
      `${definition.id}: ${definition.name}.`,
    definition.watch.trim(),
    'Once the step is done, stage each finding this area describes that it surfaced, then carry ' +
      `on: \`node "${CliPath}" candidate add --session ${sessionId} --focus ${definition.id} ` +
      '[--match <existing-id>] --title "<one line>" --description "<two to five sentences>" ' +
      "--details '<json of measurements and paths>'`",
  ].join('\n\n');

/**
 * Builds a trigger hook's output for one event: a note for each active focus area with a trigger
 * naming the skill or MCP tool the event invoked, or no output where no area has one.
 */
export const focusTriggerOutput = (
  input: HookInput,
  hookEventName: TriggerHookEvent,
  cwd: string,
): HookOutput => {
  const invocation = InvocationOf[hookEventName](input);
  if (invocation === null) {
    return {};
  }
  const areas = triggeredAreas(
    path.resolve(cwd, typeof input.cwd === 'string' ? input.cwd : cwd),
    invocation,
  );
  if (areas.length === 0) {
    return {};
  }
  const sessionId =
    typeof input.session_id === 'string' && isSessionId(input.session_id)
      ? input.session_id
      : '<session id>';
  const additionalContext = areas
    .map(definition => triggerNote(definition, { invocation, sessionId }))
    .join('\n\n');
  return {
    stdout: `${JSON.stringify({ hookSpecificOutput: { additionalContext, hookEventName } })}\n`,
  };
};
