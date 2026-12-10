import type { RuleFrontMatterDeclaration, SeverityDeclaration } from '../types.mts';

import { RuleFrontMatterKey, SeverityKind } from '../../../config/rules.mts';

const doubledQuotes = (value: string): string => value.replaceAll("'", "''");

const listLines = (key: RuleFrontMatterKey, values: readonly string[], indent: string): string[] =>
  values.length === 0
    ? [`${indent}${key}: []`]
    : [`${indent}${key}:`, ...values.map(value => `${indent}  - '${doubledQuotes(value)}'`)];

const severityLines = (severity: SeverityDeclaration): string[] => {
  switch (severity.kind) {
    case SeverityKind.Absent:
      return [];
    case SeverityKind.Bands:
      return [
        '  severity:',
        ...severity.bands.flatMap(({ max, min, when }) => [
          '    - when:',
          ...when.map(glob => `        - '${doubledQuotes(glob)}'`),
          ...(min === null ? [] : [`      min: ${min}`]),
          ...(max === null ? [] : [`      max: ${max}`]),
        ]),
      ];
    case SeverityKind.Rung:
      return [`  severity: ${severity.rung}`];
  }
};

export const declaredFrontMatterTextOf = ({
  classifications,
  description,
  excludePaths,
  operations,
  paths,
  reviewers,
  severity,
}: RuleFrontMatterDeclaration): string =>
  [
    ...listLines(RuleFrontMatterKey.Paths, paths, ''),
    ...(excludePaths.length === 0
      ? []
      : listLines(RuleFrontMatterKey.ExcludePaths, excludePaths, '')),
    ...listLines(RuleFrontMatterKey.Operations, operations, ''),
    `${RuleFrontMatterKey.Review}:`,
    ...listLines(RuleFrontMatterKey.Reviewers, reviewers, '  '),
    ...listLines(RuleFrontMatterKey.Classifications, classifications, '  '),
    ...severityLines(severity),
    `${RuleFrontMatterKey.Description}: '${doubledQuotes(description)}'`,
  ].join('\n');
