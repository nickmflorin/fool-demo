import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { withScratchDir } from '@tooling/testing/scratch-dir';

const DefaultBranch = 'main';

export interface StubCheckoutOptions {
  readonly branch?: string;
}

export const withStubCheckout = <T,>(run: (root: string) => T, options?: StubCheckoutOptions): T =>
  withScratchDir('stub-checkout', root => {
    mkdirSync(join(root, '.git'));
    writeFileSync(
      join(root, '.git', 'HEAD'),
      `ref: refs/heads/${options?.branch ?? DefaultBranch}\n`,
    );
    return run(root);
  });
