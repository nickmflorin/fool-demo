import { Buffer } from 'node:buffer';

import { escapeRegExp } from '@tooling/lib/regexp';
import type {
  TranscriptDenial,
  TranscriptDenialCard,
  TranscriptDenialReader,
} from '@tooling/monorepo/model';
import {
  RuleCardMarker,
  RuleLibraryDirectory,
  RuleLibraryDirectoryPattern,
} from '@tooling/monorepo/model';

import type { ListedRule, ReminderOptions } from './reminder.mts';

import { proseDeferredReason, proseOnlyReason, reminderFor } from './reminder.mts';

/**
 * Defines the kinds of write-gate denial and notice a transcript can hold.
 */
export const WriteGateDenialKind = Object.freeze({
  Advisory: 'write-advisory',
  Card: 'write-gate-card',
  Degraded: 'write-gate-degraded',
  Gate: 'write-gate',
  ProseDeferred: 'prose-deferred',
  ProseOnly: 'prose-only',
  Scope: 'write-scope',
} as const);

export type WriteGateDenialKind = (typeof WriteGateDenialKind)[keyof typeof WriteGateDenialKind];

interface DenialTemplate {
  readonly kind: WriteGateDenialKind;
  readonly render: (count: number) => string;
}

interface DenialPattern {
  readonly kind: WriteGateDenialKind;
  readonly pattern: RegExp;
}

const SentinelPath = 'SENTINEL-PATH';
const SentinelText = 'SENTINEL-TEXT';
const SentinelRulePath = `${RuleLibraryDirectory}/SENTINEL-RULE.md`;
const SentinelCardPath = '.rule-cards/SENTINEL-RULE.md';
const LibraryPathPattern = new RegExp(String.raw`${RuleLibraryDirectoryPattern}/(.+)\.md$`);
const SectionSeparator = '\n\n';
const CutNotice = '<persisted-output>';
const CutNoticeEndPattern = /\n<\/persisted-output>/g;

const sentinelRules = (count: number): ListedRule[] =>
  Array.from({ length: count }, (_, index) => ({
    appliesWhen: '',
    card: { isComplete: true },
    cardBlock: `${RuleCardMarker}${SentinelRulePath}\n${SentinelText}`,
    cardPath: SentinelCardPath,
    hasAppliesWhen: false,
    path: SentinelRulePath,
    stem: `sentinel-${String(index)}`,
  }));

const Templates: readonly DenialTemplate[] = [
  {
    kind: WriteGateDenialKind.Gate,
    render: count => reminderFor(SentinelPath, { gated: sentinelRules(count), named: [] }),
  },
  {
    kind: WriteGateDenialKind.Card,
    render: count =>
      reminderFor(SentinelPath, { carriesCards: true, gated: sentinelRules(count), named: [] }),
  },
  {
    kind: WriteGateDenialKind.Card,
    render: count =>
      reminderFor(SentinelPath, {
        carried: [],
        carriesCards: true,
        gated: sentinelRules(count),
        named: [],
      }),
  },
  {
    kind: WriteGateDenialKind.Scope,
    render: count => reminderFor(SentinelPath, { gated: [], named: sentinelRules(count) }),
  },
  {
    kind: WriteGateDenialKind.Scope,
    render: count =>
      reminderFor(SentinelPath, { advisory: SentinelText, gated: [], named: sentinelRules(count) }),
  },
  {
    kind: WriteGateDenialKind.Advisory,
    render: count =>
      reminderFor(SentinelPath, { advised: sentinelRules(count), gated: [], named: [] }),
  },
  {
    kind: WriteGateDenialKind.Degraded,
    render: () => reminderFor(SentinelPath, { advisory: SentinelText, gated: [], named: [] }),
  },
  {
    kind: WriteGateDenialKind.ProseDeferred,
    render: () => proseDeferredReason(SentinelPath, SentinelText, []),
  },
  {
    kind: WriteGateDenialKind.ProseOnly,
    render: () => proseOnlyReason(SentinelPath, SentinelText),
  },
  {
    kind: WriteGateDenialKind.ProseOnly,
    render: () => proseOnlyReason(SentinelPath, SentinelText, { isDirective: true }),
  },
];

const headerOf = (text: string): string => text.split('\n', 1).join('');

const tokenPattern = (token: string, other: string | undefined): string => {
  if (token.includes(SentinelPath)) {
    return escapeRegExp(token).replace(escapeRegExp(SentinelPath), String.raw`(?<target>\S+?)`);
  }
  if (token.includes(SentinelText)) {
    return escapeRegExp(token).replace(escapeRegExp(SentinelText), '.+?');
  }
  return token === other ? escapeRegExp(token) : String.raw`\d+`;
};

const headerSourceOf = (render: DenialTemplate['render']): string => {
  const others = headerOf(render(2)).split(' ');
  const parts = headerOf(render(1))
    .split(' ')
    .map((token, index) => tokenPattern(token, others.at(index)));
  const countIndex = parts.indexOf(String.raw`\d+`);
  return parts
    .map((part, index) => (index === countIndex ? String.raw`(?<count>\d+)` : part))
    .join(' ');
};

