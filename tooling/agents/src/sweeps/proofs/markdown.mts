/**
 * Defines the kinds of markdown content the proof compares between two texts.
 */
import { stdout } from '@larder/node-lib/output/stdout';
import { parseFrontmatter } from '@tooling/lib/frontmatter';
import { FenceLineKind, fenceLineKindsOf } from '@tooling/lib/markdown';

export type MarkdownProofKind =
  | 'comment'
  | 'definition'
  | 'fence'
  | 'frontMatter'
  | 'heading'
  | 'identifier'
  | 'image'
  | 'inlineCode'
  | 'link'
  | 'linkReference'
  | 'number'
  | 'tableCell'
  | 'url';

/**
 * Defines the two texts a markdown proof compares.
 */
export interface MarkdownProofInput {
  readonly afterText: string;
  readonly beforeText: string;
  readonly durable?: boolean;
}

/**
 * Defines one entry present in one text and absent from the other, with the value on each side.
 */
export interface MarkdownProofDifference {
  readonly after: null | string;
  readonly before: null | string;
  readonly kind: MarkdownProofKind;
}

/**
 * Defines the verdict of a markdown proof: it holds, or it lists every difference found.
 */
export type MarkdownProofResult =
  | { readonly differences: readonly MarkdownProofDifference[]; readonly ok: false }
  | { readonly ok: true };

interface Entry {
  readonly kind: MarkdownProofKind;
  readonly value: string;
}

const FenceRunPattern = /^(`{3,}|~{3,})/;
const FrontMatterPattern = /^---\n[\s\S]*?\n---(?:\n|$)/;
const SetextUnderlinePattern = /^ {0,3}(=+|-+)\s*$/;
const CommentPattern = /<!--[\s\S]*?-->/g;
const DefinitionPattern = /^ {0,3}\[([^\]]+)\]:\s*(\S+)(?:\s+("[^"]*"|'[^']*'|\([^)]*\)))?\s*$/;
const HeadingPattern = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const TableSeparatorPattern = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
/**
 * Defines the leading list and blockquote markers of a line.
 *
 * The markers are stripped before numbers are extracted, so renumbering a list is not a change.
 */
const ListMarkerPattern = /^\s*(?:>\s*)*(?:[-*+]|\d+[.)])\s+/;
const InlineLinkPattern = /(!?)\[([^\]]*)\]\(\s*(<[^>]*>|[^\s)]*)(?:\s+("[^"]*"|'[^']*'))?\s*\)/g;
const ReferenceLinkPattern = /\[([^\]]*)\]\[([^\]]*)\]/g;
const BareUrlPattern = /(?:https?|ftp):\/\/[^\s<>]+/g;
const UrlTrailingPattern = /[.,;:!?)\]'"*_]+$/;
const NumberPattern = /\d+/g;
/* The two token patterns trim edge punctuation, so a sentence-ending period does not make a token
   differ. */
const TokenLeadingPattern = /^[("'[{<*_]+/;
const TokenTrailingPattern = /[)"'\]}>,;:!?*_.]+$/;
const IdentifierSeparatorPattern = /[/_]|\.[A-Za-z]{2}/;
const CamelBoundaryPattern = /[a-z0-9][A-Z]/;
const AlphanumericPattern = /[A-Za-z0-9]/;

const collapse = (text: string): string => text.replace(/\s+/g, ' ').trim();

const splitFences = (text: string): { entries: Entry[]; prose: string } => {
  const entries: Entry[] = [];
  const prose: string[] = [];
  const kinds = fenceLineKindsOf(text);
  let fence: { body: string[]; info: string } = { body: [], info: '' };
  let isOpen = false;
  for (const [index, line] of text.split('\n').entries()) {
    const kind = kinds.at(index);
    if (kind === FenceLineKind.Opening) {
      fence = { body: [], info: line.trim().replace(FenceRunPattern, '').trim() };
      isOpen = true;
    } else if (kind === FenceLineKind.Inside) {
      fence.body.push(line);
    } else if (kind === FenceLineKind.Closing) {
      entries.push({ kind: 'fence', value: `${fence.info}\n${fence.body.join('\n')}` });
      isOpen = false;
    } else {
      prose.push(line);
    }
  }
  if (isOpen) {
    entries.push({ kind: 'fence', value: `${fence.info}\n${fence.body.join('\n')}` });
  }
  return { entries, prose: prose.join('\n') };
};

const splitTableCells = (line: string): string[] =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split(/(?<!\\)\|/)
    .map(collapse)
    .filter(cell => cell !== '');

const tableRowIndices = (lines: readonly string[]): Set<number> => {
  const rows = new Set<number>();
  lines.forEach((line, index) => {
    const header = lines.at(index - 1);
    if (
      index > 0 &&
      line.includes('|') &&
      TableSeparatorPattern.test(line) &&
      header?.includes('|') === true
    ) {
      rows.add(index - 1);
      for (let next = index + 1; next < lines.length; next += 1) {
        const row = lines.at(next);
        if (row === undefined || row.trim() === '' || !row.includes('|')) {
          break;
        }
        rows.add(next);
      }
    }
  });
  return rows;
};

/**
 * Splits a text into the inline code spans it holds and the text around them.
 *
 * A backtick run of length N closes only on a run of exactly N, as CommonMark does.
 */
const stripInlineCode = (text: string): { entries: Entry[]; rest: string } => {
  const entries: Entry[] = [];
  let rest = '';
  let index = 0;

  const runLengthAt = (start: number): number => {
    let end = start;
    while (text.charAt(end) === '`') {
      end += 1;
    }
    return end - start;
  };

  while (index < text.length) {
    if (text.charAt(index) !== '`') {
      rest += text.charAt(index);
      index += 1;
      continue;
    }
    const length = runLengthAt(index);
    let cursor = index + length;
    let closeAt = -1;
    while (cursor < text.length) {
      if (text.charAt(cursor) === '`') {
        const closeLength = runLengthAt(cursor);
        if (closeLength === length) {
          closeAt = cursor;
          break;
        }
        cursor += closeLength;
      } else {
        cursor += 1;
      }
    }
    if (closeAt === -1) {
      rest += '`'.repeat(length);
      index += length;
    } else {
      entries.push({ kind: 'inlineCode', value: collapse(text.slice(index + length, closeAt)) });
      rest += ' ';
      index = closeAt + length;
    }
  }
  return { entries, rest };
};

