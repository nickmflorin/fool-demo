import ts from 'typescript';

/**
 * Defines the delimiters a string or template literal opens and closes with.
 */
export type Quote = "'" | '"' | '`';

/**
 * Defines one character of a literal's text, where an escape sequence counts as one character.
 */
export interface TextAtom {
  readonly kind: 'text';
  /**
   * The delimiter of the literal the character came from.
   */
  readonly origin: Quote;
  /**
   * The character as the source writes it, an escape sequence with its backslash.
   */
  readonly raw: string;
}

/**
 * Defines one substitution of a template literal, which a piece holds whole.
 */
export interface SubstitutionAtom {
  readonly kind: 'substitution';
  /**
   * The substitution as the source writes it, `${` and `}` included.
   */
  readonly raw: string;
}

/**
 * Defines the smallest unit of a literal's text, which no piece boundary falls inside.
 */
export type Atom = SubstitutionAtom | TextAtom;

/**
 * Defines the literals a string run is made of: a string, or a template with or without
 * substitutions.
 */
export type LiteralNode =
  | ts.NoSubstitutionTemplateLiteral
  | ts.StringLiteral
  | ts.TemplateExpression;

/**
 * Defines the atoms of one literal, or the reason the literal cannot be broken into them.
 */
export type AtomsResult =
  | { readonly atoms: readonly Atom[]; readonly kind: 'atoms' }
  | { readonly kind: 'skip'; readonly reason: string };

const PreferredQuote = "'";
const AlternateQuote = '"';
const Backtick = '`';
/**
 * Defines the line separator and the paragraph separator, U+2028 and U+2029.
 *
 * They are built from their code points because ECMAScript counts both as line terminators, so
 * either one written literally into a regular expression literal ends it.
 */
const LineSeparators = String.fromCodePoint(0x20_28, 0x20_29);
// cspell:disable-next-line
const KeptEscapePattern = new RegExp(`^[^\\n\\r"'0-7\\\\bfnrt-vx${LineSeparators}]$`, 'u');
const LineBreakPattern = new RegExp(`[\\n\\r${LineSeparators}]`, 'u');
const AstralCodePointPattern = /^[\u{10000}-\u{10FFFF}]/u;
const HexEscapeLength = 4;
const UnicodeEscapeLength = 6;

const escapeLengthAt = (content: string, index: number): number => {
  const next = content[index + 1];
  if (next === 'u' && content[index + 2] === '{') {
    return content.indexOf('}', index) - index + 1;
  }
  if (next === 'u') {
    return UnicodeEscapeLength;
  }
  if (next === 'x') {
    return HexEscapeLength;
  }
  const codePoint = content.codePointAt(index + 1) ?? 0;
  return 1 + String.fromCodePoint(codePoint).length;
};

const codePointLengthAt = (content: string, index: number): number =>
  AstralCodePointPattern.test(content.slice(index, index + 2)) ? 2 : 1;

const textAtomsOf = (content: string, origin: Quote): null | TextAtom[] => {
  const atoms: TextAtom[] = [];
  let index = 0;
  while (index < content.length) {
    const length =
      content[index] === '\\' ? escapeLengthAt(content, index) : codePointLengthAt(content, index);
    const raw = content.slice(index, index + length);
    if (LineBreakPattern.test(raw)) {
      return null;
    }
    atoms.push({ kind: 'text', origin, raw });
    index += length;
  }
  return atoms;
};

/**
 * Breaks a literal into its atoms, or skips it where its text or one of its substitutions spans a
 * line break.
 */
