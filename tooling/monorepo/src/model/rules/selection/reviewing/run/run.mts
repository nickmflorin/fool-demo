import { dirname, resolve } from 'node:path';

import type { Result } from '@tooling/lib/errors';
import { FileNotFoundError, InvalidFileError } from '@tooling/lib/errors';
import { readText } from '@tooling/lib/files';
import { readJsonFile } from '@tooling/lib/json-file';

import type { ReviewCorpusRunRecord } from '../../../schemas.mts';
import type { ReviewCorpusRunMemberErrorConfig } from '../errors.mts';
import type {
  ReviewCorpusEntry,
  ReviewCorpusRunClassifiedSources,
  ReviewCorpusRunMember,
  ReviewCorpusRunMemberReading,
  ReviewCorpusRunMemberReadOptions,
  ReviewCorpusRunMemberTextSource,
  ReviewCorpusRunReadError,
  ReviewCorpusRunReadOptions,
  ReviewCorpusRunSources,
} from '../types.mts';

import { ReviewCheckByCorpusKind, ReviewReader } from '../../../../../config/review-selection.mts';
import { ReviewCorpusKind } from '../../../../../config/rules.mts';
import { Lazy } from '../../../../base/index.mts';
import { ReviewFileClassifications } from '../../../../github/reviews/file-classification/index.mts';
import { UnifiedDiff } from '../../../../github/unified-diff.mts';
import { ReviewCorpusRunSchema } from '../../../schemas.mts';
import { ReviewCorpusBundle } from '../corpus/bundle.mts';
import { ReviewCorpusLayout } from '../corpus/layout.mts';
import { ReviewCorpusPlan } from '../corpus/plan.mts';
import { ReviewCorpusReading } from '../corpus/reading.mts';
import { ReviewCorpusEmptyReaderError, ReviewCorpusRunMemberError } from '../errors.mts';

/**
 * Plans one rules corpus for several pull requests reviewed together, from the classification of
 * each and the diff its reader reads, as {@link ReviewCorpusRunLayout} lays it out.
 */
