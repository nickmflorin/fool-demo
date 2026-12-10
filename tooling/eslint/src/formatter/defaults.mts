/**
 * Defines the defaults of a lint digest: how many leading directories name an area, how many areas
 * are shown for a condensed rule, and how many warnings a rule may carry before it is condensed.
 */
export const LintDigestDefaults = Object.freeze({
  areaDepth: 2,
  areasShown: 5,
  threshold: 10,
} as const);
