/**
 * Scaffolds a design document from its template, and prints the path of each file it creates.
 *
 * Arguments:
 *
 * - `<plan|spec|adr|spike>`: the kind of document scaffolded.
 * - `<slug>`: the lowercase hyphen-case name of the document.
 * - `--title <title>`: the title of the document, which is required.
 * - `--issue <number>`: the issue the work is tracked by.
 * - `--part <parts>`: an optional part a plan starts with, or a comma-separated list of them, which
 *   may be repeated and which a document of any other kind refuses.
 *
 * @example
 * yarn workspace @tooling/agents docs-writing-design:scaffold plan export-csv \
 *   --title 'Export an Order List as CSV' --issue 424 --part decisions,roadmap
 *
 * @example
 * yarn workspace @tooling/agents docs-writing-design:scaffold spec export-csv \
 *   --title 'Export an Order List as CSV'
 *
 * @example
 * yarn workspace @tooling/agents docs-writing-design:scaffold adr csv-library \
 *   --title 'Choose the CSV Library'
 *
 * @example
 * yarn workspace @tooling/agents docs-writing-design:scaffold spike csv-streaming \
 *   --title 'Stream a Large CSV Export'
 */
import { DateTime } from 'luxon';
import { workTreeRootOf } from '@tooling/github/checkouts';

import { main } from './main.mts';

process.exitCode = main(process.argv.slice(2), workTreeRootOf(process.cwd()), {
  now: DateTime.now(),
});
