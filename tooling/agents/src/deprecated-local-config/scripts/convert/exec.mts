/**
 * Converts the main checkout's local settings from their deprecated form to the current one,
 * dropping every comment in the old files and printing the original text of each file it rewrites
 * or deletes.
 *
 * Arguments:
 *
 * - `--dry-run`: prints what the conversion would write, delete and drop, and changes nothing.
 *
 * @example
 * yarn workspace @tooling/agents deprecated-local-config:convert
 *
 * @example
 * yarn workspace @tooling/agents deprecated-local-config:convert --dry-run
 */
import { stdout } from '@larder/node-lib/output/stdout';
import { mainCheckoutOf, workTreeRootOf } from '@tooling/github/checkouts';
import { DeprecatedLocalConfig } from '@tooling/monorepo/model';

import { main } from './main.mts';

const CheckoutRoot = workTreeRootOf(process.cwd());

process.exitCode = main(process.argv.slice(2), {
  config: await DeprecatedLocalConfig.read({
    env: process.env,
    mainCheckoutRoot: mainCheckoutOf(CheckoutRoot) ?? CheckoutRoot,
  }),
  output: { error: text => stdout.error(text), log: text => stdout.write(text) },
});
