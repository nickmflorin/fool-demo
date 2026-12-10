import { FeaturesFolder } from './constants.mts';

/**
 * Resolves the feature node that holds a file, from the file's path segments under its app's
 * `app` folder, with `null` for a file outside every feature.
 */
export const featureNodeOf = (segments: readonly string[]): null | string => {
  if (segments.length < 3 || segments.at(0) !== FeaturesFolder) {
    return null;
  }
  return segments.length > 4 && segments.at(2) === FeaturesFolder
    ? segments.slice(1, 4).join('/')
    : segments.slice(1, 2).join('/');
};
