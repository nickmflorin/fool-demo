import { z } from 'zod';

import type { ReviewValueShape, RuleReviewDeclaration } from './types.mts';
import type { RuleReviewFrontMatter } from '../schemas.mts';
import type { DeclaredList, SeverityDeclaration } from '../types.mts';

import {
  DeclaredKind,
  RuleFrontMatterKey,
  RuleReviewShape,
  SeverityKind,
} from '../../../config/rules.mts';
import { NestedRuleReviewFrontMatterSchema, RuleReviewFrontMatterSchema } from '../schemas.mts';

import { isMapping } from './values.mts';

const AbsentReviewFrontMatter = RuleReviewFrontMatterSchema.parse({});

const AbsentSeverity: SeverityDeclaration = { kind: SeverityKind.Absent };

interface ReviewDeclarationSource {
  readonly keys: null | Record<string, unknown>;
  readonly reviewers: DeclaredList;
}

const shapeOf = (value: unknown): ReviewValueShape => {
  if (Array.isArray(value)) {
    return { shape: RuleReviewShape.Legacy };
  }
  return isMapping(value)
    ? { keys: Object.keys(value), shape: RuleReviewShape.Nested }
    : { shape: RuleReviewShape.Absent };
};

const issuesIn = (issues: readonly z.ZodIssue[]): readonly z.ZodIssue[] =>
  issues.flatMap(issue => {
    if (issue.code !== z.ZodIssueCode.invalid_union) {
      return [issue];
    }
    const branchIssues = issue.unionErrors.flatMap(branch => issuesIn(branch.issues));
    const depth = Math.max(...branchIssues.map(({ path }) => path.length));
    return branchIssues.filter(({ path }) => path.length === depth);
  });

export const reviewDeclarationOf = ({
  keys,
  reviewers,
}: ReviewDeclarationSource): RuleReviewDeclaration => {
  const parsed = RuleReviewFrontMatterSchema.safeParse(keys);
  const facts: RuleReviewFrontMatter = parsed.success ? parsed.data : AbsentReviewFrontMatter;
  const topLevel = {
    groundedIn: facts[RuleFrontMatterKey.GroundedIn] ?? [],
    reviewedOn: null,
    reviewers,
    severity: facts[RuleFrontMatterKey.Severity] ?? AbsentSeverity,
  };
  const reviewShape = shapeOf(keys?.[RuleFrontMatterKey.Review]);
  switch (reviewShape.shape) {
    case RuleReviewShape.Absent:
    case RuleReviewShape.Legacy:
      return { ...topLevel, shape: reviewShape.shape };
    case RuleReviewShape.Nested: {
      const parsedNested = NestedRuleReviewFrontMatterSchema.safeParse(keys);
      if (!parsedNested.success) {
        return {
          ...topLevel,
          classifications: [],
          keys: reviewShape.keys,
          schemaIssues: issuesIn(parsedNested.error.issues).map(
            ({ message, path }) => `${path.map(String).join('.')}: ${message}`,
          ),
          shape: reviewShape.shape,
        };
      }
      const nested = parsedNested.data[RuleFrontMatterKey.Review];
      const declaredReviewers = nested[RuleFrontMatterKey.Reviewers];
      return {
        classifications: nested[RuleFrontMatterKey.Classifications],
        groundedIn: nested[RuleFrontMatterKey.GroundedIn] ?? [],
        keys: reviewShape.keys,
        reviewedOn: nested[RuleFrontMatterKey.On] ?? null,
        reviewers:
          declaredReviewers === undefined
            ? { kind: DeclaredKind.Absent }
            : { kind: DeclaredKind.List, values: declaredReviewers },
        schemaIssues: [],
        severity: nested[RuleFrontMatterKey.Severity] ?? AbsentSeverity,
        shape: reviewShape.shape,
      };
    }
  }
};
