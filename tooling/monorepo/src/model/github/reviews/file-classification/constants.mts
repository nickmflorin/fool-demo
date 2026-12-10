import type { StrictLines } from './types/index.mts';

import { ReviewCheck } from '../classifications/constants.mts';

/**
 * Defines the reasons a review leaves a changed file out as unreviewable.
 */
export const UnreviewableReason = Object.freeze({
  Deleted: 'deleted',
  /**
   * A file a previous review pass reviewed, left out of a later pass's diff on purpose.
   */
  EarlierPass: 'earlier-pass',
  FormattingOnly: 'formatting-only',
  Gitattributes: 'gitattributes',
  Header: 'header',
  OutsideDelta: 'outside-delta',
  PureRename: 'pure-rename',
  Regenerated: 'regenerated',
  SizeCeiling: 'size-ceiling',
  UnreviewableGlob: 'unreviewable-glob',
} as const);

export type UnreviewableReason = (typeof UnreviewableReason)[keyof typeof UnreviewableReason];

/**
 * Defines how a changed file differs between the base of a review and its head.
 */
export const ChangedFileStatus = Object.freeze({
  Added: 'added',
  Deleted: 'deleted',
  Modified: 'modified',
  Renamed: 'renamed',
} as const);

export type ChangedFileStatus = (typeof ChangedFileStatus)[keyof typeof ChangedFileStatus];

/**
 * Defines the kinds a review sorts each changed file into before it starts.
 */
export const ChangedFileKind = Object.freeze({
  Production: 'production',
  Test: 'test',
  Unreviewable: 'unreviewable',
} as const);

export type ChangedFileKind = (typeof ChangedFileKind)[keyof typeof ChangedFileKind];

/**
 * Defines the placeholder path written into the file headers a pull request file's patch is read
 * under.
 *
 * GitHub returns a file's patch as its hunks alone, with no `---` and `+++` lines naming the file.
 */
export const PullRequestPatchPath = 'patch';

/**
 * Defines the regular expression flags that make a pattern keep state from one match to the next.
 */
export const StatefulRegExpFlags = /[gy]/gu;

/**
 * Defines the pattern of a span quoted in single quotes, double quotes or backticks, or of a run of
 * whitespace outside such a span.
 *
 * Whitespace inside a JavaScript or TypeScript string is part of the program's value, so a change
 * to it is never formatting alone.
 */
