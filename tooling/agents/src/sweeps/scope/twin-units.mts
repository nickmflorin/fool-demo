/**
 * Defines the folder that holds the rule text of each practices page.
 */
export const RuleLibraryPrefix = '.rule-library/';

/**
 * Defines the folder that holds the practices pages, each argued at length beside its rule.
 */
export const PracticesWikiPrefix = 'docs/wiki/practices/';

/**
 * Maps a path to the unit it belongs to, so a practices page and the `.rule-library` rule it
 * mirrors fall in one unit.
 */
export const ruleUnitOf = (path: string): string =>
  path.startsWith(PracticesWikiPrefix)
    ? `${RuleLibraryPrefix}${path.slice(PracticesWikiPrefix.length)}`
    : path;
