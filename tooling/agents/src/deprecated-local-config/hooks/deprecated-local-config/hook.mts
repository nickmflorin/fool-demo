import { mainCheckoutOf } from '@tooling/github/checkouts';
import type { Hook } from '@tooling/lib/claude-hooks';
import { DeprecatedLocalConfig } from '@tooling/monorepo/model';

export const hook: Hook = async (_payload, { checkoutRoot }) => {
  const { notice } = await DeprecatedLocalConfig.read({
    env: process.env,
    mainCheckoutRoot: mainCheckoutOf(checkoutRoot) ?? checkoutRoot,
  });
  return notice === null ? null : { additionalContext: notice, hookEventName: 'SessionStart' };
};
