import type { LintDigest, LocatedMessage, RuleTally } from '@tooling/monorepo/model';

import { areasOf, isClean, totalsOf } from './text.mts';

/**
 * Defines how {@link renderMarkdown} presents a digest in a markdown summary.
 */
export interface MarkdownView {
  /**
   * The name of the linted directory that the summary's heading carries.
   */
  readonly label: string;
  /**
   * Whether the warnings on changed lines take a section of their own.
   */
  readonly tracksChangedLines: boolean;
}

const MarkdownRowLimit = 50;

const cellOf = (text: string): string =>
  text.replaceAll(/\r?\n/gu, ' ').replaceAll('|', String.raw`\|`);

const codeCellOf = (text: string): string => `\`${cellOf(text)}\``;

const messageRowOf = (message: LocatedMessage): string =>
  `| ${codeCellOf(`${message.file}:${String(message.line)}`)} | ` +
  `${message.ruleId === null ? '' : codeCellOf(message.ruleId)} | ${cellOf(message.message)} |`;

const messageSectionOf = (
  heading: string,
  messages: readonly LocatedMessage[],
): readonly string[] => {
  if (messages.length === 0) {
    return [];
  }
  const hidden = messages.length - MarkdownRowLimit;
  return [
    `#### ${heading} (${String(messages.length)})`,
    '',
    '| Location | Rule | Message |',
    '| --- | --- | --- |',
    ...messages.slice(0, MarkdownRowLimit).map(messageRowOf),
    ...(hidden > 0 ? ['', `… and ${String(hidden)} more.`] : []),
    '',
  ];
};

const tallyRowOf = (tally: RuleTally): string =>
  `| ${codeCellOf(tally.ruleId)} | ${String(tally.warnings)} | ${String(tally.files)} | ` +
  `${cellOf(areasOf(tally))} |`;

const tallySectionOf = (tallies: readonly RuleTally[]): readonly string[] =>
  tallies.length === 0
    ? []
    : [
        '#### Warnings by rule',
        '',
        '| Rule | Warnings | Files | Top areas |',
        '| --- | ---: | ---: | --- |',
        ...tallies.map(tallyRowOf),
        '',
      ];

/**
 * Renders a digest as a markdown summary of its errors, its warnings on changed lines and its
 * warnings per rule, or as an empty string where the digest holds no error and no warning.
 */
export const renderMarkdown = (digest: LintDigest, view: MarkdownView): string =>
  isClean(digest)
    ? ''
    : [
        `### ESLint in ${codeCellOf(view.label)}: ${totalsOf(digest, view.tracksChangedLines)}`,
        '',
        ...messageSectionOf('Errors', digest.errors),
        ...(view.tracksChangedLines
          ? messageSectionOf('Warnings on changed lines', digest.changedWarnings)
          : []),
        ...tallySectionOf(digest.tallies),
        '',
      ].join('\n');
