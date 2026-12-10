/**
 * Loads the check settings from the two settings files every entry point reads: the committed
 * `checks.config.mts` at the root of the checkout, and the gitignored `checks.config.local.mts` a
 * machine keeps in its main checkout.
 *
 * The module imports nothing outside Node, the check settings model in
 * `tooling/monorepo/src/model/checks/` and the checkout reader of `@tooling/github`, and what those
 * reach imports only Node's built-ins, because the pre-push hook reads the schedule in a checkout
 * that may have no install, and exits before loading anything else when the trigger has nothing on.
 */
import type { CheckSettingsLoadOptions } from '../../../monorepo/src/model/checks/types.mts';

import { mainCheckoutOf } from '../../../github/src/checkouts/roots.mts';
import { CheckSettings } from '../../../monorepo/src/model/checks/check-settings.mts';

/**
 * Loads the check settings the checkout at the given root runs under, with a machine's own
 * overrides applied where the environment or the checkout locates them.
 *
 * @throws {Error} If the committed settings file is missing or does not load.
 */
export const loadCheckSettings = ({
  env,
  root,
}: Omit<CheckSettingsLoadOptions, 'mainCheckoutRoot'>): Promise<CheckSettings> =>
  CheckSettings.load({ env, mainCheckoutRoot: mainCheckoutOf(root), root });
