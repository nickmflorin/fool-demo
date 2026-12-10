import { code } from '@tooling/lib/markdown';

import type { FeedbackImpact, FeedbackLikelihood } from '../pull-requests/feedback/rating.mts';

import {
  FeedbackAuthority,
  FeedbackKind,
  FeedbackVerdict,
} from '../../model/github/reviews/feedback/index.mts';
import { Vocabulary } from '../../model/vocabulary/index.mts';
import { GeneratedPageId, GeneratedPages } from '../pages.mts';
import {
  FeedbackAffect,
  FeedbackImpacts,
  FeedbackLikelihoods,
  FeedbackSeverityGrid,
} from '../pull-requests/feedback/rating.mts';

const FindingPropertiesPage = GeneratedPages.get(GeneratedPageId.ReviewFindingProperties);

const FeedbackKindMeanings = {
  finding: 'A claim about the code, carrying the property answers and rated with a severity',
  note: 'An observation that asks for no action, carrying no property answers and no severity',
  proposal:
    'A suggestion to do something a different way, posted only where the developer asks for it, ' +
    'carrying no property answers and no severity',
  question:
    'Something the reviewer needs answered, rated at the severity its feared answer would earn',
} as const satisfies Record<FeedbackKind, string>;

/**
 * Defines the vocabulary of feedback kinds, rendered into the feedback kinds region of the finding
 * properties page.
 */
export const FeedbackKindsVocabulary = Vocabulary.define({
  entries: Object.values(FeedbackKind).map(kind => ({
    docs: { meaning: FeedbackKindMeanings[kind] },
    id: kind,
  })),
  ids: FeedbackKind,
  keyHeader: 'Kind',
  page: GeneratedPageId.ReviewFindingProperties,
  region: FindingPropertiesPage.regions.feedbackKinds,
});

const FeedbackLikelihoodId = Object.freeze({
  Certain: 'certain',
  Likely: 'likely',
  Possible: 'possible',
  Rare: 'rare',
} as const satisfies {
  readonly [Likelihood in FeedbackLikelihood as Capitalize<Likelihood>]: Likelihood;
});

const FeedbackLikelihoodMeanings = {
  certain: 'The failing input, state or timing is the normal path, so every run of it fails',
  likely:
    'Real use produces the input, state or timing, or only an assumption nothing enforces holds ' +
    'the failure off',
  possible: 'A plausible but unusual input, state or timing produces the failure',
  rare: 'Only a contrived or coincident case produces the failure',
} as const satisfies Record<FeedbackLikelihood, string>;

/**
 * Defines the vocabulary of feedback likelihoods, rendered into the likelihoods region of the
 * finding properties page.
 */
export const LikelihoodsVocabulary = Vocabulary.define({
  entries: FeedbackLikelihoods.map(likelihood => ({
    docs: { meaning: FeedbackLikelihoodMeanings[likelihood] },
    id: likelihood,
  })),
  ids: FeedbackLikelihoodId,
  keyHeader: 'Likelihood',
  page: GeneratedPageId.ReviewFindingProperties,
  region: FindingPropertiesPage.regions.likelihoods,
});

const FeedbackImpactId = Object.freeze({
  Critical: 'critical',
  High: 'high',
  Low: 'low',
  Medium: 'medium',
  None: 'none',
} as const satisfies { readonly [Impact in FeedbackImpact as Capitalize<Impact>]: Impact });

const FeedbackImpactMeanings = {
  critical:
    'Data is lost or corrupted, privacy or security is exposed, a user is charged wrongly or ' +
    'cannot use the product, CI is down for everyone, or a secret leaks',
  high:
    'A main flow fails with no workaround or shows a wrong result, or a build breaks with ' +
    'nothing pointing to the cause',
  low: 'A visible cosmetic defect, or a small measurable cost on a path nobody hits often',
  medium:
    'A recoverable error, a flow that works only with a workaround, a measurably slower ' +
    'frequent path, or a failure made undiagnosable',
  none: 'A defect with no tangible consequence, where the wrong behavior changes no result',
} as const satisfies Record<FeedbackImpact, string>;

