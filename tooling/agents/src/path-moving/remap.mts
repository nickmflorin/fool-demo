/**
 * Defines one path a move sends somewhere else: a file or a folder, and where it goes.
 */
export interface MovePair {
  readonly from: string;
  readonly to: string;
}

/**
 * Builds the function that says where a path ends up after a set of moves.
 *
 * A path equal to a moved one, or beneath a moved folder, takes the new location with the rest of
 * its path kept, and where a folder and a file inside it both move, the longer path wins. Every
 * other path is returned as it is.
 */
export const remapperOf = (pairs: readonly MovePair[]) => {
  const longestFirst = pairs.toSorted((first, second) => second.from.length - first.from.length);
  return (path: string): string => {
    const pair = longestFirst.find(({ from }) => path === from || path.startsWith(`${from}/`));
    return pair === undefined ? path : `${pair.to}${path.slice(pair.from.length)}`;
  };
};
