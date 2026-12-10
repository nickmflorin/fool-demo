import type { Output } from '@larder/node-lib/cli';

export interface CommandContext {
  readonly cwd: string;
  readonly output: Output;
}
