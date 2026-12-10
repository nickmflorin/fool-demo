# The Checkout a Review Runs From

This page sets what a review does when the checkout it starts in is not the one it can finish from:
a session that sits in the pull request branch's worktree, a starting checkout whose bundler writes
no plan file, and a corpus bundled from a checkout that holds the pull request's head. The skill
opens it from Step 1c's _A Session in the Branch's Worktree_ and from Step 1a's _Bundle From the
Checkout That Holds the Head_, at the point each names.

## Leaving the Branch's Worktree

Where the test of _A Session in the Branch's Worktree_ finds the session in the branch's worktree,
and it has made no commit, push or file edit on that branch, what follows depends on how it got
there:

- **It entered the worktree**: leave with `ExitWorktree` and `action: "keep"`, then go on with the
  review.
- **It was launched there**: go on with the review from the worktree. Presence in the worktree holds
  nothing, so no stop and no question follows.

## Bundle From the Checkout That Holds the Head

Where no case of step 2 of the skill's _Bundle From the Checkout That Holds the Head_ holds, the
session goes on from step 3:

3. **Enter a checkout that holds the head**, with `EnterWorktree` and its `path`:
   - **Reuse a detached worktree** under `.claude/worktrees/` that `git worktree list --porcelain`
     shows at `<head_sha>` with a `detached` line: enter it, then run the `git status` call of step
     2 there. Where the call prints anything, take another such worktree or create one. Never enter
     a worktree the list shows with a `branch` line, the pull request's own included: another
     session may be working there.
   - **Create a worktree** where none serves, under the main checkout, which is the first path the
     list prints, and enter it. Run the command with a Bash `timeout` of `600000`, because the
     checkout hook installs dependencies, and first remove a worktree an earlier review left at the
     same path:

     ```bash
     git worktree add --detach <main checkout>/.claude/worktrees/review-<n>-corpus <head_sha>
     ```

4. **Make a run there**, writing into the same directory.
5. **Return to the starting checkout before any other command**: `ExitWorktree` with
   `action: "keep"` where the session was launched in it, and `EnterWorktree` with its path
   otherwise. Confirm that `git rev-parse --show-toplevel` prints it.
6. **Remove a worktree that step 3 created** with `git worktree remove <path>`, and never one it
   reused. Where git refuses, leave the worktree and name it in Step 4.

Where the head's checkout cannot be created or entered, or a run there fails or leaves a corpus with
no plan file, return to the starting checkout and make a run there again. Every chunk file, plan
file and selection file the review goes on to use then comes from one checkout.

Every switch happens before Step 1b launches an agent, because a switch moves running subagents with
the session. Everything after the return, `rules:coverage` included, runs in the starting checkout,
which Step 1b's `Checkout:` line names.

Where the corpus came from the head's checkout, the session reads each rule a finding cites with
`git show <head_sha>:<path>`. A pull request that changes a file under `.rule-library/review-focus/`
then runs its focus areas inline, whatever the lenses mode says, because a lens reviewer reads its
lens from the checkout; Step 4's opening line says so. Every reader still reads `code-review.md`
from the starting checkout, whose skill and tooling run the review.

## Stop Where the Starting Checkout Writes No Plan File

Step 3's coverage check reads the plan files, so a review cannot finish from a starting checkout
whose bundler writes none. The review of the pull request stops before Step 1b, with no agent
launched and nothing posted. The report says that the starting checkout's bundler predates the pull
request's base, because it writes no plan file, and names the checkout to start from:

- **A worktree at or after the base**, where the base writes plan files.
- **The checkout that holds this skill's base directory**, where the base writes none either.

The base writes plan files where `git grep` exits 0, and a worktree is at or after the base where
`git merge-base` exits 0 for its `HEAD`. Where `git worktree list --porcelain` shows no such
worktree, the report gives the `git worktree add` command that creates one:

```bash
git grep -q -w ReviewCorpusPlanFileSuffix origin/<base> -- tooling
git merge-base --is-ancestor origin/<base> <worktree HEAD>
git fetch origin <base>
git worktree add --detach <main checkout>/.claude/worktrees/<name> origin/<base>
```

The report says to launch a new session in the named checkout, because a session that enters a
checkout keeps the skills it loaded from its launch directory.
