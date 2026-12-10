import type {
  ReviewRunPromptMember,
  ReviewRunReaderPromptsOptions,
  ReviewRunSlicePromptCorpus,
  ReviewRunTestsPromptCorpus,
  SlicePromptCorpus,
} from './types.mts';

import { ReviewCorpusTestsReader } from '../../../../config/rules.mts';

import { ReviewReaderPrompts } from './review-reader-prompts.mts';

/**
 * Composes the prompt a reader that a run's pull requests share is dispatched with, and gives a
 * reader serving one pull request that pull request's own prompt.
 */
export class ReviewRunReaderPrompts {
  readonly #options: ReviewRunReaderPromptsOptions;

  private constructor(options: ReviewRunReaderPromptsOptions) {
    this.#options = options;
  }

  #openingOf(
    served: readonly ReviewRunPromptMember[],
    { directory, reader, rules }: Pick<SlicePromptCorpus, 'directory' | 'reader' | 'rules'>,
  ): string[] {
    return [
      `Pull requests: ${served.map(({ number }) => `#${number}`).join(', ')}`,
      `Reader: ${reader}`,
      `Options: ${ReviewReaderPrompts.optionsTextOf(this.#options.options)}`,
      ...(rules === null
        ? []
        : [`Corpus: ${ReviewReaderPrompts.corpusTextOf(directory, [rules])}`]),
    ];
  }

  #servedOf(pullRequests: readonly number[]): ReviewRunPromptMember[] {
    const held = new Set(this.#options.members.map(({ number }) => number));
    const missing = pullRequests.filter(number => !held.has(number));
    if (missing.length > 0) {
      throw new RangeError(
        `The run's reader serves #${missing.join(', #')}, which the run does not hold.`,
      );
    }
    const served = new Set(pullRequests);
    return this.#options.members.filter(({ number }) => served.has(number));
  }

  public static of(options: ReviewRunReaderPromptsOptions): ReviewRunReaderPrompts {
    return new ReviewRunReaderPrompts(options);
  }

  /**
   * Composes the prompt of a slice reader serving the named pull requests: the pull request's own
   * prompt where it serves one, and otherwise a shared opening followed by each one's section.
   *
   * @throws {RangeError} Where a named pull request is not a member of the run.
   */
  public slice({ pullRequests, ...corpus }: ReviewRunSlicePromptCorpus): string {
    const served = this.#servedOf(pullRequests);
    const only = served.at(0);
    if (served.length === 1 && only !== undefined) {
      return only.readers.prompts.slice(corpus);
    }
    return [
      ...this.#openingOf(served, corpus),
      ...served.flatMap(({ readers }) => ['', ...readers.prompts.sliceSection(corpus.kind)]),
    ].join('\n');
  }

  /**
   * Composes the prompt of the tests reader serving the named pull requests: the pull request's own
   * prompt where it serves one, and otherwise a shared opening followed by each one's section.
   *
   * @throws {RangeError} Where a named pull request is not a member of the run.
   */
  public tests({ directory, pullRequests, rules }: ReviewRunTestsPromptCorpus): string {
    const served = this.#servedOf(pullRequests);
    const only = served.at(0);
    if (served.length === 1 && only !== undefined) {
      return only.readers.prompts.tests({
        directory,
        focusFiles: only.readers.testsFocusFiles,
        rules,
      });
    }
    return [
      ...this.#openingOf(served, { directory, reader: ReviewCorpusTestsReader, rules }),
      ...served.flatMap(({ readers }) => [
        '',
        ...readers.prompts.testsSection(readers.testsFocusFiles),
      ]),
    ].join('\n');
  }
}
