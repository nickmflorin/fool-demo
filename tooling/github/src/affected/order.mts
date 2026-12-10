import type { Graph } from './graph.mts';

/**
 * Defines the workspace dependency graph {@link readGraph} returns, keyed by workspace name.
 */
export type Dependencies = Graph['dependencies'];

/**
 * Returns every workspace a workspace depends on, directly or through another.
 *
 * @returns {Set<string>}
 *   The workspaces reached, the starting one left out unless a cycle returns to it.
 */
export const dependencyClosure = (name: string, dependencies: Dependencies): Set<string> => {
  const reached = new Set<string>();
  const visit = (current: string): void => {
    for (const dependency of dependencies.get(current) ?? []) {
      if (!reached.has(dependency)) {
        reached.add(dependency);
        visit(dependency);
      }
    }
  };
  visit(name);
  return reached;
};

/**
 * Orders workspaces so each follows every workspace among them it depends on, alphabetically where
 * the graph leaves the order open.
 *
 * @param {ReadonlySet<string>} names The workspaces to order.
 * @param {Dependencies} dependencies The dependency graph.
 *
 * @returns {string[]} The workspaces, dependencies first.
 */
export const topologicalOrder = (
  names: ReadonlySet<string>,
  dependencies: Dependencies,
): string[] => {
  const ordered: string[] = [];
  const visit = (name: string): void => {
    if (ordered.includes(name)) {
      return;
    }
    for (const dependency of dependencies.get(name) ?? []) {
      if (names.has(dependency)) {
        visit(dependency);
      }
    }
    ordered.push(name);
  };
  for (const name of [...names].sort()) {
    visit(name);
  }
  return ordered;
};

/**
 * Groups workspaces into levels, each holding the workspaces whose dependencies among them all sit
 * in an earlier level, alphabetically within a level.
 *
 * A dependency is followed through every workspace outside the set as well, since a library that
 * reaches another only through a workspace that is not being built still reads that library's build
 * output.
 *
 * @param {ReadonlySet<string>} names The workspaces to group.
 * @param {Dependencies} dependencies The dependency graph.
 *
 * @returns {string[][]} The levels, the one with no dependency among the workspaces first.
 */
export const dependencyLevels = (
  names: ReadonlySet<string>,
  dependencies: Dependencies,
): string[][] => {
  const levels = new Map<string, number>();
  const levelOf = (name: string): number => {
    const known = levels.get(name);
    if (known !== undefined) {
      return known;
    }
    levels.set(name, 0);
    const level =
      Math.max(
        -1,
        ...[...dependencyClosure(name, dependencies)]
          .filter(dependency => dependency !== name && names.has(dependency))
          .map(levelOf),
      ) + 1;
    levels.set(name, level);
    return level;
  };
  return [...Map.groupBy([...names].sort(), levelOf)]
    .sort(([left], [right]) => left - right)
    .map(([, members]) => members);
};
