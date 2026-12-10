---
description:
  'Detect conflicts against the pull request base with a trial merge (no working-tree changes, no
  commit) before opening a PR or starting a rebase'
select: {}
enforcement:
  - type: 'review'
    reviewers: []
    classifications: ['process.commits']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/trial-merge.md -->

# Trial Merge

Detect conflicts with the latest base before opening a PR or starting a rebase, without modifying
the working tree or creating a commit. The base is the one
`docs/wiki/practices/workflow/change-scope.md` names: the branch the pull request targets, or will
target, which is `main` unless it stacks on another.

This rule attaches to no file read, so the `rule-reminder` hook shows it once per session by denying
the first pull request create (through the MCP tools, `gh pr create`, `hub` or a REST or GraphQL
create). A repeated create then passes. `PR_RULES_MODE` takes `deny` (the default), `warn` or `off`,
and `off` turns off that hold and nothing else.

## Steps

1. Fetch the base, then merge it with the branch in memory. Each command is its own call:

   ```bash
   git fetch origin <base>
   git merge-tree --write-tree --name-only --no-messages origin/<base> HEAD
   ```

   The first line printed is the merged tree's id; every further line is a conflicted path. A dirty
   working tree does not stop it, and nothing needs aborting or restoring.

2. Exit 0: the merge is clean. Continue silently.

3. Exit 1: the lines after the first are the conflicted files. Where the developer asked for the
   pull request to open or update, resolve them by rebasing, per "Resolving a Conflict", and name
   the files in the reply. Where nothing asked for it, surface them to the developer and ask how to
   proceed. Never open or update a PR with known conflicts.

## Caveats

- Any other exit status is a git error, not a conflict (unrelated histories, or a git older than
  2.38, which has no `--write-tree`). Read the error rather than reporting a conflict nobody has.
- Never fall back to a merge attempted in the checkout and aborted:

  ```bash
  # Disallowed: the merge enters the checkout and has to be backed out in the same command.
  git merge --no-commit --no-ff origin/<base>
  rc=$?
  conflicts=$(git diff --name-only --diff-filter=U)
  git merge --abort || git reset --merge

  # Correct: the merge never enters the checkout, so there is nothing to back out.
  git merge-tree --write-tree --name-only --no-messages origin/<base> HEAD
  ```

## Resolving a Conflict

- Resolving the conflicts rebases onto the base rather than merging it in, and a request to open or
  update the pull request is the go for it.
- The rebase and its push follow "Commit as you go, push when the work is done" in `CLAUDE.md`.

```bash
# Disallowed: the base is merged into the branch, which this repository never does.
git merge origin/<base>

# Correct: the branch is replayed onto its base.
git rebase origin/<base>
```

Each conflicted hunk is resolved on these terms:

- **Both sides are read before either is taken.** The branch's side is a deliberate change of the
  pull request's, and the base's side is a change that landed independently of it.
- **Both sides stand where both can**: the resolution carries the base's change and the branch's
  change on top of it.
- **A conflicted file is resolved hunk by hunk, never by taking one side's whole file** with
  `git checkout --ours` or `--theirs`, or a copy of either version. A generated file is the one
  exception, since it is regenerated from its source, per the generated-file bullet below.
- **The branch's side is dropped only where the base obviously supersedes it**: the base removed the
  construct the branch edited, or the base's text already holds what the branch's edit added.
- **Where the two cannot both stand and neither obviously supersedes the other**, the rebase stops
  and the choice goes to the developer with both sides quoted, before any later commit replays.
- **The base being newer, or being what merged, is never a reason to take its side over a change the
  branch made.**
- **In a stack, the base's side is deliberate too.** Where the base is another pull request's branch
  rather than `main`, its side is the author's own in-flight work, and the branch forked from an
  older copy of it. A hunk where the branch's side is only the base's earlier text, with no change
  of the branch's own in it, takes the base's side without a question. A hunk the branch changed for
  its own purpose still stands on top of the base's, and a hunk both changed to different ends still
  goes to the developer.
- **A generated file** (a Rule-sync pin, a mirror, an index, a table a script writes) is regenerated
  from its source after the rebase, never merged by hand.
- **The report names every conflicted file**, and for each hunk resolved to one side, which side and
  why.

```text
Disallowed: both sides reworded one message, and the base's wins because it is what merged.
  "Both sides had reworded the stop-hook message. I kept main's, so the branch's wording is gone."

Correct: both sides reworded one message, so the rebase stops and the choice is the developer's.
  "write-scope-reminder/hook.mts: main reworded the stop-hook message to <text>, and this branch
   reworded it to <text>. Neither supersedes the other. Which stands? The rebase is paused on it."
```
