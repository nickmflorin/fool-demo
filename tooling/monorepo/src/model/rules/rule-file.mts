import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import type { Result } from '@tooling/lib/errors';
import type { MarkdownParseError } from '@tooling/lib/markdown';
import { MarkdownDocument, withoutFencedLines } from '@tooling/lib/markdown';

import type { RegionSplit } from './regions.mts';
import type {
  ILibraryRule,
  IRuleFile,
  IRuleFrontMatter,
  RuleRepinOptions,
  RuleSyncPin,
} from './types.mts';

import { Lazy, Model } from '../base/index.mts';

import { RuleFrontMatter } from './front-matter/index.mts';
import { splitRegions } from './regions.mts';
import { RuleTrees } from './trees.mts';

const FrontMatterFence = '---';

const LineBreak = /\r?\n/;

const GeneratedComment = /^<!--\s*Generated from\s+(\S+)\s+by `yarn rules:build`.*-->$/;

const RuleSyncMarker = /^<!-- Rule-sync: ([0-9a-f]{12})(?: (\S+))? -->$/;

const EnforcedByComment = /^<!--\s*Enforced-by:\s*(\S+)\s*-->$/;

const syncPinOf = (line: string): null | RuleSyncPin => {
  const match = RuleSyncMarker.exec(line);
  const digest = match?.at(1);
  return digest === undefined ? null : { digest, stem: match?.at(2) ?? null };
};

const RegionAnywhere = /^<!--\s*only:/m;

const ParityComment = /^<!--\s*Parity:\s*keep in sync with\s+(\S+)\s*-->$/;

/**
 * Defines the file a rule file is read from: its markdown in hand, or a path the markdown is read
 * from on the first member that needs it.
 */
export type RuleFileSource =
  | { readonly markdown: string; readonly path?: never }
  | { readonly markdown?: never; readonly path: string };

/**
 * Defines what a concrete rule-file model provides: a constructor taking the file's markdown, given
 * or deferred.
 *
 * @template M The model the class constructs.
 */
export type RuleFileClass<M> = new (raw: Lazy<string> | string) => M;

interface RuleFileParts {
  readonly frontMatter: null | string;
  readonly rest: readonly string[];
}

/**
 * Splits a file of any rule tree into its frontmatter, its marker comments and its body.
 */
