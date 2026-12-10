import { GeneratedPageId, GeneratedPages } from '../../../config/pages.mts';
import { FeedbackRubricSections } from '../../../config/pull-requests/rubric.mts';

const Header =
  '<!-- Generated from the vocabularies under tooling/monorepo/src/config/vocabularies/. ' +
  `Do not edit by hand: run \`${GeneratedPages.get(GeneratedPageId.FeedbackRubric).command}\`. -->`;

const Intro =
  'This rubric defines the labels the properties of a feedback draft take. A draft carries no ' +
  'severity: a producer classifies each piece of feedback with the labels below and never ' +
  'assigns one.';

export const feedbackRubricMarkdown = (): string =>
  [
    Header,
    '# Feedback Rubric',
    Intro,
    ...FeedbackRubricSections.map(({ heading, intro, meaningOnly, vocabulary }) => {
      const body = meaningOnly === true ? vocabulary.meaningTable() : vocabulary.render().body;
      return `## ${heading}\n\n${intro}\n\n${body}`;
    }),
  ].join('\n\n');
