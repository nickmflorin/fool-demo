/**
 * Switches the bulk edit mode of the current checkout, or reports it.
 *
 * The mode is a marker per checkout, because a session cannot learn its own id and the settings
 * file's `env` map is machine-wide, and the marker outranks `BULK_EDIT_MODE`.
 *
 * Arguments:
 * - `prose`: sets the mode for a sweep whose agents are the prose authors.
 * - `code`: sets the mode for a sweep whose agents write code and are refused prose.
 * - `off`: writes an `off` marker, which outranks `BULK_EDIT_MODE` and never expires.
 * - `status`: prints the effective mode, then where it came from: the marker, an expired marker,
 *   `BULK_EDIT_MODE`, or a marker that could not be read.
 *
 * @example
 * yarn workspace @tooling/agents bulk-edit prose
 *
 * @example
 * yarn workspace @tooling/agents bulk-edit code
 *
 * @example
 * yarn workspace @tooling/agents bulk-edit off
 *
 * @example
 * yarn workspace @tooling/agents bulk-edit status
 */
import { realpathSync } from 'node:fs';

import { stdout } from '@larder/node-lib/output/stdout';
import { BulkEditStateDir } from '@tooling/monorepo/config/bulk-edit';
import { Repository } from '@tooling/monorepo/model';
import { BulkEditMarker } from '@tooling/monorepo/model/claude/bulk-edit-marker';

const bulkEditMarker = new BulkEditMarker({
  root: realpathSync(Repository.current().root),
  stateDir: process.env[BulkEditStateDir.variable],
});
const argument = process.argv.at(2);

if (argument === 'prose' || argument === 'code' || argument === 'off') {
  bulkEditMarker.set(argument);
  stdout.write(`Bulk edit mode: ${argument} (${bulkEditMarker.path})`);
} else if (argument === 'reset') {
  bulkEditMarker.reset();
  stdout.write(`Bulk edit marker removed (${bulkEditMarker.path})`);
} else if (argument === 'status') {
  stdout.write(bulkEditMarker.describe({ env: process.env }));
} else {
  throw new TypeError(
    `Expected prose, code, off, reset or status, but received '${String(argument)}'.`,
  );
}
