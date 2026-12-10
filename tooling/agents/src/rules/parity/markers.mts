import { RuleStem } from '@tooling/monorepo/model';

import type { ParityContext } from './context.mts';
import type { Enforcers } from './enforcers.mts';

import { BuildCommand } from './constants.mts';
import { EnforcerForms, isKnownEnforcer } from './defects.mts';

/**
 * Reports every library rule that does not carry one parity comment naming the practices page that
 * argues it, or whose pin on that page is missing or stale, and every mirror whose generated marker
 * does not name the library file it was built from.
 *
 * @param {ParityContext} context The corpus under check.
 *
 * @returns {string[]} One error per defect.
 */
export const markerErrors = ({ allStems, found, parsedFor, ruleFor }: ParityContext): string[] => {
  const errors: string[] = [];

  for (const stem of allStems) {
    if (found.rules.has(stem)) {
      const {
        wiki: { argumentErrors },
      } = ruleFor(stem);
      errors.push(...argumentErrors);
    }

    if (found.instructions.has(stem)) {
      const {
        paths: { library, mirror: path },
      } = RuleStem.of(stem);
      const mirror = parsedFor('instructions', stem);
      if (!mirror.isGeneratedFrom({ path: library })) {
        errors.push(
          `${path}: is not marked as generated from ${library} — the mirror is never edited ` +
            `by hand, so run \`${BuildCommand}\` to rewrite it`,
        );
      }
      if (mirror.hasParityComment) {
        errors.push(`${path}: carries a parity comment, which a generated mirror never does`);
      }
    }
  }
  return errors;
};

/**
 * Defines what the wiki page check reads beside the corpus.
 */
export interface WikiPageErrorsOptions {
  /**
   * The checkers the repository enables, without which no `Enforced-by` comment is verified.
   */
  readonly enforcers?: Enforcers;
}

/**
 * Reports every wiki page that carries a region marker, a `Rule-sync` pin it may not carry or a
 * duplicated one, an `Enforced-by` comment naming no known checker, or neither a pin nor an
 * `Enforced-by` comment where the rule at its stem is argued elsewhere.
 *
 * @param {ParityContext} context The corpus under check.
 * @param {WikiPageErrorsOptions} [options] What the check reads beside the corpus.
 *
 * @returns {string[]} One error per defect.
 */
export const wikiPageErrors = (
  { allStems, found, ruleFor }: ParityContext,
  { enforcers }: WikiPageErrorsOptions = {},
): string[] =>
  allStems.flatMap(stem => {
    if (!found.wiki.has(stem)) {
      return [];
    }
    const { wiki, wikiFile, wikiPath } = ruleFor(stem);
    return [
      ...wiki.pageErrors,
      ...(enforcers === undefined
        ? []
        : wikiFile.pageEnforcers.flatMap(entry =>
            isKnownEnforcer(entry, enforcers)
              ? []
              : [
                  `${wikiPath}: names "${entry}" in an Enforced-by comment, but no ESLint ` +
                    `configuration enables it and no manifest declares it as a script — name ` +
                    `${EnforcerForms}, or remove the comment`,
                ],
          )),
    ];
  });
