/**
 * Runs an app's dev server as the only one for that app on the machine, and stops it once the
 * terminal that started it is gone.
 *
 * Every checkout serves an app on the same fixed port, which the identity provider redirects back
 * to, so a second dev server for the app is refused rather than started beside the first. A dev
 * server whose terminal closed without the shutdown reaching it through Yarn can keep running,
 * restarting the app on every file change and racing each later dev server for the port.
 *
 * Arguments:
 * - `<workspace>`: the app the dev server belongs to; the command runs in its directory.
 * - `<command>`: the dev server and its arguments, run through `yarn exec`.
 *
 * Setting `LARDER_DEV_REPLACE=1` stops the app's running dev server and starts this one in its
 * place. Setting `LARDER_DEV_LOCK_DIR` creates the lock in that directory rather than the system's
 * temporary one, which keeps a guard started by a spec clear of a dev server running on the
 * machine.
 *
 * @example
 * yarn workspace @tooling/monorepo dev:guard api nest start --builder swc --watch
 *
 * @example
 * LARDER_DEV_REPLACE=1 yarn workspace api start:dev
 */
import { main } from './main.mts';

process.exitCode = await main();