const isIdentifierLike = (token: string): boolean =>
  token.length > 1 &&
  AlphanumericPattern.test(token) &&
  (IdentifierSeparatorPattern.test(token) || CamelBoundaryPattern.test(token));

const definitionValueOf = (
  _match: string,
  label: string,
  url: string,
  title: string | undefined,
): string => `${label}|${url}|${title ?? ''}`;

const headingValueOf = (_match: string, marks: string, text: string): string =>
  `${marks} ${collapse(text)}`;

const frontMatterValueOf = (block: string): string => {
  let parsed: Readonly<Record<string, unknown>>;
  try {
    parsed = parseFrontmatter(block);
  } catch (error) {
    stdout.warn('The front matter could not be parsed, so it is compared as text', {
      cause: error,
    });
    return block;
  }
  return JSON.stringify(parsed);
};

const extract = (text: string): { entries: Entry[]; headings: string[] } => {
  const frontMatter = FrontMatterPattern.exec(text)?.at(0);
  const fenced = splitFences(frontMatter === undefined ? text : text.slice(frontMatter.length));
  const entries: Entry[] = [
    ...(frontMatter === undefined
      ? []
      : [{ kind: 'frontMatter' as const, value: frontMatterValueOf(frontMatter) }]),
    ...fenced.entries,
  ];
  const withoutComments = fenced.prose.replace(CommentPattern, comment => {
    entries.push({ kind: 'comment', value: comment });
    return ' ';
  });
  const lines = withoutComments.split('\n');
  const tableRows = tableRowIndices(lines);
  const headings: string[] = [];
  const kept: string[] = [];
  lines.forEach((line, index) => {
    if (DefinitionPattern.test(line)) {
      entries.push({
        kind: 'definition',
        value: line.replace(DefinitionPattern, definitionValueOf),
      });
      return;
    }
    const underline = SetextUnderlinePattern.exec(lines[index + 1] ?? '')?.[1];
    const isParagraphStart = index === 0 || lines[index - 1].trim() === '';
    if (HeadingPattern.test(line)) {
      headings.push(line.replace(HeadingPattern, headingValueOf));
    } else if (
      underline !== undefined &&
      isParagraphStart &&
      line.trim() !== '' &&
      !line.includes('|') &&
      !ListMarkerPattern.test(line)
    ) {
      headings.push(`${underline.startsWith('=') ? '#' : '##'} ${collapse(line)}`);
    }
    if (tableRows.has(index) && !TableSeparatorPattern.test(line)) {
      for (const cell of splitTableCells(line)) {
        entries.push({ kind: 'tableCell', value: cell });
      }
    }
    kept.push(line.replace(ListMarkerPattern, ''));
  });
  const code = stripInlineCode(kept.join('\n'));
  entries.push(...code.entries);
  const withoutInlineLinks = code.rest.replace(
    InlineLinkPattern,
    (_match, bang: string, label: string, url: string, title: string | undefined) => {
      entries.push({
        kind: bang === '!' ? 'image' : 'link',
        value: `${url}|${title ?? ''}`,
      });
      return ` ${label} `;
    },
  );
  const withoutLinks = withoutInlineLinks.replace(
    ReferenceLinkPattern,
    (_match, label: string, reference: string) => {
      entries.push({ kind: 'linkReference', value: reference === '' ? label : reference });
      return ` ${label} `;
    },
  );
  const withoutUrls = withoutLinks.replace(BareUrlPattern, url => {
    const trimmed = url.replace(UrlTrailingPattern, '');
    entries.push({ kind: 'url', value: trimmed });
    return ` ${url.slice(trimmed.length)} `;
  });
  for (const digits of withoutUrls.match(NumberPattern) ?? []) {
    entries.push({ kind: 'number', value: digits });
  }
  for (const raw of withoutUrls.split(/\s+/)) {
    const token = raw.replace(TokenLeadingPattern, '').replace(TokenTrailingPattern, '');
    if (isIdentifierLike(token)) {
      entries.push({ kind: 'identifier', value: token });
    }
  }
  return { entries, headings };
};

