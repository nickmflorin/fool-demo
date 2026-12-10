import { existsSync } from 'node:fs';
import { join, relative } from 'node:path';

import { AgentId } from '@tooling/monorepo/config/agents';
import { Paths } from '@tooling/monorepo/config/paths';
import { RuleCorpus, RuleId } from '@tooling/monorepo/config/rules';
import { SkillId } from '@tooling/monorepo/config/skills';
import type { IRepoPath, IRepository } from '@tooling/monorepo/model';
import { LibraryRule, Skill } from '@tooling/monorepo/model';

import {
  validateCorpusProtocol,
  validateCoverageProtocol,
  validatePublishingContract,
  validateWritingContract,
} from './contracts.mts';
import { validateFocusCorpus } from './focus.mts';
import { ProcedurePaths } from './paths.mts';
import { validatePromptStepSequence, validateStepReferences } from './steps.mts';

const RequiredPaths = [
  ...ProcedurePaths,
  Paths.skills[SkillId.PrReviewing].references.refuters.path,
  Paths.skills[SkillId.PrReviewing].references['drafts-block'].path,
  Paths.skills[SkillId.PrReviewing].references['lens-reviewers'].path,
  Paths.skills[SkillId.PrReviewing].references['slice-reviewers'].path,
  Paths.skills[SkillId.PrSubmittingReview].references['gh-pending-reviews'].path,
] as const;

/**
 * Defines the verdict over the skill as one checkout holds it.
 */
export interface PrReviewingSkillVerdict {
  readonly errors: readonly string[];
  /**
   * The findings on the lenses one machine keeps, which never fail the run.
   */
  readonly localFindings: readonly string[];
  /**
   * Whether the skill is absent from the checkout, which is a legitimate state rather than a
   * failure.
   */
  readonly skipped: boolean;
}

/**
 * Runs every check over the skill as this checkout holds it.
 *
 * @returns {PrReviewingSkillVerdict} The errors, or the skip where the skill is not present.
 */
export const validate = (repository: IRepository): PrReviewingSkillVerdict => {
  if (!RequiredPaths.every(path => existsSync(join(repository.root, path)))) {
    return { errors: [], localFindings: [], skipped: true };
  }
  const rule = LibraryRule.at(repository.root, {
    corpus: RuleCorpus.Committed,
    stem: RuleId.CodeReview,
  });
  if (!rule.exists) {
    return {
      errors: [
        `${rule.path}: the pr-reviewing skill is present and the rule it applies is not. Every ` +
          'standard the skill names lives in that rule, so restore it, or point RulePath at ' +
          'where it moved.',
      ],
      localFindings: [],
      skipped: false,
    };
  }
  const findingsPart = LibraryRule.at(repository.root, {
    corpus: RuleCorpus.Committed,
    stem: RuleId.ReviewFindings,
  });
  const ruleText = [rule.raw, findingsPart.exists ? findingsPart.raw : ''].join('\n');
  const definitionOf = (skill: Pick<IRepoPath, 'path'>): string =>
    Skill.at(repository.resolve(skill)).definitionText;
  const prReviewing = Skill.at(repository.resolve(Paths.skills[SkillId.PrReviewing]));
  const prSubmittingReview = Skill.at(repository.resolve(Paths.skills[SkillId.PrSubmittingReview]));
  const referenceOf = (reference: Pick<IRepoPath, 'path'>): string =>
    prReviewing.fileText(relative(prReviewing.directory, repository.resolve(reference)));
  const router = definitionOf(Paths.skills[SkillId.PrReviewing]);
  const reviewerDefinition = repository.agent(AgentId.PrReviewer);
  if (reviewerDefinition === null) {
    return { errors: [], localFindings: [], skipped: true };
  }
  const reviewer = reviewerDefinition.text;
  const peerReview = definitionOf(Paths.skills[SkillId.PrPeerReviewing]);
  const selfReview = definitionOf(Paths.skills[SkillId.PrSelfReviewing]);
  const lensReviewers = referenceOf(Paths.skills[SkillId.PrReviewing].references['lens-reviewers']);
  const procedure = [router, reviewer, peerReview, selfReview].join('\n');
  return {
    errors: [
      ...validateStepReferences(router, {
        [Paths.agents[AgentId.PrReviewer].path]: reviewer,
        [Paths.skills[SkillId.PrPeerReviewing].definition.path]: peerReview,
        [Paths.skills[SkillId.PrReviewing].references.refuters.path]: referenceOf(
          Paths.skills[SkillId.PrReviewing].references.refuters,
        ),
        [Paths.skills[SkillId.PrReviewing].references['lens-reviewers'].path]: lensReviewers,
        [Paths.skills[SkillId.PrReviewing].references['slice-reviewers'].path]: referenceOf(
          Paths.skills[SkillId.PrReviewing].references['slice-reviewers'],
        ),
        [Paths.skills[SkillId.PrSelfReviewing].definition.path]: selfReview,
        [Paths.skills[SkillId.PrSubmittingReview].references['gh-pending-reviews'].path]:
          prSubmittingReview.fileText(
            relative(
              prSubmittingReview.directory,
              repository.resolve(
                Paths.skills[SkillId.PrSubmittingReview].references['gh-pending-reviews'],
              ),
            ),
          ),
      }),
      ...validateCorpusProtocol(procedure),
      ...validateCoverageProtocol(procedure),
      ...validatePublishingContract(procedure),
      ...validateWritingContract(ruleText),
      ...validatePromptStepSequence(reviewer),
      ...validateFocusCorpus([procedure, lensReviewers].join('\n'), repository),
      ...repository.reviewFocusReach.defects,
    ],
    localFindings: [...repository.library(RuleCorpus.Local).reviewLensDefects],
    skipped: false,
  };
};
