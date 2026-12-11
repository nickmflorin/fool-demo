import { basename, dirname, join } from 'node:path';

import type { HookOutcome } from '@tooling/lib/claude-hooks';
import { field, stringField } from '@tooling/lib/claude-hooks';

import type { ActivityRecord } from './types.mts';

import {
  ActivityBriefLimit,
  ActivityTargetLimit,
  GuardSummaryLimit,
} from '../../config/run-recording.mts';

import { ActivityPhase, ActivityRecordType, HookOutcomeDecision } from './constants.mts';

const TranscriptExtension = '.jsonl';
const AgentLaunchTools = new Set(['Agent', 'Task']);
const TargetFields = [
  'file_path',
  'command',
  'description',
  'pattern',
  'skill',
  'title',
  'query',
  'url',
] as const;
const PullRequestUrlPattern = /https:\/\/\S+\/pull\/\d+/;

type ToolPhase = typeof ActivityPhase.Failed | typeof ActivityPhase.Post | typeof ActivityPhase.Pre;

const ToolPhases: Readonly<Partial<Record<string, ToolPhase>>> = {
  PostToolUse: ActivityPhase.Post,
  PostToolUseFailure: ActivityPhase.Failed,
  PreToolUse: ActivityPhase.Pre,
};

const cut = (text: string, limit: number): string => {
  const flat = text.replaceAll(/\s+/g, ' ').trim();
  return flat.length > limit ? flat.slice(0, limit) : flat;
};

const emptyAsNull = (value: string | undefined): null | string =>
  value === undefined || value === '' ? null : value;

const withinOf = (payload: unknown, path: string): string => {
  const cwd = stringField(payload, 'cwd');
  return cwd !== undefined && cwd !== '' && path.startsWith(`${cwd}/`)
    ? path.slice(cwd.length + 1)
    : path;
};

const targetOf = (payload: unknown): string => {
  const input = field(payload, 'tool_input');
  const named = TargetFields.map(name => stringField(input, name)).find(
    value => value !== undefined && value !== '',
  );
  const target = named === undefined ? undefined : withinOf(payload, named);
  const opened = PullRequestUrlPattern.exec(JSON.stringify(field(payload, 'tool_response') ?? ''));
  return cut([opened?.at(0), target].filter(Boolean).join(' '), ActivityTargetLimit);
};

const agentTranscriptOf = (payload: unknown, agentId: string): null | string => {
  const own = emptyAsNull(stringField(payload, 'agent_transcript_path'));
  const session = emptyAsNull(stringField(payload, 'transcript_path'));
  if (own !== null || session === null) {
    return own;
  }
  return join(
    dirname(session),
    basename(session, TranscriptExtension),
    'subagents',
    `agent-${agentId}${TranscriptExtension}`,
  );
};

/**
 * Reads the activity record of a hook payload: a tool call, an agent starting or stopping, or a
 * session starting or ending.
 *
 * @returns {ActivityRecord | null} The record, or null for a payload of any other event or one with
 *   no session.
 */
export const activityRecordOf = (payload: unknown, at: string): ActivityRecord | null => {
  const session = emptyAsNull(stringField(payload, 'session_id'));
  const event = stringField(payload, 'hook_event_name');
  if (session === null || event === undefined) {
    return null;
  }
  const agentId = emptyAsNull(stringField(payload, 'agent_id'));
  const base = { agentId, agentType: emptyAsNull(stringField(payload, 'agent_type')), at, session };
  const toolPhase = ToolPhases[event];
  const tool = emptyAsNull(stringField(payload, 'tool_name'));
  if (toolPhase !== undefined && tool !== null) {
    const input = field(payload, 'tool_input');
    return {
      ...base,
      cwd: stringField(payload, 'cwd') ?? '',
      launch: AgentLaunchTools.has(tool)
        ? {
            agentType: stringField(input, 'subagent_type') ?? '',
            description: cut(stringField(input, 'description') ?? '', ActivityTargetLimit),
            model: emptyAsNull(stringField(input, 'model')),
            prompt: cut(stringField(input, 'prompt') ?? '', ActivityBriefLimit),
          }
        : null,
      phase: toolPhase,
      target: targetOf(payload),
      tool,
      type: ActivityRecordType.Tool,
    };
  }
  if ((event === 'SubagentStart' || event === 'SubagentStop') && agentId !== null) {
    return {
      ...base,
      phase: event === 'SubagentStart' ? ActivityPhase.Start : ActivityPhase.Stop,
      transcript: agentTranscriptOf(payload, agentId),
      type: ActivityRecordType.Agent,
    };
  }
  if (event === 'SessionStart' || event === 'SessionEnd') {
    return {
      ...base,
      model: emptyAsNull(stringField(payload, 'model')),
      phase: event === 'SessionStart' ? ActivityPhase.Start : ActivityPhase.End,
      transcript: emptyAsNull(stringField(payload, 'transcript_path')),
      type: ActivityRecordType.Session,
    };
  }
  return null;
};

/**
 * Defines what a hook's run is recorded from.
 */
export interface HookRunRecordOptions {
  readonly at: string;
  /**
   * The file and the rules of a write-gate denial the outcome carries, or null where it carries
   * none.
   */
  readonly gate: null | { readonly file: string; readonly rules: readonly string[] };
  readonly hook: string;
  readonly outcome: HookOutcome;
  readonly payload: unknown;
}

const decisionOf = (outcome: HookOutcome): { decision: HookOutcomeDecision; reason: string } => {
  if (outcome === null) {
    return { decision: HookOutcomeDecision.Pass, reason: '' };
  }
  if ('decision' in outcome && outcome.decision === 'block') {
    return { decision: HookOutcomeDecision.Hold, reason: outcome.reason };
  }
  if ('permissionDecision' in outcome && outcome.permissionDecision !== undefined) {
    const decisions = {
      allow: HookOutcomeDecision.Pass,
      ask: HookOutcomeDecision.Hold,
      deny: HookOutcomeDecision.Deny,
    } as const;
    return {
      decision: decisions[outcome.permissionDecision],
      reason: outcome.permissionDecisionReason,
    };
  }
  if ('additionalContext' in outcome) {
    return { decision: HookOutcomeDecision.Advise, reason: outcome.additionalContext };
  }
  return { decision: HookOutcomeDecision.Pass, reason: '' };
};

/**
 * Reads the activity record of one hook's run from its payload and what it answered.
 *
 * @returns {ActivityRecord | null} The record, or null for a payload with no session.
 */
export const hookRunRecordOf = ({
  at,
  gate,
  hook,
  outcome,
  payload,
}: HookRunRecordOptions): ActivityRecord | null => {
  const session = emptyAsNull(stringField(payload, 'session_id'));
  if (session === null) {
    return null;
  }
  const { decision, reason } = decisionOf(outcome);
  return {
    agentId: emptyAsNull(stringField(payload, 'agent_id')),
    agentType: emptyAsNull(stringField(payload, 'agent_type')),
    at,
    decision,
    file: gate === null ? null : withinOf(payload, gate.file),
    hook,
    rules: gate?.rules ?? [],
    session,
    summary: cut(reason.split('\n', 1).join(''), GuardSummaryLimit),
    tool: emptyAsNull(stringField(payload, 'tool_name')),
    type: ActivityRecordType.Hook,
  };
};
