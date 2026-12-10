import { Paths } from '@tooling/monorepo/config/paths';
import { RuleCorpus, RuleId } from '@tooling/monorepo/config/rules';
import { SkillId } from '@tooling/monorepo/config/skills';
import type { IRepository } from '@tooling/monorepo/model';
import { LibraryRule } from '@tooling/monorepo/model';

import type { RequiredPhrase } from './contracts.mts';

import { ProcedurePaths } from './paths.mts';

const TsxSample = 'apps/kitchen/app/routes/larder.tsx';

const FocusContract: readonly RequiredPhrase[] = [
  { needle: '--focus', why: 'the bundler modifier that selects the corpus' },
  { needle: 'review-focus', why: 'the corpus Step 1a loads the areas from' },
];

const FocusContractFiles = [
  ...ProcedurePaths,
  Paths.skills[SkillId.PrReviewing].references['lens-reviewers'].path,
].join(', ');

/**
 * Lists the defects in the review skill's tie to the committed review-focus corpus: a phrase the
 * review procedure no longer carries, an effect-sweep lens no `.tsx` file selects, and a committed
 * review lens whose contract is broken.
 *
 * @param {string} procedure The text of the review procedure.
 * @param {IRepository} repository The checkout whose committed library is read.
 *
 * @returns {string[]} One line per defect, empty where the corpus is tied in.
 */
export const validateFocusCorpus = (procedure: string, repository: IRepository): string[] => {
  const committed = repository.library(RuleCorpus.Committed);
  const effectSweep = LibraryRule.at(repository.root, {
    corpus: RuleCorpus.Committed,
    stem: RuleId.HookDesignLens,
  });
  return [
    ...FocusContract.filter(({ needle }) => !procedure.includes(needle)).map(
      ({ needle, why }) =>
        `${FocusContractFiles}: the review procedure no longer mentions "${needle}" — ${why}. ` +
        'Without it the review-focus corpus is never loaded, and every area in it silently stops ' +
        'applying',
    ),
    ...(committed.reviewLensesFor([TsxSample]).some(({ path }) => path === effectSweep.path)
      ? []
      : [
          `${effectSweep.path} is not selected for a .tsx file — the effect sweep moved out of ` +
            `Step 3 into the focus corpus, so a renamed file or a narrowed glob removes it from ` +
            `every review`,
        ]),
    ...committed.reviewLensDefects,
  ];
};
