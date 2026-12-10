import { dependencyClosure, fannedOutWorkspaces } from '@tooling/github/affected';
import type { LocalVerifyingCheck } from '@tooling/monorepo/config/checks';
import {
  CheckCommands,
  CoveredScope,
  LocalVerifyingStaticChecks,
  RootScopeCheck,
  RootScopeCheckKinds,
  RootScopeChecks,
  SelectionPolicy,
} from '@tooling/monorepo/config/checks';
import { CheckFamily, RootTypecheck, Suites } from '@tooling/monorepo/config/local-verifying';
import { RootConfigTypePackages } from '@tooling/monorepo/config/scopes';
import type { CheckSelection } from '@tooling/monorepo/model/checks';
import { applySelection, coveredWorkspacesOf, selectionOf } from '@tooling/monorepo/model/checks';
import { movedRootScopeInput } from '@tooling/monorepo/workspaces/root-changes';

import type { Check, PlanKit } from './types.mts';

import { digest } from '../../ledger.mts';

import { CommandPrefix, staticIdOf } from './catalog.mts';
import { toolAvailable, treeEntries } from './checkout.mts';

/**
 * Plans the repository-wide checks whose inputs the change moved, or that an `--include` names.
 */
export const rootScopeChecksOf = ({ facts, revalidators }: PlanKit): Check[] =>
  RootScopeCheckKinds.filter(
    kind =>
      facts.included.has(RootScopeChecks[kind].id) ||
      movedRootScopeInput({
        changedPaths: facts.changes.changed.map(entry => entry.path),
        inputs: RootScopeChecks[kind],
        readBase: (path: string) => facts.blobs.read(facts.base, path),
        readHead: (path: string) => facts.blobs.read(facts.tree, path),
      }) !== null,
  ).map((kind): Check => {
    const { command, family, id } = RootScopeChecks[kind];
    return {
      command,
      family,
      fingerprint: digest([command, facts.tree]),
      id,
      requires: [],
      ...(kind === RootScopeCheck.Format ? { revalidate: revalidators.keepsRepoFormatPass } : {}),
    };
  });

/**
 * Plans each `--include cmd:<command>`, which turns an arbitrary command into a check of its own.
 */
export const commandChecksOf = ({ facts }: PlanKit): Check[] =>
  [...facts.included]
    .filter(id => id.startsWith(CommandPrefix))
    .map(
      (id): Check => ({
        command: id.slice(CommandPrefix.length),
        family: CheckFamily.Command,
        fingerprint: digest([id, facts.tree]),
        id,
        requires: [],
      }),
    );

const coveredBy = (selection: CheckSelection): CoveredScope | readonly string[] => {
  switch (selection.policy) {
    case SelectionPolicy.Affected:
      return coveredWorkspacesOf(selection.tool);
    case SelectionPolicy.Paths:
    case SelectionPolicy.Unfiltered:
      return CoveredScope.Every;
  }
};

/**
 * Plans the static checks the schedule selects for this change.
 */
export const staticChecksOf = ({ facts, fingerprints, selection }: PlanKit): Check[] => {
  const { scopes } = facts.options;

  const selected = LocalVerifyingStaticChecks.filter(
    tool =>
      facts.included.has(staticIdOf(tool)) ||
      applySelection(selectionOf(scopes, tool), {
        affected: () => fannedOutWorkspaces(selection.reachedByChange),
        paths: selection.changedPaths,
        structuralPaths: facts.changes.structural,
      }).kind === 'run',
  );

  /**
   * Computes the fingerprint of a static check.
   *
   * An unfiltered check is fingerprinted by the whole tree, so it re-stales on every change exactly
   * as it is selected on every change.
   */
  const fingerprintOf = (tool: LocalVerifyingCheck, command: string): string => {
    const covered = coveredBy(selectionOf(scopes, tool));
    return covered === 'every'
      ? digest([command, facts.tree])
      : digest([command, ...covered.map(name => fingerprints.closureDigest({ command, name }))]);
  };
  return selected.map((tool): Check => {
    const command = CheckCommands[tool].join(' ');
    return {
      command,
      family: CheckFamily.Static,
      fingerprint: fingerprintOf(tool, command),
      id: staticIdOf(tool),
      requires: [],
    };
  });
};

/**
 * Plans the typecheck of the root scope, where the change touches a file it reads, a workspace the
 * root depends on, or a package whose types the root config files take.
 */
export const rootTypecheckChecksOf = ({ facts, fingerprints, selection }: PlanKit): Check[] => {
  const isInput = (path: string): boolean => RootTypecheck.inputs.some(input => input.test(path));
  const rootReads = [...facts.graph.rootDependencies, ...RootConfigTypePackages];

  const isSelected =
    facts.included.has(RootTypecheck.id) ||
    selection.changedPaths.some(isInput) ||
    rootReads.some(name => selection.reachedByChange.has(name));
  return isSelected
    ? [
        {
          command: RootTypecheck.command,
          family: CheckFamily.Static,
          fingerprint: digest([
            RootTypecheck.command,
            fingerprints.rootDigest,
            ...[...treeEntries({ paths: [], root: facts.root, tree: facts.tree })]
              .filter(([path]) => isInput(path))
              .map(([path, entry]) => `${path}:${entry}`),
            ...[
              ...new Set(
                rootReads.flatMap(name => [
                  name,
                  ...dependencyClosure(name, facts.graph.dependencies),
                ]),
              ),
            ]
              .sort()
              .map(member => fingerprints.entryOf(facts.graph.location.get(member) ?? member)),
          ]),
          id: RootTypecheck.id,
          requires: [],
        },
      ]
    : [];
};

/**
 * Plans the non-JavaScript suites whose directory or inputs the change touched.
 */
export const suiteChecksOf = ({ facts, fingerprints }: PlanKit): Check[] =>
  Suites.filter(
    suite =>
      facts.included.has(`suite:${suite.directory}`) ||
      facts.changes.changed.some(entry =>
        [suite.directory, ...suite.inputs].some(input => entry.path.startsWith(`${input}/`)),
      ),
  ).map((suite): Check => {
    const missing = suite.tools.filter(tool => !toolAvailable(tool));
    return {
      command: `cd ${suite.directory} && ${suite.command}`,
      family: CheckFamily.Suite,
      fingerprint: digest([
        suite.command,
        ...[suite.directory, ...suite.inputs].map(fingerprints.entryOf),
      ]),
      id: `suite:${suite.directory}`,
      requires: [],
      unavailable: missing.length > 0 ? `${missing.join(', ')} not on PATH` : undefined,
    };
  });
