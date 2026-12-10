# Git Hooks

This page describes what runs at each git boundary and the constraints anyone editing the hook
scripts has to work inside. The hooks live in `.husky/`; husky owns `core.hooksPath`, so nothing in
`.git/hooks` runs. Two pages beside this one carry the rest of the subject:

- **[How the Checks Are Scoped](scope.md)**: what each check a hook runs is scoped to, and how that
  scope relates to the one CI gates its jobs on
- **[Keeping a Checkout Current](checkout-upkeep.md)**: the compiled libraries' `dist/`, the install
  after a pull or a branch switch that moves `yarn.lock`, and how a new worktree is seeded

## The Hooks

These hooks run, each at the boundary it is named for:

| Hook            | Runs                                                                                                      | Slow after |
| --------------- | --------------------------------------------------------------------------------------------------------- | ---------- |
| `pre-commit`    | The `at-commit` cells of the check schedule, over the staged files                                        | 30s        |
| `commit-msg`    | `commitlint` over the message, against `commitlint.config.mjs`                                            | —          |
| `pre-push`      | Git LFS guard, then the `at-push` cells of the check schedule                                             | 30s        |
| `post-checkout` | New-worktree seeding, or an install where `yarn.lock` moved then a stale-library compile, then Git LFS    | -          |
| `post-commit`   | The runner's `after-commit` index repair, an install where a merge commit moved `yarn.lock`, then Git LFS | —          |
| `post-merge`    | `yarn install` where `yarn.lock` moved, then `git lfs post-merge`                                         | —          |
| `post-rewrite`  | `yarn install` where a rebase moved `yarn.lock`                                                           | —          |

The `after-commit` repair exists for a pathspec commit (`git commit -- <paths>`), which commits from
a temporary index: the files the `pre-commit` fixers rewrote and re-staged land in the commit, while
the real index keeps their text from before the fixers ran. The runner puts each such entry back to
`HEAD`, and exits zero whatever happens, since the commit has been made.

