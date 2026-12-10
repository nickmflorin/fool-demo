/**
 * Defines the notice a dry run prints in place of replaying a branch whose rebase would otherwise
 * run.
 */
export const DryRunNotice = 'dry run: the branch was not replayed';

/**
 * Defines the exit status the replay script returns while a rewrite waits out the grace period, in
 * which case the script has replayed nothing and never sleeps.
 */
export const RewriteGraceExitStatus = 3;
