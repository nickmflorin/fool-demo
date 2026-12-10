import { InvalidArgumentError } from '@larder/node-lib/cli';
import {
  ReviewCorpusLeadReader,
  ReviewCorpusSlicePrefix,
  ReviewCorpusTestsReader,
  ReviewCorpusTestsSlicePrefix,
} from '@tooling/monorepo/config/rules';
import type { ReviewCorpusCoverage } from '@tooling/monorepo/model';
import { ReviewCorpusReaderNameSchema } from '@tooling/monorepo/model';

/**
 * Defines one `--reader` value: a reader's name and the agent whose report is read under it.
 */
export type ReaderOption = Parameters<typeof ReviewCorpusCoverage.read>[0]['readers'][number];

const ReaderSeparator = '=';

/**
 * Parses one `--reader <name>=<agentId>` value.
 *
 * @throws {InvalidArgumentError}
 *   Where the value is not one reader name and one non-empty agent id joined by `=`.
 */
export const readerOptionOf = (value: string): ReaderOption => {
  const parts = value.split(ReaderSeparator);
  const name = ReviewCorpusReaderNameSchema.safeParse(parts.at(0));
  const agentId = parts.at(1)?.trim();
  if (!name.success || agentId === undefined || agentId === '' || parts.length > 2) {
    throw new InvalidArgumentError(
      `expected <name>${ReaderSeparator}<agentId>, with the name ${ReviewCorpusLeadReader}, ` +
        `${ReviewCorpusTestsReader}, ${ReviewCorpusSlicePrefix}<n> or ` +
        `${ReviewCorpusTestsSlicePrefix}<n>.`,
    );
  }
  return { agentId, name: name.data };
};

/**
 * Parses one `--reader` value and appends it to the values parsed from the option's earlier
 * occurrences.
 */
export const collectedReaderOptions = (
  value: string,
  previous?: readonly ReaderOption[],
): readonly ReaderOption[] => [...(previous ?? []), readerOptionOf(value)];
