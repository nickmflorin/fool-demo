/**
 * Splits the string literals that run past the line width into `+` chains whose pieces fit, and
 * repacks multi-line chains that fit in fewer pieces, as a dry run unless `--apply` is passed.
 *
 * Arguments:
 * - `--list <file>`: reflows the files the given file lists, one repository-relative path per line.
 * - `--scope <names…>`: reflows the files under the given workspace names or path prefixes.
 * - `--branch <base>`: reflows the files the current branch changed against the given base ref.
 * - `--all`: reflows every tracked file a sweep does not exclude.
 * - `--exclude <names…>`: leaves out the given workspace names or path prefixes from a scope.
 * - `--split <count>`: divides a scope into that many areas, each queued in a directory of its own
 *   under `--queue-out`.
 * - `--steps <steps>`: runs only the named steps, `split`, `pack` or both comma-separated, or
 *   `none`.
 * - `--width <columns>`: sets the line width, 100 when it is not passed.
 * - `--queue-out <dir>`: writes the lines left overlong to `unsplittable.jsonl` in that directory.
 * - `--root <dir>`: reflows in the checkout at that directory rather than the current one.
 * - `--apply`: writes the changes to disk.
 * - `--dry-run`: prints the changes without writing them, which is the default.
 *
 * @example
 * yarn workspace @tooling/agents strings:reflow --list /tmp/files.txt --apply
 *
 * @example
 * yarn workspace @tooling/agents strings:reflow --scope tooling --exclude tooling/docs --dry-run
 *
 * @example
 * yarn workspace @tooling/agents strings:reflow --branch origin/main --steps split --width 100
 *
 * @example
 * yarn workspace @tooling/agents strings:reflow --all --split 4 --queue-out /tmp/strings-queue
 *
 * @example
 * yarn workspace @tooling/agents strings:reflow --list /tmp/files.txt --root /tmp/checkout
 */
import { invocationDir } from '@larder/node-lib/cli';
import { Repository } from '@tooling/monorepo/model';

import { parseArguments } from './arguments.mts';
import { runStringsReflow } from './run.mts';

const options = parseArguments(process.argv.slice(2), invocationDir(process.env, process.cwd()));
await runStringsReflow({ ...options, root: options.root ?? Repository.current().root });
