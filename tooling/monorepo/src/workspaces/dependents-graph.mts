import type { IWorkspace } from '../model/index.mts';

/**
 * Defines a workspace as the dependents graph reads it.
 */
export interface GraphMember {
  /**
   * The names of the workspaces its `workspace.dependents` admits, every selector resolved.
   */
  readonly dependents: readonly string[];
  readonly name: string;
}

/**
 * Defines a workspace as far as resolving its `workspace.dependents` reads it, a slice of
 * {@link IWorkspace} so a workspace is passed as it is.
 */
export type ListingWorkspace = Pick<IWorkspace, 'dependents' | 'dependentsDeclaration' | 'name'>;

/**
 * Resolves every workspace declaring a valid `workspace.dependents` to the members its list admits,
 * through the one resolver the lint rule and the constraint also read.
 *
 * @param {readonly ListingWorkspace[]} workspaces Every declared workspace.
 *
 * @returns {GraphMember[]} One member per workspace with a valid list, in workspace order.
 */
export const admittedMembersOf = (workspaces: readonly ListingWorkspace[]): GraphMember[] =>
  workspaces.flatMap(workspace =>
    workspace.dependentsDeclaration.member === null
      ? []
      : [
          {
            dependents: workspace.dependents.map(dependent => dependent.name),
            name: workspace.name,
          },
        ],
  );

/**
 * Defines one edge between two members: the workspace depended on, and the one depending on it.
 */
export interface GraphEdge {
  readonly dependency: string;
  readonly dependent: string;
}

/**
 * Lists every edge the members' `workspace.dependents` allow, in member order.
 *
 * An edge to a workspace outside the members is left out, since the graph draws the members alone.
 *
 * @param {readonly GraphMember[]} members The workspaces the graph is drawn over.
 *
 * @returns {GraphEdge[]} One edge per dependent a member lists that is itself a member.
 */
export const allowedEdgesOf = (members: readonly GraphMember[]): GraphEdge[] => {
  const names = new Set(members.map(member => member.name));
  return members.flatMap(member =>
    member.dependents
      .filter(dependent => names.has(dependent))
      .map(dependent => ({ dependency: member.name, dependent })),
  );
};

/**
 * Finds a cycle among the edges the members' `workspace.dependents` allow.
 *
 * Two workspaces each allowing the other to depend on it would let the pair import each other, so
 * the allowed edges have to form a directed acyclic graph whatever the imports do today.
 *
 * @param {readonly GraphMember[]} members The workspaces the graph is drawn over.
 *
 * @returns {null | string[]}
 *   The names around one cycle, the first repeated last, or null where the allowed edges are
 *   acyclic.
 */
export const cycleOf = (members: readonly GraphMember[]): null | string[] => {
  const edges = allowedEdgesOf(members);
  const next = (name: string): string[] =>
    edges.filter(edge => edge.dependency === name).map(edge => edge.dependent);
  const finished = new Set<string>();
  const visit = (name: string, path: readonly string[]): null | string[] => {
    const seen = path.indexOf(name);
    if (seen !== -1) {
      return [...path.slice(seen), name];
    }
    if (finished.has(name)) {
      return null;
    }
    for (const dependent of next(name)) {
      const cycle = visit(dependent, [...path, name]);
      if (cycle !== null) {
        return cycle;
      }
    }
    finished.add(name);
    return null;
  };
  for (const member of members) {
    const cycle = visit(member.name, []);
    if (cycle !== null) {
      return cycle;
    }
  }
  return null;
};

/**
 * Ranks each member by the longest chain of allowed edges leading to it.
 *
 * A member no other member allows it to depend on ranks 0, and every other member ranks one past
 * the highest-ranked member it may depend on, so a rank is the order the members can be read in
 * with every dependency before its dependents.
 *
 * @param {readonly GraphMember[]} members
 *   The workspaces the graph is drawn over, whose allowed edges {@link cycleOf} has found acyclic.
 *
 * @returns {(T & { rank: number })[]} Each member with its rank, in member order.
 */
export const rankedMembersOf = <T extends GraphMember>(
  members: readonly T[],
): (T & { readonly rank: number })[] => {
  const edges = allowedEdgesOf(members);
  const ranks = new Map<string, number>();
  const rankOf = (name: string): number => {
    const known = ranks.get(name);
    if (known !== undefined) {
      return known;
    }
    const rank = Math.max(
      0,
      ...edges.filter(edge => edge.dependent === name).map(edge => rankOf(edge.dependency) + 1),
    );
    ranks.set(name, rank);
    return rank;
  };
  return members.map(member => ({ ...member, rank: rankOf(member.name) }));
};