const countByValue = (entries: readonly Entry[], kind: MarkdownProofKind): Map<string, number> => {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    if (entry.kind === kind) {
      counts.set(entry.value, (counts.get(entry.value) ?? 0) + 1);
    }
  }
  return counts;
};

const MultisetKinds: readonly MarkdownProofKind[] = [
  'frontMatter',
  'fence',
  'inlineCode',
  'link',
  'image',
  'linkReference',
  'definition',
  'url',
  'comment',
  'tableCell',
  'number',
  'identifier',
];

const isHeldUnderDurable = ({ kind, value }: Entry): boolean => {
  if (kind === 'number') {
    return false;
  }
  if (kind === 'identifier' || kind === 'inlineCode') {
    return value.includes('/');
  }
  return true;
};

const isAlwaysHeld = (): boolean => true;

/**
 * Proves that a prose rewrite changed only prose.
 *
 * Prose words, punctuation, line breaks and list markers are deliberately unchecked, so a rewrite
 * may reorder sentences but never drop a number, identifier, link, code, comment or heading.
 *
 * A durable rewrite may also drop or change a number, and an identifier or inline code that holds
 * no `/`.
 */
export const markdownProof = ({
  afterText,
  beforeText,
  durable = false,
}: MarkdownProofInput): MarkdownProofResult => {
  const before = extract(beforeText);
  const after = extract(afterText);
  const isHeld = durable ? isHeldUnderDurable : isAlwaysHeld;
  const beforeEntries = before.entries.filter(isHeld);
  const afterEntries = after.entries.filter(isHeld);
  const differences: MarkdownProofDifference[] = [];
  const length = Math.max(before.headings.length, after.headings.length);
  for (let index = 0; index < length; index += 1) {
    const was = before.headings[index] ?? null;
    const now = after.headings[index] ?? null;
    if (was !== now) {
      differences.push({ after: now, before: was, kind: 'heading' });
    }
  }
  for (const kind of MultisetKinds) {
    const was = countByValue(beforeEntries, kind);
    const now = countByValue(afterEntries, kind);
    for (const value of new Set([...was.keys(), ...now.keys()])) {
      const delta = (was.get(value) ?? 0) - (now.get(value) ?? 0);
      for (let copy = 0; copy < Math.abs(delta); copy += 1) {
        differences.push(
          delta > 0 ? { after: null, before: value, kind } : { after: value, before: null, kind },
        );
      }
    }
  }
  return differences.length === 0 ? { ok: true } : { differences, ok: false };
};
