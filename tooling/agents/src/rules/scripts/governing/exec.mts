/**
 * Lists the rules that can hold a write to the named files, each printed once as its path from the
 * repository root, in library order. The selection is the write gate's own, so the list follows
 * each rule's frontmatter and never needs maintaining by hand. The command writes nothing.
 *
 * What the list shows depends on the file's text:
 *
 * 1. A gated rule holds a write only where the file's text carries its construct, so the default
 *    list names every rule that can hold a write to the files, and `--held` drops each gated rule
 *    the file's current text does not exercise
 * 2. An edit is held on the constructs it changes, so it may be held on fewer rules, or on a rule
 *    `--held` dropped where it adds a construct the file does not carry yet
 * 3. A rule that declares `applies-when` holds no write and is printed with that line after its
 *    path
 *
 * A page's code blocks are read from the file on disk, so a page the write creates, or a block the
 * write adds, selects its rules only at the write itself.
 *
 * Arguments:
 * - `<file>`: a file the write would touch, as a path from the repository root. At least one is
 *   required, and the file need not exist.
 * - `--create`: the write creates the files, which also selects the rules that attach on create.
 * - `--held`: lists each file that exists only under the rules the gate would hold a whole-file
 *   write on. A file not on disk keeps the default list.
 * - `--agent <type>`: lists the rules for that agent type, dropping each rule whose `audience`
 *   leaves it out. Without it, the list is for the main thread.
 *
 * @example
 * yarn rules:governing docs/wiki/practices/code-quality/react/state-modeling.md
 *
 * @example
 * yarn rules:governing --held tooling/github/src/checkouts/checkout.mts
 *
 * @example
 * yarn rules:governing --create docs/wiki/practices/ui/components/tabs.md
 */

import { Repository } from '@tooling/monorepo/model';

import { rulesGoverningExitCode } from './command.mts';

process.exitCode = rulesGoverningExitCode(process.argv.slice(2), Repository.current().root);