/**
 * Defines the vocabulary of feedback impacts with the severity each earns at every likelihood,
 * rendered into the impacts region of the finding properties page.
 */
export const ImpactsVocabulary = Vocabulary.define({
  columns: FeedbackLikelihoods.map(likelihood => ({
    field: likelihood,
    format: code,
    header: code(likelihood),
  })),
  entries: FeedbackImpacts.map(impact => ({
    ...FeedbackSeverityGrid[impact],
    docs: { meaning: FeedbackImpactMeanings[impact] },
    id: impact,
  })),
  ids: FeedbackImpactId,
  keyHeader: 'Impact',
  page: GeneratedPageId.ReviewFindingProperties,
  region: FindingPropertiesPage.regions.impacts,
});

/**
 * Defines what each category a finding can affect names.
 */
export const FeedbackAffectMeanings = {
  ci: 'The pipeline and its checks, such as a CI run that fails or flakes',
  codebase: 'The conventions, style, organization and maintainability of the code itself',
  cost: 'AI tokens, CI minutes or cloud spend',
  user: 'Someone using the product',
  workflow:
    'The local tooling a developer works through, such as hooks, skills, agents and scripts',
} as const satisfies Record<FeedbackAffect, string>;

/**
 * Defines the vocabulary of what a finding can affect, rendered into the affected parties region of
 * the finding properties page.
 */
export const AffectsVocabulary = Vocabulary.define({
  entries: Object.values(FeedbackAffect).map(affect => ({
    docs: { meaning: FeedbackAffectMeanings[affect] },
    id: affect,
  })),
  ids: FeedbackAffect,
  keyHeader: 'Affects',
  page: GeneratedPageId.ReviewFindingProperties,
  region: FindingPropertiesPage.regions.affectedParties,
});

const FeedbackAuthorityMeanings = {
  preference:
    'Anything else, a local rule or a convention not yet landed included. An item with no ' +
    'rating rates `nit`',
  repo:
    'A rule or a lens landed on `main`, the committed `CLAUDE.md`, lint, typecheck or tests. An ' +
    'item with no rating rates `fix`',
  request:
    "The developer asked for the item in the review's invocation. An item with no rating rates " +
    '`fix`',
} as const satisfies Record<FeedbackAuthority, string>;

/**
 * Defines the vocabulary of feedback authorities, rendered into the feedback authorities region of
 * the finding properties page.
 */
export const FeedbackAuthoritiesVocabulary = Vocabulary.define({
  entries: Object.values(FeedbackAuthority).map(authority => ({
    docs: { meaning: FeedbackAuthorityMeanings[authority] },
    id: authority,
  })),
  ids: FeedbackAuthority,
  keyHeader: 'Authority',
  page: GeneratedPageId.ReviewFindingProperties,
  region: FindingPropertiesPage.regions.feedbackAuthorities,
});

const FeedbackVerdictMeanings = {
  confirmed: 'A refuter found a reachable path to the failure',
  contested: 'A refuter could not decide, and named the concrete blocker',
  latent: 'A refuter found no path, and only an invariant nothing enforces holds the failure off',
  refuted: 'A refuter showed the failure cannot happen',
  unrefuted: 'No refuter ran on the finding',
} as const satisfies Record<FeedbackVerdict, string>;

/**
 * Defines the vocabulary of feedback verdicts, rendered into the feedback verdicts region of the
 * finding properties page.
 */
export const FeedbackVerdictsVocabulary = Vocabulary.define({
  entries: Object.values(FeedbackVerdict).map(verdict => ({
    docs: { meaning: FeedbackVerdictMeanings[verdict] },
    id: verdict,
  })),
  ids: FeedbackVerdict,
  keyHeader: 'Verdict',
  page: GeneratedPageId.ReviewFindingProperties,
  region: FindingPropertiesPage.regions.feedbackVerdicts,
});