export class ReviewCorpusRun {
  readonly #sources: ReviewCorpusRunSources;
  readonly #members = new Lazy((): readonly ReviewCorpusRunMember[] =>
    this.#sources.members.map(({ addedText, diffBytes, diffs, number, reading }) => {
      const bundle = ReviewCorpusBundle.of({
        addedText,
        entries: this.#sources.library,
        reading,
        selection: this.#sources.selection,
      });
      return {
        diffBytes,
        diffs,
        grounded: bundle.grounded,
        lensBytes: ReviewCorpusLayout.bytesOf(bundle.lenses),
        number,
        rules: bundle.rules,
      };
    }),
  );
  readonly #entries = new Lazy((): readonly ReviewCorpusEntry[] => {
    const selections = Map.groupBy(
      this.#members.value.flatMap(({ rules }) => rules),
      ({ rule }) => rule.path,
    );
    return this.#sources.library.flatMap(rule => {
      const selected = selections.get(rule.path);
      return selected === undefined
        ? []
        : [
            {
              body: rule.body,
              paths: [...new Set(selected.flatMap(({ paths }) => paths))],
              rule,
            },
          ];
    });
  });
  readonly #plan = new Lazy(
    (): ReviewCorpusPlan =>
      ReviewCorpusPlan.ofRun({
        entries: this.#entries.value,
        members: this.#members.value,
        reader: this.#sources.reader,
        readerLimit: this.#sources.members.reduce(
          (total, { readerLimit }) => total + readerLimit,
          0,
        ),
        root: this.#sources.root,
      }),
  );

  private constructor(sources: ReviewCorpusRunSources) {
    this.#sources = sources;
  }

  /**
   * The pull requests of the run that the reader reads, each with the rules selected for it, in the
   * order the run lists them.
   */
  public get members(): readonly ReviewCorpusRunMember[] {
    return this.#members.value;
  }

  public get plan(): ReviewCorpusPlan {
    return this.#plan.value;
  }

  static #diffFileOf(
    { diff, testDiff }: Pick<ReviewCorpusRunRecord['members'][number], 'diff' | 'testDiff'>,
    reader: ReviewReader,
  ): string | undefined {
    switch (reader) {
      case ReviewReader.Main:
        return diff;
      case ReviewReader.Tests:
        return testDiff;
    }
  }

  static #memberReadingOf({
    text,
    ...read
  }: ReviewCorpusRunMemberTextSource): ReviewCorpusRunMemberReading {
    const diff = UnifiedDiff.of(text);
    return {
      ...read,
      addedText: diff.addedText,
      diffBytes: Buffer.byteLength(text),
      diffs: diff.bytesByPath,
    };
  }

  static #memberReadingsOf(
    { classification, number, ...diffs }: ReviewCorpusRunRecord['members'][number],
    { directory, reader, runFile }: ReviewCorpusRunMemberReadOptions,
  ): Result<readonly ReviewCorpusRunMemberReading[], ReviewCorpusRunMemberError> {
    const classified = ReviewFileClassifications.read(resolve(directory, classification));
    if (classified.error !== undefined) {
      return {
        error: new ReviewCorpusRunMemberError({ cause: classified.error, pullRequest: number }),
      };
    }
    const reading = ReviewCorpusReading.classified({
      classifications: classified.data,
      corpus: ReviewCorpusKind.Rules,
      range: undefined,
      reader,
    });
    if (reading.error !== undefined) {
      return ReviewCorpusRun.#unreadMemberOf(reader, { cause: reading.error, pullRequest: number });
    }
    const diffFile = ReviewCorpusRun.#diffFileOf(diffs, reader);
    if (diffFile === undefined) {
      return {
        error: new ReviewCorpusRunMemberError({
          cause: new InvalidFileError({
            issues: [
              `it names no testDiff for pull request ${number}, whose rules test files the ` +
                'tests reader reads',
            ],
            path: runFile,
          }),
          pullRequest: number,
        }),
      };
    }
    const diffPath = resolve(directory, diffFile);
    const text = readText(diffPath);
    if (text === null) {
      return {
        error: new ReviewCorpusRunMemberError({
          cause: new FileNotFoundError({ path: diffPath }),
          pullRequest: number,
        }),
      };
    }
    return {
      data: [
        ReviewCorpusRun.#memberReadingOf({
          number,
          readerLimit: reading.data.readerLimit,
          reading: reading.data.reading,
          text,
        }),
      ],
    };
  }

  static #unreadMemberOf(
    reader: ReviewReader,
    config: ReviewCorpusRunMemberErrorConfig,
  ): Result<readonly ReviewCorpusRunMemberReading[], ReviewCorpusRunMemberError> {
    switch (reader) {
      case ReviewReader.Main:
        return { error: new ReviewCorpusRunMemberError(config) };
      case ReviewReader.Tests:
        return { data: [] };
    }
  }

  /**
   * Plans a run from pull requests whose classifications and diffs are already in hand, leaving out
   * one that gives the reader no file, or returns `null` where none gives it a file.
   */
  public static classified({
    members,
    ...sources
  }: ReviewCorpusRunClassifiedSources): null | ReviewCorpusRun {
    const readings = members.flatMap(({ classifications, diff, number }) => {
      const reading = ReviewCorpusReading.classified({
        classifications,
        corpus: ReviewCorpusKind.Rules,
        range: undefined,
        reader: sources.reader,
      });
      return reading.error === undefined
        ? [
            ReviewCorpusRun.#memberReadingOf({
              number,
              readerLimit: reading.data.readerLimit,
              reading: reading.data.reading,
              text: diff,
            }),
          ]
        : [];
    });
    return readings.length === 0 ? null : new ReviewCorpusRun({ ...sources, members: readings });
  }

  public static of(sources: ReviewCorpusRunSources): ReviewCorpusRun {
    return new ReviewCorpusRun(sources);
  }

  /**
   * Reads a run file, and the classification and the diff of each pull request it lists, at paths
   * relative to the run file's directory.
   *
   * A pull request whose classification gives the tests reader no file is left out of a tests
   * plan, and a run in which no pull request gives that reader a file is refused. The first pull
   * request whose files cannot be read refuses the run with its error.
   */
  public static read({
    path,
    ...sources
  }: ReviewCorpusRunReadOptions): Result<ReviewCorpusRun, ReviewCorpusRunReadError> {
    const record = readJsonFile(path, { requireExistence: true, schema: ReviewCorpusRunSchema });
    if (record.error !== undefined) {
      return { error: record.error };
    }
    const members: ReviewCorpusRunMemberReading[] = [];
    for (const member of record.data.members) {
      const read = ReviewCorpusRun.#memberReadingsOf(member, {
        directory: dirname(path),
        reader: sources.reader,
        runFile: path,
      });
      if (read.error !== undefined) {
        return { error: read.error };
      }
      members.push(...read.data);
    }
    if (members.length === 0) {
      return {
        error: new ReviewCorpusEmptyReaderError({
          check: ReviewCheckByCorpusKind[ReviewCorpusKind.Rules],
          reader: sources.reader,
        }),
      };
    }
    return { data: new ReviewCorpusRun({ ...sources, members }) };
  }
}
