---
name: pr-splitting-branches
description:
  Split the work on one branch or pull request into several branches, stacked or in parallel,
  through git's object store, so no branch is checked out and the source branch is never touched. It
  proposes the seams, takes the developer's own, checks that no file names a path its branch lacks,
  and proves the stack reproduces the source. Use when the developer says "split this branch",
  "split this PR", "pull this out into its own PR", "stack these", "make a base PR from this", or
  invokes /pr-splitting-branches. It never edits a file, never moves the source branch, and pushes
  or opens a pull request only when the developer asks.
argument-hint: '[source branch]'
---

# Split a Branch

This skill cuts the work on one branch into several, each a branch of its own, and leaves the source
branch exactly as it was. Every new branch is built in git's object store by `yarn split:branches`:
a scratch index, a tree and a commit, so nothing is checked out, no `Edit` or `Write` runs, and the
write gate, the post-edit checks and the commit hooks have nothing to act on. The source branch
moves only when the developer asks, in step 7.

## 1. Settle the Shape

Ask only what the request leaves open, and offer the default first:

- **Source**: the branch whose work is split, named by the request or the current branch.
- **Base**: the ref the first new branch starts from, normally the source's pull request base.
- **Layout**: `stacked`, each branch starting from the one before, or `parallel`, each starting from
  the base. Stacked is the default, since it is the layout whose last branch reproduces the source.
- **Seams**: where the work divides. Offer the planner's proposal (step 2) alongside any seam the
  developer names, and take theirs where they differ.

Always offer to build every new branch fresh and to leave the source branch alone. The source is
moved onto the stack only in step 7, on request.

## 2. Classify the Change

```bash
yarn split:branches classify --base <base> --source <source>
```

It prints, for every path the source changed from the base, its status and the files its text names
that a base holding the chosen paths would lack. Save the output to the session's scratch directory.
A path with nothing dangling can join an earlier branch as it is; one with something dangling names
a file only the source holds.

Hand the output and the source's checkout path to the `branch-split-planner` agent, which proposes
the seams and rules on every path with something dangling: which branch it joins, which rewrite
fixes it, or that it stays with the source. It reads and proposes; it writes nothing.

## 3. Choose What Each Branch Takes

Take a path into an earlier branch only when its text names nothing that branch lacks. For a path
that names something missing, pick one, in this order:

1. **Bring the named file into the same branch**, when the file belongs there too.
2. **Rewrite the text** to name the file's current location in the branch, which is a `rewrites`
   entry in the manifest. The later branch, or the source, restores the original text.
3. **Split the file by hunk.** A file whose changes serve more than one branch is not all one
   branch's or the next's: part of it belongs in the base and part in the branch that follows. List
   its hunks, choose the ones that belong to the earlier branch, and take only those:

   ```bash
   yarn split:branches hunks --parent <base> --source <source> --path <path>
   ```

   It prints each contiguous change between the parent's version and the source's, with its index
   and the lines removed and added. The manifest's `partials` entry for the path lists the indices
   to take, and the earlier branch holds the parent's version with those changes applied. The later
   branch takes the file whole in `paths`, so it receives every hunk the earlier one left.

4. **Leave the path with the source.**

Choose a split by hunk when the changes in one file differ in kind: a generic addition beside a path
repoint that only holds in the new layout, a rule's new section beside a reference to a file the
source adds. The hunks are zero-context, so each is a self-contained change, and a hunk that depends
on another is taken with it.

Re-run step 2 with `--included <file>`, a JSON array of the paths chosen so far, until no chosen
path names a missing one. A deleted or renamed-away path travels with the paths that name it.

## 4. Write the Manifest

A JSON file in the session's scratch directory, never committed:

```json
{
  "source": "feature/big-change",
  "branches": [
    {
      "name": "chore/base-process",
      "parent": "origin/main",
      "message": "chore: land the process rules the change depends on",
      "paths": [".rule-library/workflow/agent-behavior.md", "docs/wiki/practices/workflow/"],
      "partials": [{ "path": "docs/wiki/practices/workflow/index.md", "hunks": [0, 2] }],
      "rewrites": [{ "path": "README.md", "from": "src/new-home", "to": "src/old-home" }]
    }
  ]
}
```

`paths` take the source's content, and one ending in `/` selects everything beneath it. `partials`
take the listed hunks of a file and nothing else of it; a path is in `paths` or in `partials`, never
both. A stacked branch names the one before it as `parent`. `allowDangling` lists a path whose
references are accepted as written, for an example the tool misreads.

## 5. Build

```bash
yarn split:branches build --manifest <file>
```

It refuses a branch that exists, so a rerun needs `--force`, and refuses a path that names a file
its branch would lack, naming both. Each branch is a commit on the branch before it, authored under
the developer's git identity, with no hook run.

## 6. Verify

```bash
yarn split:branches verify --source <source> --tip <last branch> --allow <path> --allow <path>
```

The last branch of a stack must equal the source at every path, except those the split changed on
purpose, each named with `--allow`: a rewritten file the source restores later, or an index entry
that differs. A path reported that no allowance covers was lost or duplicated, and the split is not
done.

Then check each new branch as its own pull request would be checked. Create a worktree for it with
`git worktree add`, enter it, and run the validators its content touches, for a process-and-docs
branch `yarn rules:check`, `yarn docs:paths:check` and `yarn docs:links:check`. The developer asks
for the wider checks by name, per the verification rule.

## 7. Move the Source Onto the Stack

Only on request. Replay the source's commits onto the last new branch with
`git rebase --onto <last branch> <base>`; a commit's changes that the stack already holds drop out,
and a conflict is resolved to the commit being replayed. Then restore the source's tree with one
commit, so the result equals the pre-split tree apart from the paths allowed in step 6:

```bash
git commit-tree <source tip>^{tree} -p <rebased tip> -m "<message>"
```

Repoint the source's pull request at the last new branch as its base, and push the new branches, the
rewritten source with `--force-with-lease`, only when the developer asks for it. Open each new
branch's pull request as a draft.

## What the Skill Never Does

- Edit a file, check a branch out, or reset or rebase the source branch without the request.
- Push, force-push or open a pull request unasked.
- Run the wider checks, which belong to the developer's own request.