export const QuotedSpanOrWhitespaceRunPattern = /(["'`])(?:\\[\s\S]|(?!\1)[^\\])*(?:\1|\\?$)|\s+/gu;

/**
 * Defines the pattern of a Markdown inline code span, or of a run of whitespace outside one.
 *
 * CommonMark does not collapse the spaces inside an inline code span, so a change to them is never
 * formatting alone.
 */
export const CodeSpanOrWhitespaceRunPattern = /(?<!`)(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)|\s+/gu;

/**
 * Defines the paths of the JavaScript and TypeScript source files.
 */
export const ScriptSourcePaths = '**/*.{cjs,cts,js,jsx,mjs,mts,ts,tsx}';

/**
 * Defines the paths of the Markdown source files.
 */
export const MarkdownSourcePaths = '**/*.{md,mdx}';

/**
 * Defines the markers that open a line comment in a file {@link MovableLineBreakPaths} matches.
 *
 * A line comment runs to the end of its line, so a rewrap that moves a line break can fold code
 * into a comment or pull it out of one while the text, its whitespace collapsed, still matches.
 */
export const LineCommentMarkers = ['//'] as const;

/**
 * Defines the pattern of a line beside which a moved line break can change what a file means.
 *
 * JavaScript's automatic semicolon insertion ends a statement after `return` or `throw` and
 * before a leading `++`. A line break is also part of a template literal's value, and one between
 * two JSX elements drops the space between them.
 */
export const LineBreakSensitivePattern =
  /`|<\/|\/>|\b(?:return|throw|yield|break|continue|async)$|^(?:\+\+|--)/u;

/**
 * Defines the paths of the files in which a formatting-only change may move a line break.
 *
 * A moved line break changes what a shell command runs, how Markdown splits its blocks and what a
 * SQL `--` comment swallows, so a block in any other file whose line breaks moved is never
 * formatting only.
 */
export const MovableLineBreakPaths = Object.freeze([
  ScriptSourcePaths,
  '**/*.{json,json5,jsonc}',
  '**/*.{css,less,scss}',
] as const);

/**
 * Defines the paths of the files whose change a review may leave out as formatting only.
 */
export const FormattingOnlyPaths = Object.freeze([
  ...MovableLineBreakPaths,
  MarkdownSourcePaths,
] as const);

/**
 * Defines how a formatting-only comparison matches the lines a block removes against the lines it
 * adds.
 */
export const BlockComparison = Object.freeze({
  /**
   * A match once each whitespace run outside a quoted string or an inline code span is collapsed.
   */
  Collapsed: 'collapsed',
  /**
   * A match of the lines as written, for a block touching a string or template literal that spans
   * lines or a Markdown code region.
   *
   * Whitespace inside such a string, template or code region is part of the text it produces.
   */
  Exact: 'exact',
  /**
   * A match once the spaces at each line's edges are removed, for a block touching JSX text.
   *
   * JSX drops the whitespace at a line's edge beside a line break, and keeps the whitespace inside
   * a line.
   */
  Trimmed: 'trimmed',
} as const);

export type BlockComparison = (typeof BlockComparison)[keyof typeof BlockComparison];

/**
 * Defines the strict lines of a file none of whose lines is compared exactly or trimmed.
 */
export const NoStrictLines: StrictLines = Object.freeze({
  exact: new Set<number>(),
  trimmed: new Set<number>(),
});

/**
 * Defines the pattern of the spaces at either edge of a line.
 */
export const LineEdgeSpacesPattern = /^ +| +$/gu;

/**
 * Defines the pattern of a Markdown hard line break at the end of a line.
 *
 * CommonMark reads two or more spaces before a line ending as a hard line break. Only spaces count,
 * and a carriage return may sit before the line feed.
 */
export const MarkdownHardBreakPattern = / {2}\r?$/u;

/**
 * Defines the trailing spaces every Markdown hard line break is compared as.
 *
 * Any run of two or more spaces before a line ending makes the same hard line break.
 */
export const MarkdownHardBreak = '  ';

/**
 * Defines the roles a line of a Markdown file takes once its code regions are found.
 */
export const MarkdownLineRole = Object.freeze({
  Blank: 'blank',
  Code: 'code',
  Prose: 'prose',
} as const);

export type MarkdownLineRole = (typeof MarkdownLineRole)[keyof typeof MarkdownLineRole];

/**
 * Defines the pattern of the indentation that makes a Markdown line indented code.
 *
 * CommonMark reads a line indented by four columns as indented code, and a tab advances to the next
 * multiple of four columns.
 */
export const IndentedCodeLinePattern = /^(?: {4}| {0,3}\t)/u;

/**
 * Defines the pattern of a Markdown inline code span, which may wrap onto further lines.
 *
 * CommonMark closes a code span at the next backtick run as long as the one that opened it, and a
 * blank line ends the paragraph, so no span crosses one.
 */
export const WrappedCodeSpanPattern = /(?<!`)(`+)(?!`)(?:(?!\n[ \t]*\n)[\s\S])*?(?<!`)\1(?!`)/gu;

/**
 * Defines the line of a Markdown table that separates its header row from its body.
 *
 * Prettier resizes a table's delimiter row when a cell widens, so two delimiter rows of different
 * widths are the same row.
 */
export const MarkdownTableDelimiterRowPattern = /^[|\-: ]+$/u;

/**
 * Defines the run of dashes in a Markdown table's delimiter row that a formatting-only comparison
 * replaces with {@link NormalizedDashRun}.
 */
export const DashRunPattern = /-+/gu;

/**
 * Defines the run of dashes every dash run of a Markdown table's delimiter row is compared as.
 */
export const NormalizedDashRun = '---';

/**
 * Defines the reasons a review leaves a changed test file out.
 */
export const SkippedTestReason = Object.freeze({
  /**
   * A test file left out because no check that runs reads test files.
   */
  NoTestScope: 'no-test-scope',
  /**
   * A test file left out because no trigger picked it, while a check that runs reads only the test
   * files a trigger picked.
   */
  NoTrigger: 'no-trigger',
} as const);

export type SkippedTestReason = (typeof SkippedTestReason)[keyof typeof SkippedTestReason];

/**
 * Defines the label each reason for leaving a changed file out is reported under.
 */
export const LeftOutReasons = {
  [SkippedTestReason.NoTestScope]: { label: 'test file, no check reads tests' },
  [SkippedTestReason.NoTrigger]: { label: 'test file, no trigger' },
  [UnreviewableReason.Deleted]: { label: 'deleted' },
  [UnreviewableReason.EarlierPass]: { label: 'reviewed in an earlier pass' },
  [UnreviewableReason.FormattingOnly]: { label: 'formatting only' },
  [UnreviewableReason.Gitattributes]: { label: 'generated, linguist-generated' },
  [UnreviewableReason.Header]: { label: 'generated, header' },
  [UnreviewableReason.OutsideDelta]: { label: 'unchanged since the reviewed head' },
  [UnreviewableReason.PureRename]: { label: 'pure rename' },
  [UnreviewableReason.Regenerated]: { label: 'generated, regenerated-files list' },
  [UnreviewableReason.SizeCeiling]: { label: 'cut to fit the size ceiling' },
  [UnreviewableReason.UnreviewableGlob]: { label: 'unreviewable glob' },
} as const satisfies Record<SkippedTestReason | UnreviewableReason, { readonly label: string }>;

/**
 * Defines the groups a classification summary counts unreviewable files in, in the order it reports
 * them.
 */
export const LeftOutGroups = [
  'generated',
  'deleted',
  'earlier-pass',
  'pure-rename',
  'formatting-only',
  'outside-delta',
  'size-ceiling',
] as const;

export type LeftOutGroup = (typeof LeftOutGroups)[number];

/**
 * Defines the noun each group's count of unreviewable files is reported with, singular and plural.
 */
export const LeftOutGroupSummaries = {
  deleted: { many: 'deleted files', one: 'deleted file' },
  'earlier-pass': {
    many: 'files reviewed in an earlier pass',
    one: 'file reviewed in an earlier pass',
  },
  'formatting-only': { many: 'formatting-only files', one: 'formatting-only file' },
  generated: { many: 'generated files', one: 'generated file' },
  'outside-delta': {
    many: 'files unchanged since the reviewed head',
    one: 'file unchanged since the reviewed head',
  },
  'pure-rename': { many: 'pure renames', one: 'pure rename' },
  'size-ceiling': {
    many: 'files cut to fit the size ceiling',
    one: 'file cut to fit the size ceiling',
  },
} as const satisfies Record<LeftOutGroup, { readonly many: string; readonly one: string }>;

/**
 * Defines the group each unreviewable reason counts toward in a classification summary.
 */
export const LeftOutGroupByReason = {
  [UnreviewableReason.Deleted]: 'deleted',
  [UnreviewableReason.EarlierPass]: 'earlier-pass',
  [UnreviewableReason.FormattingOnly]: 'formatting-only',
  [UnreviewableReason.Gitattributes]: 'generated',
  [UnreviewableReason.Header]: 'generated',
  [UnreviewableReason.OutsideDelta]: 'outside-delta',
  [UnreviewableReason.PureRename]: 'pure-rename',
  [UnreviewableReason.Regenerated]: 'generated',
  [UnreviewableReason.SizeCeiling]: 'size-ceiling',
  [UnreviewableReason.UnreviewableGlob]: 'generated',
} as const satisfies Record<UnreviewableReason, LeftOutGroup>;

/**
 * Defines the names of the files a review's classification is written to, apart from each check's
 * test files.
 */
export const ClassificationFileName = Object.freeze({
  Classification: 'classification.json',
  Diff: 'diff.patch',
  LeftOut: 'left-out.txt',
  MainReview: 'files.txt',
  Summary: 'summary.txt',
} as const);

/**
 * Defines the names of the test-file list and the test diff a review's classification is written
 * to for each check.
 */
export const CheckTestFileNames = Object.freeze({
  [ReviewCheck.Correctness]: {
    diff: 'correctness-test-diff.patch',
    files: 'correctness-test-files.txt',
  },
  [ReviewCheck.Lenses]: { diff: 'lenses-test-diff.patch', files: 'lenses-test-files.txt' },
  [ReviewCheck.Rules]: { diff: 'rules-test-diff.patch', files: 'rules-test-files.txt' },
} as const satisfies Record<ReviewCheck, { readonly diff: string; readonly files: string }>);

/**
 * Defines the pattern of a unified diff's hunk header line.
 *
 * A unified diff opens each file with `---` and `+++` header lines before its first hunk header,
 * and those lines begin with the same characters a changed line does.
 */
export const HunkStartPattern = /^@@/mu;

/**
 * Defines the pattern of a line a unified diff's hunk removes or adds.
 */
export const ChangedLinePattern = /^[+-]/gmu;
