import { isAbsolute } from 'node:path';

import { GroundingTrees } from './constants.mts';

/**
 * Locates a rule tree's directory in a path, prefixed with `/`: anywhere in an absolute path, and
 * only at the start of a checkout-relative one, so a fixture tree nested inside the checkout never
 * reads as a rule.
 */
export const treeOffsetOf = (path: string, dir: string): number => {
  const anchored = `/${path}`;
  if (isAbsolute(path)) {
    return anchored.indexOf(`/${dir}/`);
  }
  return anchored.startsWith(`/${dir}/`) ? 0 : -1;
};

export const groundedStemOf = (path: string): null | string => {
  const tree = GroundingTrees.find(
    ({ dir, suffix }) => path.startsWith(`${dir}/`) && path.endsWith(suffix),
  );
  return tree === undefined ? null : path.slice(tree.dir.length + 1, -tree.suffix.length);
};
