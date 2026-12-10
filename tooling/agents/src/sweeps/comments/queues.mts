import { CommentDirectives } from '@tooling/monorepo/config/sweeps';

interface RefPattern {
  readonly kind: string;
  readonly pattern: RegExp;
}

interface LedgerInput {
  readonly body: readonly string[];
  readonly declName: null | string | undefined;
  readonly insideBody: boolean;
  readonly isSpec: boolean;
}

interface DocParam {
  readonly desc: string;
  readonly name: string;
}

const IssueNumberKind = 'issue-number';
const MaxProseLines = 12;
const MaxRestatedWords = 8;
const MaxRestatedParamWords = 5;

const RefPatterns: readonly RefPattern[] = [
  { kind: IssueNumberKind, pattern: /(?<![\w&/#])#[1-9]\d{0,5}(?![\w-])/ },
  { kind: 'gh-id', pattern: /\bGH-\d+\b|\bgh#\d+/i },
  {
    kind: 'pr-issue-word',
    pattern: /\b(?:PRs?|pull requests?|pulls?|issues?|tickets?)\s*#?\d+\b/i,
  },
  {
    kind: 'tracker-url',
    pattern: /github\.com\/[\w.-]+\/[\w.-]+\/(?:issues|pull)\/\d+|#discussion_r\d+/i,
  },
  { kind: 'phase', pattern: /\bphase\s+\d/i },
  { kind: 'adr', pattern: /\bADR[- ]?\d+/i },
  { kind: 'plan', pattern: /\b(?:the plan|see plan|per the plan)\b/i },
  { kind: 'journal-path', pattern: /docs\/engineering-journal\// },
  { kind: 'review-prose', pattern: /\bper the review\b|\bas discussed\b/i },
];

const StylesheetRefPatterns: readonly RefPattern[] = RefPatterns.map(entry =>
  entry.kind === IssueNumberKind
    ? { kind: entry.kind, pattern: /\b(?:see|PR|issue|pull)\s+#[1-9]\d{0,5}\b/i }
    : entry,
);

const TodoPattern = /\b(?:TODO|FIXME|XXX|HACK)\b/;

const HistoryPattern =
  /\b(?:was previously|lowered from|raised from|previously|no longer|formerly|after the fix|originally|legacy of|reverted)\b|(?<!\b(?:is|are|be|been|being|was|were|get|gets|got|it's|that's)\s)\bused to\b|\bsince #\d+/i;

const StopWords: ReadonlySet<string> = new Set(
  'the a an of for to is are this that its it s and or in on by with from as be which'.split(' '),
);
const GenericWords: ReadonlySet<string> = new Set(
  (
    'defines describes renders returns return gets get sets set creates create props prop ' +
    'component function type interface constant value values helper hook object class method ' +
    'module options option list map record entry config configuration name names'
  ).split(' '),
);

const TagLinePattern = /^@\w/;
const ParamLinePattern = /^@param\s+(?:\{[^}]*\}\s*)?(\[?[\w$.]+)[^\s]*\s*(.*)$/;
const LeadingBracketPattern = /^\[/;
const PlaceholderPattern = /^(?:todo|tbd|\.\.\.|description|fixme|placeholder)\.?$/i;
const ThisOpenerPattern =
  /^this\s+(?:function|method|class|component|hook|module|helper|type|interface|constant|file|util)/i;
const PronounOpenerPattern = /^(?:which|it|this|these|that)\b/i;
const SentenceBoundaryPattern = /(?<=[.!?])\s/;
const CamelBoundaryPattern = /([a-z0-9])([A-Z])/g;
const NameSeparatorPattern = /[_$-]+/g;
const WhitespacePattern = /\s+/;
const PossessivePattern = /[`'’]s\b/g;
const NonWordPattern = /[^\p{L}\p{N}\s]/gu;

export const refKinds = (text: string, stylesheet: boolean): string[] =>
  (stylesheet ? StylesheetRefPatterns : RefPatterns)
    .filter(entry => entry.pattern.test(text))
    .map(entry => entry.kind);

export const isTodo = (text: string): boolean => TodoPattern.test(text);

export const isHistory = (text: string): boolean => HistoryPattern.test(text);

export const isDirective = (text: string): boolean =>
  CommentDirectives.marked.test(text) ||
  CommentDirectives.reference.test(text) ||
  CommentDirectives.shebang.test(text) ||
  text.startsWith('/*!');

const splitName = (name: string): string[] =>
  name
    .replace(CamelBoundaryPattern, '$1 $2')
    .replace(NameSeparatorPattern, ' ')
    .toLowerCase()
    .split(WhitespacePattern)
    .filter(Boolean);

const contentWords = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(PossessivePattern, '')
    .replace(NonWordPattern, ' ')
    .split(WhitespacePattern)
    .filter(word => word && !StopWords.has(word));

const restatesName = ({
  limit,
  name,
  words,
}: {
  readonly limit: number;
  readonly name: string;
  readonly words: readonly string[];
}): boolean => {
  const nameWords = new Set(splitName(name));
  return (
    words.length <= limit && words.every(word => nameWords.has(word) || GenericWords.has(word))
  );
};

export const ledgerReasons = ({ body, declName, insideBody, isSpec }: LedgerInput): string[] => {
  const reasons: string[] = [];
  const prose: string[] = [];
  const params: DocParam[] = [];
  let inExample = false;
  for (const line of body) {
    const trimmed = line.trim();
    if (TagLinePattern.test(trimmed)) {
      inExample = trimmed.startsWith('@example');
      const match = ParamLinePattern.exec(trimmed);
      if (match !== null) {
        params.push({ desc: match[2], name: match[1].replace(LeadingBracketPattern, '') });
      }
    } else if (!inExample && trimmed !== '') {
      prose.push(trimmed);
    }
  }
  if (prose.length > MaxProseLines) {
    reasons.push(`long: ${prose.length} prose lines`);
  }
  const text = prose.join(' ');
  const hasTags = body.some(line => TagLinePattern.test(line.trim()));
  if (text === '' && !hasTags) {
    reasons.push('empty description');
  }
  if (PlaceholderPattern.test(text)) {
    reasons.push('placeholder description');
  }
  if (ThisOpenerPattern.test(text)) {
    reasons.push("'This …' opener");
  } else if (PronounOpenerPattern.test(text)) {
    reasons.push('pronoun or interrogative opener');
  }
  if (declName && text) {
    const words = contentWords(text.split(SentenceBoundaryPattern)[0]);
    if (words.length > 0 && restatesName({ limit: MaxRestatedWords, name: declName, words })) {
      reasons.push(`first sentence restates the name ${declName}`);
    }
  }
  for (const param of params) {
    const words = contentWords(param.desc);
    if (param.desc && restatesName({ limit: MaxRestatedParamWords, name: param.name, words })) {
      reasons.push(`@param ${param.name} restates its name`);
    }
  }
  if (insideBody) {
    reasons.push('doc on a statement inside a body');
  }
  if (isSpec && insideBody) {
    reasons.push('doc in a spec body');
  }
  return reasons;
};