export const atomsOfLiteral = (node: LiteralNode, file: ts.SourceFile): AtomsResult => {
  if (ts.isStringLiteral(node)) {
    const text = node.getText(file);
    const quote = text.startsWith(AlternateQuote) ? AlternateQuote : PreferredQuote;
    const atoms = textAtomsOf(text.slice(1, -1), quote);
    return atoms === null
      ? { kind: 'skip', reason: 'line-continuation' }
      : { atoms, kind: 'atoms' };
  }
  if (ts.isNoSubstitutionTemplateLiteral(node)) {
    const atoms = textAtomsOf(node.getText(file).slice(1, -1), Backtick);
    return atoms === null
      ? { kind: 'skip', reason: 'multiline-template' }
      : { atoms, kind: 'atoms' };
  }
  const head = textAtomsOf(node.head.getText(file).slice(1, -2), Backtick);
  if (head === null) {
    return { kind: 'skip', reason: 'multiline-template' };
  }
  const atoms: Atom[] = [...head];
  let previousEnd = node.head.end;
  for (const span of node.templateSpans) {
    const literalStart = span.literal.getStart(file);
    const substitution = `\${${file.text.slice(previousEnd, literalStart)}}`;
    const isTail = ts.isTemplateTail(span.literal);
    const literalText = span.literal.getText(file);
    const text = textAtomsOf(literalText.slice(1, isTail ? -1 : -2), Backtick);
    if (text === null || LineBreakPattern.test(substitution)) {
      return { kind: 'skip', reason: 'multiline-template' };
    }
    atoms.push({ kind: 'substitution', raw: substitution }, ...text);
    previousEnd = span.literal.end;
  }
  return { atoms, kind: 'atoms' };
};

/**
 * Tests whether a piece may end after the atom at `index`, which holds only after a space that
 * another character, and not a second space, follows.
 */
export const isBreakAfter = (atoms: readonly Atom[], index: number): boolean => {
  const atom = atoms[index];
  const next = atoms.at(index + 1);
  return (
    atom.kind === 'text' &&
    atom.raw === ' ' &&
    next !== undefined &&
    !(next.kind === 'text' && next.raw === ' ')
  );
};

const quoteCountOf = (atoms: readonly Atom[], quote: string): number =>
  atoms.filter(atom => atom.kind === 'text' && atom.raw.includes(quote)).length;

const stringQuoteOf = (atoms: readonly Atom[]): Quote =>
  quoteCountOf(atoms, PreferredQuote) > quoteCountOf(atoms, AlternateQuote)
    ? AlternateQuote
    : PreferredQuote;

const encodeForString = (atom: TextAtom, quote: Quote): string => {
  if (atom.raw.startsWith('\\')) {
    const escaped = atom.raw.slice(1);
    if (escaped === quote) {
      return atom.raw;
    }
    if (escaped === PreferredQuote || escaped === AlternateQuote) {
      return escaped;
    }
    return KeptEscapePattern.test(escaped) ? escaped : atom.raw;
  }
  return atom.raw === quote ? `\\${quote}` : atom.raw;
};

const encodeForTemplate = (atom: TextAtom, next: Atom | undefined): string => {
  if (atom.raw === '$' && next?.kind === 'text' && next.raw === '{') {
    return '\\$';
  }
  if (atom.origin === Backtick) {
    return atom.raw;
  }
  if (atom.raw === `\\${PreferredQuote}` || atom.raw === `\\${AlternateQuote}`) {
    return atom.raw.slice(1);
  }
  if (atom.raw === Backtick) {
    return `\\${Backtick}`;
  }
  return atom.raw;
};

/**
 * Encodes atoms as one literal: a template where any atom came from a template, and otherwise a
 * string in single quotes unless more of its characters are single quotes than double.
 */
export const encodePiece = (atoms: readonly Atom[]): string => {
  const textAtoms = atoms.filter(atom => atom.kind === 'text');
  const isTemplate =
    textAtoms.length < atoms.length || textAtoms.some(atom => atom.origin === Backtick);
  if (!isTemplate) {
    const quote = stringQuoteOf(textAtoms);
    const body = textAtoms.map(atom => encodeForString(atom, quote)).join('');
    return `${quote}${body}${quote}`;
  }
  const body = atoms
    .map((atom, index) =>
      atom.kind === 'text' ? encodeForTemplate(atom, atoms.at(index + 1)) : atom.raw,
    )
    .join('');
  return `${Backtick}${body}${Backtick}`;
};
