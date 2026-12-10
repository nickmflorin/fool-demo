/**
 * Defines the `gh pr` subcommands whose calls are read from a shell command.
 */
export const GhPullRequestSubcommand = Object.freeze({
  Comment: 'comment',
  Edit: 'edit',
  Merge: 'merge',
  Ready: 'ready',
  UpdateBranch: 'update-branch',
} as const);

export type GhPullRequestSubcommand =
  (typeof GhPullRequestSubcommand)[keyof typeof GhPullRequestSubcommand];

/**
 * Defines the flag that names the repository a `gh` command acts on.
 */
export const GhRepoFlag = '--repo';

const RepoValueFlags = [
  [GhRepoFlag, GhRepoFlag],
  ['-R', GhRepoFlag],
] as const;

const BodyValueFlags = [
  ['--body', '--body'],
  ['-b', '--body'],
  ['--body-file', '--body-file'],
  ['-F', '--body-file'],
] as const;

/**
 * Defines, for each `gh pr` subcommand, the flags that take a value, each spelling mapped to its
 * long name.
 *
 * The CLI decides per subcommand which flags take a value: `-t` is `--title` on `edit` but
 * `--subject` on `merge`, and `-m` takes a value on `edit` but not on `merge`. A value misread as
 * the operand would name the wrong pull request.
 */
export const GhPullRequestValueFlags: Readonly<
  Record<GhPullRequestSubcommand, ReadonlyMap<string, string>>
> = Object.freeze({
  [GhPullRequestSubcommand.Comment]: new Map<string, string>([
    ...RepoValueFlags,
    ...BodyValueFlags,
  ]),
  [GhPullRequestSubcommand.Edit]: new Map<string, string>([
    ...RepoValueFlags,
    ...BodyValueFlags,
    ['--add-assignee', '--add-assignee'],
    ['--add-label', '--add-label'],
    ['--add-project', '--add-project'],
    ['--add-reviewer', '--add-reviewer'],
    ['--base', '--base'],
    ['-B', '--base'],
    ['--milestone', '--milestone'],
    ['-m', '--milestone'],
    ['--remove-assignee', '--remove-assignee'],
    ['--remove-label', '--remove-label'],
    ['--remove-project', '--remove-project'],
    ['--remove-reviewer', '--remove-reviewer'],
    ['--title', '--title'],
    ['-t', '--title'],
  ]),
  [GhPullRequestSubcommand.Merge]: new Map<string, string>([
    ...RepoValueFlags,
    ...BodyValueFlags,
    ['--author-email', '--author-email'],
    ['-A', '--author-email'],
    ['--match-head-commit', '--match-head-commit'],
    ['--subject', '--subject'],
    ['-t', '--subject'],
  ]),
  [GhPullRequestSubcommand.Ready]: new Map<string, string>(RepoValueFlags),
  [GhPullRequestSubcommand.UpdateBranch]: new Map<string, string>(RepoValueFlags),
});
