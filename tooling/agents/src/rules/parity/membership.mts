import { ReviewFocusStem } from '@tooling/monorepo/config/rules';
import type { RuleTreeKey } from '@tooling/monorepo/model';
import { RuleStem, RuleTreeKeys, RuleTrees } from '@tooling/monorepo/model';

import type { ParityContext } from './context.mts';

import { BuildCommand } from './constants.mts';

/**
 * Defines the two trees whose bodies are compared, as opposed to the wiki, whose body never is.
 */
const MirroredTrees = ['rules', 'instructions'] as const satisfies readonly RuleTreeKey[];

const TreeHoldsPages = {
  instructions: false,
  rules: false,
  wiki: true,
} as const satisfies Record<RuleTreeKey, boolean>;

/**
 * Reports every rule the trees do not hold alike, and every file a tree holds that its rule rules
 * out.
 *
 * The check is symmetric by decision: a rule an agent is held to is a rule the wiki records and
 * argues, so a stem absent anywhere is an error. These exemptions run the other way:
 *
 * - An agent-only rule demands its mirror's absence.
 * - A rule that loads on no operation and that only Claude's review applies demands its mirror's
 *   absence, since no Copilot feature reads the mirror.
 * - A review lens has no page.
 * - A rule argued on another stem's page needs no page at its own stem.
 * - A page that pins a rule at another stem, or names the tool enforcing its convention, needs no
 *   rule and no mirror at its own stem.
 *
 * @param {ParityContext} context The corpus under check.
 *
 * @returns {string[]} One error per defect.
 */
export const treeMembershipErrors = ({
  allStems,
  found,
  parsedFor,
  ruleFor,
  spec,
}: ParityContext): string[] => {
  const errors: string[] = [];

  const standaloneStems = new Set(
    [...found.wiki].filter(stem => {
      if (found.rules.has(stem) || found.instructions.has(stem)) {
        return false;
      }
      const { hasNamedPinOrEnforcer } = parsedFor('wiki', stem);
      return hasNamedPinOrEnforcer;
    }),
  );

  for (const stem of allStems) {
    for (const tree of RuleTreeKeys) {
      if (tree === 'instructions' && found.rules.has(stem) && ruleFor(stem).isAgentOnly) {
        if (found.instructions.has(stem)) {
          errors.push(
            `${ruleFor(stem).mirrorPath}: exists, but every line of ${ruleFor(stem).path} is an ` +
              `agent-only region, so there is no shared body for the mirror to carry and it ` +
              `would attach saying nothing — delete it and run \`${BuildCommand}\``,
          );
        }
        continue;
      }
      if (tree === 'instructions' && found.rules.has(stem) && ruleFor(stem).isClaudeReviewOnly) {
        if (found.instructions.has(stem)) {
          errors.push(
            `${ruleFor(stem).mirrorPath}: exists, but ${ruleFor(stem).path} loads on no ` +
              `operation and only Claude's review applies it, so no Copilot feature reads the ` +
              `mirror — delete it and run \`${BuildCommand}\``,
          );
        }
        continue;
      }
      if (TreeHoldsPages[tree] && (RuleStem.of(stem).isLens || !spec.twinned)) {
        if (found.wiki.has(stem)) {
          errors.push(
            `${RuleStem.of(stem).paths.wiki}: exists for a review lens, which has no page — a ` +
              `lens that can state what to do is a rule, so move ` +
              `${RuleStem.of(stem).paths.library} out of ${ReviewFocusStem}/ or delete the page`,
          );
        }
        continue;
      }
      if (TreeHoldsPages[tree] && found.rules.has(stem)) {
        const {
          wiki: { isArguedAtOwnStem },
        } = ruleFor(stem);
        if (!isArguedAtOwnStem) {
          continue;
        }
      }
      if (found[tree].has(stem) || standaloneStems.has(stem)) {
        continue;
      }

      const present = RuleTreeKeys.filter(other => found[other].has(stem));
      const remedy = tree === 'instructions' ? ` — run \`${BuildCommand}\` to generate it` : '';
      errors.push(
        `${stem}: missing from ${tree} (${RuleStem.of(stem).pathIn(tree)}), but present in ` +
          `${present.join(' and ')}${remedy}`,
      );
    }
  }
  return errors;
};

/**
 * Reports every agent-only region that is malformed or sits in a tree its agent does not read.
 *
 * Each rule-tree member is judged alone, so a region in the mirror is reported even where the
 * library member is absent.
 *
 * @param {ParityContext} context The corpus under check.
 *
 * @returns {string[]} One error per defect.
 */
export const regionErrors = ({ allStems, found, parsedFor }: ParityContext): string[] => {
  const errors: string[] = [];

  /* Region well-formedness runs on each rule-tree member alone, so a region in the mirror is
     reported even where the library member is absent; the shared-text comparison below needs
     both. */
  for (const stem of allStems) {
    for (const tree of MirroredTrees) {
      if (!found[tree].has(stem)) {
        continue;
      }
      const path = RuleStem.of(stem).pathIn(tree);
      const file = parsedFor(tree, stem);
      for (const defect of file.regions.malformed) {
        errors.push(`${path}: ${defect}`);
      }
      for (const region of file.regions.regions) {
        const owner = region.tree;
        if (owner !== null && owner !== tree) {
          errors.push(
            `${path}: line ${region.line} opens an "only: ${region.agent}" region, which belongs ` +
              `in ${RuleTrees[owner].dir} — the mirror is generated with every region stripped`,
          );
        }
      }
    }
  }
  return errors;
};
