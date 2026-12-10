import type { Output } from '@larder/node-lib/cli';
import type { DeprecatedLocalConfig } from '@tooling/monorepo/model';

/**
 * Defines the local settings and the output streams the conversion command runs with.
 */
export interface ConvertEnvironment {
  readonly config: DeprecatedLocalConfig;
  readonly output: Output;
}
