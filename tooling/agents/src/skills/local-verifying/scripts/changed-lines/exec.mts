/**
 * Writes the changed-lines document for a list of files, measured from the merge base of `HEAD`
 * with a ref, leaving out every path git does not track.
 *
 * The run exits 2 with its usage where an argument is missing, and exits 2 where the ref shares no
 * history with `HEAD`.
 *
 * Arguments:
 * - `--base <ref>`: the ref whose merge base with `HEAD` the change is measured from; required.
 * - `--out <file>`: where the JSON is written, its parent directories created; required.
 * - `--files-from <file>`: reads newline-separated repository-relative paths from the file;
 *   required.
 * - `--help`: prints the help text and exits 0 without running.
 *
 * @example
 * yarn workspace @tooling/agents changed-lines --base origin/main \
 *   --out .cache/changed-lines.json --files-from .cache/changed-files.txt
 *
 * @example
 * yarn workspace @tooling/agents changed-lines --help
 */
import { workTreeRootOf } from '@tooling/github/checkouts';

import { main } from './main.mts';

process.exitCode = main(process.argv.slice(2), workTreeRootOf(process.cwd()));
