/**
 * Defines the commit {@link DemoGitClient.commitPatch} writes: a patch file applied to a parent
 * commit, with no working tree and no hook involved.
 */
export interface PatchCommitOptions {
  readonly author: { readonly email: string; readonly name: string };
  readonly message: string;
  readonly parent: string;
  /**
   * The absolute path of the patch file, as `git diff --binary` wrote it.
   */
  readonly patchPath: string;
}

/**
 * Defines the push {@link DemoGitClient.pushCommitTo} makes of one commit to one branch.
 */
export interface CommitPushOptions {
  readonly branch: string;
  readonly commit: string;
  /**
   * Whether the push replaces whatever the branch holds.
   */
  readonly force?: boolean;
  /**
   * The remote's name or URL.
   */
  readonly remote: string;
  /**
   * The token the push authenticates with over HTTPS, handed to git through its environment and
   * never its arguments, or undefined to push with the checkout's own credentials.
   */
  readonly token?: string;
}
