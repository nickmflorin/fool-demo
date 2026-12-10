<!-- Rule-sync: f47d395b268f -->

# Trial Merge

This page argues why a conflict with a branch's base is detected with a merge made in memory rather
than discovered mid-rebase, and sets how that merge is run and read.

## Content

A conflict with the base is cheapest at the moment nothing depends on the answer. Discovered before
a pull request (PR) opens, it is a planning input: the developer decides whether to rebase now,
restack, or land something else first. Discovered mid-rebase, the same conflict arrives with the
working tree half-rewritten, a detached HEAD, and a decision that has to be made under pressure just
to get back to a clean state.

The trial merge buys that early answer without paying anything for it: `git merge-tree` computes the
merge in the object store and leaves the working tree, the index and the branch exactly as they
were. What it hands back is an exit code and, on a conflict, the paths that conflicted — the entire
point.

### What Belongs Here

This page sets the procedure that detects a conflict with a branch's base without touching the
checkout, and how its result is read.

### What Does Not

Three neighboring subjects are covered elsewhere:

- **How the commits are then shaped and pushed**: "Commit as you go, push when the work is done" in
  `CLAUDE.md`
- **Which branch is the base**:
  [Change Scope](./change-scope.md#the-baseline-is-named-before-the-diff)
- **When to escalate a change at all**: [Change Scope](./change-scope.md)

## Detecting a Conflict With a Merge in Memory

Fetch the base, then merge it with the branch in memory, each command a call of its own, before
opening a PR or starting a rebase. The base is the branch the pull request targets, `main` unless
the branch stacks on another; measured against `main`, a stacked branch would report the conflicts
of the branch below it as its own:

```bash
git fetch origin <base>
git merge-tree --write-tree --name-only --no-messages origin/<base> HEAD
```

`--write-tree` asks for a real merge, the same one `git merge` would perform, written to the object
store instead of to the checkout. `--name-only` reduces each conflict to its path, and
`--no-messages` drops the informational section git would otherwise print after them, so the output
is the merged tree's id on the first line and a conflicted path on every line after it:

```text
4f1c2b7e9a0d3c5e8b6a1f2d4c7e9b0a3d5f6e8c
docs/wiki/reference/ai/settings/hooks/index.md
tooling/agents/src/settings/overrides.mts
```

The exit status carries the verdict. Zero is a clean merge: the output is the tree id alone, and the
work continues without reporting it, because a clean result asks nothing of the developer. One is a
conflict: the branch is rebased onto the base before the pull request opens or updates, where the
developer asked for the pull request, and the paths are surfaced and the question asked where
nothing asked for it. Opening or updating a PR with known conflicts hands the reviewer a diff that
is about to be rewritten, and a request to open the pull request already settles that the conflicts
are to be cleared. Any other status is git failing to merge at all — unrelated histories, or a git
older than 2.38, which has no `--write-tree` — and is an error to read, not a conflict to report.

No file read brings this rule into context when a pull request is about to open, so the
`rule-reminder` hook denies a session's first pull request create, whether through the MCP tools,
`gh pr create`, `hub` or a REST or GraphQL create, with the rule's text as the reason, and the
repeat passes. `PR_RULES_MODE` takes `deny` (the default), `warn` to inject the text and let the
call through, or `off` to turn off that hold and nothing else, as
`docs/wiki/reference/ai/settings/hooks/overrides.md` lists.

## Why Not a Merge Attempted and Aborted

The obvious alternative runs the merge in the checkout, captures what it reports, and backs it out:

```bash
# Disallowed: the merge enters the checkout, so its result has to be captured before the abort
# destroys it, and the whole block has to run as one compound command.
git merge --no-commit --no-ff origin/<base>
rc=$?
conflicts=$(git diff --name-only --diff-filter=U)
git merge --abort || git reset --merge

# Correct: the merge never enters the checkout, so there is nothing to back out.
git merge-tree --write-tree --name-only --no-messages origin/<base> HEAD
```

Each part of the disallowed form carries a hazard the in-memory merge does not have:

1. **It needs a clean working tree.** `git merge` refuses to start over uncommitted changes, so the
   check cannot run at the moment it is most useful — mid-work, before deciding whether to commit at
   all.
2. **Its cleanup is unreliable.** On some git versions `git merge --abort` after a _successful_
   `--no-commit` merge reports `fatal: There is no merge to abort`, which leaves the staged merge in
   the working tree unless a `git reset --merge` fallback catches it.
3. **Its results exist only mid-merge.** The exit status and the conflicted paths have to be read
   before the restore destroys them, so the sequence runs as one compound command — which a
   worktree-isolated session refuses, because it cannot verify that a compound git command stays
   inside its own checkout. The form cannot run in exactly the sessions most likely to open a PR.

`git merge-tree` removes all three by never entering the checkout: there is nothing to clean up, a
dirty tree is irrelevant, and each command is a call of its own.

## Resolving a Conflict

This repository resolves a conflict by rebasing onto the base rather than merging it in, and a
request to open or update the pull request is the go for it. The rebase and its push, which goes by
itself before any new work, follow "Commit as you go, push when the work is done" in `CLAUDE.md`.

```bash
# Disallowed: the base is merged into the branch, which this repository never does.
git merge origin/<base>

# Correct: the branch is replayed onto its base.
git rebase origin/<base>
```

### Keeping the Branch's Change Through a Conflict

A conflicted hunk puts two changes side by side that look alike and are not. The base's side is
whatever landed on the pull request's base branch since the branch forked, by anyone, for any
reason.

The branch's side is a change the pull request's author made on purpose and that a reviewer may
already have read. The two carry different weight, and a rebase that treats them as equal, or that
prefers the base because it is newer or because it is what merged, silently deletes work: the
branch's commit still exists, its diff still shows the change, and the tree no longer has it.
Nothing fails. The author finds out when they look for the behavior and it is gone.

So the resolution starts from the branch's side and asks what the base did to the same text. Where
the base changed something else in the hunk, both stand, the branch's on top. Where the base removed
the construct the branch edited, or already holds what the branch added, the base supersedes it and
the branch's side drops, because keeping it would restore a deletion or duplicate an addition. Where
both sides rewrote the same thing to different ends, no rule can pick: that is a decision about
which wording, which limit or which design the pull request means, and it belongs to the developer,
quoted both ways, before the rebase replays another commit on top of a choice that may be reversed.

```text
Disallowed: both sides reworded one message, and the base's wins because it is what merged.
  "Both sides had reworded the stop-hook message. I kept main's, so the branch's wording is gone."

Correct: both sides reworded one message, so the rebase stops and the choice is the developer's.
  "write-scope-reminder/hook.mts: main reworded the stop-hook message to <text>, and this branch
   reworded it to <text>. Neither supersedes the other. Which stands? The rebase is paused on it."
```

A stack changes what the base's side is. Where the branch's pull request targets another pull
request's branch rather than `main`, the base is the author's own in-flight work, revised since the
branch forked from it, and a conflict there is most often the branch carrying the base's earlier
text against the base's later version of the same lines. That hunk holds no change of the branch's
own, so the base's side is the only deliberate one and it wins without a question; asking would put
the developer's own newer edit to them as a choice. The rest of the test is unchanged: a hunk the
branch changed for its own purpose still stands on top of the base's, and a hunk both pull requests
changed to different ends still stops the rebase, because two deliberate changes by one author are
still two, and which one the stack means is theirs to say.

A generated file is the one kind of conflict with no judgment in it: a Rule-sync pin, a mirror, an
index or a table a script writes is regenerated from its source once the rebase finishes, and a hand
merge of one only produces a file the next build rewrites. The report then names every conflicted
file, and for each hunk resolved to one side, which side it kept and why, so a resolution the
developer disagrees with is found by reading the report rather than by missing the change later.

### Resolving a Conflicted File Hunk by Hunk

A conflicted file is resolved per hunk, so it is never settled by taking one side's whole copy with
`git checkout --ours` or `--theirs`. Git merged the file's other hunks cleanly before it stopped,
and those carry the base's changes beside the conflict: a moved page repointed, a link corrected, a
sentence reworded. A whole-file side throws them away along with the conflicted hunk, and nothing in
the rebase reports it. The loss surfaces later as a broken link a validator fails on, or not at all.

```bash
# Disallowed: the branch's whole copy of the page is taken, and the base's edits elsewhere in it go.
git checkout --theirs docs/guide/orders.md

# Correct: the conflicted hunk is edited in place, and the cleanly merged hunks stay as they are.
# Read both sides of each conflict marker, then edit the hunk.
git diff docs/guide/orders.md
git add docs/guide/orders.md
```

A generated file is the one exception. Its text is regenerated from its source once the rebase
finishes, so whichever side's copy stands in the meantime is overwritten, and no change of the
base's or the branch's is lost with it.