const patternOf = ({ kind, render }: DenialTemplate): DenialPattern => ({
  kind,
  pattern: new RegExp(headerSourceOf(render), 'g'),
});

const Patterns = Templates.map(patternOf);

const aheadSectionSample = (count: number): string => {
  const heldOnly: ReminderOptions = { carriesCards: true, gated: sentinelRules(1), named: [] };
  return reminderFor(SentinelPath, { ...heldOnly, ahead: sentinelRules(count) }).slice(
    reminderFor(SentinelPath, heldOnly).length + SectionSeparator.length,
  );
};

const AheadSectionPattern = new RegExp(`^${SectionSeparator}${headerSourceOf(aheadSectionSample)}`);

const bulletPatternOf = (): RegExp => {
  const line = reminderFor(SentinelPath, { gated: sentinelRules(1), named: [] })
    .split('\n')
    .filter(candidate => candidate.includes(SentinelRulePath))
    .slice(0, 1)
    .join('');
  const lead = escapeRegExp(line.split(SentinelRulePath, 1).join(''));
  return new RegExp(`^${lead}(\\S+)`);
};

const BulletPattern = bulletPatternOf();

const Markers = [
  ...new Set(Templates.map(template => headerOf(template.render(1)).split(':', 1).join(''))),
];

const stemOf = (path: string): string => LibraryPathPattern.exec(path)?.at(1) ?? path;

const listedStemsAfter = (text: string, offset: number): string[] => {
  const lines = text.slice(offset).split('\n').slice(1);
  const end = lines.indexOf('');
  return (end === -1 ? lines : lines.slice(0, end)).flatMap(line => {
    const path = BulletPattern.exec(line)?.at(1);
    return path === undefined ? [] : [stemOf(path)];
  });
};

interface BulletParagraph {
  readonly bullet: RegExp;
  readonly opener: RegExp;
}

const TokenBudgetOpenerPattern =
  String.raw`These cards are past the budget of \d+ tokens and are not carried, ` +
  String.raw`[^\n]*`;

interface BulletSample extends Pick<ReminderOptions, 'carried' | 'referenced'> {
  readonly earlierOpeners?: readonly string[];
  readonly isComplete: boolean;
}

const bulletParagraphOf = ({
  carried,
  earlierOpeners = [],
  isComplete,
  referenced,
}: BulletSample): BulletParagraph => {
  const paragraph = reminderFor(SentinelPath, {
    carried,
    carriesCards: true,
    gated: sentinelRules(1).map(rule => ({ ...rule, card: { ...rule.card, isComplete } })),
    named: [],
    referenced,
  })
    .split(SectionSeparator)
    .filter(
      candidate => !candidate.startsWith(RuleCardMarker) && candidate.includes(SentinelRulePath),
    )
    .join('');
  const openerEnd = paragraph.indexOf('\n');
  const openers = [escapeRegExp(paragraph.slice(0, openerEnd)), ...earlierOpeners].join('|');
  const lines = paragraph
    .slice(openerEnd + 1)
    .split('\n')
    .map(line =>
      escapeRegExp(line)
        .replace(escapeRegExp(SentinelRulePath), String.raw`(\S+)`)
        .replace(escapeRegExp(SentinelCardPath), String.raw`\S+`),
    );
  return {
    bullet: new RegExp(`^(?:${lines.join('|')})$`, 'gm'),
    opener: new RegExp(`\\n\\n(?:${openers})\\n`, 'g'),
  };
};

const MarkerPattern = new RegExp(`^${escapeRegExp(RuleCardMarker)}(\\S+)$`, 'gm');
const ReferencedParagraph = bulletParagraphOf({
  carried: [],
  isComplete: true,
  referenced: sentinelRules(1),
});
const BulletParagraphs = [
  bulletParagraphOf({ isComplete: false }),
  bulletParagraphOf({
    carried: [],
    earlierOpeners: [TokenBudgetOpenerPattern],
    isComplete: true,
  }),
  ReferencedParagraph,
];
const NextSectionPattern = /\n\nWRITE /;

const paragraphStemsIn = (section: string, { bullet, opener }: BulletParagraph): string[] => {
  const match = [...section.matchAll(opener)].at(-1);
  if (match === undefined) {
    return [];
  }
  const paragraph = section
    .slice(match.index + match[0].length)
    .split(SectionSeparator, 1)
    .join('');
  return [...paragraph.matchAll(bullet)].flatMap(bulletMatch =>
    bulletMatch.slice(1, 2).map(stemOf),
  );
};

const sectionEndIn = (text: string, from: number): number => {
  const end = text.slice(from).search(NextSectionPattern);
  return end === -1 ? text.length : from + end;
};

interface CardsInOptions {
  readonly isAhead: boolean;
}

