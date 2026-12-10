import type { IWorkspace } from '../../../model/index.mts';
import type { ListingWorkspace } from '../../dependents-graph.mts';

import { DeclarationState } from '../../../model/index.mts';
import { admittedMembersOf, cycleOf } from '../../dependents-graph.mts';
import { dependentSelectionText, parseDependentEntry } from '../../dependents.mts';
import { dependentsIssueOf } from '../../taxonomy.mts';

type ListingCheckedWorkspace = Pick<
  IWorkspace,
  'classification' | 'definition' | 'dependentsDeclaration' | 'name' | 'unmatchedDependents'
>;

/**
 * Resolves the error one `workspace.dependents` entry earns: naming the listing workspace itself,
 * or naming or selecting no declared workspace.
 *
 * @param {Pick<IWorkspace, 'name'>} workspace The listing workspace.
 * @param {string} entry The entry, as the manifest spells it.
 * @param {ReadonlySet<string>} unmatched The entries of the list that reach no workspace.
 *
 * @returns {string[]} The error, or nothing where the entry reaches a workspace other than itself.
 */
const dependentsEntryErrors = (
  workspace: Pick<IWorkspace, 'name'>,
  entry: string,
  unmatched: ReadonlySet<string>,
): string[] => {
  if (entry === workspace.name) {
    return [`${workspace.name}: workspace.dependents names the workspace itself`];
  }
  if (!unmatched.has(entry)) {
    return [];
  }
  return parseDependentEntry(entry).kind === 'name'
    ? [`${workspace.name}: workspace.dependents names ${entry}, which no workspace is called`]
    : [`${workspace.name}: workspace.dependents selects ${entry}, which matches no workspace`];
};

/**
 * Checks that a workspace lists its dependents where its sub-type requires them and never where its
 * sub-type refuses them, as a list of distinct entries, each reaching a workspace other than
 * itself.
 *
 * @see docs/wiki/practices/monorepo/dependencies/dependents.md
 *
 * @param {ListingCheckedWorkspace} workspace The workspace whose manifest is read.
 *
 * @returns {string[]} One error per defect in the declaration.
 */
export const checkDependents = (workspace: ListingCheckedWorkspace): string[] => {
  if (workspace.definition === null) {
    return [];
  }
  const issue = dependentsIssueOf(
    workspace.definition.dependents,
    workspace.dependentsDeclaration.state !== DeclarationState.Absent,
  );
  if (issue !== null) {
    return [`${workspace.name}: a ${workspace.classification ?? 'workspace'} ${issue}`];
  }
  if (workspace.dependentsDeclaration.state === DeclarationState.Invalid) {
    return [
      `${workspace.name}: workspace.dependents is ${workspace.dependentsDeclaration.text}, and ` +
        'it is a list of distinct workspace names and type: or subtype: selectors',
    ];
  }
  const entries = workspace.dependentsDeclaration.member;
  if (entries === null) {
    return [];
  }
  const unmatched = new Set(workspace.unmatchedDependents);
  return entries.flatMap(entry => dependentsEntryErrors(workspace, entry, unmatched));
};

/**
 * Checks that a workspace's `workspace.dependents` list admits no workspace that
 * {@link RefusedDependents} refuses it.
 *
 * @see {@link RefusedDependents} for why a workspace refuses a dependent.
 *
 * @param {Pick<IWorkspace, 'name' | 'refusedDependents'>} workspace
 *   The workspace whose list is read.
 *
 * @returns {string[]} One error per refused workspace the list admits.
 */
export const checkRefusedDependents = (
  workspace: Pick<IWorkspace, 'name' | 'refusedDependents'>,
): string[] =>
  workspace.refusedDependents.map(({ dependent, selection }) => {
    const selector = dependentSelectionText(selection);
    return (
      `${workspace.name}: workspace.dependents admits ${dependent.name}, which ${selector} ` +
      `selects, and no workspace ${selector} selects may depend on ${workspace.name}`
    );
  });

/**
 * Checks that the edges every workspace's `workspace.dependents` admits, every selector resolved,
 * form no cycle.
 *
 * @see docs/wiki/practices/monorepo/dependencies/dependents.md
 *
 * @param {readonly ListingWorkspace[]} workspaces Every declared workspace.
 *
 * @returns {string[]} The error naming one cycle, or nothing where the allowed edges are acyclic.
 */
export const checkDependentsGraph = (workspaces: readonly ListingWorkspace[]): string[] => {
  const cycle = cycleOf(admittedMembersOf(workspaces));
  return cycle === null
    ? []
    : [
        `workspace.dependents allows a cycle, ${cycle.join(' → ')}: each workspace would be ` +
          'allowed to depend on the next, so the first could end up depending on itself',
      ];
};

export const checkNestedWorkspaces = (
  workspaces: readonly Pick<IWorkspace, 'contains' | 'name' | 'path'>[],
): string[] =>
  workspaces.flatMap(outer =>
    workspaces
      .filter(inner => inner !== outer && outer.contains(inner.path))
      .map(
        inner =>
          `${outer.name}: its directory ${outer.path} holds the workspace ${inner.name}, and a ` +
          'workspace never contains another',
      ),
  );
