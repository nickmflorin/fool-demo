import { stdout } from '@larder/node-lib/output/stdout';
import { ReviewVocabularies } from '@tooling/monorepo/config/vocabularies';
import { Repository } from '@tooling/monorepo/model';

import { syncRegion } from '../../../regions/index.mts';

const check = process.argv.includes('--check');
const repository = Repository.current();
const codes = await ReviewVocabularies.reduce<Promise<readonly number[]>>(
  async (previous, vocabulary) => {
    const settled = await previous;
    const { code, messages } = await syncRegion({
      check,
      page: vocabulary.page,
      region: vocabulary.region,
      render: () => vocabulary.render(),
      repository,
    });
    stdout.log(messages.join('\n'));
    return [...settled, code];
  },
  Promise.resolve([]),
);
process.exitCode = Math.max(0, ...codes);
