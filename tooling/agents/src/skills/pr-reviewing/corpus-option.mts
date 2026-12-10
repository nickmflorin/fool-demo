import { commaList, InvalidArgumentError } from '@larder/node-lib/cli';
import type { ReviewCorpusKind } from '@tooling/monorepo/config/rules';
import { ReviewCorpusKinds } from '@tooling/monorepo/config/rules';
import { ReviewCorpusKindSchema } from '@tooling/monorepo/model';

export const NoCorpus = 'none';

/**
 * Defines the name of the script that checks every reader of a review read the corpus chunks it
 * was handed.
 */
export const CorpusCoverageCommandName = 'rules:coverage';

export const CorpusKindList = ReviewCorpusKinds.join(', ');

const corpusOf = (name: string): ReviewCorpusKind => {
  const corpus = ReviewCorpusKindSchema.safeParse(name);
  if (!corpus.success) {
    throw new InvalidArgumentError(
      `expected ${NoCorpus} alone, or a comma-separated list of ${CorpusKindList}.`,
    );
  }
  return corpus.data;
};

/**
 * Parses a `--corpus` list, refusing the flag where it is named twice.
 *
 * Commander does not refuse a repeated flag: it calls the parser again with the previous value.
 */
export const corporaOf = (
  value: string,
  previous?: readonly ReviewCorpusKind[],
): readonly ReviewCorpusKind[] => {
  if (previous !== undefined) {
    throw new InvalidArgumentError('It takes one comma-separated list, and is named once.');
  }
  const names = commaList(value);
  if (names.length === 0) {
    throw new InvalidArgumentError('It takes a comma-separated list, and it is empty.');
  }
  return names.length === 1 && names.includes(NoCorpus) ? [] : [...new Set(names.map(corpusOf))];
};
