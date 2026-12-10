/**
 * Checks that every rule a file read attaches is reached by one of the representative paths the
 * context budget derives, so each one counts toward the per-file-type figures
 * `yarn context-budget:report` prints.
 *
 * The representative paths are derived from the rules' own globs rather than read off the tree, so
 * a glob shape the derivation cannot turn into a filename, such as a brace set, leaves its rule out
 * of every per-file-type figure and nothing else says so.
 *
 * @example
 * yarn rules:reach:check
 *
 * @example
 * yarn workspace @tooling/agents rules:reach:check
 */

import { Repository } from '@tooling/monorepo/model';

import { runReachCheck } from './reach.mts';

process.exitCode = runReachCheck(Repository.current());
