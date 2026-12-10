import type {
  LeadPromptCorpus,
  ReviewNotesFile,
  ReviewReaderPromptsOptions,
  SlicePromptCorpus,
  TestsPromptCorpus,
} from './types.mts';
import type { ReviewChunkRange } from '../../../rules/selection/reviewing/types.mts';

import { ReviewCorpusTestsReader } from '../../../../config/rules.mts';
import { Lazy } from '../../../base/index.mts';

import {
  ReviewPromptDefaultOptionsText,
  ReviewPromptEmptyListText,
  ReviewSliceKind,
} from './constants.mts';

/**
 * Composes the prompt each reader of a pull request's review is dispatched with, and the section a
 * reader shared across a run carries for the pull request.
 */
export class ReviewReaderPrompts {
  readonly #options: ReviewReaderPromptsOptions;
  readonly #reviewLines = new Lazy((): readonly string[] => [
    this.#repositoryLine,
    `Checkout: ${this.#options.review.checkout}`,
    `Head: ${this.#options.review.pins.head}`,
    `Base: ${this.#options.review.pins.mergeBase}`,
    `Range: ${this.#options.review.round.range}`,
    `Round: ${this.#options.review.round.promptText}`,
    this.#readLine,
  ]);
  readonly #sectionOpening = new Lazy((): readonly string[] => [
    `### #${this.#options.review.pullRequest.number}`,
    `Mode: ${this.#options.review.mode}`,
    `Checks: ${this.#checksText}`,
    ...this.#reviewLines.value,
  ]);
  readonly #sharedLines = new Lazy((): readonly string[] => [
    `Mode: ${this.#options.review.mode}`,
    `Checks: ${this.#checksText}`,
    `Options: ${ReviewReaderPrompts.optionsTextOf(this.#options.options)}`,
    ...this.#reviewLines.value,
  ]);

  private constructor(options: ReviewReaderPromptsOptions) {
    this.#options = options;
  }

  get #checksText(): string {
    return [
      `rules ${ReviewReaderPrompts.switchTextOf(this.#options.checks.rules)}`,
      `lenses ${this.#options.checks.lenses}`,
      `correctness ${ReviewReaderPrompts.switchTextOf(this.#options.checks.correctness)}`,
      `refutation ${ReviewReaderPrompts.switchTextOf(this.#options.checks.refutation)}`,
    ].join(' · ');
  }

  get #filesLine(): string {
    return `Files: ${this.#options.changedFilesPath}`;
  }

  get #pullRequestLine(): string {
    const pullRequest = this.#options.review.pullRequest;
    return `Pull request: #${pullRequest.number} "${pullRequest.title}" by ${pullRequest.author}`;
  }

  get #readLine(): string {
    return [
      "Read: each file's contents at the head, through",
      `\`git show ${this.#options.review.pins.head}:<path>\`,`,
      'never from the working tree',
    ].join(' ');
  }

  get #repositoryLine(): string {
    return `Repository: ${this.#options.review.pullRequest.baseRepository}`;
  }

  private static chunkTextOf({ first, headings, last }: ReviewChunkRange): string {
    return `${first} to ${last} (${headings} rule headings)`;
  }

  private static listOf(paths: readonly string[]): string {
    return paths.length === 0 ? ReviewPromptEmptyListText : paths.join('\n');
  }

  private static notesTextOf(notes: null | ReviewNotesFile): string {
    return notes === null ? ReviewPromptEmptyListText : `${notes.path} (${notes.count} notes)`;
  }

  private static switchTextOf(isOn: boolean): 'off' | 'on' {
    return isOn ? 'on' : 'off';
  }

  #openingOf(reader: string): readonly string[] {
    return [this.#pullRequestLine, `Reader: ${reader}`, ...this.#sharedLines.value];
  }

  #sliceFileLinesOf(kind: ReviewSliceKind): readonly string[] {
    switch (kind) {
      case ReviewSliceKind.Code:
        return [this.#filesLine];
      case ReviewSliceKind.Tests:
        return [
          '',
          'Test files the rules check reads:',
          '',
          ReviewReaderPrompts.listOf(this.#options.files.rulesTests),
        ];
    }
  }

  #testsListLinesOf(focusFiles: readonly string[]): readonly string[] {
    return [
      ...(focusFiles.length === 0 ? [] : [`Focus files: ${focusFiles.join(', ')}`]),
      '',
      'Test files the rules check reads:',
      '',
      ReviewReaderPrompts.listOf(this.#options.files.rulesTests),
      '',
      'Test files the lenses read:',
      '',
      ReviewReaderPrompts.listOf(this.#options.files.lensesTests),
    ];
  }

  /**
   * Renders the corpus line of a reader's prompt: the corpus directory and each stretch the reader
   * reads, or the empty-list text where it reads none.
   */
  public static corpusTextOf(
    directory: string,
    ranges: readonly (null | ReviewChunkRange)[],
  ): string {
    const chunks = ranges.flatMap(range =>
      range === null ? [] : [ReviewReaderPrompts.chunkTextOf(range)],
    );
    return chunks.length === 0 ? ReviewPromptEmptyListText : [directory, ...chunks].join(', ');
  }

  public static of(options: ReviewReaderPromptsOptions): ReviewReaderPrompts {
    return new ReviewReaderPrompts(options);
  }

  /**
   * Renders the options line of a reader's prompt from the selection options the invocation named.
   */
  public static optionsTextOf(options: readonly string[]): string {
    return options.length === 0 ? ReviewPromptDefaultOptionsText : options.join(', ');
  }

  /**
   * Composes the lead reader's prompt: the pull request and the review's settings, the corpus and
   * the notes the reader reads, the files the pull request changes and the test files the
   * correctness check reads.
   */
  public lead({ directory, focus, notes, reader, rules }: LeadPromptCorpus): string {
    return [
      ...this.#openingOf(reader),
      `Corpus: ${ReviewReaderPrompts.corpusTextOf(directory, [rules, focus])}`,
      `Notes: ${ReviewReaderPrompts.notesTextOf(notes)}`,
      this.#filesLine,
      '',
      'Test files the correctness check reads:',
      '',
      ReviewReaderPrompts.listOf(this.#options.files.correctnessTests),
    ].join('\n');
  }

  /**
   * Composes the prompt of the lens reader that reads the lens at a path, with the checkout, the
   * head and the range it reviews and the files the pull request changes.
   */
  public lens(path: string): string {
    return [
      `Lens: ${path}`,
      `Rules check: ${ReviewReaderPrompts.switchTextOf(this.#options.checks.rules)}`,
      this.#repositoryLine,
      `Checkout: ${this.#options.review.checkout}`,
      `Head: ${this.#options.review.pins.head}`,
      `Range: ${this.#options.review.round.range}`,
      this.#readLine,
      this.#filesLine,
    ].join('\n');
  }

  /**
   * Composes the prompt of a slice reader serving this pull request alone, with the corpus it reads
   * and the files of its slice.
   */
  public slice({ directory, kind, reader, rules }: SlicePromptCorpus): string {
    return [
      ...this.#openingOf(reader),
      `Corpus: ${ReviewReaderPrompts.corpusTextOf(directory, [rules])}`,
      ...this.#sliceFileLinesOf(kind),
    ].join('\n');
  }

  /**
   * Composes the section a slice reader shared across a run carries for this pull request.
   */
  public sliceSection(kind: ReviewSliceKind): readonly string[] {
    return [...this.#sectionOpening.value, ...this.#sliceFileLinesOf(kind)];
  }

  /**
   * Composes the prompt of the tests reader serving this pull request alone, with the corpus it
   * reads where it has one, its focus files, and the test files the rules check and the lenses
   * read.
   */
  public tests({ directory, focusFiles, rules }: TestsPromptCorpus): string {
    return [
      ...this.#openingOf(ReviewCorpusTestsReader),
      ...(rules === null
        ? []
        : [`Corpus: ${ReviewReaderPrompts.corpusTextOf(directory, [rules])}`]),
      ...this.#testsListLinesOf(focusFiles),
    ].join('\n');
  }

  /**
   * Composes the section the tests reader shared across a run carries for this pull request.
   */
  public testsSection(focusFiles: readonly string[]): readonly string[] {
    return [...this.#sectionOpening.value, ...this.#testsListLinesOf(focusFiles)];
  }
}
