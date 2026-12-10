#!/usr/bin/env node
/**
 * Splits the work on one branch into several branches through git's object store, so no branch is
 * checked out, no file is edited and no commit hook runs.
 *
 * Commands:
 * - `classify --base <ref> --source <ref> [--included <file>]`: prints, as JSON, every path the
 *   source changed from the base with the files its text names that a base holding the paths in
 *   `<file>` (a JSON array) would lack.
 * - `hunks --parent <ref> --source <ref> --path <path>`: prints, as JSON, the hunks that turn the
 *   file as the parent holds it into the file as the source holds it, each with its index, so a
 *   manifest's `partials` entry can take some of them and leave the rest for a later branch.
 * - `build --manifest <file> [--force]`: cuts each branch the manifest lists, in order, and prints
 *   the commit each now points at. The command refuses a branch that exists unless `--force` is
 *   given.
 * - `verify --source <ref> --tip <ref> [--allow <path>]…`: fails where the tree at the top of the
 *   stack differs from the source at any path not allowed; `--allow` repeats once per path.
 *
 * @example
 * yarn split:branches classify --base origin/main --source my-branch
 *
 * @example
 * yarn split:branches verify --source my-branch --tip stack-top --allow docs/plans/index.md
 */

import { Repository } from '@tooling/monorepo/model';

import { splitBranches } from './command.mts';

process.exitCode = splitBranches(process.argv.slice(2), Repository.current());
