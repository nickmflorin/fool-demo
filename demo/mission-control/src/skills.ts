import { lookup } from './lookup.ts';

/**
 * Defines the stages a piece of work passes through, in order: each skill by its own name, and the
 * writing between the plan and the pull request, which the session's agents do under no skill of
 * the flow. `cast` names who works there and `does` says it in plain English.
 */
export const SkillNodes = [
  { cast: 'the session itself', does: 'plans in the chat, then asks', id: 'issue-planning' },
  { cast: 'design-writer', does: 'the plan first, on a draft PR', id: 'docs-writing-plan' },
  { cast: 'code, spec and prose writers', does: 'each takes its own files', id: 'implementation' },
  { cast: 'pr-reviewer and its lenses', does: 'reads its own work first', id: 'pr-self-reviewing' },
  { cast: 'pr-reviewer and its lenses', does: 'reads a teammate’s work', id: 'pr-reviewing' },
  { cast: 'code-fixer', does: 'answers every comment', id: 'pr-addressing' },
  { cast: 'the session itself', does: 'waits on the checks in CI', id: 'pr-watching-ci' },
  { cast: 'code-fixer', does: 'repairs what CI found', id: 'pr-fixing-ci' },
  { cast: 'conflict-resolver', does: 'moves it onto the newest main', id: 'pr-rebasing' },
  { cast: 'the session itself', does: 'merges once all is green', id: 'pr-merging' },
] as const;

export type SkillId = (typeof SkillNodes)[number]['id'];

/**
 * Defines the skills that do their work at a stage named for another.
 */
const StageOfSkill = {
  'docs-revising-plan': 'docs-writing-plan',
  'pr-landing': 'pr-merging',
  'pr-peer-reviewing': 'pr-reviewing',
} as const satisfies Record<string, SkillId>;

/**
 * Returns the stage a skill's work shows at, or undefined for one that is no stage of the flow.
 */
export const stageOf = (skill: string): SkillId | undefined =>
  SkillNodes.find(({ id }) => id === skill)?.id ?? lookup<string, SkillId>(StageOfSkill, skill);

/**
 * Defines the agents that carry a plan out, apart from the fixer, which other stages launch too.
 */
const Builders = new Set(['planned-code-writer', 'prose-writer', 'test-writer']);

/**
 * Tells whether an agent type is one that carries a plan out.
 */
export const isBuilder = (agentType: string): boolean => Builders.has(agentType);
