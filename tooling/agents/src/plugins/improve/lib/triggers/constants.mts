/**
 * Defines the hook events that fire a focus area's triggers.
 *
 * Each value is the event name Claude Code uses, so it keeps Claude Code's spelling rather than a
 * kebab-case slug.
 */
export const TriggerHookEvent = Object.freeze({
  PostToolUse: 'PostToolUse',
  UserPromptSubmit: 'UserPromptSubmit',
} as const);

export type TriggerHookEvent = (typeof TriggerHookEvent)[keyof typeof TriggerHookEvent];
