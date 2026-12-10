import { AgentId } from '@tooling/monorepo/config/agents';
import { Paths } from '@tooling/monorepo/config/paths';
import { SkillId } from '@tooling/monorepo/config/skills';

/**
 * Defines the step heading, matching a numbered step (`## Step 3.5`) and a lettered one
 * (`## Step 1a`) alike; the label is whatever precedes the dash or colon that follows it.
 */
const StepHeading = /^##\s+Step\s+([0-9]+(?:\.[0-9]+)?[a-z]?)(?:\s+—|:)/gm;

/**
 * Defines a prose reference to a step, in any file: "per Step 3.5 of the skill", "Steps 1a → 2"
 * alike.
 */
const StepReference = /\bSteps?\s+([0-9]+(?:\.[0-9]+)?[a-z]?)/g;

/**
 * Defines the reviewer agent's own step line, numbered independently of the router's steps.
 */
const PromptStep = /^STEP\s+([0-9]+)(?:\s+—|:)/gm;

const matchAll = (contents: string, pattern: RegExp): string[] =>
  [...contents.matchAll(pattern)].map(([, label]) => label);

/**
 * Rejects a prose reference to a step the router does not define.
 *
 * @param {string} router
 *   The contents of the router skill's SKILL.md, whose headings define the steps.
 * @param {Readonly<Record<string, string>>} [citing]
 *   The other files that cite its steps, keyed by path.
 *
 * @returns {string[]} One error per dangling reference.
 */
export const validateStepReferences = (
  router: string,
  citing: Readonly<Record<string, string>> = {},
): string[] => {
  const routerPath = Paths.skills[SkillId.PrReviewing].definition.path;
  const defined = new Set(matchAll(router, StepHeading));
  if (defined.size === 0) {
    return [`${routerPath}: defines no "## Step N:" headings, so the workflow has no structure`];
  }
  return Object.entries({ [routerPath]: router, ...citing }).flatMap(([path, contents]) => {
    const dangling = [...new Set(matchAll(contents, StepReference))]
      .filter(label => !defined.has(label))
      .sort();
    return dangling.map(
      label =>
        `${path}: references "Step ${label}", which ${routerPath} does not define — the defined ` +
        `steps are ${[...defined].join(', ')}`,
    );
  });
};

/**
 * Rejects a reviewer agent whose STEP numbers skip, repeat or do not start at one.
 *
 * The agent refers to its own steps by number, so a sequence renumbered by hand can leave two
 * steps sharing a number and nothing else reports it.
 *
 * @param {string} agent The contents of the pr-reviewer agent file.
 *
 * @returns {string[]} At most one error, naming the sequence found.
 */
export const validatePromptStepSequence = (agent: string): string[] => {
  const agentPath = Paths.agents[AgentId.PrReviewer].path;
  const found = matchAll(agent, PromptStep).map(Number);
  if (found.length === 0) {
    return [`${agentPath}: the agent declares no STEP lines`];
  }
  const expected = found.map((_, index) => index + 1);
  if (found.join(',') !== expected.join(',')) {
    return [
      `${agentPath}: prompt steps run ${found.join(', ')} — they must be consecutive ` +
        `from 1, since the agent refers to them by number`,
    ];
  }
  return [];
};
