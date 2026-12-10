import type { Result } from '@tooling/lib/errors';
import type { MarkdownListItem, MarkdownParseError, MarkdownSection } from '@tooling/lib/markdown';
import { collapsed, MarkdownDocument } from '@tooling/lib/markdown';

import type { CardPath } from './trees.mts';
import type { IRequirementsCard } from './types.mts';

import { Lazy } from '../base/index.mts';

import { RuleFile } from './rule-file.mts';
import { CardTree } from './trees.mts';

const CharactersPerToken = 2.83;

const TrailingPunctuation = /[.,;]+$/;

const BulletLead = /^- /;

const RuleBodyDigestHeader = /^<!--[^\n]* Rule body: (\S+) -->/;

const QuoteBulletLead = /^-\s+/;

const Emphasis = /[*_`]/g;

const Whitespace = /\s+/g;

const QuoteTrailingPunctuation = /[.,;:]+$/;

const normalizedRequirementOf = (text: string): string =>
  text
    .replaceAll(Whitespace, ' ')
    .trim()
    .replace(QuoteBulletLead, '')
    .replaceAll(Emphasis, '')
    .replace(QuoteTrailingPunctuation, '')
    .trim()
    .toLowerCase();

interface KeptSection {
  readonly lines: readonly string[];
  readonly section: MarkdownSection;
}

/**
 * Defines the rule text and identity a {@link RequirementsCard} is cut from.
 */
export interface RequirementsCardOptions {
  /**
   * The digest of the rule's body the card is cut from, which is not the card's own
   * {@link RequirementsCard.digest} of the card text.
   */
  readonly bodyDigest: string;
  readonly markdown: Result<MarkdownDocument, MarkdownParseError>;
  readonly rulePath: string;
  readonly stem: string;
}

/**
 * Cuts a rule's body down to its requirements, closing with the path of the full rule.
 */
export class RequirementsCard implements IRequirementsCard {
  readonly #bodyDigest: string;
  readonly #source: Result<MarkdownDocument, MarkdownParseError>;
  readonly #kept = new Lazy((): readonly KeptSection[] =>
    this.#source.error === undefined ? RequirementsCard.#keptOf(this.#source.data) : [],
  );
  readonly #markdown = new Lazy(() => MarkdownDocument.read(this.text));
  readonly #requirements = new Lazy((): readonly string[] =>
    this.#kept.value.flatMap(({ lines }) => lines.map(line => line.replace(BulletLead, ''))),
  );
  readonly #rulePath: string;
  readonly #stem: string;
  readonly #text = new Lazy(() =>
    [
      ...(this.#source.error === undefined
        ? RequirementsCard.#blocksOf(this.#source.data, this.#kept.value)
        : []),
      `Full rule: ${this.#rulePath}`,
    ].join('\n\n'),
  );

  public constructor({ bodyDigest, markdown, rulePath, stem }: RequirementsCardOptions) {
    this.#bodyDigest = bodyDigest;
    this.#source = markdown;
    this.#rulePath = rulePath;
    this.#stem = stem;
  }

  public get bodyDigest(): string {
    return this.#bodyDigest;
  }

  public get digest(): string {
    return RuleFile.digest(collapsed(this.text));
  }

  public get error(): MarkdownParseError | null {
    return this.#source.error ?? null;
  }

  public get fileText(): string {
    return (
      `<!-- Generated from ${this.#rulePath} by \`yarn rules:build\` — edit the library file, ` +
      `never this one. Rule body: ${this.#bodyDigest} -->\n\n${this.text}\n`
    );
  }

  public get isComplete(): boolean {
    return this.#kept.value.length > 0;
  }

  public get markdown(): Result<MarkdownDocument, MarkdownParseError> {
    return this.#markdown.value;
  }

  public get path(): CardPath {
    return `${CardTree.dir}/${this.#stem}${CardTree.suffix}`;
  }

  /**
   * The card's bold-led requirement lines, each without its bullet.
   */
  public get requirements(): readonly string[] {
    return this.#requirements.value;
  }

  public get stem(): string {
    return this.#stem;
  }

  public get text(): string {
    return this.#text.value;
  }

  public get tokens(): number {
    return Math.ceil(this.text.length / CharactersPerToken);
  }

  static #blocksOf(document: MarkdownDocument, kept: readonly KeptSection[]): readonly string[] {
    return [
      ...(document.title === null ? [] : [`# ${document.title}`]),
      ...document.lead,
      ...kept.map(({ lines, section }) =>
        (section.heading === null
          ? lines
          : [`${'#'.repeat(section.level)} ${section.heading}`, ...lines]
        ).join('\n'),
      ),
    ];
  }

  static #keptOf(document: MarkdownDocument): readonly KeptSection[] {
    return document.sections
      .map(section => ({ lines: RequirementsCard.#linesOf(section.items), section }))
      .filter(({ lines }) => lines.length > 0);
  }

  static #lineOf(item: MarkdownListItem): string {
    const unled = item.firstSentence.endsWith(':')
      ? item.items.filter(nested => nested.strongLead === null)
      : [];
    return unled.length === 0
      ? `- ${item.firstSentence}`
      : `- ${item.firstSentence} ${unled
          .map(nested => `- ${nested.firstSentence.replace(TrailingPunctuation, '')}`)
          .join('; ')}`;
  }

  static #linesOf(items: readonly MarkdownListItem[]): readonly string[] {
    return items.flatMap(item => [
      ...(item.strongLead === null ? [] : [RequirementsCard.#lineOf(item)]),
      ...RequirementsCard.#linesOf(item.items),
    ]);
  }

  /**
   * Parses the rule-body digest from the header of a card file's text, or returns null where the
   * text carries none.
   */
  public static bodyDigestOf(fileText: string): null | string {
    return RuleBodyDigestHeader.exec(fileText)?.at(1) ?? null;
  }

  /**
   * Finds the one requirement line that a quote names, or returns null where the quote is empty,
   * names no line or names more than one.
   *
   * Case, bullets, emphasis characters and trailing punctuation never count in the comparison, and
   * a line that contains the quote, or that the quote contains, names it.
   *
   * @param {string} quote The text naming a requirement.
   * @param {readonly string[]} requirements The requirement lines to search.
   *
   * @returns {null | string} The matching line as it appears in the list.
   */
  public static matching(quote: string, requirements: readonly string[]): null | string {
    const quoted = normalizedRequirementOf(quote);
    if (quoted === '') {
      return null;
    }
    const lines = requirements.map(requirement => ({
      normalized: normalizedRequirementOf(requirement),
      requirement,
    }));
    const exact = lines.find(line => line.normalized === quoted);
    if (exact !== undefined) {
      return exact.requirement;
    }
    const overlapping = lines.flatMap(line =>
      line.normalized.includes(quoted) || quoted.includes(line.normalized)
        ? [line.requirement]
        : [],
    );
    return overlapping.length > 1 ? null : (overlapping.at(0) ?? null);
  }
}
