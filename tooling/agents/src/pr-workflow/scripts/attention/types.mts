import type { Output } from '@larder/node-lib/cli';
import type { AttentionCheck, AttentionCheckRunOptions } from '@tooling/monorepo/model/pr-workflow';

import type { AttentionSubcommand } from './constants.mts';

/**
 * Defines the arguments of the `check` subcommand, which reports the steps a pull request calls
 * for.
 */
export interface AttentionCheckArguments {
  readonly json: boolean;
  readonly obligation?: never;
  readonly pullRequest: number;
  readonly reason?: never;
  readonly session: string | undefined;
  readonly subcommand: typeof AttentionSubcommand.Check;
}

/**
 * Defines the arguments of the `defer` subcommand, which closes an obligation with a reason
 * instead of acting on it.
 */
export interface AttentionDeferArguments {
  readonly json?: never;
  readonly obligation: string;
  readonly pullRequest: number;
  readonly reason: string;
  readonly session: string | undefined;
  readonly subcommand: typeof AttentionSubcommand.Defer;
}

/**
 * Defines the arguments of the `release` subcommand, which releases the pull request.
 */
export interface AttentionReleaseArguments {
  readonly json?: never;
  readonly obligation?: never;
  readonly pullRequest: number;
  readonly reason?: never;
  readonly session: string | undefined;
  readonly subcommand: typeof AttentionSubcommand.Release;
}

/**
 * Defines the arguments of whichever subcommand the command line named.
 */
export type AttentionArguments =
  | AttentionCheckArguments
  | AttentionDeferArguments
  | AttentionReleaseArguments;

/**
 * Defines the branch and the session an attention check is built for.
 */
export interface AttentionCheckOfOptions {
  readonly branch: string;
  readonly session: string;
}

/**
 * Defines the reads a check run takes beside its cause and its pull request number.
 */
export type AttentionRunReads = Omit<AttentionCheckRunOptions, 'cause' | 'pullRequest'>;

/**
 * Defines what the `pr-attention` command reads and acts on outside itself: the check it builds,
 * the head branch of a pull request, the reads of a check run, the calling session and the output.
 */
export interface AttentionEnvironment {
  readonly checkOf: (options: AttentionCheckOfOptions) => AttentionCheck;
  readonly headBranchOf: (pullRequest: number) => null | string;
  readonly output: Output;
  readonly readsOf: () => Promise<AttentionRunReads>;
  readonly session: string | undefined;
}

/**
 * Defines the check and the environment a subcommand runs over.
 */
export interface AttentionCommandContext {
  readonly check: AttentionCheck;
  readonly environment: AttentionEnvironment;
}
