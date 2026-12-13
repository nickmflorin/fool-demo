import { z } from 'zod';

const ToolUseSchema = z.object({
  id: z.string(),
  input: z.record(z.unknown()),
  name: z.string(),
  type: z.literal('tool_use'),
});

const ToolResultSchema = z.object({
  content: z.unknown(),
  is_error: z.boolean().optional(),
  tool_use_id: z.string(),
  type: z.literal('tool_result'),
});

const TextSchema = z.object({ text: z.string(), type: z.literal('text') });

const BlockSchema = z.union([
  ToolUseSchema,
  ToolResultSchema,
  TextSchema,
  z.object({ type: z.string() }).transform(() => ({ type: 'other' as const })),
]);

const SpokenSchema = z.object({
  agent_id: z.string().optional(),
  message: z.object({ content: z.union([z.string(), z.array(BlockSchema)]) }),
  type: z.enum(['assistant', 'user']),
});

const ResultSchema = z.object({
  is_error: z.boolean().optional(),
  subtype: z.string(),
  type: z.literal('result'),
});

const TaskStartedSchema = z.object({
  description: z.string(),
  parent_task_id: z.string().optional(),
  subagent_type: z.string().optional(),
  subtype: z.literal('task_started'),
  task_id: z.string(),
  tool_use_id: z.string().optional(),
  type: z.literal('system'),
});

const TaskProgressSchema = z.object({
  description: z.string(),
  subtype: z.literal('task_progress'),
  task_id: z.string(),
  type: z.literal('system'),
});

const TaskEndedSchema = z.object({
  duration_ms: z.number().optional(),
  status: z.string(),
  subtype: z.literal('task_notification'),
  summary: z.string().optional(),
  task_id: z.string(),
  type: z.literal('system'),
});

const CheckoutSchema = z.object({
  branch: z.string(),
  kind: z.string(),
  subtype: z.literal('vcs_state_changed'),
  type: z.literal('system'),
});

const PublishedSchema = z.object({
  action: z.string(),
  identifier: z.string(),
  subtype: z.literal('code_change_published'),
  type: z.literal('system'),
});

/**
 * Defines what the repository's hooks answer at the end of a turn: nothing where they are content.
 */
const StopHookSchema = z.object({
  hook_event: z.enum(['PostToolUse', 'Stop', 'SubagentStop']),
  stdout: z.string().optional(),
  subtype: z.literal('hook_response'),
  type: z.literal('system'),
});

const MessageSchema = z.union([
  SpokenSchema,
  ResultSchema,
  TaskStartedSchema,
  TaskProgressSchema,
  TaskEndedSchema,
  CheckoutSchema,
  PublishedSchema,
  StopHookSchema,
]);

export type StreamMessage = z.infer<typeof MessageSchema>;

export type SpokenMessage = z.infer<typeof SpokenSchema>;

export type ToolUse = z.infer<typeof ToolUseSchema>;

export type ToolResult = z.infer<typeof ToolResultSchema>;

/**
 * Reads one message of a session's stream, or null for one nothing is told from. A field that is
 * not read is ignored, so a newer Claude Code can add to a message or send new ones.
 */
export const readStreamMessage = (message: unknown): null | StreamMessage =>
  MessageSchema.safeParse(message).data ?? null;
