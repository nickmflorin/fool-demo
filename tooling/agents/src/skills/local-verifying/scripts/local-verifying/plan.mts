import {
  CheckFamily,
  CheckScripts,
  FamilyTiers,
  Suites,
  WorkspaceFamilies,
} from '@tooling/monorepo/config/local-verifying';

import type { PlanFacts } from './plan-facts.mts';
import type { Check, CheckAtBase, Options, PlanKit } from './types.mts';

import { NarrowedReachLabels, ReviewId, WorkspaceFamilyReach } from './catalog.mts';
import { lintChecksOf, textChecksOf } from './file-checks.mts';
import { createFingerprints } from './fingerprints.mts';
import { readPlanFacts } from './plan-facts.mts';
import {
  commandChecksOf,
  rootScopeChecksOf,
  rootTypecheckChecksOf,
  staticChecksOf,
  suiteChecksOf,
} from './repository-checks.mts';
import { createRevalidators } from './revalidation.mts';
import { selectWorkspaces } from './selection.mts';
import {
  createWorkspaceCheckOf,
  plannedBuildsOf,
  testCoverageOf,
  workspaceFamilyChecksOf,
} from './workspace-checks.mts';

const reviewChecksOf = ({ changes }: PlanFacts): Check[] =>
  changes.present.length === 0
    ? []
    : [
        {
          command: 'yarn workspace @tooling/agents local-verifying review-scope',
          family: CheckFamily.Review,
          fingerprint: changes.diffDigest,
          id: ReviewId,
          requires: [],
          runnable: false,
        },
      ];

const uncoveredPathsOf = ({ changes, repository }: PlanFacts): string[] => [
  ...new Set(
    changes.changed
      .map(entry => entry.path)
      .filter(path => /^(packages|apps)\//.test(path))
      .filter(path => !Suites.some(suite => path.startsWith(`${suite.directory}/`)))
      .filter(path => repository.findWorkspace({ path })?.scripts.hasAny(CheckScripts) !== true)
      .map(
        path => repository.findWorkspace({ path })?.path ?? path.split('/').slice(0, 2).join('/'),
      ),
  ),
];

/**
 * Plans the checks a branch's change affects over one checkout, and records beside them what the
 * plan decided: the base, the affected workspaces, how far each suite is measured and what no check
 * covers. Every returned check carries that base.
 */
export const buildPlan = (options: Options, root: string) => {
  const facts = readPlanFacts({ options, root });
  const selection = selectWorkspaces(facts);
  const fingerprints = createFingerprints(facts);
  const kit: PlanKit = {
    facts,
    fingerprints,
    revalidators: createRevalidators(facts, fingerprints),
    selection,
  };
  const workspaceCheckOf = createWorkspaceCheckOf(kit);
  const coverage = testCoverageOf(kit);
  const mechanical = [
    ...rootScopeChecksOf(kit),
    ...textChecksOf(kit),
    ...commandChecksOf(kit),
    ...staticChecksOf(kit),
    ...rootTypecheckChecksOf(kit),
    ...lintChecksOf(kit),
    ...workspaceFamilyChecksOf(kit, workspaceCheckOf, coverage),
    ...suiteChecksOf(kit),
  ].filter(
    check =>
      facts.included.has(check.id) ||
      !WorkspaceFamilies.some(family => family === check.family) ||
      !selection.includedOnly.has(check.id.slice(check.family.length + 1)),
  );
  const planned = plannedBuildsOf(kit, workspaceCheckOf, mechanical);
  const orderOf = (check: Check): number =>
    FamilyTiers[check.family] * 1000 +
    (check.family === CheckFamily.Build
      ? planned.buildOrder.indexOf(check.id.slice('build:'.length))
      : 0);

  const allChecks = [...mechanical, ...planned.builds, ...reviewChecksOf(facts)]
    .toSorted((left, right) => orderOf(left) - orderOf(right) || left.id.localeCompare(right.id))
    .map((check): CheckAtBase => ({ ...check, base: facts.base }));
  const skipped = new Set([
    ...(options.skip ?? '').split(',').filter(Boolean),
    ...(options.review ? [] : [CheckFamily.Review]),
  ]);
  return {
    affected: selection.affectedList
      .map(workspace => workspace.name)
      .filter(name => !selection.includedOnly.has(name)),
    allChecks,
    base: facts.base,
    changed: facts.changes.changed,
    checks: allChecks.filter(check => !skipped.has(check.family)),
    coverageModes: selection.affectedList
      .filter(
        workspace => workspace.hasCoverageScript && !selection.includedOnly.has(workspace.name),
      )
      .map(workspace => ({ mode: coverage.coverageModeIn(workspace).mode, name: workspace.name })),
    dependencies: facts.graph.dependencies,
    diffDigest: facts.changes.diffDigest,
    included: facts.included,
    movedTestInputs: coverage.movedTestInputs,
    narrowedChanges: NarrowedReachLabels.map(([reach, label]) => ({
      count: selection.pathsReaching(reach).length,
      label,
    })).filter(entry => entry.count > 0),
    narrowedRoots: selection.narrowedRoots,
    present: facts.changes.present,
    skipped,
    suitesOnly: selection.affectedList
      .filter(
        workspace =>
          !selection.programAffected.has(workspace.name) &&
          !selection.includedOnly.has(workspace.name) &&
          WorkspaceFamilyReach[CheckFamily.Test](workspace),
      )
      .map(workspace => workspace.name),
    tree: facts.tree,
    uncovered: uncoveredPathsOf(facts),
  };
};

/**
 * Defines everything one run of the planner decided, derived from the planner rather than restated.
 */
export type Plan = ReturnType<typeof buildPlan>;
