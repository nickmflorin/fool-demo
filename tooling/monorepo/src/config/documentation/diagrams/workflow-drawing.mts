import { SkillId } from '../../generated/index.mts';

/**
 * Defines the kinds of owner a drawing of the workflows assigns its steps to.
 */
export const WorkflowOwnerKind = Object.freeze({
  Agent: 'agent',
  Hook: 'hook',
  Other: 'other',
  Skill: 'skill',
} as const);

/**
 * Defines the kind of one owner a drawing of the workflows declares.
 */
export type WorkflowOwnerKind = (typeof WorkflowOwnerKind)[keyof typeof WorkflowOwnerKind];

/**
 * Defines the owner name a step of the drawing carries when nothing owns it, which leaves the step
 * with no claim to check.
 */
export const UnownedWorkflowStepOwner = 'none';

/**
 * Defines the skills that count as workflow skills although no workflow prefix starts their names.
 */
export const WorkflowSkillIds = Object.freeze([
  SkillId.LocalVerifying,
] as const satisfies readonly SkillId[]);

/**
 * Defines the name prefixes that mark a committed skill as a workflow skill, which the drawing has
 * to give a step.
 */
export const WorkflowSkillPrefixes = Object.freeze([
  'integration-',
  'issue-',
  'issues-',
  'milestone-',
  'pr-',
] as const);

/**
 * Defines the file whose being tracked in a skill's folder makes the skill committed.
 */
export const SkillDefinitionFile = 'SKILL.md';

/**
 * Defines the extension of the file that defines an agent.
 */
export const AgentDefinitionExtension = '.md';

/**
 * Defines the entry files whose being tracked in a registered hook's folder makes the hook
 * committed.
 */
export const HookEntryFile = Object.freeze({ Exec: 'exec.mts', Hook: 'hook.mts' } as const);

/**
 * Defines the name of one entry file a hook's folder may hold.
 */
export type HookEntryFile = (typeof HookEntryFile)[keyof typeof HookEntryFile];
