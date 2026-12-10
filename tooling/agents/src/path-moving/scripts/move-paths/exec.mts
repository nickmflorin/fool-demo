#!/usr/bin/env node
/**
 * Moves files and folders with `git mv` and repoints every reference the move breaks.
 *
 * Arguments:
 * - `<from> <to>`: a repository-relative file or folder and where it goes. Repeat the pair to move
 *   several in one run.
 * - `--dry-run`: reports what would change and moves and writes nothing.
 * - `--skip <prefix>`: leaves every file under the prefix alone, in addition to the dated documents
 *   that it never touches, which describe the past.
 * - `--help`: prints the help text and exits 0 without moving anything.
 *
 * @example
 * yarn move:paths tooling/agents/src/foo.mts tooling/agents/src/foo/bar.mts
 *
 * @example
 * yarn move:paths --dry-run tooling/agents/src/hooks tooling/agents/src/guards/hooks
 *
 * @example
 * yarn move:paths --help
 */

import { Repository } from '@tooling/monorepo/model';

import { movePathsCommand } from './command.mts';

process.exitCode = movePathsCommand(process.argv.slice(2), Repository.current());
