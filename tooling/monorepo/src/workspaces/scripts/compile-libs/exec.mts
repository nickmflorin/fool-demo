import { Repository } from '../../../model/index.mts';

import { main } from './main.mts';

process.exitCode = main(process.argv.slice(2), {
  now: () => Date.now(),
  repository: Repository.current(),
});
