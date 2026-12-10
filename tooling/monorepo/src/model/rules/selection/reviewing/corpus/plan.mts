import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import type { Result } from '@tooling/lib/errors';
import { readJsonFile } from '@tooling/lib/json-file';

import type {
  IReviewCorpusLayout,
  IReviewCorpusPlan,
  ReviewChunkRange,
  ReviewCorpusAssignment,
  ReviewCorpusAssignments,
  ReviewCorpusCarriedRecordOptions,
  ReviewCorpusChunkFile,
  ReviewCorpusCost,
  ReviewCorpusEntry,
  ReviewCorpusExcess,
  ReviewCorpusLayoutReader,
  ReviewCorpusNumberedChunk,
  ReviewCorpusPlanRecord,
  ReviewCorpusPlanSource,
  ReviewCorpusProducedReaders,
  ReviewCorpusReader,
  ReviewCorpusReplacement,
  ReviewCorpusRunSource,
  ReviewCorpusServedPullRequest,
  ReviewCorpusWrittenFile,
} from '../types.mts';

import {
  LocalRuleLabel,
  ReviewCorpusBudgets,
  ReviewCorpusKind,
  ReviewCorpusPlanFileSuffix,
} from '../../../../../config/rules.mts';
import { Lazy } from '../../../../base/index.mts';
import { ReviewCorpusPlanRecordSchema } from '../../../schemas.mts';
import {
  ReviewCorpusExcessError,
  ReviewCorpusPlanUnreadableError,
  ReviewCorpusSplitError,
} from '../errors.mts';
import { ReviewCorpusRunLayout } from '../run/layout.mts';
import { ReviewCorpusSplitKind } from '../types.mts';

import { ReviewCorpusCutSearch } from './fit.mts';
import { ReviewCorpusLayout } from './layout.mts';

/**
 * Plans how one review corpus is handed to its readers, for one pull request or for a run of
 * several reviewed together: which readers it is split between, and which chunks each of them
 * reads.
 *
 * A rules corpus is too large for one reader where its rules and the bytes the source counts beside
 * them together pass the lead reader's budget. It is then split into a lead reader, which a sliced
 * corpus always plans even where it holds no rules, and slice readers, each of which also reads the
 * code-review rule's file whole unless the convention-reading part of that rule is selected, which
 * every reader's corpus then carries first. A plan written for the test reviewer names its lead
 * reader `tests` rather than `lead`, and each slice reader `tests-slice-<n>` rather than
 * `slice-<n>`.
 *
 * A run's plan gives each pull request a lead reader of its own, `lead-<n>` for its number, and
 * names in each reader the pull requests it serves.
 *
 * Through {@link ReviewCorpusPlan.split}, which leaves the plan it was called on unchanged, a slice
 * reader can be replaced by two that each read half of its rules, and a rules corpus's lead can
 * shed every rule but the convention-reading part and the code-review rule to new slice readers.
 * The readers a split does not replace keep their chunk numbers, so the numbers can have gaps, and
 * each chunk's header counts up to the highest number a live reader reads.
 *
 * A plan file rewritten after a split keeps, for each reader the file already lists unchanged, the
 * time that reader was first planned.
 */
export class ReviewCorpusPlan implements IReviewCorpusPlan {
  static readonly #readerNameList = new Intl.ListFormat('en-GB', { type: 'conjunction' });
  readonly #layout: IReviewCorpusLayout;
  readonly #assignments = new Lazy((): ReviewCorpusAssignments => {
    let next = 1;

    const assign = (reader: ReviewCorpusLayoutReader): ReviewCorpusAssignment => {
      const chunks = ReviewCorpusLayout.packed(reader.entries, {
        budget: ReviewCorpusBudgets.chunkBytes,
        openingBytes: ReviewCorpusBudgets.chunkHeadingBytes,
        sizeOf: entry => ReviewCorpusPlan.chunkFootprintOf(entry),
      });
      const first = next;
      next += chunks.length;
      return { ...reader, chunks, first };
    };