`pre-commit` and `pre-push` decide nothing themselves. Each hands its trigger to
`tooling/agents/src/checks/scripts/run-checks/exec.mts`, which reads the check schedule
(`checks.config.mts`, with the machine's `checks.config.local.mts` applied over it) and runs the
cells the trigger turns on. The Claude Code hooks run the same schedule after an edit and at `Stop`,
through the same checks, so a commit made from a terminal is checked exactly as a commit an agent
makes mid-turn. Which checks exist, what each cell admits and what the defaults are is
[Check Schedule](../checks/schedule/index.md).

```bash
# What the two hooks run.
node tooling/agents/src/checks/scripts/run-checks/exec.mts at-commit
printf '%s\n' "$refs" | node tooling/agents/src/checks/scripts/run-checks/exec.mts at-push "$2"
```

Both print the elapsed time and add a plain note when it passes the figure above. The figure is a
flag to read, never a limit: a hook that is over still finishes, refuses nothing for being slow, and
needs no report from the person or agent who ran it.

The report runs from a `trap` on `EXIT`, which is what makes it cover a refused commit too: `sh -e`
aborts the hook at the failing step, so a print at the bottom of the file would describe only the
runs that passed.

## The Runner Reads the Schedule Before It Loads Anything

`run-checks/exec.mts` imports nothing a workspace install provides until it knows a check is on. Two
cases follow:

- **A trigger with no cell on**: exits cleanly in a checkout with no `node_modules`
- **A trigger with a cell on, in a checkout whose checks cannot load**: refuses the commit or the
  push and names `yarn install`, because a git hook that fails open is a check that silently never
  runs

A checkout's hooks can be newer than the tree they check, because husky writes `core.hooksPath` as
the relative `.husky/_`, which git resolves in the checkout running the hook, and that checkout's
shims may come from an install on a later branch. Both hooks exit zero with a line saying so where
`tooling/agents/src/checks/scripts/run-checks/exec.mts` is absent from the checkout, and honor
`CHECKS=off` in shell before anything is loaded, so such a checkout commits and pushes on CI's
checks alone.

## What a Commit Checks

A commit records the index, so every check at `at-commit` judges the index rather than the working
tree:

| Staged file                       | How it is checked                                                                                          |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Staged in full                    | From disk, which holds what the index holds; rewrites are re-staged                                        |
| Partly staged                     | From its index blob, materialized for the run; refused where a fix would rewrite it                        |
| A check that reads the whole tree | With unstaged and untracked work under its pathspecs stashed, `--keep-index`, so it sees the commit's tree |

A partly staged file is restored from a backup stash once the run ends, and the run prints the
`git restore --source=<sha> --worktree` command that recovers its unstaged edits before they leave
the working tree, so a run a signal ends mid-check has already said where they are. A fix is never
written to a partly staged file, because the fix would land on the staged content and collide with
the unstaged hunks; the commit is refused with the instruction to stage the whole file or fix the
staged hunks by hand.

A commit concluding a merge is judged on the files it wrote itself: a staged file whose content is
the other side's is left to the branch that wrote it, since holding it to the warnings and blocks it
carries would refuse every merge from a branch CI let through.

The commit-time Prettier pass leaves `.prettierignore.local` out. What a commit records is shared,
so one machine's ignores never decide what is formatted on the way in.

## How a Whole-Tree Check Hides Uncommitted Work

A check that reads the whole tree runs with the work it should not judge stashed away. At a commit
the stash is limited to the paths the checks that run read:

```sh
git stash push --include-untracked --keep-index --message 'check-runner: hiding local changes …' -- pathspecs_of_the_checks_that_run
```

### What the Stash Takes at Each Trigger

The stash takes `--include-untracked` at both triggers, and `--keep-index` only at a commit, where
the checks judge the staged tree. At a push the staged changes are stashed too, and the checks judge
HEAD's tree.

A pushed ref whose tip holds another tree, such as an older tag `--follow-tags` sends or a branch
not checked out, is named in a note as not checked locally and left to CI. The command checks run
over HEAD's tree, scoped to the refs that carry it; only a push in which no ref carries HEAD's tree
skips them.

The stash uses `--include-untracked` and deliberately **not** `--all`, so ignored paths stay where
they are: `dist/`, the `*.tsbuildinfo` caches and `node_modules/` survive, and nothing is rebuilt
from scratch.

### The Pathspecs That Limit a Commit's Stash

Each whole-tree check declares git pathspecs covering the working-tree paths it reads, in two tables
in `tooling/monorepo/src/config/checks.mts`: `ValidatorPathspecs`, keyed by repository validator,
and `CommandCheckPathspecs`, keyed by every other command check. The `docs:structure:check`
validator declares every markdown file (`:(top,glob)**/*.md`), and `api-structure` declares the
api's tree (`:(top,glob)services/api/**`).

At a commit the stash covers the union of the pathspecs of the checks that run, so unstaged and
untracked work outside them stays in the working tree while the checks run. A commit made while
other work is being written in the same checkout, by an agent or a person, therefore leaves that
work in place. No stash is made where no unstaged change or untracked file falls under the
pathspecs, as none is made at either trigger when the tree is already clean.

The stash covers the whole tree, unlimited, in three cases:

- **A check that runs declares no pathspecs**: typecheck, test and every validator but
  `docs:structure:check` declare none
- **A declared pathspec matches no tracked file**: git cannot keep the index over a pathspec that
  names no tracked file
- **A push**: the stash at a push is never limited

A limited stash hides what the checks read, never the checks' own program. A check runs the tooling
code in the working tree, unstaged edits included, as the file checks and the runner itself do.

### Why the Runner Never Pops

Every worktree and every concurrent session shares one stash list, so the runner never pops. It
finds its stash by a message no other run carries, restores the working tree from the stash's own
trees rather than applying the stash, and drops it only after checking that the entry still resolves
to its hash. A merge, cherry-pick or revert in progress survives the stash, which would otherwise
delete `MERGE_HEAD` and its kitchens.

Where a path the restore would write changed while the checks ran, the runner writes nothing over
the working tree, keeps the stash, and prints the command that restores it by hand. A limited
stash's restore writes back only under its pathspecs, so a path outside them that changed while the
checks ran does not hold the restore back, and a path under them still does.

### An Interrupted Run

A `SIGINT` or `SIGTERM` restores before the process exits, and a hard kill leaves the stash for the
next run to name, with the command that recovers it. Nothing is lost in that case: a stash is a
commit object, and survives in the reflog even after a drop.

## Hooks Run Under `sh -e`

Husky invokes hooks as `sh -e`, so any non-zero exit aborts the hook, including one inside a command
substitution. The shape that bites is `var=$(pipeline)` where the pipeline's **last** command exits
non-zero: `-e` applies the substitution's status to the assignment, a pipeline's status is its last
command's, and a `grep` in that position exits 1 whenever it matches nothing, which for a detection
is the ordinary case.

The hook dies with no output of its own, and the only message is husky's generic
`husky - pre-push script failed (code 1)`. `sh -n` and a plain `sh .husky/pre-push` do not reproduce
`-e`, so the defect passes every dry run.

The `|| true` in `.husky/pre-push`'s LFS detection is load-bearing rather than defensive: without it
the hook dies there and refuses the push, printing neither of the messages below it.

```bash
# Correct: no LFS-tracked path in the range is the ordinary case, not a failure.
lfs_paths=$(printf '%s\n' "$refs" | lfs_paths_in_push || true)

# Disallowed: the first push touching no LFS path exits 1 here, silently, and refuses the push.
lfs_paths=$(printf '%s\n' "$refs" | lfs_paths_in_push)
```

## `pre-push` Reads stdin Exactly Once

Git passes the ref list on stdin, and `git lfs pre-push` is already a consumer of it. It is buffered
into `refs` at the top of the hook and replayed to every reader from there:

```bash
refs=$(cat)
# ...
printf '%s\n' "$refs" | git lfs pre-push "$@"
# ...
printf '%s\n' "$refs" | node tooling/agents/src/checks/scripts/run-checks/exec.mts at-push "$2"
```

A second `cat` would find nothing. The failure is silent and passes: the runner would see an empty
change set and scope its checks to nothing at all.

An all-zero local sha in a ref line is a branch deletion, which has nothing to check; an all-zero
remote sha is a new branch, whose range is `git log "$local_sha" --not --remotes`. The LFS guard and
the runner read the range the same way.

## Bypassing a Hook

`CHECKS=off git commit …` and `CHECKS=off git push …` turn every check off for one operation and
leave the rest of the hook running: `commit-msg` still holds the message to commitlint, and the
pre-push LFS guard still stops a pointer being uploaded without its object. Turning one check off
for good is a cell in `checks.config.local.mts`, never an environment variable.

`CHECKS=off` is never a way around a check that failed, refused or ran slowly.
[Verification Commands](../../../practices/workflow/verification-commands.md#a-failed-check-is-never-a-reason-to-skip-the-checks)
admits it only for a bulk-sweep skill's own commit step, for an operation the developer names, and
for the `integration-batch` skill's own commits, pushes and rebases. In an agent session
`tooling/agents/src/checks/hooks/no-verify-guard/hook.mts` denies a `git commit`, a `git push` or a
`git rebase` that sets it unless the command ends with `# checks-off-ok`.

`--no-verify` on an individual `git commit` or `git push` skips the hook outright, as does
`HUSKY=0`. Both are held to the same principle as `CHECKS=off`, and they bypass the whole hook
rather than its checks, so a commit also skips `commit-msg` and a push also skips the git-lfs guard.
In an agent session, the same hook names what a `--no-verify` call skips beside the call, and holds
it under `NO_VERIFY_GUARD_MODE=deny`.

`commit-msg` steps aside in a checkout that has no `commitlint.config.mjs` or no installed
`commitlint`. `core.hooksPath` lives in the shared `.git/config`, so a checkout on a branch that
predates commitlint can run the hook too, and commitlint with no config refuses every message for
its empty rule set; the hook prints a note instead and leaves the message to CI.