const cardsIn = (section: string, { isAhead }: CardsInOptions): TranscriptDenialCard[] => {
  const markers = [...section.matchAll(MarkerPattern)];
  const blockEnds = [
    ...markers.map(marker => marker.index - SectionSeparator.length),
    ...[CutNoticeEndPattern, ...BulletParagraphs.map(paragraph => paragraph.opener)].flatMap(
      boundary => [...section.matchAll(boundary)].map(match => match.index),
    ),
    section.length,
  ];
  return markers.flatMap(marker =>
    marker.slice(1, 2).map(path => ({
      bytes: Buffer.byteLength(
        section.slice(marker.index, Math.min(...blockEnds.filter(end => end > marker.index))),
      ),
      isAhead,
      stem: stemOf(path),
    })),
  );
};

type DenialDetails = Pick<TranscriptDenial, 'carried' | 'rules'>;

type DetailsReader = (text: string, offset: number) => DenialDetails;

const cardDetailsAfter: DetailsReader = (text, offset) => {
  const rest = text.slice(offset);
  const heldEnd = sectionEndIn(rest, 0);
  const held = rest.slice(0, heldEnd);
  const following = rest.slice(heldEnd);
  const ahead = AheadSectionPattern.test(following)
    ? following.slice(0, sectionEndIn(following, SectionSeparator.length))
    : '';
  const heldCards = cardsIn(held, { isAhead: false });
  return {
    carried: {
      cards: [...heldCards, ...cardsIn(ahead, { isAhead: true })],
      isCut: text.includes(CutNotice),
      referenced: paragraphStemsIn(held, ReferencedParagraph),
    },
    rules: [
      ...new Set([
        ...heldCards.map(card => card.stem),
        ...BulletParagraphs.flatMap(paragraph => paragraphStemsIn(held, paragraph)),
      ]),
    ],
  };
};

const listedDetailsAfter: DetailsReader = (text, offset) => ({
  rules: listedStemsAfter(text, offset),
});

const unlistedDetails: DetailsReader = () => ({ rules: [] });

const WriteGateDenials = {
  [WriteGateDenialKind.Advisory]: {
    detailsAfter: listedDetailsAfter,
    isRuleHold: false,
    isWriteHeld: false,
  },
  [WriteGateDenialKind.Card]: {
    detailsAfter: cardDetailsAfter,
    isRuleHold: true,
    isWriteHeld: true,
  },
  [WriteGateDenialKind.Degraded]: {
    detailsAfter: unlistedDetails,
    isRuleHold: false,
    isWriteHeld: false,
  },
  [WriteGateDenialKind.Gate]: {
    detailsAfter: listedDetailsAfter,
    isRuleHold: true,
    isWriteHeld: true,
  },
  [WriteGateDenialKind.ProseDeferred]: {
    detailsAfter: unlistedDetails,
    isRuleHold: false,
    isWriteHeld: true,
  },
  [WriteGateDenialKind.ProseOnly]: {
    detailsAfter: unlistedDetails,
    isRuleHold: false,
    isWriteHeld: true,
  },
  [WriteGateDenialKind.Scope]: {
    detailsAfter: listedDetailsAfter,
    isRuleHold: false,
    isWriteHeld: false,
  },
} as const satisfies Record<
  WriteGateDenialKind,
  {
    readonly detailsAfter: DetailsReader;
    readonly isRuleHold: boolean;
    readonly isWriteHeld: boolean;
  }
>;

/**
 * Defines the denial kinds that hold a write on rules, unlike {@link WriteHoldingDenialKinds},
 * which also takes in the refusals of prose.
 */
export const RuleHoldingDenialKinds = new Set(
  Object.values(WriteGateDenialKind).filter(kind => WriteGateDenials[kind].isRuleHold),
);

/**
 * Defines the denial kinds that hold a write, as against those that name or advise rules beside it.
 */
export const WriteHoldingDenialKinds: ReadonlySet<WriteGateDenialKind> = new Set(
  Object.values(WriteGateDenialKind).filter(kind => WriteGateDenials[kind].isWriteHeld),
);

const denialsIn = (text: string): TranscriptDenial<WriteGateDenialKind>[] =>
  Patterns.flatMap(({ kind, pattern }) =>
    [...text.matchAll(pattern)].map(match => ({
      ...WriteGateDenials[kind].detailsAfter(text, match.index + match[0].length),
      count: Number(match.groups?.count ?? 0),
      kind,
      target: match.groups?.target ?? '',
    })),
  );

/**
 * Defines the reader that finds write-gate denials in transcript text.
 *
 * Claude Code wraps a hook output it cut in `<persisted-output>` tags, which no denial template
 * renders, so the reader matches those tags as the harness writes them. Transcripts already
 * recorded open the paragraph of cards left out on a budget of tokens, and the reader still
 * matches that opener so those transcripts list the rules it names.
 */
export const WriteGateDenialReader: TranscriptDenialReader<WriteGateDenialKind> = {
  denialsIn,
  markers: Markers,
};
