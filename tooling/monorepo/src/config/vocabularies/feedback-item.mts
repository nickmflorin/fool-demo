import { code } from '@tooling/lib/markdown';

import type { FeedbackItemRecord } from '../../model/github/reviews/feedback/index.mts';

import {
  FeedbackItemSchema,
  FeedbackSourceKind,
} from '../../model/github/reviews/feedback/index.mts';
import { Vocabulary } from '../../model/vocabulary/index.mts';
import { GeneratedPageId, GeneratedPages } from '../pages.mts';

type KeysOfEach<Union> = Union extends unknown ? keyof Union : never;

/**
 * Defines the name of every field a feedback item carries in any of its kinds.
 */
export type FeedbackFieldId = KeysOfEach<FeedbackItemRecord>;

/**
 * Defines the name of every field a feedback item carries in any of its kinds, as runtime ids.
 */
export const FeedbackFieldId = Object.freeze({
  Affects: 'affects',
  Authority: 'authority',
  Body: 'body',
  Classification: 'classification',
  FailingInput: 'failingInput',
  Floors: 'floors',
  Id: 'id',
  Kind: 'kind',
  Line: 'line',
  Path: 'path',
  Questionable: 'questionable',
  Rating: 'rating',
  Relation: 'relation',
  RelationToLead: 'relationToLead',
  Rule: 'rule',
  Severity: 'severity',
  Sources: 'sources',
  Suggestion: 'suggestion',
  Summary: 'summary',
  Verdict: 'verdict',
} as const satisfies { readonly [Field in FeedbackFieldId as Capitalize<Field>]: Field });

const FeedbackItemPage = GeneratedPages.get(GeneratedPageId.ReviewFeedbackItem);

const FeedbackFieldMeanings = {
  affects: 'What bears the consequence, one or more values and none repeated',
  authority:
    'What grounds the item, one of the authorities on ' +
    '[Finding Properties](./finding-properties.md)',
  body: "The item's full text",
  classification: 'The classification tag the item is attributed to, where it names one',
  failingInput: 'Whether the item names a concrete input on which the code fails',
  floors: 'The floor classes the item falls in, which may be none',
  id: 'The id its producer gave the item, which a duplicate relation names, where it carries one',
  kind: 'What the item is, which selects the other fields it carries',
  line: 'The line the item is anchored to, where it names one',
  path: 'The file the item is anchored to',
  questionable: 'One line on why the review doubts the item, shown beside it where it is posted',
  rating:
    'How serious the consequence is once the failure occurs (impact) and how likely the failure ' +
    'is to occur (likelihood), together, present only for a defect',
  relation:
    'The rule, lens or classification the item duplicates or contradicts, where a converter ' +
    'states one',
  relationToLead:
    "Whether the item is moot once the review's direction-setting ask is adopted, holds either " +
    "way, or is the lead's own inline comment, where the review has a lead section",
  rule: 'The rule the item cites, where it cites one',
  severity: 'The rung `FeedbackDraft.classified` rated the item at, present only once it is rated',
  sources: 'Every producer the item is attributed to, at least one',
  suggestion:
    'The exact code that replaces the lines the item is anchored to, never prose, shown in a ' +
    'brief rendering',
  summary: 'One line stating the item',
  verdict: 'The standing the item holds with respect to refutation',
} as const satisfies Record<FeedbackFieldId, string>;

/**
 * Defines the vocabulary of feedback item fields, rendered into the feedback fields region of the
 * feedback item page.
 */
export const FeedbackFieldsVocabulary = Vocabulary.define({
  columns: [
    {
      field: 'carriedBy',
      format: kinds => kinds.map(code).join(', '),
      header: 'Carried by',
    },
  ],
  entries: Object.values(FeedbackFieldId).map(field => ({
    carriedBy: FeedbackItemSchema.options.flatMap(option =>
      Object.hasOwn(option.shape, field) ? [option.shape.kind.value] : [],
    ),
    docs: { meaning: FeedbackFieldMeanings[field] },
    id: field,
  })),
  ids: FeedbackFieldId,
  keyHeader: 'Field',
  page: GeneratedPageId.ReviewFeedbackItem,
  region: FeedbackItemPage.regions.feedbackFields,
});

const FeedbackSourceKindMeanings = {
  bot: 'An automated reviewer account, such as Copilot',
  'built-in': "Claude Code's built-in `/code-review` command",
  human: 'A person reviewing the pull request',
  own: "One of this repository's own reviewers or lenses",
  request: 'The developer, asking for the item directly with no review behind it',
  'third-party': 'A skill from outside this repository',
  unknown: 'A producer whose kind cannot be determined',
} as const satisfies Record<FeedbackSourceKind, string>;

/**
 * Defines the vocabulary of feedback source kinds, rendered into the source kinds region of the
 * feedback item page.
 */
export const FeedbackSourceKindsVocabulary = Vocabulary.define({
  entries: Object.values(FeedbackSourceKind).map(kind => ({
    docs: { meaning: FeedbackSourceKindMeanings[kind] },
    id: kind,
  })),
  ids: FeedbackSourceKind,
  keyHeader: 'Source kind',
  page: GeneratedPageId.ReviewFeedbackItem,
  region: FeedbackItemPage.regions.feedbackSourceKinds,
});
