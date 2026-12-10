/**
 * Checks that no tracked markdown file outside the engineering journal carries an external
 * reference, and exits non-zero listing each one with its path and line.
 *
 * @example
 * yarn docs:references:check
 */
import { Repository } from '@tooling/monorepo/model';

import { main } from './main.mts';

process.exitCode = main(process.argv.slice(2), Repository.current());
