import { Paths } from './paths.mts';

/**
 * Defines the folder that holds the stop notice files the model reads.
 *
 * The folder sits inside the checkout because Claude Code prompts for or denies a Read that
 * resolves outside the session's working directory in several permission modes, and
 * `.store/.data.local` is a symlink into the main checkout in every worktree, so it cannot hold
 * them.
 */
export const StopNoticesFolder = Paths.cache.join('stop-notices');

/**
 * Defines the age, in milliseconds, past which a stop notice file is removed.
 */
export const StopNoticeRetentionMs = 24 * 60 * 60 * 1000;
