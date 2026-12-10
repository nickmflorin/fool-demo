import { styleText } from 'node:util';

import type { LintDigest, LocatedMessage, RuleTally } from '@tooling/monorepo/model';

import { ListAllThreshold, SettingEnvironmentVariables, SettingVariable } from './options.mts';
import { areasOf, countOf, isClean, totalsOf } from './text.mts';

type Style = Parameters<typeof styleText>[0];

type Paint = (style: Style, text: string) => string;

/**
 * Defines how {@link renderConsole} presents a digest in a terminal.
 */
export interface ConsoleView {
  /**
   * Whether the text is coloured.
   */
  readonly color: boolean;
  /**
   * The path a file is shown at, given its repository-relative path.
   */
  readonly displayPathOf: (file: string) => string;
  /**
   * The notice printed above the report, or null where there is none.
   */
  readonly notice: null | string;
  /**
   * Whether the warnings on changed lines take a section of their own.
   */
  readonly tracksChangedLines: boolean;
}

const colored: Paint = (style, text) => styleText(style, text, { validateStream: false });

const plain: Paint = (style, text) => text;

const sectionOf = (heading: string, body: readonly string[]): readonly string[] =>
  body.length === 0 ? [] : [heading, ...body, ''];

const widestOf = (texts: readonly string[], floor = 0): number =>
  texts.reduce((widest, text) => Math.max(widest, text.length), floor);

const positionOf = (message: LocatedMessage): string =>
  `${String(message.line)}:${String(message.column)}`;

const alignedLinesOf = (
  messages: readonly LocatedMessage[],
  locationOf: (message: LocatedMessage) => string,
  { indent, paint }: { readonly indent: string; readonly paint: Paint },
): readonly string[] => {
  const located = messages.map(message => ({ location: locationOf(message), message }));
  const width = widestOf(located.map(({ location }) => location));
  return located.map(
    ({ location, message }) =>
      `${indent}${location.padEnd(width)}  ${message.message}  ` +
      paint('dim', message.ruleId ?? ''),
  );
};

const flatLinesOf = (
  messages: readonly LocatedMessage[],
  view: ConsoleView,
  paint: Paint,
): readonly string[] =>
  alignedLinesOf(
    messages,
    message => `${view.displayPathOf(message.file)}:${positionOf(message)}`,
    {
      indent: '  ',
      paint,
    },
  );

const groupedLinesOf = (
  messages: readonly LocatedMessage[],
  view: ConsoleView,
  paint: Paint,
): readonly string[] => {
  const byFile = messages.reduce(
    (groups, message) => groups.set(message.file, [...(groups.get(message.file) ?? []), message]),
    new Map<string, readonly LocatedMessage[]>(),
  );
  return Array.from(byFile, ([file, inFile]) => [
    `  ${paint('underline', view.displayPathOf(file))}`,
    ...alignedLinesOf(inFile, positionOf, { indent: '    ', paint }),
  ]).flat();
};

const summaryLineOf = (tally: RuleTally, paint: Paint): string =>
  `  ${paint('bold', tally.ruleId)}  ${countOf(tally.warnings, 'warning')} in ` +
  `${countOf(tally.files, 'file')}: ${areasOf(tally)}`;

const frequencyLinesOf = (tallies: readonly RuleTally[], paint: Paint): readonly string[] => {
  const ruleWidth = widestOf(
    tallies.map(({ ruleId }) => ruleId),
    'Rule'.length,
  );
  const warningsWidth = widestOf(
    tallies.map(({ warnings }) => String(warnings)),
    'Warnings'.length,
  );
  const filesWidth = widestOf(
    tallies.map(({ files }) => String(files)),
    'Files'.length,
  );

  const rowOf = (rule: string, warnings: string, files: string): string =>
    `  ${rule.padEnd(ruleWidth)}  ${warnings.padStart(warningsWidth)}  ` +
    files.padStart(filesWidth);
  return tallies.length === 0
    ? []
    : [
        paint('dim', rowOf('Rule', 'Warnings', 'Files')),
        ...tallies.map(tally => rowOf(tally.ruleId, String(tally.warnings), String(tally.files))),
      ];
};

const hintOf = (paint: Paint): string => {
  const {
    [SettingVariable.ExpandAreas]: expandAreas,
    [SettingVariable.ExpandRules]: expandRules,
    [SettingVariable.Threshold]: threshold,
  } = SettingEnvironmentVariables;
  return paint(
    'dim',
    `Drill down: ${threshold}=${ListAllThreshold} lists every warning, ${expandRules}=<rule> ` +
      `lists one rule in full, and ${expandAreas}=<area> lists one area in full.`,
  );
};

/**
 * Renders a digest as console text, or as an empty string where the digest holds no error and no
 * warning.
 *
 * The text runs in a fixed order:
 *
 * 1. The view's notice, where it has one
 * 2. The errors, highlighted
 * 3. The warnings on changed lines, where those are tracked
 * 4. Every other warning, listed or condensed per rule into a count and its areas
 * 5. A table of each rule's warnings and files
 * 6. The totals, followed by how to list a condensed rule in full where any rule was condensed
 *
 * A section with nothing in it is left out.
 */
export const renderConsole = (digest: LintDigest, view: ConsoleView): string => {
  if (isClean(digest)) {
    return '';
  }
  const paint = view.color ? colored : plain;
  const otherWarnings = [
    ...groupedLinesOf(digest.listedWarnings, view, paint),
    ...(digest.listedWarnings.length > 0 && digest.summarizedRules.length > 0 ? [''] : []),
    ...digest.summarizedRules.map(tally => summaryLineOf(tally, paint)),
  ];
  const lines = [
    ...(view.notice === null ? [] : [paint('yellow', view.notice), '']),
    ...sectionOf(
      paint(['red', 'bold'], `Errors (${String(digest.counts.errors)})`),
      flatLinesOf(digest.errors, view, paint),
    ),
    ...(view.tracksChangedLines
      ? sectionOf(
          paint(
            ['yellow', 'bold'],
            `Warnings on changed lines (${String(digest.counts.changedWarnings)})`,
          ),
          flatLinesOf(digest.changedWarnings, view, paint),
        )
      : []),
    ...sectionOf(
      paint(
        'bold',
        `Other warnings (${String(digest.counts.warnings - digest.counts.changedWarnings)})`,
      ),
      otherWarnings,
    ),
    ...sectionOf(paint('bold', 'Warnings by rule'), frequencyLinesOf(digest.tallies, paint)),
    paint(
      digest.counts.errors > 0 ? ['red', 'bold'] : ['yellow', 'bold'],
      totalsOf(digest, view.tracksChangedLines),
    ),
    ...(digest.summarizedRules.length > 0 ? [hintOf(paint)] : []),
  ];
  return `\n${lines.join('\n')}\n`;
};
