---
name: checkout-in-main
description: >-
  Hand a branch that is checked out in a worktree over to the main checkout: refuse while the main
  checkout holds uncommitted changes other than new files, confirm the worktree holds nothing that
  is not already pushed, move the session out, remove the worktree, and give the developer the
  checkout command to paste. Use when the developer says "pull the branch into the main checkout",
  "check this branch out in my main checkout", "move this branch to main", "hand the worktree back",
  or invokes /checkout-in-main.
argument-hint: '[branch]'
---

# Hand a Worktree's Branch to the Main Checkout

Git refuses to check out a branch that another worktree already has checked out, so the worktree is
removed before the main checkout can take the branch. The skill never runs that checkout itself: the
main checkout's branch is the developer's to move, and
`.claude/rules/workflow/checkout-selection.md` forbids a session from moving another checkout's
branch. It ends by printing the command.

**Nothing is removed until steps 2 and 3 have both passed.** A refused switch leaves the worktree
exactly as it was.

## 1. Resolve the Branch and the Two Checkouts

- **Branch**: the argument when one was given; otherwise the branch of the worktree this session is
  in (`git branch --show-current`); otherwise ask.
- **Checkouts**: read `git worktree list --porcelain`. The first `worktree` entry is the main
  checkout. The entry whose `branch` line is `refs/heads/<branch>` is the worktree to remove.

```bash
git worktree list --porcelain
```

Stop and say so when the branch is already the main checkout's branch. When no worktree has the
branch checked out, skip to step 2 and then straight to step 5: there is nothing to remove.

## 2. Refuse While the Main Checkout Holds Changes Other Than New Files

The session reads the main checkout from inside it: when the session is in the worktree, run
`ExitWorktree` with `action: "keep"` first. Never use `"remove"`, which deletes the branch as well.

```bash
git status --porcelain
```

Classify each line by its two status columns:

| Status        | Meaning                                                 | Verdict                |
| ------------- | ------------------------------------------------------- | ---------------------- |
| `??`          | Untracked new file                                      | Allowed (carries over) |
| `A `, `AM`    | Staged new file, possibly edited since                  | Allowed (carries over) |
| Anything else | A tracked file modified, deleted, renamed or conflicted | **Refuse**             |

On a refusal, list every refusing path with its status, say that the switch was not attempted and
the worktree was left in place, and offer the two ways forward: commit the changes to the main
checkout's current branch, or stash them under a unique message
(`git stash push -u -m "<branch>-wip"`). Never stash, commit or discard them on the developer's
behalf.

For each allowed path, confirm the branch does not also track it, since git refuses a checkout that
would overwrite an untracked file:

```bash
git cat-file -e <branch>:<path>
```

An exit status of `0` means the branch has the file: refuse, naming the path.

## 3. Confirm the Worktree Holds Nothing That Is Not Pushed

Enter the worktree with `EnterWorktree` and its `path` (the isolation hook denies reading it by path
from the main checkout), then check both halves:

```bash
git status --porcelain --untracked-files=all
git fetch origin <branch>
git log --oneline origin/<branch>..HEAD
```

- **Unpushed commits** (the log prints anything), or **no upstream** (the fetch fails): stop and
  offer to push. A worktree is never removed while it holds the only copy of a commit.
- **Uncommitted changes**: show them and ask. When every line is a ` D` deletion of a tracked file
  and nothing is unpushed, the worktree's directory lost files after the work was committed; say so,
  and ask before removing with `--force`, which discards only the missing files.
- **Clean and pushed**: continue.

Then `ExitWorktree` with `action: "keep"` again.

## 4. Remove the Worktree

```bash
git worktree remove <worktree-path>
```

Add `--force` only when step 3 obtained the developer's approval for it. Confirm the branch survived
intact:

```bash
git rev-parse <branch> origin/<branch>
```

The two hashes must match.

## 5. Hand Over the Command

End with the command in its own block, to be run from the main checkout, and nothing after it but
the carry-over note when step 2 allowed untracked or staged new files:

```bash
git checkout <branch>
```

Once the developer has switched, work on that branch happens in the main checkout rather than a
worktree, and the branch is re-read before every commit, per
`.claude/rules/workflow/checkout-selection.md`.
