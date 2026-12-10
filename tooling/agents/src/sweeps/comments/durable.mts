import type { ProseParagraph } from './prose.mts';
import type { QueuedComment, QueueEntry } from './types.mts';

import { proseParagraphsOf, sentencesOf } from './prose.mts';
import { isDirective } from './queues.mts';

/**
 * Defines the kinds of specific a comment can state that go out of date with no edit to it.
 */
export const DurableReasons = [
  'count',
  'enumeration',
  'version',
  'date',
  'location',
  'temporal',
  'measure',
] as const;

/**
 * Defines one kind of specific a comment can state that goes out of date with no edit to it.
 */
export type DurableReason = (typeof DurableReasons)[number];

interface DurableSentence {
  readonly bare: string;
  readonly raw: string;
}

const UrlPattern = /\b(?:https?|ftp):\/\/\S+/g;
const InlineCodePattern = /`[^`]*`/g;
const SpellingListPattern = /^cspell[:-]/i;
const DataItemPattern = /^(?:`[^`]+`|[^\s`]+)(?:\s*[:=]\s*(?:`[^`]+`|[^\s`]+))?[.,;]?$/;

const CountPattern = new RegExp(
  String.raw`\b(?![01]\s)(\d{1,3}(?:,\d{3})+|\d+|two|three|four|five|six|seven|eight|nine|` +
    String.raw`ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|hundred|thousand|` +
    String.raw`dozens?|hundreds|thousands)\s+(?:[a-z-]+\s+){0,2}?([a-z]{2,}s)\b`,
  'gi',
);
const EnumerationPattern = /`[^`]+`(?:(?:,\s*(?:and\s+)?|\s+and\s+)`[^`]+`){2,}/;
const SemverPattern = /\b\d+\.\d+\.\d+\b/;
const VersionTagPattern = /\bv\d+(?:\.\d+)*\b/;
const ProductVersionPattern = new RegExp(
  String.raw`\b(?:Node(?:\.js)?|React(?: Router)?|TypeScript|ESLint|Prettier|Vite|Vitest|Jest|` +
    String.raw`Python|Go|Rust|Java|Ruby|Unreal Engine|UE|NestJS|Next\.js|Postgres(?:QL)?|Redis|` +
    String.raw`Docker|Yarn|pnpm|npm|Chrome|Safari|Firefox|iOS|Android|macOS|Ubuntu|Electron|` +
    String.raw`Tailwind(?: CSS)?|Strapi|Zod|Playwright|Storybook)\s+\d+(?:\.\d+)*\b`,
);
const IsoDatePattern = /\b\d{4}-\d{2}-\d{2}\b/;
const YearMonthPattern = /\b(?:19|20)\d{2}-(?:0[1-9]|1[0-2])\b/;
const MonthYearPattern = new RegExp(
  String.raw`\b(?:January|February|March|April|May|June|July|August|September|October|November|` +
    String.raw`December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\.?\s+` +
    String.raw`(?:\d{1,2}(?:st|nd|rd|th)?,?\s+)?(?:19|20)\d{2}\b`,
);
const QuarterPattern = /\bQ[1-4]\s+(?:19|20)\d{2}\b/;
const YearPattern = /\b(?:in|since|until|before|after|during)\s+(?:19|20)\d{2}\b/i;
const LineNumberPattern = /\blines?\s+\d+\b/i;
const FileLinePattern = /\b[\w.-]+\.[a-z]{1,5}:\d+\b/;
const NeighborPattern = /\b(?:above|below)\b/i;
const FileNamePattern = /\b[\w-]+\.(?:[cm]?[jt]sx?|md|json|ya?ml|css|scss|sh|py|go|toml|rs)\b/;
const TemporalPattern =
  /\b(?:currently|today|so far|for now|at the moment|as of|at present|right now|nowadays)\b/i;
const MeasurePattern = new RegExp(
  // cspell:disable-next-line
  String.raw`\b\d[\d,.]*\s*(?:bytes?|[KMGT]i?B|ms|milliseconds?|ns|seconds?|secs?|minutes?|` +
    String.raw`mins?|hours?|hrs?|days?|weeks?|tokens?|percent)\b`,
  'i',
);
const AttachedMeasurePattern = /\b\d+(?:\.\d+)?(?:[smh]\b|\s*%)/;

const CountStopNouns: ReadonlySet<string> = new Set([
  'across',
  'always',
  'as',
  'besides',
  'does',
  'has',
  'his',
  'is',
  'its',
  'less',
  'perhaps',
  'plus',
  'this',
  'thus',
  'unless',
  'was',
  'whereas',
  'yes',
]);

const UnitNouns: ReadonlySet<string> = new Set([
  'bytes',
  'days',
  'hours',
  'hrs',
  'milliseconds',
  'mins',
  'minutes',
  'seconds',
  'secs',
  'tokens',
  'weeks',
]);

const hasCount = ({ bare }: DurableSentence): boolean =>
  [...bare.matchAll(CountPattern)].some(match => {
    const noun = match[2].toLowerCase();
    return !CountStopNouns.has(noun) && !UnitNouns.has(noun);
  });

const Detectors: Readonly<Record<DurableReason, (sentence: DurableSentence) => boolean>> = {
  count: hasCount,
  date: ({ bare }) =>
    IsoDatePattern.test(bare) ||
    YearMonthPattern.test(bare) ||
    MonthYearPattern.test(bare) ||
    QuarterPattern.test(bare) ||
    YearPattern.test(bare),
  enumeration: ({ raw }) => EnumerationPattern.test(raw),
  location: ({ bare, raw }) =>
    LineNumberPattern.test(bare) ||
    FileLinePattern.test(bare) ||
    (NeighborPattern.test(bare) && FileNamePattern.test(raw)),
  measure: ({ bare }) => MeasurePattern.test(bare) || AttachedMeasurePattern.test(bare),
  temporal: ({ bare }) => TemporalPattern.test(bare),
  version: ({ bare }) =>
    SemverPattern.test(bare) || VersionTagPattern.test(bare) || ProductVersionPattern.test(bare),
};

const isProse = ({ kind, text }: ProseParagraph): boolean =>
  !SpellingListPattern.test(text) && (kind === 'prose' || !DataItemPattern.test(text));

const durableSentencesOf = (text: string): DurableSentence[] =>
  proseParagraphsOf(text, { lists: true }).flatMap(paragraph =>
    isProse(paragraph)
      ? sentencesOf(paragraph.text).map(sentence => {
          const raw = sentence.replace(UrlPattern, ' ');
          return { bare: raw.replace(InlineCodePattern, ' '), raw };
        })
      : [],
  );

/**
 * Lists the kinds of out-of-date specific a comment's prose states, in the order of
 * {@link DurableReasons}, and none for a directive.
 *
 * A URL counts toward no kind, and a figure inside backticks counts toward none either.
 */
export const durableReasonsOf = (text: string): DurableReason[] => {
  if (isDirective(text.trimStart())) {
    return [];
  }
  const sentences = durableSentencesOf(text);
  return DurableReasons.filter(reason => sentences.some(Detectors[reason]));
};

/**
 * Builds the durable queue's entry for a comment, or null where its prose states no out-of-date
 * specific.
 */
export const durableEntryOf = (input: QueuedComment): null | QueueEntry => {
  const reasons = durableReasonsOf(input.text);
  const reason = reasons.at(0);
  return reason === undefined ? null : { ...input, reason, reasons };
};