export class RuleFile extends Model<string> implements IRuleFile {
  readonly #parts = new Lazy((): RuleFileParts => {
    const lines = this.raw.split('\n');
    const close = lines[0] === FrontMatterFence ? lines.indexOf(FrontMatterFence, 1) : -1;
    return {
      frontMatter: close === -1 ? null : lines.slice(1, close).join('\n'),
      rest: close === -1 ? lines : lines.slice(close + 1),
    };
  });
  readonly #frontMatter = new Lazy(() => new RuleFrontMatter(this.#parts.value.frontMatter));
  readonly #markdown = new Lazy(() => MarkdownDocument.read(this.body));
  readonly #unfencedLines = new Lazy(() =>
    withoutFencedLines(this.raw, { fill: 'empty' }).split(LineBreak),
  );
  readonly #pinStemByLine = new Lazy(() =>
    this.#unfencedLines.value.map(line => syncPinOf(line)?.stem),
  );
  readonly #regions = new Lazy(() => splitRegions(this.body));
  readonly #syncPins = new Lazy(() =>
    this.#unfencedLines.value.flatMap(line => syncPinOf(line) ?? []),
  );

  public get body(): string {
    return this.#parts.value.rest
      .filter(line => !ParityComment.test(line) && !GeneratedComment.test(line))
      .join('\n')
      .trim();
  }

  public get bytes(): number {
    return Buffer.byteLength(this.raw);
  }

  public get declaredExcludeAgent(): null | string {
    return this.frontMatter.declaredExcludeAgent;
  }

  public get description(): string {
    return this.frontMatter.description;
  }

  public get duplicatedPinStems(): readonly (null | string)[] {
    return [
      ...new Set(
        this.syncPins.flatMap(({ stem }, index) =>
          this.syncPins.findIndex(pin => pin.stem === stem) === index ? [] : [stem],
        ),
      ),
    ];
  }

  public get frontMatter(): IRuleFrontMatter {
    return this.#frontMatter.value;
  }

  public get generated(): null | string {
    return (
      this.#parts.value.rest.flatMap(line => GeneratedComment.exec(line)?.[1] ?? []).at(-1) ?? null
    );
  }

  public get globs(): null | readonly string[] {
    return this.frontMatter.globs;
  }

  public get hasCleanRegions(): boolean {
    return this.regions.malformed.length === 0;
  }

  public get hasDescription(): boolean {
    return this.description !== '';
  }

  public get hasFrontMatter(): boolean {
    return this.frontMatter.isPresent;
  }

  public get hasNamedPinOrEnforcer(): boolean {
    return this.pageEnforcers.length > 0 || this.syncPins.some(({ stem }) => stem !== null);
  }

  public get hasParityComment(): boolean {
    return this.parity.length > 0;
  }

  public get hasRegionMarker(): boolean {
    return RegionAnywhere.test(this.raw);
  }

  public get markdown(): Result<MarkdownDocument, MarkdownParseError> {
    return this.#markdown.value;
  }

  public get pageEnforcers(): readonly string[] {
    return this.#unfencedLines.value.flatMap(line => EnforcedByComment.exec(line)?.at(1) ?? []);
  }

  public get parity(): readonly string[] {
    return this.#parts.value.rest.flatMap(line => ParityComment.exec(line)?.[1] ?? []);
  }

  public override get raw(): string {
    return super.raw;
  }

  public get regions(): RegionSplit {
    return this.#regions.value;
  }

  public get scopedGlobs(): readonly string[] {
    return this.globs ?? [];
  }

  public get syncPin(): null | string {
    return this.pinFor(null);
  }

  public get syncPins(): readonly RuleSyncPin[] {
    return this.#syncPins.value;
  }

  /**
   * The file's text without its `Rule-sync` pin lines, leaving pin-like lines inside fenced blocks
   * in place and every other line with its `\r` ending.
   */
  public get withoutSyncPins(): string {
    return this.raw
      .split('\n')
      .filter((_line, index) => this.#pinStemByLine.value.at(index) === undefined)
      .join('\n');
  }

  protected withFrontMatter(lines: readonly string[]): string {
    return [FrontMatterFence, ...lines, FrontMatterFence, ...this.#parts.value.rest].join('\n');
  }

  /**
   * Digests a rule body, which a wiki page pins to record the rule text it was reconciled against.
   *
   * The wiki body argues a convention where the rule states it, so the two are never compared, and
   * a rule that changes while its page does not leaves the page arguing for a requirement the rule
   * no longer makes. The digest moves whenever the rule body moves, so a stale page is one whose
   * pin no longer matches, and reconciling it means reading both and bumping the pin.
   *
   * @param {string} body The rule body, below its frontmatter and its parity comments.
   *
   * @returns {string} Twelve hex characters, enough that an accidental collision is not a concern.
   */
  public static digest(body: string): string {
    return createHash('sha256').update(body).digest('hex').slice(0, 12);
  }

  /**
   * Builds the model a class names over a rule file, its markdown given or read from a path on the
   * first member that needs it, and once.
   */
  public static from<M>(this: RuleFileClass<M>, source: RuleFileSource): M {
    const { path } = source;
    return new this(
      path === undefined ? source.markdown : new Lazy(() => readFileSync(path, 'utf8')),
    );
  }

  /**
   * Renders the marker a generated mirror opens with, naming the library file it was built from.
   */
  public static generatedComment(stem: string): string {
    return (
      `<!-- Generated from ${RuleTrees.rules.dir}/${stem}${RuleTrees.rules.suffix} by \`yarn ` +
      `rules:build\` — edit the library file, never this one -->`
    );
  }

  /**
   * Renders the `Rule-sync` marker that records a pin, naming its stem where the pin has one.
   */
  public static syncMarkerOf({ digest, stem }: RuleSyncPin): string {
    return stem === null
      ? `<!-- Rule-sync: ${digest} -->`
      : `<!-- Rule-sync: ${digest} ${stem} -->`;
  }

  public isGeneratedFrom({ path }: Pick<ILibraryRule, 'path'>): boolean {
    return this.generated === path;
  }

  public pinFor(stem: null | string): null | string {
    const pin = this.syncPins.find(candidate => candidate.stem === stem);
    return pin === undefined ? null : pin.digest;
  }

  public repinnedTo(digest: string, { stem = null }: RuleRepinOptions = {}): string {
    if (this.pinFor(stem) === null) {
      throw new Error(
        stem === null
          ? 'The file carries no Rule-sync marker to repin.'
          : `The file carries no Rule-sync marker for ${stem} to repin.`,
      );
    }
    return this.raw
      .split('\n')
      .map((line, index) =>
        this.#pinStemByLine.value.at(index) === stem
          ? `${RuleFile.syncMarkerOf({ digest, stem })}${line.endsWith('\r') ? '\r' : ''}`
          : line,
      )
      .join('\n');
  }
}