    const base = this.#layout.readers.map(assign);
    const splits = this.#layout.splits.map(split => ({
      ...split,
      produced: ReviewCorpusPlan.producedOf(split.produced, assign),
    }));
    return { base, splits };
  });
  readonly #active = new Lazy((): readonly ReviewCorpusAssignment[] =>
    ReviewCorpusLayout.liveOf(this.#assignments.value.base, this.#assignments.value.splits),
  );
  readonly #bytes = new Lazy((): number => ReviewCorpusLayout.bytesOf(this.#layout.entries));
  readonly #chunkFileName = new Lazy(
    (): RegExp => new RegExp(`^${this.#layout.corpus}-\\d+\\.md$`),
  );
  readonly #chunks = new Lazy((): readonly ReviewCorpusNumberedChunk[] =>
    this.#active.value.flatMap(({ chunks, first }) =>
      chunks.map((chunk, offset) => ({ chunk, number: first + offset })),
    ),
  );
  readonly #chunkFiles = new Lazy((): readonly ReviewCorpusChunkFile[] =>
    this.#chunks.value.map(({ chunk, number }) => ({
      name: this.fileNameOf(number),
      text: this.chunkTextOf({ chunk, number }),
    })),
  );
  readonly #readers = new Lazy((): readonly ReviewCorpusReader[] =>
    this.#active.value.map(assignment => this.readerOf(assignment)),
  );
  readonly #cost = new Lazy(
    (): ReviewCorpusCost => ({
      readers: this.#readers.value.length,
      tokens: ReviewCorpusPlan.tokensOf(this.#layout.costBytes),
    }),
  );
  readonly #costLines = new Lazy((): string[] => {
    switch (this.#layout.corpus) {
      case ReviewCorpusKind.Focus:
      case ReviewCorpusKind.Grounded:
        return [];
      case ReviewCorpusKind.Rules: {
        return [
          [
            `<!-- REVIEW COST: ${this.#cost.value.readers} reader(s),`,
            `~${this.#cost.value.tokens} tokens read in all,`,
            this.#readers.value.some(({ served }) => served !== undefined)
              ? 'each reader reading the diff of its files in the pull requests it serves. -->'
              : 'the diff each reader reads. -->',
          ].join(' '),
        ];
      }
    }
  });
  readonly #cutSearch: null | ReviewCorpusCutSearch;
  readonly #files = new Lazy((): readonly string[] =>
    this.#readers.value.flatMap(({ files }) => files),
  );
  readonly #fileNames = new Lazy((): Set<string> => new Set(this.#files.value));
  readonly #highestChunk = new Lazy((): number =>
    this.#chunks.value.reduce((highest, { number }) => Math.max(highest, number), 0),
  );
  readonly #listing = new Lazy((): string =>
    this.#layout.entries.map(({ rule }) => rule.path).join('\n'),
  );
  readonly #singleReaderManifest = new Lazy((): string =>
    [
      `<!-- READ PLAN: ${this.#layout.entries.length} rule(s), ` +
        `~${ReviewCorpusPlan.tokensOf(this.#bytes.value)} tokens, ` +
        `${this.#chunks.value.length} chunk(s). -->`,
      `<!-- Run every chunk below, then verify you received ${this.#layout.entries.length} rule ` +
        'heading(s). -->',
      ...this.#costLines.value,
      '',
      ...this.#chunks.value.flatMap(numbered => ReviewCorpusPlan.chunkLinesOf(numbered)),
    ].join('\n'),
  );
  readonly #replacements = new Lazy((): readonly ReviewCorpusReplacement[] =>
    this.#assignments.value.splits.map(({ kind, produced, replaced }) => ({
      kind,
      readers: ReviewCorpusPlan.producedOf(produced, assignment => this.readerOf(assignment)),
      replaced,
    })),
  );
  readonly #slicedManifest = new Lazy((): string =>
    [
      `<!-- READ PLAN: ${this.#layout.entries.length} rule(s), ` +
        `~${ReviewCorpusPlan.tokensOf(this.#bytes.value)} tokens, ` +
        `${this.#chunks.value.length} chunk(s) across ` +
        `${this.#active.value.length} reader(s). -->`,
      '<!-- Each reader runs only the chunks listed under it, then verifies it received its own ' +
        'rule heading count. -->',
      ...this.#costLines.value,
      ...this.#replacements.value.map(replacement => ReviewCorpusPlan.splitLineOf(replacement)),
      ...this.#active.value.flatMap(({ chunks, entries, first, name, served }) => {
        const range =
          chunks.length === 0 ? 'no chunks' : `chunks ${first}-${first + chunks.length - 1}`;
        return [
          '',
          `--reader ${name}  (${range}, ` +
            `${entries.length} rule heading(s), ` +
            `~${ReviewCorpusPlan.tokensOf(ReviewCorpusLayout.bytesOf(entries))} tokens` +
            `${ReviewCorpusPlan.servedLabelOf(served)})`,
          ...chunks.flatMap((chunk, offset) =>
            ReviewCorpusPlan.chunkLinesOf({ chunk, number: first + offset }),
          ),
        ];
      }),
    ].join('\n'),
  );
  readonly #manifest = new Lazy((): string =>
    this.#layout.isSliced ? this.#slicedManifest.value : this.#singleReaderManifest.value,
  );
  readonly #planFileName = new Lazy(
    (): string => `${this.#layout.corpus}${ReviewCorpusPlanFileSuffix}`,
  );
  readonly #record = new Lazy(
    (): ReviewCorpusPlanRecord => ({
      corpus: this.#layout.corpus,
      readers: this.#readers.value.map(reader => ReviewCorpusPlan.readerRecordOf(reader)),
      replacements: this.#replacements.value.map(({ readers, replaced }) => ({
        readers: readers.map(({ name }) => name),
        replaced,
      })),
    }),
  );
  readonly #text = new Lazy((): string =>
    [
      `<!-- ${this.#layout.entries.length} rule(s) attach to these files, ` +
        `~${ReviewCorpusPlan.tokensOf(this.#bytes.value)} tokens. -->`,
      ...this.#layout.entries.map(entry => ReviewCorpusPlan.sectionOf(entry)),
    ].join('\n'),
  );
  readonly #writable = new Lazy(
    (): Result<ReviewCorpusPlan, ReviewCorpusExcessError> =>
      this.#layout.excess === null
        ? { data: this }
        : { error: new ReviewCorpusExcessError({ excess: this.#layout.excess }) },
  );
  readonly #writtenFiles = new Lazy((): ReviewCorpusWrittenFile[] => [
    ...this.#chunkFiles.value,
    this.planFileOf(this.#record.value),
  ]);
  readonly #writtenLine = new Lazy((): string =>
    this.#layout.isSliced
      ? 'each reader reads only its own files, then verifies its own rule heading count.'
      : 'read every one, then verify the rule heading count.',
  );

  private constructor(layout: IReviewCorpusLayout, cutSearch: null | ReviewCorpusCutSearch) {
    this.#layout = layout;
    this.#cutSearch = cutSearch;
  }

  public get chunkFiles(): readonly ReviewCorpusChunkFile[] {
    return this.#chunkFiles.value;
  }

  public get corpus(): ReviewCorpusKind {
    return this.#layout.corpus;
  }

  public get cost(): ReviewCorpusCost {
    return this.#cost.value;
  }

  public get entries(): readonly ReviewCorpusEntry[] {
    return this.#layout.entries;
  }

  public get excess(): null | ReviewCorpusExcess {
    return this.#layout.excess;
  }

  public get files(): readonly string[] {
    return this.#files.value;
  }

  public get isSliced(): boolean {
    return this.#layout.isSliced;
  }

  public get listing(): string {
    return this.#listing.value;
  }

  public get manifest(): string {
    return this.#manifest.value;
  }

  public get readers(): readonly ReviewCorpusReader[] {
    return this.#readers.value;
  }

  public get record(): ReviewCorpusPlanRecord {
    return this.#record.value;
  }

  public get replacements(): readonly ReviewCorpusReplacement[] {
    return this.#replacements.value;
  }

  public get text(): string {
    return this.#text.value;
  }

  /**
   * The plan itself where it passes no ceiling, and otherwise the error naming the ceiling it
   * passes.
   */
  public get writable(): Result<ReviewCorpusPlan, ReviewCorpusExcessError> {
    return this.#writable.value;
  }

  /**
   * The files the plan writes: each chunk file, then the plan file recording every reader and its
   * files.
   */
  public get writtenFiles(): ReviewCorpusWrittenFile[] {
    return this.#writtenFiles.value;
  }

  private static carriedRecordOf(
    record: ReviewCorpusPlanRecord,
    { existing }: ReviewCorpusCarriedRecordOptions,
  ): ReviewCorpusPlanRecord {
    const existingByName = new Map(existing.readers.map(reader => [reader.name, reader]));
    return {
      ...record,
      readers: record.readers.map(reader => {
        const kept = existingByName.get(reader.name);
        if (kept === undefined) {
          return reader;
        }
        return isDeepStrictEqual(
          { ...kept, plannedAt: undefined },
          { ...reader, plannedAt: undefined },
        )
          ? { ...reader, plannedAt: kept.plannedAt ?? existing.writtenAt }
          : reader;
      }),
    };
  }

  private static chunkFootprintOf(entry: ReviewCorpusEntry): number {
    return (
      Buffer.byteLength(entry.body) +
      Buffer.byteLength(ReviewCorpusPlan.headingOf(entry)) +
      ReviewCorpusBudgets.perRuleEnvelopeBytes
    );
  }

  private static chunkLinesOf({ chunk, number }: ReviewCorpusNumberedChunk): readonly string[] {
    return [
      `--chunk ${number}  (${chunk.entries.length} rule(s), ` +
        `~${ReviewCorpusPlan.tokensOf(chunk.bytes)} tokens)` +
        (chunk.bytes > ReviewCorpusBudgets.chunkBytes
          ? '  [oversized: one rule exceeds the budget, sent whole]'
          : ''),
      ...chunk.entries.map(({ rule }) =>
        rule.isLocal() ? `    ${rule.path}  (${LocalRuleLabel})` : `    ${rule.path}`,
      ),
    ];
  }

  private static cutSearchOf(source: ReviewCorpusPlanSource): null | ReviewCorpusCutSearch {
    switch (source.corpus) {
      case ReviewCorpusKind.Focus:
      case ReviewCorpusKind.Grounded:
        return null;
      case ReviewCorpusKind.Rules:
        return ReviewCorpusCutSearch.of({
          cutOrder: source.cutOrder ?? [],
          limit: source.readerLimit ?? ReviewCorpusBudgets.maxReaders,
          source,
        });
    }
  }

  private static headingOf({ rule }: ReviewCorpusEntry): string {
    return rule.isLocal() ? `<!-- ${rule.path} — ${LocalRuleLabel} -->` : `<!-- ${rule.path} -->`;
  }

  private static pathsByPullRequestOf(
    served: readonly ReviewCorpusServedPullRequest[] | undefined,
  ): ReviewCorpusPlanRecord['readers'][number]['pathsByPullRequest'] {
    if (
      !served?.every(
        (entry): entry is ReviewCorpusServedPullRequest & { readonly paths: readonly string[] } =>
          entry.paths !== null,
      )
    ) {
      return undefined;
    }
    return Object.fromEntries(served.map(({ number, paths }) => [number, paths] as const));
  }

  private static producedOf<From, To>(
    [first, second, ...rest]: ReviewCorpusProducedReaders<From>,
    map: (reader: From) => To,
  ): ReviewCorpusProducedReaders<To> {
    return [map(first), map(second), ...rest.map(reader => map(reader))];
  }

  private static readerRecordOf({
    alsoRead,
    files,
    headings,
    name,
    paths,
    served,
  }: ReviewCorpusReader): ReviewCorpusPlanRecord['readers'][number] {
    const pathsByPullRequest = ReviewCorpusPlan.pathsByPullRequestOf(served);
    return {
      alsoRead,
      files,
      headings,
      name,
      ...(paths === undefined ? {} : { paths }),
      ...(pathsByPullRequest === undefined ? {} : { pathsByPullRequest }),
      ...(served === undefined ? {} : { pullRequests: served.map(({ number }) => number) }),
    };
  }

  private static sectionOf(entry: ReviewCorpusEntry): string {
    return `\n${ReviewCorpusPlan.headingOf(entry)}\n\n${entry.body}`;
  }

  private static servedLabelOf(
    served: readonly ReviewCorpusServedPullRequest[] | undefined,
  ): string {
    if (served === undefined) {
      return '';
    }
    return `, pull request(s) ${served.map(({ number }) => number).join(', ')}`;
  }

  private static splitLineOf({ kind, readers, replaced }: ReviewCorpusReplacement): string {
    switch (kind) {
      case ReviewCorpusSplitKind.Halved: {
        return (
          `<!-- SPLIT: ${replaced} is replaced by ` +
          `${ReviewCorpusPlan.#readerNameList.format(readers.map(({ name }) => name))}, ` +
          'each reading half of its rules. -->'
        );
      }
      case ReviewCorpusSplitKind.Shed: {
        return (
          `<!-- SPLIT: ${replaced} keeps its own rules and hands the rest to ` +
          `${ReviewCorpusPlan.#readerNameList.format(readers.slice(1).map(({ name }) => name))}` +
          '. -->'
        );
      }
    }
  }

  private static tokensOf(bytes: number): number {
    return Math.round(bytes / ReviewCorpusBudgets.bytesPerToken);
  }

  private chunkTextOf({ chunk, number }: ReviewCorpusNumberedChunk): string {
    return [
      `<!-- CHUNK ${number} of ${this.#highestChunk.value}: ` +
        `${chunk.entries.length} rule(s). -->`,
      ...chunk.entries.map(entry => ReviewCorpusPlan.sectionOf(entry)),
    ].join('\n');
  }

  private fileNameOf(number: number): string {
    return `${this.#layout.corpus}-${number}.md`;
  }

  private planFileOf(record: ReviewCorpusPlanRecord): ReviewCorpusWrittenFile {
    return { name: this.#planFileName.value, text: `${JSON.stringify(record, null, 2)}\n` };
  }

  private readerOf({
    alsoRead,
    chunks,
    entries,
    first,
    name,
    paths,
    served,
  }: ReviewCorpusAssignment): ReviewCorpusReader {
    return {
      alsoRead,
      bytes: ReviewCorpusLayout.bytesOf(entries),
      files: chunks.map((_chunk, offset) => this.fileNameOf(first + offset)),
      headings: entries.length,
      name,
      ...(paths === undefined ? {} : { paths }),
      ...(served === undefined ? {} : { served }),
    };
  }

  /**
   * Resolves the record to write to a directory, which carries the planning times of the readers an
   * existing plan file there lists unchanged.
   *
   * Where the plan replaces a reader and an existing plan file is present but cannot be read or
   * parsed, it fails with a {@link ReviewCorpusPlanUnreadableError}. A plan that replaces no
   * reader, or a directory with no plan file, leaves the record bare.
   */
  private recordWrittenTo(
    directory: string,
  ): Result<ReviewCorpusPlanRecord, ReviewCorpusPlanUnreadableError> {
    if (this.#record.value.replacements.length === 0) {
      return { data: this.#record.value };
    }
    const path = join(directory, this.#planFileName.value);
    const existing = readJsonFile(path, { schema: ReviewCorpusPlanRecordSchema });
    if (existing.error !== undefined) {
      return { error: new ReviewCorpusPlanUnreadableError({ cause: existing.error, path }) };
    }
    if (existing.data === null) {
      return { data: this.#record.value };
    }
    return {
      data: ReviewCorpusPlan.carriedRecordOf(this.#record.value, {
        existing: { ...existing.data, writtenAt: statSync(path).mtime.toISOString() },
      }),
    };
  }

  private splitOne(name: string): Result<ReviewCorpusPlan, ReviewCorpusSplitError> {
    const failure = this.#layout.splitFailureOf(name);
    if (failure !== null) {
      return { error: new ReviewCorpusSplitError({ failure, reader: name }) };
    }
    return { data: new ReviewCorpusPlan(this.#layout.withSplit(name), this.#cutSearch) };
  }

  public static of(source: ReviewCorpusPlanSource): ReviewCorpusPlan {
    return new ReviewCorpusPlan(
      ReviewCorpusLayout.of({ source, splits: [] }),
      ReviewCorpusPlan.cutSearchOf(source),
    );
  }

  /**
   * Plans one rules corpus for several pull requests reviewed together, giving each a lead reader
   * of its own and sharing the slice readers between them.
   */
  public static ofRun(source: ReviewCorpusRunSource): ReviewCorpusPlan {
    return new ReviewCorpusPlan(ReviewCorpusRunLayout.of({ source, splits: [] }), null);
  }

  /**
   * Resolves the whole stretch of chunk files a set of readers covers together, in the order the
   * readers are given, or `null` where none of them reads a chunk.
   */
  public static rangeOfReaders(readers: readonly ReviewCorpusReader[]): null | ReviewChunkRange {
    const { files, headings } = readers.reduce<{
      readonly files: readonly string[];
      readonly headings: number;
    }>(
      (total, reader) => ({
        files: [...total.files, ...reader.files],
        headings: total.headings + reader.headings,
      }),
      { files: [], headings: 0 },
    );
    const first = files.at(0);
    const last = files.at(-1);
    return first === undefined || last === undefined ? null : { first, headings, last };
  }

  public chunk(index: number): string {
    const numbered = this.#chunks.value.find(({ number }) => number === index);
    if (numbered === undefined) {
      throw new RangeError(
        [
          `rule-bundle: chunk ${index} does not exist — the plan numbers its chunks`,
          `${this.#chunks.value.map(entry => entry.number).join(', ')}.`,
        ].join(' '),
      );
    }
    return this.chunkTextOf(numbered);
  }

  /**
   * Checks whether the plan keeps within its reader ceiling once the given paths are cut from its
   * source, or whether it does as it stands where it carries no cut search.
   */
  public fitsWithout(paths: readonly string[]): boolean {
    return this.#cutSearch === null
      ? this.#layout.excess === null
      : this.#cutSearch.fitsWithout(paths);
  }

  /**
   * Resolves the stretch of the plan's chunk files that one reader reads, or `null` where the plan
   * lists no live reader of that name or the reader reads no chunk.
   */
  public rangeOf(reader: string): null | ReviewChunkRange {
    return ReviewCorpusPlan.rangeOfReaders(
      this.#readers.value.filter(({ name }) => name === reader),
    );
  }

  /**
   * Splits each named reader: a slice reader is replaced with two readers that each read half of
   * its rules, and a lead reader sheds its rules beyond the convention-reading part and the code
   * review rule to one or more new slice readers.
   *
   * The new readers are numbered after the plan's last slice, and chunk file numbers do not move. A
   * lead with nothing to shed is refused as a bare lead.
   *
   * @param {readonly string[]} names The slice readers and lead readers to split, in order.
   *
   * @returns {Result<ReviewCorpusPlan, ReviewCorpusSplitError>}
   *   The plan with the readers replaced, or the error for the first name that cannot be split.
   */
  public split(names: readonly string[]): Result<ReviewCorpusPlan, ReviewCorpusSplitError> {
    return names.reduce<Result<ReviewCorpusPlan, ReviewCorpusSplitError>>(
      (outcome, name) => (outcome.error === undefined ? outcome.data.splitOne(name) : outcome),
      { data: this },
    );
  }

  /**
   * Selects, among the names of a directory's files, the chunk files of the plan's corpus that the
   * plan does not list.
   */
  public staleFilesAmong(names: readonly string[]): string[] {
    return names.filter(
      name => this.#chunkFileName.value.test(name) && !this.#fileNames.value.has(name),
    );
  }

  /**
   * Renders the read plan, closed by a line naming how many chunk files were written to a directory
   * and how the readers read them.
   */
  public writeReportFor(directory: string): string {
    return [
      this.#manifest.value,
      '',
      `<!-- WROTE ${this.#files.value.length} ${this.#layout.corpus} chunk file(s) to ` +
        `${directory}: ${this.#writtenLine.value} -->`,
    ].join('\n');
  }

  /**
   * Writes the plan's files to a directory, creating it where it is missing, and removes the chunk
   * files of the plan's corpus there that the plan does not list.
   *
   * Where the plan replaces a reader and the directory already holds a plan file that is present
   * but cannot be read or parsed, it writes nothing and fails with a
   * {@link ReviewCorpusPlanUnreadableError}. A plan that replaces no reader overwrites that file.
   */
  public writeTo(directory: string): Result<null, ReviewCorpusPlanUnreadableError> {
    const record = this.recordWrittenTo(directory);
    if (record.error !== undefined) {
      return record;
    }
    mkdirSync(directory, { recursive: true });
    for (const name of this.staleFilesAmong(readdirSync(directory))) {
      rmSync(join(directory, name));
    }
    for (const { name, text } of [...this.#chunkFiles.value, this.planFileOf(record.data)]) {
      writeFileSync(join(directory, name), text);
    }
    return { data: null };
  }
}
